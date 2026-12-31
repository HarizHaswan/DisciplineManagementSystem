import {readFileSync} from 'node:fs';
import {z} from 'zod';
import {withTransaction} from '../config/db.js';
import {monitor} from '../services/sop.js';
import {exportReport} from '../services/analyticsExport.js';

const catalogue=JSON.parse(readFileSync(new URL('../../sql/offences2027.json',import.meta.url)));
const groups=Object.fromEntries(catalogue.map(o=>[o.group,o.group+' · '+o.title]));
groups.D='D · Salah laku di asrama';
const groupOf=code=>code.match(/^KPM-([A-Q]|IVAP)-/)?.[1] || 'other';
const dateOf=d=>new Date(+d+28800000).toISOString().slice(0,10);
const schema=z.object({
  year:z.string().regex(/^\d{4}$/).optional(),month:z.string().regex(/^(0[1-9]|1[012])$/).optional(),
  from:z.string().date().optional(),to:z.string().date().optional(),
  programme:z.string().max(191).optional(),group:z.string().max(10).optional(),
  code:z.string().max(191).optional(),status:z.enum(['open','closed']).optional(),
  format:z.enum(['pdf','xlsx']).optional()
}).strict().refine(f=>!f.from || !f.to || f.from<=f.to);

async function load(tx){
  const totals=await tx.one("SELECT (SELECT COUNT(*) FROM Student) students,(SELECT COUNT(*) FROM User WHERE role='TEACHER') teachers");
  const students=await tx.query('SELECT s.studentNumber id,s.name,k.name programme FROM Student s JOIN Kursus k ON s.kursusId=k.id');
  const offences=await tx.query('SELECT id,name,code,category FROM OffenceType ORDER BY code');
  const cases=await tx.query('SELECT id,studentId,offenceTypeId,occurredAt,status FROM IncidentReport');
  const participants=await tx.query('SELECT reportId,studentId,involvement,outcome FROM IncidentParticipant');
  const records=await tx.query(`SELECT d.id,d.studentId,d.date,d.offenceTypeId,COALESCE(p.reportId,c.reportId) reportId
    FROM DisciplinaryRecord d LEFT JOIN IncidentParticipant p ON p.recordId=d.id
    LEFT JOIN CaseReview c ON c.recordId=d.id`);
  const ratings=await tx.query(`SELECT e.reportId,COALESCE(x.studentId,r.studentId) studentId,e.actionCode
    FROM CaseEvent e JOIN IncidentReport r ON r.id=e.reportId
    LEFT JOIN CaseEventSubject x ON x.reportId=e.reportId AND x.revision=e.revision
    WHERE e.actionCode LIKE 'rate:%' ORDER BY e.revision`);
const events=await tx.query(`SELECT e.reportId,e.id,e.kind,f.status,
    JSON_UNQUOTE(JSON_EXTRACT(e.details,'$.studentId')) studentId,
    JSON_UNQUOTE(JSON_EXTRACT(e.details,'$.day')) dayNo,
    JSON_UNQUOTE(JSON_EXTRACT(e.details,'$.sentAt')) sentAt,
    JSON_UNQUOTE(JSON_EXTRACT(e.details,'$.interventionId')) planId,
    JSON_UNQUOTE(JSON_EXTRACT(e.details,'$.effectiveness')) effectiveness,
    JSON_UNQUOTE(JSON_EXTRACT(e.details,'$.type')) warningType
    FROM FollowUpEvent e LEFT JOIN CounsellingReferral f ON f.id=e.id
    WHERE e.kind IN ('intervention','result','referral','report','propose','register','delivery') ORDER BY e.id`);
  return {totals,students,offences,cases,participants,records,ratings,events};
}

