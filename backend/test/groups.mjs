import studentsRouter from '../src/routes/studentRoutes.js';
import followup from '../src/routes/followup.js';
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
app.use('/followup',followup);
app.use('/students',studentsRouter);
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
  const students=await query('SELECT studentNumber FROM Student LIMIT 5');
  const roles=['suspect','suspect','suspect','victim','witness'];
  const people=students.map(({studentNumber:studentId},i)=>({studentId,involvement:roles[i]}));
  const [studentNumber,second,third,victim,witness]=people.map(p=>p.studentId);
  const target=await queryOne('SELECT studentNumber,name,icNumber FROM Student WHERE studentNumber=?',[studentNumber]);
  for (const term of Object.values(target)) {
    const matches=await (await call(reporter,'/students?lookup=incident&search='+encodeURIComponent(term))).json();
    assert.ok(matches.some(p=>p.studentNumber===studentNumber));
    assert.ok(!('icNumber' in matches[0]));
  }
  assert.ok(Array.isArray((await (await call(reporter,'/students/'+encodeURIComponent(studentNumber))).json()).records));
  const teacher={Authorization:'Bearer '+reporter.token};
  const {id} = await queryOne('SELECT id FROM OffenceType LIMIT 1');
  const fields = { studentId:studentNumber, offenceTypeId:id, date:'2025-01-01', time:'00:15',
    location:'Blok B',description:'Contoh laporan',requestId:randomUUID() };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  async function send(status, changes={}, files=[png]) {
    const body = new FormData();
    for (const [k,v] of Object.entries({...fields,...changes})) body.append(k,v);
    files.forEach(bytes=>body.append('evidence',new Blob([bytes],{type:'image/png'}),'contoh.png'));
    const response = await fetch(url+'/offences',{method:'POST',headers:teacher,body});
    assert.equal(response.status,status);
    return response.json();
  }
  await send(400,{participants:JSON.stringify([...people,people[0]])});
  await send(400,{participants:JSON.stringify(people.slice(3))});
  await send(400,{participants:JSON.stringify([...people,{studentId:'unknown-id',involvement:'victim'}])});
  const group={participants:JSON.stringify(people)};
  const saved=await send(201,group);
  assert.deepEqual(await send(200,group),saved);
  const path='/cases/'+saved.id;
  const report=(await (await call(reporter,'/offences/reports')).json()).find(r=>r.id===saved.id);
  assert.equal(report.participants.length,5);
  const act=async(action,revision,studentId)=> (await call(ku,path,{action,revision,studentId,ownerId:ku.id,note:'test'})).status;
  assert.equal(await act('assign',0),204);
  for(const target of [victim,witness,undefined]) assert.equal(await act('confirm',1,target),400);
  assert.equal(await act('confirm',1,second),204);
  assert.equal(await act('confirm',2,second),409);
  assert.equal(await act('close',2),409);
  assert.equal(await act('action',2,second),204);
  assert.equal(await act('reject',3,studentNumber),204);
  assert.equal(await act('confirm',4,third),204);
  assert.equal(await act('action',5,studentNumber),409);
  const detail=await (await call(ku,path)).json();
  assert.equal(detail.files.length,1);
  assert.equal(detail.events[0].studentId,third);
  assert.equal(await count(),before+2);
  const get=async()=> (await (await call(ku,'/followup')).json()).cases.find(r=>r.id===saved.id);
  const post=async(studentId,kind='propose',details={type:'Bertulis',level:'Pertama',reason:'test'})=>
    (await call(ku,'/followup'+path,{studentId,kind,details,version:(await get()).version})).status;
  for(const target of [victim,witness,studentNumber]) assert.equal(await post(target),409);
  assert.equal(await post(second),204);
  assert.equal(await post(second),409);
  assert.equal(await post(victim,'intervention',{target:'Pelaku',person:'test',category:'Krisis',due:'2027-01-01',plan:'test'}),204);
  assert.equal(await post(witness,'pause',{agency:'test',reason:'test'}),204);
  const row=await get();
  assert.ok(row.sop.paused);
  const participant=id=>row.participants.find(p=>p.studentId===id);
  assert.equal(participant(second).warning,'propose');
  assert.equal(participant(third).warning,null);
  assert.equal(participant(victim).events[0].details.target,'Mangsa');
  assert.equal(participant(witness).events.length,1);
  assert.ok(participant(second).actions.some(a=>a.reportId===saved.id));
  assert.equal((await call(admin,'/offences/'+participant(second).recordId,undefined,'DELETE')).status,409);
  assert.equal(await post(third),204);
  assert.equal(await post(second,'resume',{note:'test'}),204);
  const director=await user('PENGARAH');
  const archive={level:'Pertama',reviewed:true};
  const refs=[];
  for(const studentId of [second,third]){
    const decision={...archive,decision:'Test'};
    assert.equal((await call(director,'/followup'+path,{studentId,kind:'approve',details:decision,version:(await get()).version})).status,204);
    assert.equal(await post(studentId,'archive',archive),204);
    assert.equal(await post(studentId,'archive',archive),409);
    const latest=await get();
    const p=latest.participants.find(p=>p.studentId===studentId);
    const copies=p.events.filter(e=>e.kind==='archive');
    assert.equal(copies.length,1);
    refs.push(copies[0].details.reference);
    assert.equal(p.warning,'approve');
  }
  assert.notEqual(refs[0],refs[1]);
  assert.equal(await post(victim,'archive',archive),409);
  assert.equal(await act('close',5),204);
  console.log('Group checks passed');
} finally {
  server.close();
  await closePool();
}
