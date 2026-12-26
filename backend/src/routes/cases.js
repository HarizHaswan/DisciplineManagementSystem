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

const eligible = row => row?.active && !row.mustChangePassword && profile(row).canReviewCases;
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
  res.json({cases,officers});
}));

const idSchema = z.coerce.number().int().positive();
router.get('/:id', authenticate, handle(async (req,res) => {
  if (!req.user.canReviewCases) return res.sendStatus(403);
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.sendStatus(400);
  const events = await query(`SELECT e.actionCode,e.note,e.status,e.revision,e.happenedAt,
    a.name actor,o.name owner FROM CaseEvent e JOIN User a ON a.id=e.actorId
    JOIN User o ON o.id=e.ownerId WHERE reportId=? ORDER BY revision DESC`, [id.data]);
  const files = await query('SELECT id,fileName FROM IncidentEvidence WHERE reportId=? ORDER BY id',[id.data]);
  res.json({events,files});
}));

const input = z.object({
  action:z.enum(['assign','note','ask','reply','confirm','reject','action','close']),
  revision:z.number().int().nonnegative(),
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
    if (!user?.active || user.mustChangePassword || user.sessionVersion !== req.user.sessionVersion) return 403;
    if (action === 'reply' ? r.reporterId !== actor : !eligible(user)) return 403;
    if ((current?.revision ?? 0) !== revision || r.status === closed) return 409;

    let owner = current?.ownerId;
    let next = r.status;
    let outcome = current?.outcome ?? null;
    let recordId = current?.recordId ?? null;
    if (action === 'assign') {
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
        if (r.status !== confirmed) return 409;
      } else if (action !== 'note') {
        if (r.status !== investigation) return 409;
        if (action === 'ask') next = clarification;
        if (action === 'reject') next = outcome = rejected;
        if (action === 'confirm') {
          next = outcome = confirmed;
          const result = await tx.query(`INSERT INTO DisciplinaryRecord
            (studentId,offenceTypeId,teacherId,date,description) VALUES (?,?,?,?,?)`,
            [r.studentId,r.offenceTypeId,r.reporterId,r.occurredAt,r.description]);
          recordId = result.insertId;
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
      VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP(3))`,[r.id,revision+1,actor,owner,action,next,note]);
    return 204;
  });
  res.sendStatus(status);
}));

export default router;
