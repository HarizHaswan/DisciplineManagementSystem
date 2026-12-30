import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import { query, queryOne, getDbConfig, closePool } from '../src/config/db.js';
import cases from '../src/routes/cases.js';
import followup from '../src/routes/followup.js';
import letters from '../src/routes/warningLetterRoutes.js';
import offences from '../src/routes/offenceRecordRoutes.js';
import { monitor } from '../src/services/sop.js';

assert.match(getDbConfig().database, /^kva_verify_\d+$/);
const start=new Date('2026-01-01T16:00:00Z');
const hour=3600000;
const pauses=[{kind:'pause',recordedAt:+start+hour},{kind:'resume',recordedAt:+start+4*hour}];
const timeline=monitor(start,pauses,null,+start+168*hour);
assert.equal(timeline.excluded,3*hour);
assert.equal(timeline.resolution,'Terbuka');
assert.equal(timeline.milestones[2].status,'Lewat');
assert.equal(monitor(start,[],null,+start+24*hour-1).milestones[0].status,'Hari ini');
assert.equal(monitor(start,[],null,+start+24*hour).milestones[0].status,'Lewat');
assert.equal(monitor(start,[],+start+169*hour).resolution,'Selesai lewat');
assert.equal(monitor(start,pauses.slice(0,1),null,+start+169*hour).resolution,'Proses luar');

