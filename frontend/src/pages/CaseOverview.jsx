import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Circle, Paperclip, X } from 'lucide-react';
import API from '../services/api';
import { download } from './Reports';
import { roles } from './Participants';

const tones = {
  amber:'bg-amber-100 text-amber-900', green:'bg-emerald-100 text-emerald-900',
  blue:'bg-blue-100 text-blue-900', purple:'bg-purple-100 text-purple-900',
  red:'bg-rose-100 text-rose-900',
};
function Badge({tone,children}) {
  return <span className={'inline-flex rounded-full px-2.5 py-1 text-xs font-semibold '+tones[tone]}>{children}</span>;
}

export function CaseStatus({row}) {
  const tone = {'Ditutup':'green','Disahkan':'red','Tidak Disahkan':'green','Perlu Penjelasan':'amber'}[row.status] || 'blue';
  return <Badge tone={tone}>{row.status}</Badge>;
}

export function Overview({row,detail}) {
  const people=row.participants || [{...row,involvement:'suspect'}];
  const suspects=people.filter(p=>p.involvement==='suspect');
  const decided=suspects.filter(p=>p.outcome).length;
  const actions=new Set(detail.events.filter(e=>e.actionCode==='action').map(e=>e.studentId || row.studentId));
  const confirmed=suspects.filter(p=>p.recordId);
  const steps=[
    ['Diterima',true],['Ditugaskan',!!row.ownerId],
    ['Siasatan',!!row.outcome || detail.events.some(e=>['ask','note','confirm','reject'].includes(e.actionCode))],
    ['Keputusan '+decided+'/'+suspects.length,!!row.outcome],
    ...(confirmed.length?[['Tindakan',confirmed.every(p=>actions.has(p.studentId))]]:[]),
    ['Ditutup',row.status==='Ditutup'],
  ];
  return <div className="space-y-3 my-3">
    <ol className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold">
      {steps.map(([label,done])=><li key={label} className="flex items-center gap-1">
        {done?<CheckCircle2 aria-label="Direkodkan" className="text-emerald-600" size={15}/>:<Circle aria-label="Belum direkodkan" size={15}/>}
        {label}
      </li>)}
    </ol>
    <ul className="divide-y divide-slate-400/20 rounded-xl bg-indigo-500/5 px-3">
      {people.map(p=>{
        const rating=detail.events.find(e=>e.actionCode.startsWith('rate:') && (e.studentId || row.studentId)===p.studentId);
        const suspect=p.involvement==='suspect';
        const tone=suspect?(p.recordId?'red':p.outcome?'green':'amber'):p.involvement==='victim'?'blue':'purple';
        return <li key={p.studentId} className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><strong>{p.student}</strong> · {p.studentId}</div>
            <Badge tone={tone}>{suspect?(p.recordId?'Pelaku · Disahkan':p.outcome || 'Disyaki · Menunggu keputusan'):roles[p.involvement]}</Badge>
          </div>
          <div className="flex flex-wrap gap-x-4 text-xs">
            {p.recordId && <span className="mt-1 font-semibold">Rekod #{p.recordId}</span>}
            {p.recordId && <span className="mt-1">Tahap · {rating?.actionCode.slice(5) || 'Belum dinilai'}</span>}
            {detail.followups.filter(f=>f.studentId===p.studentId).map((f,i)=><span key={i} className="mt-1">
              {f.kind==='referral'?'Kaunseling':'Intervensi'} · {f.status}
            </span>)}
          </div>
        </li>;
      })}
    </ul>
    <div className="flex flex-wrap gap-2 items-center text-xs"><b>SOP 1:3:7</b>
      {detail.milestones.map(m=><Badge key={m.day} tone={m.status.includes('lewat')||m.status==='Lewat'?'red':m.status==='Dihantar'?'green':'blue'}>
        Hari {m.day} · {m.status}
      </Badge>)}
    </div>
  </div>;
}

function Preview({file,close}) {
  const dialog=useRef(null);
  const [url,setUrl]=useState('');
  const [pdf,setPdf]=useState(false);
  const [zoom,setZoom]=useState(100);
  const [error,warn]=useState('');
  useEffect(()=>{
    dialog.current.showModal();
    const controller=new AbortController();
    let objectUrl;
    API.get('/offences/evidence/'+file.id,{responseType:'blob',signal:controller.signal}).then(({data})=>{
      if(controller.signal.aborted) return;
      if(!['application/pdf','image/jpeg','image/png'].includes(data.type)) throw Error();
      setPdf(data.type==='application/pdf');
      objectUrl=URL.createObjectURL(data);
      setUrl(objectUrl);
    }).catch(()=>{if(!controller.signal.aborted) warn('Pratonton gagal. Cuba muat turun fail.');});
    return ()=>{controller.abort();if(objectUrl) URL.revokeObjectURL(objectUrl);};
  },[file.id]);
  return <dialog ref={dialog} onClose={close} aria-label="Pratonton bukti"
    className="m-auto w-[94vw] max-w-5xl rounded-xl p-4 backdrop:bg-black/60 dark:bg-slate-900 dark:text-white">
    <div className="flex items-center flex-wrap gap-3 pb-3">
      <strong className="mr-auto break-all">{file.fileName}</strong>
      {url && !pdf && <label>Zum <input type="range" min="50" max="300" step="10" value={zoom} onChange={e=>setZoom(e.target.value)}/> {zoom}%</label>}
      <button className="underline" onClick={()=>download(file,warn)}>Muat turun</button>
      <button aria-label="Tutup pratonton" onClick={()=>dialog.current.close()}><X/></button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!url ? !error && 'Memuatkan…' : pdf?<iframe title={file.fileName} src={url} className="w-full h-[70vh]"/>:
      <div className="overflow-auto max-h-[70vh]"><img alt={file.fileName} src={url} className="mx-auto max-w-none" style={{width:zoom+'%'}}/></div>}
  </dialog>;
}

export function Evidence({files,warn}) {
  const [active,setActive]=useState(null);
  if(!files.length) return null;
  return <section className="space-y-2">
    <h3 className="font-semibold">Bukti kejadian ({files.length})</h3>
    {files.map(file=><div key={file.id} className="flex flex-wrap gap-3 items-center text-xs">
      <Paperclip size={15}/><span className="mr-auto break-all">{file.fileName}</span>
      <button className="underline font-semibold" onClick={()=>setActive(file)}>Pratonton</button>
      <button className="underline" onClick={()=>download(file,warn)}>Muat turun</button>
    </div>)}
    {active && <Preview file={active} close={()=>setActive(null)}/>}
  </section>;
}
