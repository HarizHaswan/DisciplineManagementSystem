import {useState} from 'react';

const stages={empty:'Belum disediakan',draft:'Menunggu pengesahan PGB',returned:'Perlu pindaan',verified:'Menunggu penghantaran',sent:'Dihantar'};
const sent=m=>m.status.startsWith('Dihantar');
export const stageName=m=>sent(m)?m.status:stages[m.stage || 'empty'];
const timeLeft=(m,now)=>Date.parse(m.due)+1-now;

export function liveCase(row,now){
  const milestones=row.sop.milestones.map(m=>{
    if(sent(m)) return m;
    const left=timeLeft(m,now);
    return {...m,status:left<=0?'Lewat':left<=86400000?'Hari ini':'Akan datang'};
  });
  const sop={...row.sop,milestones};
  if(!row.closedAt && !sop.paused && Date.parse(sop.due)<now) sop.resolution='Lewat';
  return {...row,sop};
}

export function remaining(m,now){
  if(sent(m)) return m.status;
  const ms=timeLeft(m,now);
  const minutes=Math.floor(Math.abs(ms)/60000);
  const parts=[Math.floor(minutes/1440)+' hari',Math.floor(minutes/60)%24+' jam',minutes%60+' minit'];
  return (ms<=0?'Lewat ':'Baki ')+(minutes?parts.filter(x=>!x.startsWith('0 ')).join(' '):'kurang 1 minit');
}

export function SopQueue({rows,now,onSelect}){
  const [filter,setFilter]=useState('');
  const [day,setDay]=useState('');
  const reports=rows.flatMap(r=>r.sop.milestones.map(m=>({...m,id:r.id,closed:!!r.closedAt || r.status==='Ditutup',offence:r.offence})))
    .filter(m=>!day || m.day===Number(day))
    .sort((a,b)=>Number(sent(a))-Number(sent(b)) || Date.parse(a.due)-Date.parse(b.due));
  const labels=[...Object.values(stages),'Dihantar lewat','Lewat'];
  const matches=(m,label)=>!label || (label==='Lewat'?m.status==='Lewat':stageName(m)===label);
  const results=reports.filter(m=>matches(m,filter));
  return <details className="glass rounded-xl p-4 text-sm">
    <summary className="font-semibold">Pemantauan Lampiran D · {reports.filter(m=>!sent(m)).length} laporan belum dihantar
      <span className="ml-2 text-rose-600">{reports.filter(m=>m.status==='Lewat').length} lewat</span>
    </summary>
    <div className="flex flex-wrap items-center gap-3 my-3">
      <select aria-label="Hari laporan" className="p-2 rounded-lg" value={day} onChange={e=>setDay(e.target.value)}>
        <option value="">Semua hari</option>{[1,3,7].map(n=><option key={n} value={n}>Hari {n}</option>)}
      </select>
      <select aria-label="Status Lampiran D" className="p-2 rounded-lg max-w-full" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">Semua status ({reports.length})</option>
        {labels.map(l=><option key={l} value={l}>{l} ({reports.filter(m=>matches(m,l)).length})</option>)}
      </select>
      <span className="text-xs">Kiraan mengikut laporan bagi semua kes. Laporan lewat turut dikira dalam status semasa.</span>
    </div>
    <div className="divide-y divide-slate-400/25 max-h-72 overflow-auto">
      {!results.length && <p>Tiada laporan sepadan.</p>}
      {results.map(m=><button key={m.id+'-'+m.day} className="flex w-full justify-between gap-2 items-center flex-wrap text-left py-3 hover:underline"
        onClick={()=>onSelect(m.id,m.day)}>
        <span className="min-w-0 flex-1 basis-48"><b>Kes #{m.id} · Hari {m.day}</b>{m.closed && ' · Kes ditutup'}
          <span className="block text-xs truncate">{m.offence}</span></span>
        <span className="font-semibold">{stageName(m)}</span>
        {!sent(m) && <span className={m.status==='Lewat'?'text-rose-600':'text-xs'}>{remaining(m,now)}</span>}
      </button>)}
    </div>
  </details>;
}

export function Progress({row}){
  const events=row.events;
  const plans=events.filter(e=>e.kind==='intervention');
  const referrals=events.filter(e=>e.kind==='referral');
  const complete=items=>items.length?items.filter(Boolean).length+' / '+items.length+' selesai':'Tiada rekod';
  const items=[
    ['Kes disiplin',row.status],
    ['Intervensi',complete(plans.map(p=>events.some(e=>e.kind==='result' && e.details.interventionId===p.id)))],
    ['Kaunseling',complete(referrals.map(e=>e.referralStatus==='Selesai'))],
    ['Pelaporan SOP',row.sop.milestones.filter(sent).length+' / 3 dihantar'],
  ];
  return <section className="glass rounded-xl p-4 text-sm space-y-3" id="sop-progress" tabIndex={-1}>
    <h2 className="font-bold">Kemajuan kes #{row.id} · Semua pelajar</h2>
    <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">{items.map(([k,v])=><div key={k}>
      <dt className="text-xs opacity-75">{k}</dt><dd className="font-semibold">{v}</dd>
    </div>)}</dl>
    {row.status==='Ditutup' && row.sop.milestones.some(m=>!sent(m)) &&
      <p className="border-l-4 border-amber-500 pl-3">Kes telah ditutup. Pelaporan kepada PPD/JPN masih belum lengkap.</p>}
  </section>;
}
