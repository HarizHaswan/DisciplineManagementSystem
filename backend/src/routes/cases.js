import { withPeople } from '../services/participants.js';
import { monitor } from '../services/sop.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { accountSql, profile } from '../services/access.js';

const router = Router();
const handle = fn => async (req,res) => {
  res.set('Cache-Control','private, no-store');
  try { await fn(req,res); }
  catch (err) {
    console.error('Case operation failed', err.code || err.name);
    res.status(500).json({message:'Operasi kes gagal. Muat semula dan cuba lagi.'});
  }
};

const eligible = row => row?.active && profile(row).canReviewCases;
router.get('/', authenticate, handle(async (req,res) => {
  if (!req.user.canReviewCases) return res.sendStatus(403);
  const officers = (await query(accountSql + ' ORDER BY u.name')).filter(eligible).map(row => ({
    id:row.id, name:row.name, appointments:profile(row).appointments,
  }));
  const cases = await query(`SELECT r.id,r.studentId,r.reporterId,r.submittedAt,r.occurredAt,r.location,
    r.description,r.status,s.name student,t.name offence,t.code,u.name reporter,
    c.ownerId,v.name owner,c.outcome,c.recordId,COALESCE(c.revision,0) revision
    FROM IncidentReport r JOIN Student s ON s.studentNumber=r.studentId
    JOIN OffenceType t ON t.id=r.offenceTypeId JOIN User u ON u.id=r.reporterId
    LEFT JOIN CaseReview c ON c.reportId=r.id LEFT JOIN User v ON v.id=c.ownerId
    ORDER BY r.status='Ditutup',r.submittedAt,r.id`);
  res.json({cases:await withPeople(cases),officers});
}));

const idSchema = z.coerce.number().int().positive();
router.get('/:id', authenticate, handle(async (req,res) => {
  if (!req.user.canReviewCases) return res.sendStatus(403);
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.sendStatus(400);
  const events = await query(`SELECT e.actionCode,e.note,e.status,e.revision,e.happenedAt,
    s.name subject,x.studentId,a.name actor,o.name owner FROM CaseEvent e JOIN User a ON a.id=e.actorId
    JOIN User o ON o.id=e.ownerId LEFT JOIN CaseEventSubject x ON x.reportId=e.reportId AND x.revision=e.revision
    LEFT JOIN Student s ON s.studentNumber=x.studentId WHERE e.reportId=? ORDER BY e.revision DESC`, [id.data]);
  const files = await query('SELECT id,fileName FROM IncidentEvidence WHERE reportId=? ORDER BY id',[id.data]);
  const [report] = await query('SELECT occurredAt,studentId FROM IncidentReport WHERE id=?',[id.data]);
  if (!report) return res.sendStatus(404);
  const progress = await query(`SELECT e.id,e.kind,e.details,f.status FROM FollowUpEvent e
    LEFT JOIN CounsellingReferral f ON f.id=e.id
    WHERE e.reportId=? AND e.kind IN ('intervention','result','referral','report') ORDER BY e.id`,[id.data]);
  const {milestones} = monitor(report.occurredAt,progress);
  const completed = new Set(progress.filter(e=>e.kind==='result').map(e=>e.details.interventionId));
  // Return status only, never referral reasons or confidential session notes.
  const followups = progress.filter(e=>['intervention','referral'].includes(e.kind)).map(e=>({
    studentId:e.details.studentId || report.studentId,kind:e.kind,
    status:e.kind==='referral'?e.status:completed.has(e.id)?'Selesai':'Belum dinilai'
  }));
  res.json({events,files,milestones,followups});
}));

const input = z.object({
  severity:z.enum(['Ringan','Sederhana','Berat']).optional(),
  studentId:z.string().optional(),
  action:z.enum(['assign','note','ask','reply','confirm','reject','action','close','correct','reopen','rate']),
  revision:z.coerce.number().int().nonnegative(),
  ownerId:z.number().int().positive().optional(),
  note:z.string().trim().max(4000).default(''),
});
const investigation = 'Dalam Siasatan';
const clarification = 'Perlu Penjelasan';
const confirmed = 'Disahkan';
const rejected = 'Tidak Disahkan';
const closed = 'Ditutup';

