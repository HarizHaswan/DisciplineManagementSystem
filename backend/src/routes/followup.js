import { mountLampiran } from './lampiran.js';
import { warningCopy } from '../services/internalWarning.js';
import { withPeople } from '../services/participants.js';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { query, withTransaction } from '../config/db.js';
import { accountSql, profile } from '../services/access.js';
import { monitor } from '../services/sop.js';

const router = Router();
router.use(authenticate);
const text = z.string().trim().min(1).max(2000);
const id = z.number().int().positive();
const recipient = { target:z.enum(['Pelaku','Mangsa','Saksi','Pelajar dilaporkan']), person:text.max(191) };
const level=z.enum(['Pertama','Kedua','Ketiga / Terakhir','Tanpa peringkat']);
const forms = {
  intervention: { ...recipient, category:z.enum(['Pencegahan','Perkembangan','Pemulihan','Krisis']), plan:text, due:z.string().date() },
  result: { interventionId:id, evaluation:text },
  referral: { ...recipient, counsellorId:id, reason:text },
  contact: { note:text },
  pause: { agency:text, reason:text },
  resume: { note:text },
  archive: { level, reviewed:z.literal(true) },
  propose: { level:level.optional(), type:z.enum(['Lisan','Bertulis']), reason:text },
  approve: { level:level.optional(), decision:text, reviewed:z.literal(true) },
  decline: { decision:text },
  register: { reference:text.max(191), outsideExam:z.literal(true), date:z.string().date() },
  delivery: { channel:z.enum(['Melalui murid','Pos','Elektronik']), date:z.string().date(), proof:text },
};
const fail = (status,message) => { throw Object.assign(new Error(message),{httpStatus:status}); };
const guard = (permission,fn) => async (req,res) => {
  res.set('Cache-Control','private, no-store');
  try {
    if (!req.user[permission]) return res.sendStatus(403);
    await fn(req,res);
  } catch (e) {
    if (e instanceof z.ZodError) return res.status(400).json({message:'Lengkapkan semua butiran dengan betul.'});
    if (e.httpStatus) return res.status(e.httpStatus).json({message:e.message});
    console.error('Follow-up failed',e.code || e.name);
    res.status(500).json({message:'Operasi gagal. Muat semula dan cuba lagi.'});
  }
};

const base = `SELECT r.id,r.studentId,s.name student,t.code,t.name offence,r.occurredAt,r.submittedAt,
  r.status,r.location,r.description,c.ownerId,c.outcome,c.recordId,
  (SELECT happenedAt FROM CaseEvent WHERE reportId=r.id AND status='Ditutup' LIMIT 1) closedAt
  FROM IncidentReport r JOIN Student s ON s.studentNumber=r.studentId
  JOIN OffenceType t ON t.id=r.offenceTypeId LEFT JOIN CaseReview c ON c.reportId=r.id`;
const eventsSql = `SELECT e.*,u.name actor,f.status referralStatus,v.name counsellor
  FROM FollowUpEvent e JOIN User u ON u.id=e.actorId
  LEFT JOIN CounsellingReferral f ON e.id=f.id LEFT JOIN User v ON f.counsellorId=v.id`;
const counsellor = row => row?.active && profile(row).canCounsel;
const shared = kind=>['pause','resume','report'].includes(kind);
const forStudent = (events,id)=>events.filter(e=>shared(e.kind)||e.details.studentId===id);
const warningSteps = ['propose','approve','decline','register','delivery'];
const warning = events => events.filter(e=>warningSteps.includes(e.kind)).at(-1)?.kind;
const group = rows => {
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.reportId)) map.set(row.reportId,[]);
    map.get(row.reportId).push(row);
  }
  return map;
};

router.get('/',guard('canFollowUp',async (req,res)=>{
  const cases = await withPeople(await query(base+' ORDER BY r.occurredAt DESC'));
  const grouped = group(await query(eventsSql+' ORDER BY e.id'));
  const officers = (await query(accountSql+' ORDER BY u.name')).filter(counsellor).map(u=>({id:u.id,name:u.name}));
  const history = await query(`SELECT w.studentId,w.warningTier,w.issuedDate FROM WarningLetter w
    WHERE w.status='ISSUED'`);
  const actions = await query(`SELECT COALESCE(x.studentId,r.studentId) studentId,e.reportId,e.note,e.happenedAt FROM CaseEvent e
    JOIN IncidentReport r ON r.id=e.reportId LEFT JOIN CaseEventSubject x ON x.reportId=e.reportId AND x.revision=e.revision WHERE e.actionCode='action' ORDER BY e.happenedAt DESC`);
  for (const row of cases) {
    row.events = grouped.get(row.id) || [];
    row.version = row.events.at(-1)?.id || 0;
    row.sop = monitor(row.occurredAt,row.events,row.closedAt);
    for (const p of row.participants || [row]) {
      if (row.participants) p.events = forStudent(row.events,p.studentId);
      p.warning = warning(p.events) || null;
      p.previous = history.filter(w=>w.studentId===p.studentId);
      p.actions = actions.filter(a=>a.studentId===p.studentId);
    }
  }
  res.json({cases,officers});
}));

