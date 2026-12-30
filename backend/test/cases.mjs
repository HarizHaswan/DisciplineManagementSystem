import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import { query, queryOne, getDbConfig, closePool } from '../src/config/db.js';
import cases from '../src/routes/cases.js';
import offences from '../src/routes/offenceRecordRoutes.js';

assert.match(getDbConfig().database, /^kva_verify_\d+$/);
process.env.JWT_SECRET = randomUUID();
const app = express();
app.use(express.json());
app.use('/cases',cases);
app.use('/offences',offences);
const server = app.listen(0,'127.0.0.1');
await new Promise(resolve => server.once('listening',resolve));
const url = 'http://127.0.0.1:'+server.address().port;
async function user(position,role='TEACHER'){
  const {insertId:id} = await query("INSERT INTO User(name,username,password,role,updatedAt) VALUES ('Test',?,'!',?,NOW())",[randomUUID(),role]);
  if(position) await query('INSERT INTO UserAppointment VALUES (?,?)',[id,position]);
  return {id, token:jwt.sign({id},process.env.JWT_SECRET)};
}
function call(u,path,body,method=body?'POST':'GET'){
  return fetch(url+path,{method,headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json'},body:JSON.stringify(body)});
}
try {
  const reporter=await user(), admin=await user(null,'ADMIN');
  const ku=await user('KU_DISIPLIN'), hep=await user('KJ_HEP'), tpsa=await user('TPSA');
  const count=async()=> (await queryOne('SELECT COUNT(*) n FROM DisciplinaryRecord')).n;
  const before=await count();
  const create=async()=> (await query(`INSERT INTO IncidentReport
    (reporterId,requestId,fingerprint,studentId,offenceTypeId,occurredAt,location,description,submittedAt)
    SELECT ?,?,'test',studentNumber,(SELECT id FROM OffenceType LIMIT 1),UTC_TIMESTAMP(),'Test','Test report',UTC_TIMESTAMP()
    FROM Student LIMIT 1`,[reporter.id,randomUUID()])).insertId;
  const id=await create(), path='/cases/'+id;
  for(const u of [reporter,admin]) assert.equal((await call(u,'/cases')).status,403);
  for(const u of [ku,hep,tpsa]) {
    const data=await (await call(u,'/cases')).json();
    assert.ok(data.cases.some(r=>r.id===id));
    assert.ok(data.officers.some(o=>o.id===u.id));
  }
  const act=(u,action,revision,ownerId,p=path)=>call(u,p,{action,revision,note:'note-'+action,ownerId}).then(r=>r.status);
  assert.equal(await act(ku,'assign',0,reporter.id),400);
  const claims=await Promise.all([ku,hep].map(u=>act(u,'assign',0,u.id)));
  assert.deepEqual([...claims].sort(),[204,409]);
  const assigned=claims[0]===204?ku:hep;
  assert.equal(await act(tpsa,'confirm',1),403);
  assert.equal(await act(assigned,'close',1),409);
  assert.equal(await act(assigned,'note',1),204);
  assert.equal(await act(assigned,'ask',2),204);
  const visible=await (await call(reporter,'/offences/reports')).json();
  assert.equal(visible[0].question,'note-ask');
  assert.ok(!JSON.stringify(visible).includes('note-note'));
  assert.equal((await call(reporter,path)).status,403);
  assert.equal(await act(tpsa,'reply',3),403);
  assert.equal(await act(reporter,'reply',3),204);
  assert.equal(await act(assigned,'assign',4,tpsa.id),204);
  assert.equal(await act(assigned,'confirm',5),403);
  const results=await Promise.all([act(tpsa,'confirm',5),act(tpsa,'confirm',5)]);
  assert.deepEqual(results.sort(),[204,409]);
  assert.equal(await act(tpsa,'confirm',6),409);
  assert.equal(await act(tpsa,'action',6),204);
  assert.equal(await act(tpsa,'close',7),204);
  assert.equal(await act(tpsa,'note',8),409);
  assert.equal((await (await call(hep,path)).json()).events.length,8);
  const {recordId}=await queryOne('SELECT recordId FROM CaseReview WHERE reportId=?',[id]);
  const records = await (await call(admin,'/offences')).json();
  assert.equal(records.find(r=>r.id===recordId).reportId,id);
  assert.equal((await call(admin,'/offences/'+recordId,undefined,'DELETE')).status,409);
  const second='/cases/'+await create();
  assert.equal(await act(ku,'assign',0,hep.id,second),204);
  assert.equal(await act(hep,'reject',1,undefined,second),204);
  assert.equal(await act(hep,'close',2,undefined,second),204);
  assert.equal(await count(),before+1);
  assert.equal(await act(tpsa,'correct',3,undefined,second),403);
  assert.equal(await act(hep,'correct',3,undefined,second),204);
  assert.equal(await act(ku,'reopen',4,undefined,second),204);
  assert.equal(await act(hep,'confirm',5,undefined,second),409);
  assert.equal(await act(hep,'close',5,undefined,second),204);
  assert.equal(await count(),before+1);
  console.log('Case integration checks passed');
} finally {
  server.close();
  await closePool();
}
