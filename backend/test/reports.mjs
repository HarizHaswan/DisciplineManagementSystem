import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import { query, queryOne, getDbConfig, closePool } from '../src/config/db.js';
import routes from '../src/routes/offenceRecordRoutes.js';

assert.match(getDbConfig().database, /^kva_verify_\d+$/);
process.env.JWT_SECRET = randomUUID();
const app = express();
app.use(express.json());
app.use('/offences',routes);
const server = app.listen(0,'127.0.0.1');
await new Promise(resolve => server.once('listening',resolve));
const url = 'http://127.0.0.1:'+server.address().port+'/offences';
async function makeUser(role) {
  const result = await query("INSERT INTO User (name,username,password,role,updatedAt) VALUES ('Test',?,'!',?,NOW())",[randomUUID(),role]);
  return {Authorization:'Bearer '+jwt.sign({id:result.insertId},process.env.JWT_SECRET)};
}
try {
  const teacher = await makeUser('TEACHER');
  const other = await makeUser('TEACHER');
  const admin = await makeUser('ADMIN');
  const original = await queryOne('SELECT COUNT(*) n FROM DisciplinaryRecord');
  const {studentNumber} = await queryOne('SELECT studentNumber FROM Student LIMIT 1');
  const {id} = await queryOne('SELECT id FROM OffenceType LIMIT 1');
  const fields = { studentId:studentNumber, offenceTypeId:id, date:'2025-01-01', time:'00:15',
    location:'Blok B',description:'Contoh laporan',requestId:randomUUID() };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  async function send(status, changes={}, files=[png]) {
    const body = new FormData();
    for (const [k,v] of Object.entries({...fields,...changes})) body.append(k,v);
    files.forEach(bytes=>body.append('evidence',new Blob([bytes],{type:'image/png'}),'contoh.png'));
    const response = await fetch(url,{method:'POST',headers:teacher,body});
    assert.equal(response.status,status);
    return response.json();
  }
  await send(400,{location:' '});
  await send(400,{date:'2025-02-29'});
  await send(400,{date:'2099-01-01'});
  await send(400,{},[Buffer.alloc(32)]);
  await send(400,{},[png,png,png,png]);
  await send(400,{},[Buffer.alloc(5242881)]);
  const saved = await send(201);
  assert.deepEqual(await send(200),saved);
  await send(409,{location:'Blok C'});
  const get = async (path,headers) => fetch(url+path,{headers});
  const list = async headers => (await get('/reports',headers)).json();
  assert.equal((await list(other)).length,0);
  const [row] = await list(teacher);
  assert.equal(row.occurredAt,'2024-12-31T16:15:00.000Z');
  assert.equal(row.location,'Blok B');
  assert.equal(row.id,saved.id);
  assert.ok((await list(admin)).some(r=>r.id===saved.id));
  const path = '/evidence/'+row.files[0].id;
  assert.equal((await get(path,other)).status,404);
  assert.equal((await get(path,{})).status,401);
  assert.ok(Buffer.from(await (await get(path,teacher)).arrayBuffer()).equals(png));
  assert.equal((await queryOne('SELECT COUNT(*) n FROM EvidenceDownload WHERE evidenceId=?',[row.files[0].id])).n,1);
  await send(201,{requestId:randomUUID()},[]);
  assert.deepEqual(await queryOne('SELECT COUNT(*) n FROM DisciplinaryRecord'),original);
  console.log('Reporting checks passed');
} finally {
  server.close();
  await closePool();
}