process.env.JWT_SECRET=randomUUID();
const app=express();
app.use(express.json());
app.use('/cases',cases);
app.use('/followup',followup);
app.use('/warning-letters',letters);
app.use('/offences',offences);
const server=app.listen(0,'127.0.0.1');
await new Promise(resolve=>server.once('listening',resolve));
const url='http://127.0.0.1:'+server.address().port;
async function user(position) {
  const {insertId:id}=await query("INSERT INTO User(name,username,password,role,updatedAt) VALUES ('Test',?,'!','TEACHER',NOW())",[randomUUID()]);
  if(position) await query('INSERT INTO UserAppointment VALUES (?,?)',[id,position]);
  return {id,token:jwt.sign({id},process.env.JWT_SECRET)};
}
async function call(u,path,status=200,body){
  const res=await fetch(url+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal(res.status,status,path+' '+body?.kind+' got '+res.status);
  if (status===200) return path.split('?')[0].endsWith('/pdf')?Buffer.from(await res.arrayBuffer()):res.json();
}
try{
  const officer=await user('KU_DISIPLIN'),director=await user('PENGARAH'),teacher=await user();
  const counsellor=await user('KAUNSELOR'),other=await user('KAUNSELOR');
  const {insertId:id}=await query(`INSERT INTO IncidentReport
    (reporterId,requestId,fingerprint,studentId,offenceTypeId,occurredAt,location,description,submittedAt)
    SELECT ?,?,'test',studentNumber,(SELECT id FROM OffenceType LIMIT 1),UTC_TIMESTAMP()-INTERVAL 9 DAY,'Test','Test report',UTC_TIMESTAMP()
    FROM Student LIMIT 1`,[teacher.id,randomUUID()]);
  const row=async()=> (await call(officer,'/followup')).cases.find(r=>r.id===id);
  let version=0;
  async function write(u,kind,details,status=204){
    await call(u,'/followup/cases/'+id,status,{kind,version,details});
    if(status===204) version=(await row()).version;
  }
  const now=new Date(Date.now()+28800000).toISOString();
  const date=now.slice(0,10);
  await call(teacher,'/followup',403);
  await call(counsellor,'/followup',403);
  await call(officer,'/cases/'+id,204,{action:'assign',ownerId:officer.id,revision:0});
  const proposal={type:'Bertulis',level:'Pertama',reason:'Test'};
  await write(officer,'propose',proposal,409);
  const recipient={target:'Saksi',person:'Example'};
  for(const category of ['Pencegahan','Perkembangan','Pemulihan','Krisis']){
    await write(officer,'intervention',{...recipient,category,due:date,plan:'Test'});
    await write(officer,'result',{interventionId:version,evaluation:'Test',effectiveness:'Berkesan'});
  }
  {
    const due=new Date(Date.parse(date)+86400000).toISOString().slice(0,10);
    await write(officer,'intervention',{...recipient,category:'Pemulihan',due,plan:'Test'});
    const result={interventionId:version,evaluation:'Test',effectiveness:'Sebahagian berkesan'};
    await write(officer,'result',result,400);
    await write(officer,'result',{...result,earlyReason:'   '},400);
    result.earlyReason='Change of programme';
    await write(officer,'result',{...result,effectiveness:'Unknown'},400);
    await write(officer,'result',result);
    assert.deepEqual((await row()).events.at(-1).details,result);
    await write(officer,'result',result,409);
  }
  await write(officer,'referral',{...recipient,counsellorId:teacher.id,reason:'Test'},400);
  await write(officer,'referral',{...recipient,counsellorId:counsellor.id,reason:'Test'});
  const path='/followup/referrals/'+version;
  const session={date,time:now.slice(11,16),version:0,status:'Selesai',note:randomUUID()};
  await call(other,path,404,session);
  await call(officer,path,403,session);
  await call(counsellor,path,400,{...session,nextDate:date});
  await call(counsellor,path,400,{...session,date:'2999-01-01'});
  const nextDate=new Date(Date.parse(date)+86400000).toISOString().slice(0,10);
  await call(counsellor,path,204,{...session,status:'Susulan',nextDate});
  const first=(await call(counsellor,'/followup/referrals'))[0].notes[0];
  assert.equal(first.nextDate,nextDate);
  assert.equal(first.sessionAt,now.slice(0,16));
  await call(counsellor,path,409,session);
  session.version=first.id;
  await call(counsellor,path,204,session);
  await call(counsellor,path,409,session);
  assert.equal((await call(counsellor,'/followup/referrals'))[0].notes[0].privateNote,session.note);
  assert.equal((await call(other,'/followup/referrals')).length,0);
  assert.ok(!JSON.stringify(await row()).includes(session.note));
  assert.equal((await row()).events.at(-1).referralStatus,'Selesai');
  await write(officer,'pause',{agency:'Test',reason:'Test'});
  await write(officer,'resume',{note:'Test'});
  const sop='/followup/sop/'+id+'/';
  const form={title:'Test',source:'Aduan',files:[],chronology:'Test',actions:'Test',status:'Test'};
  const info=()=>call(officer,sop+'1/info');
  const change=async(u,d,op,input={},expected=204)=>call(u,sop+d+'/'+op,expected,{version:(await info()).version,...input});
  await write(director,'report',{},400);
  await call(teacher,sop+'1/info',403);
  await change(officer,1,'draft',{form:{...form,files:[2147483647]}},409);
  for(const key of ['SOP_SCHOOL_CODE','SOP_JPN','SOP_PPD','SOP_DESTINATION']) delete process.env[key];
  const checkStage=async(day,stage)=>{
    const milestone=(await row()).sop.milestones.find(m=>m.day===day);
    assert.equal(milestone.stage,stage);
    assert.ok(!('payload' in milestone));
  };
  await checkStage(1,'empty');
  await change(officer,1,'draft',{form});
  await checkStage(1,'draft');
  await change(director,1,'verified',{reviewed:true},409);
  await change(director,1,'returned',{note:'Test'});
  await checkStage(1,'returned');
  Object.assign(process.env,{SOP_SCHOOL_CODE:'TEST',SOP_JPN:'TEST',SOP_PPD:'TEST',SOP_DESTINATION:'PPD'});
  for(const day of [1,3,7]){
    const path=sop+day+'/pdf';
    await change(officer,day,'draft',{form});
    await call(teacher,path,403);
    await call(officer,path);
    await change(officer,day,'verified',{reviewed:true},403);
    await change(director,day,'sent',{},409);
    await change(director,day,'verified',{reviewed:true});
    await checkStage(day,'verified');
    const pdf=await call(director,path);
    assert.equal(pdf.subarray(0,4).toString(),'%PDF');
    const submission={sentAt:new Date(Date.now()+28800000).toISOString().slice(0,16),reference:'Test',confirmed:true};
    await change(director,day,'sent',submission);
    await change(director,day,'sent',submission,409);
    await checkStage(day,'sent');
    const receipt=await call(officer,path+'?receipt=1');
    assert.equal(receipt.subarray(0,4).toString(),'%PDF');
    assert.notDeepEqual(receipt,pdf);
    assert.deepEqual(await call(officer,path),pdf);
  }
  version=(await row()).version;
  assert.ok((await row()).sop.milestones.every(m=>m.status==='Dihantar lewat'));
  await call(officer,'/cases/'+id,204,{action:'confirm',revision:1,note:'Test'});
  await write(officer,'propose',proposal);
  const decision={level:'Kedua',decision:'Test',reviewed:true};
  await write(officer,'approve',decision,403);
  await write(director,'approve',{...decision,reviewed:false},400);
  await write(director,'approve',decision);
  const archiveRequest={level:'Kedua',reviewed:true};
  await write(officer,'archive',{...archiveRequest,level:'Pertama'},409);
  await write(officer,'archive',archiveRequest);
  const file='/followup/warnings/'+version+'/pdf';
  await call(teacher,file,403);
  const copy=await call(officer,file);
  assert.equal(copy.subarray(0,4).toString(),'%PDF');
  assert.deepEqual(await call(director,file),copy);
  await write(officer,'archive',archiveRequest,409);
  await write(officer,'register',{reference:'Example',outsideExam:true,date});
  const delivery={channel:'Pos',date,proof:'Test',recipient:'Test guardian'};
  await write(officer,'delivery',{...delivery,recipient:' '},400);
  async function upload(bytes){
    const form=new FormData();
    form.append('payload',JSON.stringify({kind:'delivery',version,details:delivery}));
    form.append('file',new Blob([bytes],{type:'application/pdf'}),'test.pdf');
    return fetch(url+'/followup/cases/'+id,{method:'POST',headers:{Authorization:'Bearer '+officer.token},body:form});
  }
  assert.equal((await upload('bad')).status,400);
  assert.equal((await upload(copy)).status,204);
  version=(await row()).version;
  const proof='/followup/delivery/'+version+'/proof';
  await call(teacher,proof,403);
  await call(counsellor,proof,403);
  const downloaded=await fetch(url+proof,{headers:{Authorization:'Bearer '+director.token}});
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),copy);
  await write(officer,'delivery',delivery,409);
  assert.deepEqual(await call(officer,file),copy);
  await write(officer,'propose',proposal,409);
  await call(officer,'/followup/cases/'+id,409,{version:0,kind:'contact',details:{note:'stale'}});
  await call(director,'/warning-letters/generate',404,{});
  await call(director,'/offences/warning-letter/ABC/1',404);
  const archive=await call(director,'/warning-letters');
  assert.equal(archive.length,(await queryOne('SELECT COUNT(*) n FROM WarningLetter')).n);
  for(const letter of archive){
    const url='/warning-letters/'+letter.id+'/pdf';
    assert.equal((await call(director,url)).subarray(0,4).toString(),'%PDF');
    if(letter.status==='PENDING') await call(teacher,url,403);
  }
  console.log('Phase 5 integration checks passed, including '+archive.length+' archived PDFs');
} finally{
  server.close();
  await closePool();
}
