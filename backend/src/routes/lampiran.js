import { isDeepStrictEqual as same } from 'node:util';
import {z} from 'zod';
import {withTransaction} from '../config/db.js';
import {accountSql,profile,positions} from '../services/access.js';
import {office,sourceOptions,lampiranPDF} from '../services/lampiran.js';
import {monitor} from '../services/sop.js';

const number=z.coerce.number().int().positive();
const daySchema=z.union([z.literal(1),z.literal(3),z.literal(7)]);
const text=z.string().trim().min(1).max(2000);
const draft=z.object({title:text.max(300),source:z.enum(sourceOptions),chronology:text,actions:text,status:text,
  pictures:z.boolean().optional(),files:z.array(number).max(3).refine(a=>new Set(a).size===a.length)}).strict();
const reject=(message,status=409)=>{throw Object.assign(new Error(message),{httpStatus:status});};
const local=d=>new Date(+d+28800000).toISOString().slice(0,10);
const fields='id,dayNo,stage,createdAt,payload';
const stages=[1,3,7];

async function participants(tx,row){
  const people=await tx.query(`SELECT s.name,s.icNumber ic,s.semester,s.programType,k.code,
    p.involvement,p.outcome FROM IncidentReport r LEFT JOIN IncidentParticipant p ON p.reportId=r.id
    JOIN Student s ON s.studentNumber=COALESCE(p.studentId,r.studentId)
    JOIN Kursus k ON k.id=s.kursusId WHERE r.id=? ORDER BY s.studentNumber`,[row.id]);
  return people.map(p=>{
    const outcome=p.involvement?p.outcome:row.outcome;
    const role=({victim:'Mangsa',witness:'Saksi'})[p.involvement] ||
      (outcome==='Disahkan'?'Pelaku':outcome==='Tidak Disahkan'?'Tidak disahkan':'Pelajar disyaki');
    return {name:p.name,role,ic:['Mangsa','Pelaku'].includes(role)?p.ic:null,
      year:p.programType+' '+p.code+' (Semester '+(p.programType==='DVM'?p.semester-4:p.semester)+')'};
  });
}

async function pdf(tx,data,actor){
  const files=data.files.length?await tx.query('SELECT * FROM IncidentEvidence WHERE reportId=? AND id IN (?) ORDER BY id',[data.id,data.files]):[];
  if(files.length!==data.files.length) reject('Semak lampiran bukti.');
  for(const f of files) await tx.query('INSERT INTO EvidenceDownload (evidenceId,userId,downloadedAt) VALUES (?,?,UTC_TIMESTAMP(3))',[f.id,actor.id]);
  try{return await lampiranPDF(data,files);}
  catch(e){if(/cannot encode/i.test(e.message)) reject('Aksara tidak disokong dalam PDF. Semak teks.',422);throw e;}
}