function validate(kind,d,row,events,user) {
  const last = warning(events);
  const latest = key => events.filter(e=>e.kind===key).at(-1)?.details;
  const sop = monitor(row.occurredAt,events,row.closedAt);
  const allowed = (yes,msg='Tindakan tidak sepadan dengan status semasa.') => {
    if (!yes) fail(409,msg);
  };
  if (['approve','decline'].includes(kind) && !user.canDirect) fail(403,'Pengarah sahaja.');
  if (!user.canDirect && user.id!==row.ownerId) fail(403,'Pegawai kes sahaja.');
  if (kind==='pause' || kind==='resume') allowed(!row.closedAt && (kind==='pause' ? !sop.paused : sop.paused));
  if (kind==='result') allowed(events.some(e=>e.id===d.interventionId && e.kind==='intervention') &&
    !events.some(e=>e.kind==='result' && e.details.interventionId===d.interventionId));
  if (!warningSteps.includes(kind) && kind!=='archive') return;
  allowed(row.outcome==='Disahkan' && row.recordId,'Hanya kes disahkan boleh dipertimbangkan.');
  const written=(kind==='propose'?d:latest('propose'))?.type==='Bertulis';
  if (kind==='approve' || kind==='propose') allowed(written===Boolean(d.level),'Semak peringkat amaran.');
  if (kind==='archive') {
    allowed(written && ['approve','register','delivery'].includes(last) && !latest('archive'));
    const approved=latest('approve')?.level;
    if (!approved && !user.canDirect) fail(403,'PGB perlu mengesahkan peringkat terlebih dahulu.');
    allowed(!approved || d.level===approved,'Gunakan peringkat yang diluluskan PGB.');
  }
  if (kind==='propose') allowed(!last || last==='decline');
  if (kind==='approve' || kind==='decline') allowed(last==='propose');
  if (kind==='register') allowed(last==='approve');
  if (kind==='delivery') allowed(last==='register' && latest('propose').type==='Bertulis');
  if (d.date) {
    const local = date => new Date(+date+28800000).toISOString().slice(0,10);
    allowed(d.date<=local(new Date()) && d.date>=(kind==='delivery' ? latest('register').date :
      local(events.filter(e=>e.kind==='approve').at(-1).recordedAt)), 'Semak tarikh tindakan.');
  }
}

