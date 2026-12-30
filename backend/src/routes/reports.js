import { parseGroup, withPeople } from '../services/participants.js';
import express from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { query, queryOne, withTransaction } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();
const schema = z.object({
  studentId: z.string().trim().min(1).max(191),
  offenceTypeId: z.coerce.number().int().positive(),
  date: z.string().regex(/^[1-9]\d{3}-\d\d-\d\d$/),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  location: z.string().trim().min(1).max(200),
  description: z.string().trim().min(5).max(4000),
  requestId: z.string().uuid(),
});

const signatures = {
  'image/png': ['89504e470d0a1a0a', /\.png$/i],
  'image/jpeg': ['ffd8ff', /\.jpe?g$/i],
  'application/pdf': ['255044462d', /\.pdf$/i],
};

const handle = fn => async (req, res) => {
  try {
    res.set('Cache-Control', 'private, no-store');
    await fn(req, res);
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ message: 'Semak pelajar dan jenis kes.' });
    console.error('Report error', err.code || err.name);
    res.status(500).json({ message: 'Operasi laporan gagal. Cuba semula.' });
  }
};

router.post('/', authenticate, express.raw({ type: 'multipart/form-data', limit: '16mb', inflate: false }), handle(async (req, res) => {
  const invalid = message => res.status(400).json({ message });
  let form;
  try {
    form = await new Response(req.body, { headers: { 'content-type': req.get('content-type') } }).formData();
  } catch {
    return invalid('Format laporan tidak sah. Muat semula borang.');
  }
  const input = schema.safeParse(Object.fromEntries(form));
  if (!input.success) return invalid('Sila lengkapkan maklumat kejadian dengan betul.');
  const data = input.data;
  const people = parseGroup(form,data.studentId);
  if (!people) return invalid('Semak pelajar, peranan dan nama yang berulang.');
  if (people.length) data.participants = people;
  const local = data.date + 'T' + data.time;
  const occurred = new Date(local + ':00+08:00');
  if (!Number.isFinite(+occurred) || +occurred > Date.now() ||
      new Date(+occurred + 28800000).toISOString().slice(0,16) !== local) {
    return invalid('Tarikh atau masa kejadian tidak sah atau belum berlaku.');
  }
  const files = form.getAll('evidence');
  if (files.length > 3) return invalid('Maksimum tiga fail.');
  const attachments = [];
  const digest = createHash('sha256').update(JSON.stringify(data));
  for (const file of files) {
    const sig = Object.hasOwn(signatures, file.type) && signatures[file.type];
    if (!sig || file.size > 5 * 1024 * 1024 || !sig[1].test(file.name) ||
        file.name.length > 180 || /[\\/\x00-\x1f]/.test(file.name)) {
      return invalid('Gunakan JPG, PNG atau PDF sehingga 5 MB setiap fail.');
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!bytes.toString('hex', 0, sig[0].length / 2).startsWith(sig[0]) || bytes.length < 16)
      return invalid('Kandungan fail tidak sepadan dengan formatnya.');
    digest.update(JSON.stringify([file.name,file.size])).update(bytes);
    attachments.push([file.name,file.type,bytes]);
  }
  const hash = digest.digest('hex');
  const reporter = req.user.id;
  try {
    const id = await withTransaction(async tx => {
      if (people.length) {
        const valid = await tx.query('SELECT studentNumber FROM Student WHERE studentNumber IN (?)',[people.map(p=>p.studentId)]);
        const ids = new Set(valid.map(s=>s.studentNumber));
        if (!people.every(p=>ids.has(p.studentId))) return null;
      }
      const result = await tx.query(`INSERT INTO IncidentReport
        (reporterId,requestId,fingerprint,studentId,offenceTypeId,occurredAt,location,description,submittedAt)
        VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3))`,
        [reporter,data.requestId,hash,data.studentId,data.offenceTypeId,occurred,data.location,data.description]);
      if (people.length) await tx.query('INSERT INTO IncidentParticipant (reportId,studentId,involvement) VALUES ?',
        [people.map(p=>[result.insertId,p.studentId,p.involvement])]);
      for (const file of attachments) {
        await tx.query('INSERT INTO IncidentEvidence (reportId,fileName,mime,content) VALUES (?,?,?,?)',
          [result.insertId,...file]);
      }
      return result.insertId;
    });
    if (!id) return invalid('Pelajar tidak ditemui. Semak semula senarai.');
    res.status(201).json({ id });
  } catch (err) {
    if (err.code !== 'ER_DUP_ENTRY') throw err;
    const prior = await queryOne('SELECT id,fingerprint FROM IncidentReport WHERE reporterId=? AND requestId=?',
      [reporter,data.requestId]);
    if (prior?.fingerprint !== hash) return res.status(409).json({ message: 'Laporan telah dihantar. Semak senarai sebelum membuat laporan baharu.' });
    res.json({ id: prior.id });
  }
}));

const review = user => user.isAdmin || user.canReviewCases;
router.get('/reports', authenticate, handle(async (req,res) => {
  const rows = await query(`SELECT r.id,r.occurredAt,r.location,r.description,r.status,r.reporterId,c.outcome,c.revision,
      CASE WHEN r.reporterId=? AND r.status='Perlu Penjelasan' THEN
        (SELECT note FROM CaseEvent WHERE reportId=r.id AND actionCode='ask' ORDER BY revision DESC LIMIT 1)
      END AS question,s.name student,
      o.name offence,u.name reporter,e.id fileId,e.fileName
    FROM IncidentReport r JOIN Student s ON s.studentNumber=r.studentId
    JOIN OffenceType o ON o.id=r.offenceTypeId JOIN User u ON u.id=r.reporterId
    LEFT JOIN CaseReview c ON c.reportId=r.id
    LEFT JOIN IncidentEvidence e ON e.reportId=r.id
    WHERE r.reporterId=? OR ? ORDER BY r.id DESC,e.id`, [req.user.id,req.user.id,review(req.user)]);
  const reports = new Map();
  for (const {fileId,fileName,...row} of rows) {
    if (!reports.has(row.id)) reports.set(row.id,{...row,files:[]});
    if (fileId) reports.get(row.id).files.push({id:fileId,fileName});
  }
  res.json(await withPeople([...reports.values()]));
}));

router.get('/evidence/:id(\\d+)', authenticate, handle(async (req,res) => {
  const file = await queryOne(`SELECT e.* FROM IncidentEvidence e JOIN IncidentReport r ON r.id=e.reportId
    WHERE e.id=? AND (r.reporterId=? OR ?)`, [req.params.id,req.user.id,review(req.user)]);
  if (!file) return res.sendStatus(404);
  await query('INSERT INTO EvidenceDownload (evidenceId,userId,downloadedAt) VALUES (?,?,UTC_TIMESTAMP(3))',
    [file.id,req.user.id]);
  res.set('X-Content-Type-Options','nosniff').attachment(file.fileName).type(file.mime).send(file.content);
}));

export default router;
