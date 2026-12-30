import {myDate as display} from '../services/myTime';
import CaseLinks,{casePath} from '../components/CaseLinks';
import {WarningCopy,WarningHistory,levels} from './WarningCopy';
import {studentViews} from './Participants';
import { useEffect, useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { warningLabel } from './FollowUp';

const latest=(r,kind)=>r.events.filter(e=>e.kind===kind).at(-1)?.details;
const day=value=>new Date(Date.parse(value)+28800000).toISOString().slice(0,10);

function describe(r){
  if(!r.events) return {
    stage:levels[r.warningTier-1] || String(r.warningTier),status:r.status==='ISSUED'?'Dikeluarkan':'Draf terdahulu',
    programme:r.student.program,date:day(r.issuedDate || r.createdAt)
  };
  const proposal=latest(r,'propose');
  return {
    stage:proposal.type==='Lisan'?'Lisan':latest(r,'approve')?.level || latest(r,'archive')?.level || proposal.level || 'Tanpa peringkat',
    status:warningLabel(r),programme:r.programme,date:day(r.events.filter(e=>e.kind==='propose').at(-1).recordedAt)
  };
}
const card = 'glass border border-slate-400/25 rounded-2xl p-5 space-y-4 text-sm';
export default function WarningLetters(){
  const {user}=useAuth();
  const [params,setParams]=useSearchParams();
  const caseId=user.canFollowUp?Number(params.get('id')):0;
  const student=params.get('student');
  const [archive,setArchive]=useState([]);
  const [cases,setCases]=useState([]);
  const [error,warn]=useState('');
  const [search,find]=useState('');
  const [filters,setFilters]=useState({});
  useEffect(()=>{
    API.get('/warning-letters').then(r=>setArchive(r.data)).catch(()=>warn('Gagal membuka arkib.'));
    if(user.canFollowUp) API.get('/followup').then(r=>setCases(r.data.cases.flatMap(studentViews).filter(c=>c.warning)))
      .catch(()=>warn('Gagal membuka daftar.'));
  },[user.canFollowUp]);
  async function pdf(id,preview){
    try {
      const res=await API.get('/warning-letters/'+id+'/pdf',{responseType:'blob'});
      const a=document.createElement('a');
      a.href=URL.createObjectURL(res.data);
      if(preview){a.target='_blank';a.rel='noopener';}
      else a.download='Surat_Amaran_'+id+'.pdf';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    }catch{warn('Gagal membuka PDF.');}
  }
  const matches=(name,id)=>(name+' '+id).toLowerCase().includes(search.trim().toLowerCase());
  const all=[...cases,...archive].map(describe);
  const dimensions={stage:'Peringkat',status:'Status amaran / serahan',programme:'Program',month:'Bulan',year:'Tahun'};
  function value(d,key){
    if(key==='month') return d.date.slice(5,7);
    if(key==='year') return d.date.slice(0,4);
    return d[key];
  }
  function included(r){
    if(caseId && r.id!==caseId) return false;
    const d=describe(r);
    return matches(r.events?r.student:r.student.name,r.studentId) &&
      Object.entries(filters).every(([k,v])=>!v || value(d,k)===v);
  }
  const rows=archive.filter(included);
  const results=cases.filter(included).sort((a,b)=>describe(b).date.localeCompare(describe(a).date));
  return <div className="space-y-5">
    <h1 className="text-2xl font-bold">Daftar amaran</h1>
    {!!caseId && <CaseLinks id={caseId} student={student}/>}
    <p className="text-sm">Amaran memerlukan keputusan PGB. Jana surat rasmi melalui SSDM MOEIS dan rekodkan serahan kepada ibu bapa atau penjaga.</p>
    <div className={card}>
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <input type="search" aria-label="Cari pelajar" placeholder="Nama atau nombor pelajar" className="w-full max-w-md p-3 rounded-xl" value={search} onChange={e=>find(e.target.value)}/>
        <button onClick={()=>{find('');setFilters({});setParams({});}} className="font-semibold underline">Set semula</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Object.entries(dimensions).map(([key,label])=><label key={key} className="text-xs font-semibold">{label}
          <select className="block w-full min-w-0 mt-1 rounded-lg p-2.5 text-sm" value={filters[key]||''} onChange={e=>setFilters({...filters,[key]:e.target.value})}>
            <option value="">Semua</option>
            {[...new Set(all.map(d=>value(d,key)).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}
          </select>
        </label>)}
      </div>
      <p className="text-xs">Bulan dan tahun mengikut tarikh cadangan atau tarikh keluaran bagi arkib terdahulu.</p>
    </div>
    {error && <p role="alert">{error}</p>}
    {user.canFollowUp && <section className={card}>
      <h2 className="font-bold text-base">Cadangan dan keputusan PGB</h2>
      <Link to={caseId?casePath('/followup',caseId,student):'/followup'} className="inline-block underline">Urus amaran melalui susulan kes</Link>
      {!results.length && <p>Tiada amaran sepadan.</p>}
      {results.map(r=>{
        const d=describe(r),delivery=latest(r,'delivery');
        return <div key={r.id+'-'+r.studentId} className="border-t border-slate-400/25 pt-4 space-y-2 break-words">
          <div className="flex flex-wrap gap-2 justify-between items-center">
            <Link className="font-bold underline" to={'/followup?id='+r.id+'&student='+encodeURIComponent(r.studentId)}>Kes #{r.id} · {r.student} · {r.studentId}</Link>
            <span className={'rounded-full px-3 py-1 text-xs font-semibold '+(delivery || r.warning==='register' && d.stage==='Lisan'?'bg-emerald-100 text-emerald-900':'bg-amber-100 text-amber-900')}>{d.status}</span>
          </div>
          <p>{display(d.date)} · {r.programme} · {d.stage==='Lisan'?'Lisan':'Bertulis · '+d.stage}</p>
          {latest(r,'register') && <p>SSDM MOEIS · {latest(r,'register').reference}</p>}
          {delivery && <p>{display(delivery.date)} · {delivery.channel} · {delivery.recipient || 'Nama penerima tidak direkodkan'}</p>}
          <WarningHistory row={r}/>
        </div>;
      })}
    </section>}
    {user.canFollowUp && <section className={card}>
      <h2 className="font-bold text-base">Arkib PDF dalaman KV Arau</h2>
      {!results.some(r=>r.events.some(e=>e.kind==='archive')) && <p>Belum ada salinan dalaman.</p>}
      {results.map(r=>{
        const copy=r.events.find(e=>e.kind==='archive');
        if(!copy) return null;
        const delivery=r.events.find(e=>e.kind==='delivery')?.details;
        return <div key={copy.id} className="border-t border-slate-400/30 pt-3 space-y-2">
          <b>#{r.id} · {r.student} · {r.studentId}</b>
          <p>{warningLabel(r)} {delivery && ' · '+delivery.channel+' · '+display(delivery.date)}</p>
          <WarningCopy entry={copy}/>
        </div>;
      })}
    </section>}
    {!caseId && <section className={card}>
      <h2 className="font-bold text-base">Arkib surat terdahulu ({rows.length})</h2>
      {rows.map(l=><div key={l.id} className="flex justify-between items-center flex-wrap gap-3 border-t border-slate-400/30 pt-3">
        <div><b>{l.student.name} · {l.studentId}</b>
          <p>{l.month} · Amaran {l.warningTier} · {l.status==='ISSUED'?'Dikeluarkan':'Draf terdahulu'}</p>
        </div>
        <div className="flex gap-4 underline">
          <button onClick={()=>pdf(l.id,true)}>Pratonton</button>
          <button onClick={()=>pdf(l.id,false)}>Muat turun PDF</button>
        </div>
      </div>)}
    </section>}
  </div>;
}
