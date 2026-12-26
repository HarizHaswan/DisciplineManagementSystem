import EmptyState from '../components/EmptyState';
import { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { RefreshCw, Clock3, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';

const panel='glass p-5 rounded-2xl border border-slate-400/25 min-w-0 space-y-4';
const input='w-full block min-w-0 mt-1 p-2.5 rounded-lg border border-slate-400/40 text-sm';
const btn='bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold py-2.5 px-4 rounded-lg disabled:opacity-50';
const stamp=d=>new Date(d).toLocaleString('ms-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'});
const today=()=>new Date(Date.now()+28800000).toISOString().slice(0,16);
const names={
  intervention:'Intervensi',result:'Penilaian intervensi',referral:'Rujukan kaunseling',contact:'Perundingan ibu bapa',
  report:'Rekod penghantaran PPD/JPN',pause:'Mulakan proses luar',resume:'Tamatkan proses luar',
  propose:'Cadangan amaran',approve:'Kelulusan PGB',decline:'Cadangan ditolak',register:'Rekod SSDM MOEIS',delivery:'Serahan kepada penjaga',
};
const fields={
  category:'Jenis intervensi',target:'Penerima',person:'Nama penerima / ID pelajar',plan:'Pelan dan tindakan',due:'Tarikh susulan',
  interventionId:'Intervensi',evaluation:'Hasil dan keberkesanan',counsellorId:'Kaunselor',reason:'Sebab',note:'Catatan',
  agency:'Agensi luar',day:'Hari',destination:'Penerima laporan',chronology:'Kronologi',actions:'Tindakan kolej',
  status:'Status terkini',reference:'No. rujukan',sentAt:'Masa dihantar (MYT)',type:'Jenis amaran',decision:'Keputusan dan alasan PGB',
  reviewed:'Saya telah menyemak dapatan kes dan tindakan terdahulu.',
  outsideExam:'Saya mengesahkan murid tidak sedang menduduki peperiksaan semasa tindakan dilaksanakan.',
  date:'Tarikh tindakan',channel:'Kaedah serahan',proof:'Bukti atau rujukan serahan',
};
const keys={
  intervention:['category','target','person','plan','due'],result:['interventionId','evaluation'],
  referral:['target','person','counsellorId','reason'],contact:['note'],pause:['agency','reason'],resume:['note'],
  report:['day','destination','chronology','actions','status','reference','sentAt'],
  propose:['type','reason'],approve:['decision','reviewed'],decline:['decision'],register:['reference','date','outsideExam'],
  delivery:['channel','date','proof'],
};
const choices={
  category:['Pencegahan','Perkembangan','Pemulihan','Krisis'],target:['Pelaku','Mangsa','Saksi'],
  type:['Lisan','Bertulis'],destination:['PPD','JPN','PPD/JPN'],channel:['Melalui murid','Pos','Elektronik'],
};
const openPlans=r=>r.events.filter(e=>e.kind==='intervention' && !r.events.some(x=>x.details.interventionId===e.id));
const late=r=>r.sop.milestones.some(m=>m.status==='Lewat') || r.sop.resolution==='Lewat';
const pending=r=>openPlans(r).length || r.events.some(e=>e.kind==='referral' && e.referralStatus!=='Selesai');
const latest=(row,key)=>row.events.filter(e=>e.kind===key).at(-1)?.details;
export function warningLabel(r){
  if (r.warning==='register' && latest(r,'propose')?.type==='Bertulis') return 'Menunggu serahan';
  return ({propose:'Menunggu keputusan PGB',approve:'Menunggu SSDM',decline:'Ditolak',delivery:'Diserahkan',register:'Direkodkan'})[r.warning] || 'Tiada cadangan';
}

function useData(path){
  const [data,set]=useState(null);
  const [error,warn]=useState('');
  async function refresh(){
    try {set((await API.get(path)).data);warn('');}
    catch {warn('Gagal memuatkan data. Semak akses dan cuba lagi.');}
  }
  useEffect(()=>{refresh();},[path]);
  return {data,error,refresh};
}

export default function FollowUp(){
  const [params,setParams]=useSearchParams();
  const {user}=useAuth();
  const {data,error,refresh}=useData('/followup');
  const [filter,setFilter]=useState('Semua kes');
  const [search,find]=useState('');
  const rows=data?.cases || [];
  const filters={'Semua kes':()=>true,'SOP lewat':late,'Perlu susulan':pending,'Amaran':r=>!!r.warning};
  const visible=rows.filter(filters[filter]).filter(r=>('#'+r.id+' '+r.student+' '+r.studentId+' '+r.offence).toLowerCase().includes(search.toLowerCase()));
  const row=visible.find(r=>r.id===Number(params.get('id'))) || visible[0];
  return <div className="space-y-5">
    <div className="flex justify-between items-center gap-2">
      <h1 className="text-2xl font-bold">Susulan & SOP 1:3:7</h1>
      <button onClick={refresh} aria-label="Muat semula" className="p-2"><RefreshCw size={18}/></button>
    </div>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      {Object.entries(filters).map(([name,test])=><button key={name} onClick={()=>{setFilter(name);find('');}}
        className={'text-left rounded-2xl p-4 border border-slate-400/25 '+(name===filter?'bg-[#17275b] text-white':'glass')}>
        <b className="block text-2xl">{rows.filter(test).length}</b><span className="text-sm">{name}</span>
      </button>)}
    </div>
    <p className="text-sm border-l-4 border-amber-400 pl-3">Kes segera termasuk buli, pergaduhan dan kes seksual perlu dilaporkan segera kepada PPD/JPN. Rekod di sini tidak menghantar laporan secara automatik.</p>
    {error && <p role="alert">{error}</p>}
    <div className="grid xl:grid-cols-[minmax(245px,1fr)_2fr] gap-4 items-start">
      <div className="space-y-3 min-w-0">
        <input type="search" value={search} onChange={e=>find(e.target.value)} className={input} placeholder="Cari kes atau pelajar" aria-label="Cari kes"/>
        <div className="max-h-56 xl:max-h-[66vh] overflow-auto space-y-2">
          {visible.map(r=><button key={r.id} onClick={()=>setParams({id:r.id})}
            className={'block text-left w-full rounded-xl border p-3 text-sm '+(row===r?'bg-indigo-500/10 border-indigo-500':'border-slate-400/30')}>
            <span className="text-xs">#{r.id} · {r.status}</span>
            <strong className="block">{r.student}</strong>
            <span className="block truncate">{r.offence}</span>
            {late(r) && <span className="text-rose-600 font-semibold">SOP lewat </span>}
            {r.warning && <span className="text-xs">{warningLabel(r)}</span>}
            {openPlans(r).map(e=><span key={e.id} className={'block text-xs '+(e.details.due<today().slice(0,10)?'text-rose-600':'')}>Susulan · {e.details.due}</span>)}
          </button>)}
        </div>
      </div>
      {!row?<div className={panel}>{data?<EmptyState title="Tiada kes dalam senarai ini">{rows.length?'Cuba carian atau penapis lain.':'Laporan akan dipaparkan di sini untuk pemantauan dan tindakan susulan.'}</EmptyState>:'Memuatkan…'}</div>:
        <CasePanel key={row.id+'-'+row.version} r={row} data={data} user={user} refresh={refresh}/>}
    </div>
  </div>;
}

function CasePanel({r,data,user,refresh}){
  const [kind,choose]=useState('intervention');
  const [error,warn]=useState('');
  const [busy,setBusy]=useState(false);
  const director=user.canDirect;
  const days=r.sop.milestones.filter(m=>['Lewat','Hari ini'].includes(m.status)).map(m=>m.day);
  const options=['intervention','referral','contact'];
  if(openPlans(r).length) options.push('result');
  if(!r.closedAt) options.push(r.sop.paused?'resume':'pause');
  if(director && days.length) options.push('report');
  if(r.recordId){
    if(!r.warning || r.warning==='decline') options.push('propose');
    if(director && r.warning==='propose') options.push('approve','decline');
    if(r.warning==='approve') options.push('register');
    if(warningLabel(r)==='Menunggu serahan') options.push('delivery');
  }
  const lists={...choices,day:days,counsellorId:data.officers.map(o=>[o.id,o.name]),
    interventionId:openPlans(r).map(e=>[e.id,'#'+e.id+' · '+e.details.person+' · '+e.details.category])};
  async function save(e){
    e.preventDefault();
    const details=Object.fromEntries(new FormData(e.currentTarget));
    for (const key of ['day','interventionId','counsellorId']) if(key in details) details[key]=Number(details[key]);
    for (const key of ['outsideExam','reviewed']) if(key in details) details[key]=true;
    if(!window.confirm(names[kind]+' · Kes #'+r.id+' — simpan rekod ini?')) return;
    setBusy(true);
    try {await API.post('/followup/cases/'+r.id,{kind,version:r.version,details});await refresh();}
    catch(err){warn(err.response?.data?.message || 'Gagal menyimpan rekod. Muat semula.');}
    finally{setBusy(false);}
  }
  return <article className={panel+' text-sm break-words'}>
    <header><p className="text-indigo-500 font-semibold">#{r.id} · {r.status} · {r.studentId}</p>
      <h2 className="text-xl font-bold">{r.student}</h2>
      <p>{r.offence} · {r.location}</p><p>{stamp(r.occurredAt)} MYT</p>
      <p className="mt-2 whitespace-pre-wrap">{r.description}</p>
    </header>
    <section className="space-y-2">
      <h3 className="font-bold">Pelaporan PPD/JPN</h3>
      <div className="grid sm:grid-cols-3 gap-2">{r.sop.milestones.map(m=>{
        const Icon=m.status==='Lewat'?AlertCircle:m.status.startsWith('Dihantar')?CheckCircle2:Clock3;
        return <div key={m.day} className="bg-slate-400/10 rounded-xl p-3">
          <Icon className="float-right" size={16}/><b>Hari {m.day}</b>
          <p className="text-xs my-1">{stamp(m.due)}</p>
          <b className={m.status.includes('ewat')?'text-rose-600':'text-indigo-500'}>{m.status}</b>
        </div>;
      })}</div>
      <p>Penyelesaian kolej · <b>{r.sop.resolution}</b> · {stamp(r.sop.due)} MYT</p>
      <p className="text-xs">Hari 1 ialah tarikh kejadian. Tempoh proses luar hanya dikecualikan daripada tempoh penyelesaian kolej. Tarikh dikemas kini apabila halaman dimuat semula.</p>
    </section>
    <details>
      <summary className="font-bold cursor-pointer">Amaran · {warningLabel(r)} · Semak sejarah</summary>
      <p className="my-2">Rekod terdahulu yang tersedia dalam sistem</p>
      {r.previous.map((p,i)=><p key={i}>{stamp(p.issuedDate)} · Amaran {p.warningTier}</p>)}
      {r.actions.map((a,i)=><p key={i}>#{a.reportId} · {stamp(a.happenedAt)} · {a.note}</p>)}
      {data.cases.filter(x=>x.studentId===r.studentId && x.warning).map(x=><p key={x.id}>#{x.id} · {latest(x,'propose').type} · {warningLabel(x)}</p>)}
      <Link className="underline" to="/warning-letters">Buka daftar amaran</Link>
    </details>
    {director || user.id===r.ownerId ? <form onSubmit={save} className="bg-indigo-500/5 rounded-xl p-4 space-y-3">
      <label className="block font-bold">Tindakan susulan
        <select className={input} value={kind} onChange={e=>{choose(e.target.value);warn('');}}>
          {options.map(k=><option key={k} value={k}>{names[k]}</option>)}
        </select>
      </label>
      {kind==='referral' && !data.officers.length && <p role="alert">Tiada kaunselor aktif. Semak jawatan dan pengaktifan akaun di Pengguna.</p>}
      {kind==='report' && <p>Rekodkan penghantaran sebenar oleh PGB mengikut Lampiran D. Kemas kini kronologi, tindakan dan status terdahulu.</p>}
      {kind==='register' && <p>Rekodkan amaran dalam SSDM MOEIS terlebih dahulu. Surat bertulis mesti dijana di sana.</p>}
      {kind==='approve' && <p>Semak sejarah tindakan dan sahkan dapatan kes sebelum meluluskan amaran.</p>}
      <div className="space-y-3" key={kind}>{keys[kind].map(k=>{
        if(['reviewed','outsideExam'].includes(k)) return <label key={k} className="block"><input required type="checkbox" name={k}/> {fields[k]}</label>;
        return <label className="block" key={k}>{fields[k]}
          {lists[k]?<select required name={k} className={input}>
            {k!=='day' && <option value="">Pilih…</option>}
            {lists[k].map(v=>Array.isArray(v)?<option key={v[0]} value={v[0]}>{v[1]}</option>:<option key={v}>{v}</option>)}
          </select>:['due','date','sentAt'].includes(k)?
            <input required type={k==='sentAt'?'datetime-local':'date'} name={k} className={input}
              max={k==='due'?undefined:k==='sentAt'?today():today().slice(0,10)} />:
            <textarea required name={k} className={input} maxLength={['reference','person'].includes(k)?191:2000} rows={2}/>}
        </label>;
      })}</div>
      {error && <p role="alert" className="text-rose-600">{error}</p>}
      <button className={btn} disabled={busy}>Simpan rekod</button>
    </form>:<p>Hanya pegawai kes atau Pengarah boleh merekod tindakan. <Link to="/cases" className="underline">Semak tugasan</Link></p>}
    {r.events.some(e=>e.kind==='report' || e.kind==='register') && <div className="flex flex-wrap gap-2">
      {r.events.filter(e=>e.kind==='report' || e.kind==='register').map(e=>
        <button className="underline text-indigo-500" key={e.id} onClick={()=>printSummary(r,e)}>
          {e.kind==='report'?'Cetak ringkasan hari '+e.details.day:'Cetak rekod amaran'}
        </button>)}
    </div>}
    <h3 className="font-bold">Sejarah susulan ({r.events.length})</h3>
    {r.events.slice().reverse().map(e=><div key={e.id} className="border-l-2 pl-3 border-indigo-400">
      <b>#{e.id} · {names[e.kind]}</b><p className="text-xs mb-1">{stamp(e.recordedAt)} · {e.actor}</p>
      {e.counsellor && <p>{e.counsellor} · {e.referralStatus}</p>}
      {Object.entries(e.details).map(([k,v])=>k==='counsellorId'?null:<p className="whitespace-pre-wrap" key={k}>{fields[k]} · {v===true?'Ya':v}</p>)}
    </div>)}
  </article>;
}

export function Counselling(){
  const {data,error,refresh}=useData('/followup/referrals');
  const [msg,warn]=useState('');
  async function save(e,r){
    e.preventDefault();
    const form=e.currentTarget;
    try {
      await API.post('/followup/referrals/'+r.id,{...Object.fromEntries(new FormData(form)),version:r.notes[0]?.id || 0});
      form.reset();warn('');await refresh();
    } catch(err){warn(err.response?.data?.message || 'Sila cuba lagi.');}
  }
  return <div className="max-w-3xl mx-auto space-y-4">
    <h1 className="text-2xl font-bold">Rujukan kaunseling</h1>
    <p>Catatan sesi hanya boleh dilihat oleh kaunselor yang ditugaskan. Pegawai kes boleh menyemak status rujukan.</p>
    {(error || msg) && <p role="alert">{error || msg}</p>}
    {data?.length===0 && <div className={panel}><EmptyState title="Belum ada rujukan">Rujukan yang ditugaskan kepada anda akan dipaparkan di sini.</EmptyState></div>}
    {data?.map(r=><section key={r.id} className={panel+' text-sm break-words'}>
      <h2 className="font-bold">#{r.reportId} · {r.details.person} · {r.details.target} · {r.status}</h2>
      <p>{stamp(r.recordedAt)} · {r.sender}</p><p>{r.details.reason}</p>
      {r.status!=='Selesai' && <form className="space-y-3" onSubmit={e=>save(e,r)}>
        <label className="block">Status sesi<select name="status" className={input}>
          {['Dalam bimbingan','Susulan','Selesai'].map(s=><option key={s}>{s}</option>)}</select></label>
        <label className="block">Catatan sulit<textarea name="note" required maxLength={2000} className={input}/></label>
        <button className={btn}>Simpan sesi</button>
      </form>}
      {r.notes.map(n=><div key={n.id} className="border-l-2 pl-3">
        <b>{stamp(n.recordedAt)} · {n.status}</b><p className="whitespace-pre-wrap">{n.privateNote}</p>
      </div>)}
    </section>)}
  </div>;
}

function printSummary(row,entry){
  const view=window.open('','_blank');
  if (!view) return window.alert('Benarkan tetingkap baharu untuk mencetak.');
  view.opener=null;
  const doc=view.document;
  const report=entry.kind==='report';
  doc.title='KVA - Kes '+row.id;
  doc.body.style.cssText='font:14px/1.5 Arial,sans-serif;margin:32px;white-space:pre-wrap;overflow-wrap:anywhere';
  function add(tag,value){
    const element=doc.createElement(tag);
    element.textContent=value;
    doc.body.appendChild(element);
  }
  add('b','KOLEJ VOKASIONAL ARAU · SULIT');
  add('h1',report?'Ringkasan laporan hari '+entry.details.day:'Rekod amaran');
  add('b',report?'Rujukan dalaman sahaja. Gunakan Lampiran D untuk pelaporan rasmi.':
    'Rujukan dalaman sahaja. Surat rasmi dijana melalui SSDM MOEIS.');
  add('p','#'+row.id+' · '+row.student+' · '+row.studentId);
  add('p',row.offence+' · '+stamp(row.occurredAt)+' MYT · '+row.location);
  const events=report?[entry]:row.events.slice(row.events.map(e=>e.kind).lastIndexOf('propose'))
    .filter(e=>['propose','approve','register','delivery'].includes(e.kind));
  for(const e of events){
    add('h3',names[e.kind]+' · '+stamp(e.recordedAt)+' MYT · '+e.actor);
    for (const [key,value] of Object.entries(e.details)) add('p',fields[key]+' · '+(value===true?'Ya':value));
  }
  view.focus();
  view.print();
}
