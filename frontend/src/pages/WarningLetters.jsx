import {WarningCopy} from './WarningCopy';
import {studentViews} from './Participants';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { warningLabel } from './FollowUp';

const card = 'glass border border-slate-400/25 rounded-2xl p-5 space-y-4 text-sm';
export default function WarningLetters(){
  const {user}=useAuth();
  const [archive,setArchive]=useState([]);
  const [cases,setCases]=useState([]);
  const [error,warn]=useState('');
  const [search,find]=useState('');
  const [month,filter]=useState('');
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
  const rows=archive.filter(l=>matches(l.student.name,l.studentId) && (!month || month===l.month));
  return <div className="space-y-5">
    <h1 className="text-2xl font-bold">Daftar amaran</h1>
    <p className="text-sm">Amaran memerlukan keputusan PGB. Jana surat rasmi melalui SSDM MOEIS dan rekodkan serahan kepada ibu bapa atau penjaga.</p>
    <input type="search" aria-label="Cari pelajar" placeholder="Nama atau nombor pelajar" className="w-full max-w-md p-3 rounded-xl" value={search} onChange={e=>find(e.target.value)}/>
    {error && <p role="alert">{error}</p>}
    {user.canFollowUp && <section className={card}>
      <h2 className="font-bold text-base">Cadangan dan keputusan PGB</h2>
      <Link to="/followup" className="inline-block underline">Urus amaran melalui susulan kes</Link>
      {!cases.length && <p>Belum ada cadangan amaran.</p>}
      {cases.filter(r=>matches(r.student,r.studentId)).map(r=><Link key={r.id+'-'+r.studentId} to={'/followup?id='+r.id+'&student='+encodeURIComponent(r.studentId)} className="block border-t border-slate-400/30 pt-3">
        <b>#{r.id} · {r.student} · {r.events.filter(e=>e.kind==='propose').at(-1).details.type}</b>
        <p>{warningLabel(r)} · {r.events.find(e=>e.kind==='register')?.details.reference}</p>
      </Link>)}
    </section>}
    {user.canFollowUp && <section className={card}>
      <h2 className="font-bold text-base">Arkib PDF dalaman KV Arau</h2>
      {!cases.some(r=>r.events.some(e=>e.kind==='archive')) && <p>Belum ada salinan dalaman.</p>}
      {cases.filter(r=>matches(r.student,r.studentId)).map(r=>{
        const copy=r.events.find(e=>e.kind==='archive');
        if(!copy) return null;
        const delivery=r.events.find(e=>e.kind==='delivery')?.details;
        return <div key={copy.id} className="border-t border-slate-400/30 pt-3 space-y-2">
          <b>#{r.id} · {r.student} · {r.studentId}</b>
          <p>{warningLabel(r)} {delivery && ' · '+delivery.channel+' · '+delivery.date}</p>
          <WarningCopy entry={copy}/>
        </div>;
      })}
    </section>}
    <section className={card}>
      <h2 className="font-bold text-base">Arkib surat terdahulu ({rows.length})</h2>
      <select aria-label="Bulan arkib" value={month} onChange={e=>filter(e.target.value)} className="p-2 rounded-lg">
        <option value="">Semua bulan</option>
        {[...new Set(archive.map(l=>l.month))].map(m=><option key={m}>{m}</option>)}
      </select>
      {rows.map(l=><div key={l.id} className="flex justify-between items-center flex-wrap gap-3 border-t border-slate-400/30 pt-3">
        <div><b>{l.student.name} · {l.studentId}</b>
          <p>{l.month} · Amaran {l.warningTier} · {l.status==='ISSUED'?'Dikeluarkan':'Draf terdahulu'}</p>
        </div>
        <div className="flex gap-4 underline">
          <button onClick={()=>pdf(l.id,true)}>Pratonton</button>
          <button onClick={()=>pdf(l.id,false)}>Muat turun PDF</button>
        </div>
      </div>)}
    </section>
  </div>;
}