router.post('/:id', authenticate, handle(async (req,res) => {
  const parsed = input.safeParse(req.body);
  const id = idSchema.safeParse(req.params.id);
  if (!parsed.success || !id.success) return res.sendStatus(400);
  const { action, revision, note } = parsed.data;
  if (!note && !(action === 'assign' && revision === 0)) {
    return res.status(400).json({message:'Masukkan catatan atau sebab tindakan.'});
  }
  const actor = req.user.id;
  const status = await withTransaction(async tx => {
    // Lock the original report even before a CaseReview exists. A stale action cannot win twice.
    const r = await tx.one('SELECT * FROM IncidentReport WHERE id=? FOR UPDATE',[id.data]);
    if (!r) return 404;
    const current = await tx.one('SELECT * FROM CaseReview WHERE reportId=? FOR UPDATE',[r.id]);
    const user = await tx.one(accountSql+' WHERE u.id=? FOR UPDATE',[actor]);
    if (!user?.active || user.sessionVersion !== req.user.sessionVersion) return 403;
    if (action === 'reply' ? r.reporterId !== actor : !eligible(user)) return 403;
    if ((current?.revision ?? 0) !== revision) return 409;
    const ku = profile(user).appointments.includes('KU_DISIPLIN');
    if (action === 'reopen' && !ku) return 403;
    if (action === 'reopen' && (r.status !== closed || !current?.outcome)) return 409;
    if (r.status === closed && !['correct','reopen','rate'].includes(action)) return 409;

    const individual = ['confirm','reject','action','rate'].includes(action);
    const people = individual ? await tx.query('SELECT * FROM IncidentParticipant WHERE reportId=? FOR UPDATE',[r.id]) : [];
    const subject = people.find(p=>p.studentId===parsed.data.studentId);
    if (people.length && subject?.involvement!=='suspect') return 400;
    if (!people.length && parsed.data.studentId && parsed.data.studentId!==r.studentId) return 400;
    let owner = current?.ownerId;
    let next = r.status;
    let outcome = current?.outcome ?? null;
    let recordId = current?.recordId ?? null;
    if (action === 'reopen') {
      // Resume the decided case without issuing any new disciplinary records.
      next = outcome === 'Keputusan berbeza' ? confirmed : outcome;
      if (![confirmed,rejected].includes(next)) return 409;
    } else if (action === 'rate') {
      if(!current || (actor!==owner && !ku)) return 403;
      if(!parsed.data.severity || !(subject ? subject.recordId : recordId)) return 400;
    } else if (action === 'correct') {
      if (!current || (actor !== owner && !ku)) return 403;
    } else if (action === 'assign') {
      const target = parsed.data.ownerId;
      if (!target || target === owner) return 400;
      if (!eligible(await tx.one(accountSql+' WHERE u.id=? FOR UPDATE',[target]))) return 400;
      if (!current) next = investigation;
      owner = target;
    } else if (action === 'reply') {
      if (r.status !== clarification) return 409;
      next = investigation;
    } else {
      if (actor !== owner) return 403;
      if (action === 'close') {
        if (![confirmed,rejected].includes(r.status)) return 409;
        next = closed;
      } else if (action === 'action') {
        if ((subject ? subject.outcome : r.status) !== confirmed) return 409;
      } else if (action !== 'note') {
        if (r.status !== investigation) return 409;
        if (action === 'ask') next = clarification;
        if (subject?.outcome) return 409;
        if (action === 'reject') next = outcome = rejected;
        if (action === 'confirm') {
          next = outcome = confirmed;
          const result = await tx.query(`INSERT INTO DisciplinaryRecord
            (studentId,offenceTypeId,teacherId,date,description) VALUES (?,?,?,?,?)`,
            [subject?.studentId ?? r.studentId,r.offenceTypeId,r.reporterId,r.occurredAt,r.description]);
          recordId = result.insertId;
        }
        if (subject) {
          subject.outcome = outcome;
          await tx.query('UPDATE IncidentParticipant SET outcome=?,recordId=? WHERE reportId=? AND studentId=?',
            [outcome,recordId,r.id,subject.studentId]);
          recordId = null;
          const decisions = people.filter(p=>p.involvement==='suspect').map(p=>p.outcome);
          const complete = decisions.every(Boolean);
          next = complete ? (decisions.includes(confirmed) ? confirmed : rejected) : investigation;
          outcome = complete ? (new Set(decisions).size>1 ? 'Keputusan berbeza' : next) : null;
        }
      }
    }

    if (current) {
      await tx.query('UPDATE CaseReview SET ownerId=?,revision=?,outcome=?,recordId=? WHERE reportId=?',
        [owner,revision+1,outcome,recordId,r.id]);
    } else {
      await tx.query('INSERT INTO CaseReview (reportId,ownerId,revision) VALUES (?,?,1)',[r.id,owner]);
    }
    await tx.query('UPDATE IncidentReport SET status=? WHERE id=?',[next,r.id]);
    await tx.query(`INSERT INTO CaseEvent
      (reportId,revision,actorId,ownerId,actionCode,status,note,happenedAt)
      VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP(3))`,[r.id,revision+1,actor,owner,action==='rate'?'rate:'+parsed.data.severity:action,next,note]);
    if (subject) await tx.query('INSERT INTO CaseEventSubject (reportId,revision,studentId) VALUES (?,?,?)',
      [r.id,revision+1,subject.studentId]);
    return 204;
  });
  res.sendStatus(status);
}));

export default router;
