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