router.post('/cases/:id',guard('canFollowUp',async (req,res)=>{
  const reportId = z.coerce.number().int().positive().parse(req.params.id);
  const {kind,version,details,studentId} = z.object({studentId:z.string().optional(),kind:z.enum(Object.keys(forms)),version:z.number().int().nonnegative(),
    details:z.record(z.unknown())}).parse(req.body);
  const data = z.object(forms[kind]).strict().parse(details);
  await withTransaction(async tx=>{
    const row = await tx.one(base+' WHERE r.id=? FOR UPDATE',[reportId]);
    if (!row) fail(404,'Kes tidak ditemui.');
    const actor = profile(await tx.one(accountSql+' WHERE u.id=? FOR UPDATE',[req.user.id]));
    if (!actor.active || actor.sessionVersion!==req.user.sessionVersion || !actor.canFollowUp) fail(403,'Semak akses.');
    const events = await tx.query('SELECT * FROM FollowUpEvent WHERE reportId=? ORDER BY id FOR UPDATE',[reportId]);
    if ((events.at(-1)?.id || 0)!==version) fail(409,'Kes telah berubah. Muat semula.');
    let relevant = events;
    if (!shared(kind)) {
      const people = await tx.query(`SELECT p.*,s.name student FROM IncidentParticipant p
        JOIN Student s ON s.studentNumber=p.studentId WHERE p.reportId=?`,[reportId]);
      if (people.length) {
        const person = people.find(p=>p.studentId===studentId);
        if (!person) fail(400,'Pilih pelajar dalam kes ini.');
        Object.assign(row,person);
        data.studentId = studentId;
        if (kind==='intervention'||kind==='referral') {
          data.person = person.student;
          data.target = {suspect:person.outcome==='Disahkan'?'Pelaku':'Pelajar dilaporkan',victim:'Mangsa',witness:'Saksi'}[person.involvement];
        }
        relevant = forStudent(events,studentId);
      } else if (studentId && studentId!==row.studentId) fail(400,'Semak pelajar.');
    }
    validate(kind,data,row,relevant,actor);
    if (kind==='referral' && !counsellor(await tx.one(accountSql+' WHERE u.id=? FOR UPDATE',[data.counsellorId])))
      fail(400,'Pilih kaunselor aktif.');
    let pdf;
    if(kind==='archive'){
      const approval=relevant.filter(e=>e.kind==='approve').at(-1);
      const details=await tx.one(`SELECT s.parentName parent,k.name programme FROM Student s
        JOIN Kursus k ON k.id=s.kursusId WHERE s.studentNumber=?`,[row.studentId]);
      const local=d=>new Date(+d+28800000).toISOString().slice(0,10);
      data.reference='KVA/DIS/'+local(approval.recordedAt).slice(0,4)+'/'+String(row.recordId).padStart(6,'0');
      const ssdm=relevant.find(e=>e.kind==='register')?.details.reference;
      try {
        pdf=await warningCopy({...row,...details,...data,reportId,ssdm,approved:local(approval.recordedAt),
          occurredAt:new Date(+row.occurredAt+28800000).toISOString().slice(0,16).replace('T',' '),
          date:local(new Date()),test:/ujian sistem/i.test(row.description)});
      } catch(err) {
        if (/cannot encode/i.test(err.message)) fail(422,'Aksara tidak disokong dalam PDF. Semak maklumat pelajar.');
        throw err;
      }
    }
    const result = await tx.query(`INSERT INTO FollowUpEvent (reportId,actorId,kind,details,recordedAt)
      VALUES (?,?,?,?,UTC_TIMESTAMP(3))`,[reportId,actor.id,kind,JSON.stringify(data)]);
    if(pdf) await tx.query('INSERT INTO InternalWarning(recordId,eventId,reference,pdf) VALUES (?,?,?,?)',
      [row.recordId,result.insertId,data.reference,pdf]);
    if (kind==='referral') await tx.query('INSERT INTO CounsellingReferral (id,counsellorId) VALUES (?,?)',
      [result.insertId,data.counsellorId]);
  });
  res.sendStatus(204);
}));

router.get('/warnings/:id/pdf',guard('canFollowUp',async(req,res)=>{
  const id=z.coerce.number().int().positive().parse(req.params.id);
  const copy=(await query('SELECT pdf FROM InternalWarning WHERE eventId=?',[id]))[0];
  if(!copy) return res.sendStatus(404);
  res.set('X-Content-Type-Options','nosniff').attachment('KV-Arau-'+id+'.pdf').type('application/pdf').send(copy.pdf);
}));

router.get('/referrals',guard('canCounsel',async(req,res)=>{
  const rows = await query(`SELECT f.id,f.status,e.reportId,e.details,e.recordedAt,u.name sender
    FROM CounsellingReferral f JOIN FollowUpEvent e ON e.id=f.id JOIN User u ON u.id=e.actorId
    WHERE f.counsellorId=? ORDER BY f.id DESC`,[req.user.id]);
  const notes = await query(`SELECT s.* FROM CounsellingSession s JOIN CounsellingReferral f ON f.id=s.referralId
    WHERE f.counsellorId=? AND s.authorId=? ORDER BY s.id DESC`,[req.user.id,req.user.id]);
  res.json(rows.map(r=>({...r,notes:notes.filter(n=>n.referralId===r.id)})));
}));

router.post('/referrals/:id',guard('canCounsel',async(req,res)=>{
  const referralId = z.coerce.number().int().positive().parse(req.params.id);
  const data = z.object({status:z.enum(['Dalam bimbingan','Susulan','Selesai']),note:text,version:z.number().int().nonnegative()}).parse(req.body);
  await withTransaction(async tx=>{
    const row = await tx.one('SELECT * FROM CounsellingReferral WHERE id=? AND counsellorId=? FOR UPDATE',[referralId,req.user.id]);
    if (!row) fail(404,'Rujukan tidak ditemui.');
    const last = await tx.one('SELECT id FROM CounsellingSession WHERE referralId=? ORDER BY id DESC LIMIT 1',[referralId]);
    if ((last?.id || 0)!==data.version || row.status==='Selesai') fail(409,'Semak status rujukan.');
    await tx.query('UPDATE CounsellingReferral SET status=? WHERE id=?',[data.status,referralId]);
    await tx.query(`INSERT INTO CounsellingSession (referralId,authorId,status,privateNote,recordedAt)
      VALUES (?,?,?,?,UTC_TIMESTAMP(3))`,[referralId,req.user.id,data.status,data.note]);
  });
  res.sendStatus(204);
}));
mountLampiran(router,guard);
export default router;
