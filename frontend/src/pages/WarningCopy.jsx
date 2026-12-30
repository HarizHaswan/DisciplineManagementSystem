import { myTime } from './Lampiran';
import { formatDay } from './Interventions';
import { useState } from 'react';
import API from '../services/api';

export function WarningCopy({entry}) {
  const [error,warn]=useState('');
  async function open(preview){
    warn('');
    try {
      const {data}=await API.get('/followup/warnings/'+entry.id+'/pdf',{responseType:'blob'});
      const link=document.createElement('a');
      link.href=URL.createObjectURL(data);
      if(preview){link.target='_blank';link.rel='noopener';}
      else link.download=entry.details.reference.replaceAll('/','-')+'.pdf';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    } catch {warn('Gagal membuka salinan dalaman.');}
  }
  return <div className="flex flex-wrap gap-3 items-center text-sm">
    <b>{entry.details.reference} · {entry.details.level}</b>
    <button type="button" className="underline" onClick={()=>open(true)}>Pratonton / cetak semula</button>
    <button type="button" className="underline" onClick={()=>open(false)}>Muat turun PDF</button>
    {error && <span role="alert">{error}</span>}
  </div>;
}

export const levels=['Pertama','Kedua','Ketiga / Terakhir','Tanpa peringkat'];
export function suggestion(row,history){
  // Count only earlier issued archive entries and actual written SSDM registrations.
  const prior=history.filter(x=>x.id!==row.id && x.studentId===row.studentId &&
    x.events.some(e=>e.kind==='register') &&
    x.events.filter(e=>e.kind==='propose').at(-1)?.details.type==='Bertulis');
  const count=row.previous.length+prior.length;
  const highest=Math.max(0,...row.previous.map(w=>w.warningTier),
    ...prior.map(x=>levels.slice(0,3).indexOf(x.events.find(e=>e.kind==='approve')?.details.level || x.events.find(e=>e.kind==='archive')?.details.level)+1));
  const index=Math.max(count,highest);
  return {count,label:index>=3?'Semakan lanjut PGB':levels[index]};
}

const steps={propose:'Cadangan amaran',approve:'Diluluskan PGB',decline:'Ditolak PGB',archive:'Salinan dalaman',register:'Direkodkan dalam SSDM MOEIS',delivery:'Diserahkan kepada ibu bapa / penjaga'};
export function WarningHistory({row}){
  const [error,warn]=useState('');
  async function proof(event){
    try{
      const {data}=await API.get('/followup/delivery/'+event.id+'/proof',{responseType:'blob'});
      const link=document.createElement('a');
      link.href=URL.createObjectURL(data);
      link.download='Bukti-serahan-'+event.id+'.'+event.details.attachment;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    }catch{warn('Gagal memuat turun bukti serahan.');}
  }
  return <details className="text-sm">
    <summary className="font-semibold">Kronologi amaran · Kes #{row.id}</summary>
    <ol className="space-y-3 mt-3">
      {row.events.filter(e=>steps[e.kind]).map(e=>{
        const d=e.details;
        return <li key={e.id} className="border-l-2 border-indigo-400 pl-3 break-words">
          <b>{steps[e.kind]}{d.type && ' · '+d.type}{d.level && ' · '+d.level}</b>
          <p className="text-xs">{myTime(e.recordedAt)} MYT · {e.actor}</p>
          {d.date && <p>{formatDay(d.date)} {d.channel && ' · '+d.channel}</p>}
          {d.reference && <p>Rujukan · {d.reference}</p>}
          {e.kind==='delivery' && <p>Penerima · {d.recipient || 'Nama tidak direkodkan'}</p>}
          <p className="whitespace-pre-wrap">{d.reason || d.decision || d.proof}</p>
          {d.attachment && <button type="button" className="underline" onClick={()=>proof(e)}>Muat turun bukti serahan</button>}
        </li>;
      })}
    </ol>
    {error && <p role="alert">{error}</p>}
  </details>;
}