function tally(items,key,labels=[]){
  const counts=new Map(labels.map(label=>[label,0]));
  for(const item of items){
    const label=key(item);
    counts.set(label,(counts.get(label)||0)+1);
  }
  return [...counts].map(([name,count])=>({name,count}));
}
const ranked=(items,key)=>tally(items,key).sort((a,b)=>b.count-a.count);
const levels={Major:'Berat',Medium:'Sederhana',Minor:'Ringan',Ringan:'Ringan',Sederhana:'Sederhana',Berat:'Berat'};
export function analyse(db,f,now=Date.now()){
  const people=new Map(db.students.map(s=>[s.id,s]));
  const types=new Map(db.offences.map(o=>[o.id,{...o,group:groupOf(o.code)}]));
  const ratings=new Map(db.ratings.map(e=>[e.reportId+':'+e.studentId,e.actionCode.slice(5)]));
  const years=new Set([dateOf(now).slice(0,4)]);
  const programme=id=>people.get(id)?.programme || 'Tiada program';
  const matches=id=>!f.programme || programme(id)===f.programme;
  function include(row,date){
    row.day=dateOf(date);
    years.add(row.day.slice(0,4));
    row.type=types.get(row.offenceTypeId);
    return (!f.from || row.day>=f.from) && (!f.to || row.day<=f.to) &&
      (!f.year || row.day.startsWith(f.year)) && (!f.month || row.day.slice(5,7)===f.month) &&
      (!f.code || row.type.code===f.code) && (!f.group || row.type.group===f.group);
  }
  const index=new Map(db.cases.map(r=>[r.id,{...r,people:[],events:[]}]));
  for(const p of db.participants) index.get(p.reportId).people.push(p);
  for(const e of db.events) index.get(e.reportId).events.push(e);
  const cases=[...index.values()].filter(r=>{
    if(!r.people.length) r.people.push({studentId:r.studentId,involvement:'suspect'});
    return include(r,r.occurredAt) && r.people.some(p=>matches(p.studentId)) &&
      (!f.status || (r.status==='Ditutup')===(f.status==='closed'));
  });
  const ids=new Set(cases.map(r=>r.id));
  const records=db.records.filter(d=>include(d,index.get(d.reportId)?.occurredAt || d.date) &&
    matches(d.studentId) && (d.reportId?ids.has(d.reportId):!f.status));
  const involved=cases.flatMap(r=>r.people.filter(p=>matches(p.studentId)));
  const events=cases.flatMap(r=>r.events.filter(e=>matches(e.studentId || r.studentId)));
  const byKind=k=>events.filter(e=>e.kind===k);
  const results=new Map(byKind('result').map(e=>[Number(e.planId),e]));
  const plans=byKind('intervention'), referrals=byKind('referral');
  const openPlans=plans.filter(p=>!results.has(p.id)).length;
  const reports=cases.flatMap(r=>monitor(r.occurredAt,r.events.filter(e=>e.kind==='report')
    .map(e=>({kind:'report',details:{day:Number(e.dayNo),sentAt:e.sentAt}})),null,now).milestones);
  const onTime=reports.filter(m=>m.status==='Dihantar').length;
  const due=reports.filter(m=>['Dihantar','Dihantar lewat','Lewat'].includes(m.status)).length;
  const byStudent=ranked(records,d=>d.studentId);
  const closed=cases.filter(r=>r.status==='Ditutup').length;
  const group=cases.filter(r=>r.people.length>1).length;
  const unique=new Set(involved.map(p=>p.studentId)).size;
  const repeated=byStudent.filter(s=>s.count>1);
  const summary=[
    ['Jumlah pelajar',db.totals.students],['Laporan kejadian',cases.length],['Rekod disiplin',records.length],['Pensyarah / staf',db.totals.teachers],
    ['Kes terbuka',cases.length-closed],['Kes ditutup',closed],['Pelajar unik terlibat',unique],['Kes buli',cases.filter(r=>r.type.group==='G').length],
    ['Pelajar dengan rekod',byStudent.length],['Rekod berulang',records.length-byStudent.length],['Rujukan kaunseling',referrals.length],['Intervensi belum selesai',openPlans],
    ['Amaran bertulis SSDM',cases.reduce((n,r)=>n+r.events.filter((e,i)=>e.kind==='register' && matches(e.studentId || r.studentId) &&
      r.events.slice(0,i).findLast(p=>p.kind==='propose' && p.studentId===e.studentId)?.warningType==='Bertulis').length,0)],
    ['SOP tepat masa',due?Math.round(onTime*100/due)+'%':'—']
  ];
  const months=tally(records,d=>d.day.slice(0,7)).sort((a,b)=>a.name.localeCompare(b.name));
  const yearly=tally(records,d=>d.day.slice(0,4)).sort((a,b)=>a.name.localeCompare(b.name));
  const sections={
    'Trend bulanan':months,'Trend tahunan':yearly,
    'Kumpulan salah laku':ranked(records,d=>groups[d.type.group] || 'Lain-lain'),
    'Jenis kesalahan':ranked(records,d=>d.type.code+' · '+d.type.name),
    'Program / Kursus':ranked(records,d=>programme(d.studentId)),
    'Tahap kesalahan':tally(records,d=>ratings.get(d.reportId+':'+d.studentId) || levels[d.type.category] || 'Belum dinilai',['Ringan','Sederhana','Berat','Belum dinilai']),
    'Status kes':[{name:'Terbuka',count:cases.length-closed},{name:'Ditutup',count:closed}],
    'Bentuk kejadian':[{name:'Individu',count:cases.length-group},{name:'Berkumpulan',count:group}],
    'Penglibatan pelajar':tally(involved,p=>({suspect:'Disyaki',victim:'Mangsa',witness:'Saksi'})[p.involvement]),
    'Rekod mengikut pelajar':[{name:'Satu rekod',count:byStudent.length-repeated.length},{name:'Dua rekod atau lebih',count:repeated.length}],
    'Keberkesanan intervensi':tally(plans,p=>results.has(p.id)?results.get(p.id).effectiveness || 'Penilaian terdahulu':'Belum dinilai'),
    'Status kaunseling':tally(referrals,e=>e.status),
    'Pelaporan SOP 1:3:7':tally(reports,m=>m.status,['Dihantar','Dihantar lewat','Lewat','Hari ini','Akan datang']),
    'Amaran dan serahan':[{name:'Amaran direkodkan dalam SSDM',count:byKind('register').length},{name:'Serahan direkodkan',count:byKind('delivery').length}]
  };
  const filters=[f.year,f.month && 'Bulan '+f.month,f.from && 'Mulai '+f.from,f.to && 'Hingga '+f.to,f.programme,groups[f.group] || f.group,f.code,f.status && (f.status==='open'?'Terbuka':'Ditutup')].filter(Boolean).join('  /  ') || 'Semua data';
  return {summary,sections,filters,generated:new Date(now).toISOString(),onTime,due,
    options:{years:[...years].sort().reverse(),programmes:[...new Set(db.students.map(s=>s.programme))].sort(),
      groups:{...groups,other:'Lain-lain'},offences:[...types.values()].map(({code,name,group})=>({code,name,group}))},
    topStudents:byStudent.slice(0,5).map(({name:id,count})=>({id,name:people.get(id)?.name,program:programme(id),count}))};
}

export async function getDashboardStats(req,res){
  res.set('Cache-Control','private, no-store');
  const filters=schema.safeParse(req.query);
  if(!filters.success) return res.status(400).json({message:'Semak penapis dan julat tarikh.'});
  try{
    const data=analyse(await withTransaction(load),filters.data);
    if(filters.data.format) return await exportReport(res,filters.data.format,data);
    res.json(data);
  }catch(err){
    console.error('Analytics failed:', err);
    res.status(500).json({message:'Analisis gagal dimuatkan.'});
  }
}