export function mountLampiran(router,guard){
  const endpoint=guard('canFollowUp',async(req,res)=>{
    const id=number.parse(req.params.id);
    const day=daySchema.parse(Number(req.params.day));
    const action=req.params.action;
    const result=await withTransaction(async tx=>{
      const row=await tx.one(`SELECT r.id,r.location,r.occurredAt,r.description,t.name offence,c.ownerId,c.outcome
        FROM IncidentReport r JOIN OffenceType t ON t.id=r.offenceTypeId
        LEFT JOIN CaseReview c ON c.reportId=r.id WHERE r.id=? FOR UPDATE`,[id]);
      if(!row) reject('Kes tidak ditemui.',404);
      const actor=profile(await tx.one(accountSql+' WHERE u.id=? FOR UPDATE',[req.user.id]));
      const ku=actor.appointments.includes('KU_DISIPLIN');
      const officer=actor.canReviewCases && actor.id===row.ownerId;
      if(!actor.active || actor.sessionVersion!==req.user.sessionVersion || !(ku||officer||actor.canDirect)) reject('Akses terhad.',403);
      const school=office();
      const history=await tx.query('SELECT '+fields+' FROM SopDocument WHERE reportId=? ORDER BY id DESC',[id]);
      const last=history.find(h=>h.dayNo===day);
      const draftedAt=n=>history.find(h=>h.dayNo===n && h.stage==='draft')?.createdAt;
      const reports=await tx.query("SELECT id,details,recordedAt FROM FollowUpEvent WHERE reportId=? AND kind='report' ORDER BY id",[id]);
      const sent=reports.find(e=>e.details.day===day);
      const available=await tx.query('SELECT id,fileName,mime FROM IncidentEvidence WHERE reportId=? ORDER BY id',[id]);
      const previous=reports.filter(e=>e.details.day<day).map(e=>({...e.details,date:e.details.date||e.details.sentAt.slice(0,10)}));
      const current=await participants(tx,row);
      const basis={id,location:row.location,occurredAt:row.occurredAt,day,test:/ujian sistem/i.test(row.description),school,people:current};
      const version=history[0]?.id||0;
      if(action==='info'){
        return {version,school,sources:sourceOptions,available,
          history:history.map(h=>({id:h.id,day:h.dayNo,stage:h.stage,at:h.createdAt,name:h.payload.actor,note:h.payload.note})),
          documents:stages.map(n=>{
            const h=history.find(x=>x.dayNo===n);
            const entry=reports.find(e=>e.details.day===n);
            return {day:n,draftedAt:draftedAt(n),stage:entry?'sent':h?.stage||'empty',legacy:!!entry && !h,
              prepared:h?.payload.prepared,verified:h?.payload.verified,note:h?.payload.note,
              form:h?.payload.form,submission:entry?.details};
          })};
      }
      if(action==='pdf'){
        const stored=history.find(h=>h.dayNo===day && h.stage==='verified');
        if(stored && ['sent','verified'].includes(last.stage)){
          if(sent && req.query.receipt==='1'){
            const snapshot=stored.payload.snapshot;
            snapshot.entries.at(-1).sentAt=sent.details.sentAt;
            snapshot.entries.at(-1).reference=sent.details.reference;
            snapshot.entries.at(-1).destination=sent.details.destination;
            return pdf(tx,{...snapshot,receipt:true,verified:stored.payload.verified,
              draftedAt:draftedAt(day)},actor);
          }
          const {document}=await tx.one('SELECT document FROM SopDocument WHERE id=?',[stored.id]);
          for(const file of stored.payload.form.files) await tx.query('INSERT INTO EvidenceDownload (evidenceId,userId,downloadedAt) VALUES (?,?,UTC_TIMESTAMP(3))',[file,actor.id]);
          return document;
        }
        if(sent){
          // No historical identity snapshot exists. Do not infer past decisions from current outcomes.
          return pdf(tx,{...basis,school:{},legacy:true,people:[],title:row.offence,files:[],
            entries:[...previous,{...sent.details,date:sent.details.sentAt.slice(0,10)}]},actor);
        }
        if(!last) reject('Simpan draf dahulu.');
        return pdf(tx,{...last.payload.snapshot,draftedAt:draftedAt(day)},actor);
      }
      if(sent || version!==req.body?.version) reject('Rekod telah berubah. Muat semula.');
      const now=new Date();
      const open=+monitor(row.occurredAt,[],null).milestones.find(m=>m.day===day).due+1-86400000;
      let payload,document=null;
      if(action==='draft'){
        if(!ku) reject('KU Disiplin sahaja.',403);
        if(last?.stage==='verified') reject('PGB perlu memulangkan dokumen dahulu.');
        const form=draft.parse(req.body.form);
        if(form.files.some(f=>!available.some(a=>a.id===f))) reject('Bukti bukan untuk kes ini.');
        if(form.pictures && !available.some(f=>form.files.includes(f.id) && f.mime.startsWith('image/')))
          reject('Pilih sekurang-kurangnya satu fail gambar atau nyahpilih halaman bergambar.',400);
        const prepared={id:actor.id,name:actor.name,position:positions.KU_DISIPLIN};
        const snapshot={...basis,draftedAt:now,...form,prepared,entries:[...previous,{...form,day,date:local(now)}]};
        payload={form,prepared,snapshot,previousIds:reports.filter(e=>e.details.day<day).map(e=>e.id)};
      } else {
        if(!actor.canDirect) reject('Pengarah sahaja.',403);
        if(!last) reject('Draf belum disediakan.');
        payload=last.payload;
        if(action==='returned'){
          if(!['draft','verified'].includes(last.stage)) reject('Semak status draf.');
          payload.note=text.parse(req.body.note);
          delete payload.verified;
        }else if(action==='verified'){
          if(last.stage!=='draft'||payload.prepared.id===actor.id) reject('Perlu draf daripada pegawai lain.');
          if(!school.ready) reject('Kod sekolah, JPN dan pihak penerima belum disahkan.');
          if(+now<open) reject('Hari pelaporan belum bermula.');
          if(req.body.reviewed!==true) reject('Sahkan semakan draf.');
          const snapshot=payload.snapshot;
          if(!same(snapshot.school,school) || current.length!==snapshot.people.length ||
             current.some((p,i)=>!same(p,snapshot.people[i])) ||
             payload.previousIds.join()!==reports.filter(e=>e.details.day<day).map(e=>e.id).join())
            reject('Maklumat berubah. Minta pegawai menyimpan semula draf.');
          snapshot.draftedAt=draftedAt(day);
          snapshot.entries.at(-1).date=local(now);
          payload.verified={name:actor.name,at:now};
          document=await pdf(tx,{...snapshot,verified:payload.verified},actor);
        }else if(action==='sent'){
          if(last.stage!=='verified') reject('Pengesahan PGB diperlukan.');
          if(payload.previousIds.join()!==reports.filter(e=>e.details.day<day).map(e=>e.id).join())
            reject('Laporan terdahulu telah dikemas kini. Semak semula melalui PGB.');
          if(!same(payload.snapshot.school,school)) reject('Maklumat penerima berubah. Semak semula melalui PGB.');
          const {sentAt,reference}=z.object({sentAt:z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/),reference:text.max(191),confirmed:z.literal(true)}).parse(req.body);
          const time=Date.parse(sentAt+'+08:00');
          if(!Number.isFinite(time)||new Date(time+28800000).toISOString().slice(0,16)!==sentAt||
             time>+now || time<open || time+59999<+last.createdAt) reject('Semak masa penghantaran selepas pengesahan.');
          const {chronology,actions,status}=payload.form;
          const details={day,chronology,actions,status,reference,sentAt,destination:payload.snapshot.school.destination,
            date:payload.snapshot.entries.at(-1).date};
          await tx.query("INSERT INTO FollowUpEvent(reportId,actorId,kind,details,recordedAt) VALUES (?,?,'report',?,UTC_TIMESTAMP(3))",[id,actor.id,JSON.stringify(details)]);
        }else reject('Tindakan tidak sah.',400);
      }
      payload.actor=actor.name;
      await tx.query('INSERT INTO SopDocument(reportId,dayNo,stage,actorId,createdAt,payload,document) VALUES (?,?,?,?,UTC_TIMESTAMP(3),?,?)',
        [id,day,action,actor.id,JSON.stringify(payload),document]);
    });
    if(Buffer.isBuffer(result)) return res.attachment('Lampiran-D-'+id+'-H'+day+'.pdf').type('application/pdf').send(result);
    if(result) return res.json(result);
    res.sendStatus(204);
  });
  router.get('/sop/:id/:day/:action(info|pdf)',endpoint);
  router.post('/sop/:id/:day/:action(draft|verified|returned|sent)',endpoint);
}
