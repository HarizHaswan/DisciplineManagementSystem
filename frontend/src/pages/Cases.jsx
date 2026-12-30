import CaseLinks from '../components/CaseLinks';
import {useConfirm} from '../components/Confirmation';
import {titleFor,namesFor} from './Participants';
import EmptyState from '../components/EmptyState';
import { useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { RefreshCw, CheckCircle2, ClipboardList, UserRound, Inbox } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { CaseStatus, Overview, Evidence } from './CaseOverview';
import { myTime as stamp } from './Lampiran';

const labels = {
  rate:'Nilai tahap kesalahan', assign:'Tetapkan pegawai', note:'Catatan siasatan', ask:'Minta penjelasan',
  reply:'Jawapan pelapor', confirm:'Sahkan kes', reject:'Tidak sahkan kes',
  action:'Rekod tindakan', close:'Tutup kes', correct:'Catatan pembetulan', reopen:'Buka Semula Kes',
};
const states = ['Baharu','Dalam Siasatan','Perlu Penjelasan','Disahkan','Tidak Disahkan','Ditutup'];
const days = date => Math.floor((Date.now()-Date.parse(date))/86400000);
const field = 'rounded-lg p-2.5 text-sm border border-slate-400/40 w-full min-w-0';
const panel = 'glass rounded-2xl border border-slate-400/25 p-5 min-w-0';
const button = 'bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg text-white font-semibold text-sm py-2.5 px-4';
const roles = user => user.appointments.filter(x=>['KU_DISIPLIN','KJ_HEP','TPSA'].includes(x))
  .map(x=>x.replaceAll('_',' ')).join(' · ');

export default function Cases(){
  const { user } = useAuth();
  const [data,setData] = useState(null);
  const [filter,setFilter] = useState('open');
  const [search,setSearch] = useState('');
  const [owner,setOwner] = useState('');
  const [state,setState] = useState('');
  const [expanded,expand]=useState(false);
  const [age,setAge] = useState('');
  const [params,setParams]=useSearchParams();
  const selected=Number(params.get('id'));
  const select=id=>setParams(id?{id}:{},{replace:true});
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);

  function track(id,closed){
    setFilter(closed?'closed':'open');
    setState(''); setOwner(''); setSearch(''); setAge(''); select(id);
  }

  async function refresh(){
    setBusy(true);
    try {
      setData((await API.get('/cases')).data);
      setError('');
    } catch { setError('Gagal memuatkan kes. Semak akses dan cuba lagi.'); }
    finally { setBusy(false); }
  }
  useEffect(()=>{refresh();},[]);
  const cases = data?.cases || [];
  const linked=cases.find(c=>c.id===selected);
  useEffect(()=>{
    if(linked) setFilter(f=>linked.status==='Ditutup'?'closed':f==='closed'?'open':f);
  },[linked?.id,linked?.status]);
  const tabs = [
    ['open','Kes terbuka',Inbox,r=>r.status!=='Ditutup'],
    ['new','Belum ditugaskan',ClipboardList,r=>!r.ownerId],
    ['mine','Tugasan saya',UserRound,r=>r.ownerId===user.id && r.status!=='Ditutup'],
    ['closed','Ditutup',CheckCircle2,r=>r.status==='Ditutup'],
  ];
  const visible = cases.filter(tabs.find(t=>t[0]===filter)[3]).filter(r=>
    (!owner || String(r.ownerId)===owner) && (!state || r.status===state) &&
    (!age || days(r.submittedAt)>=Number(age)) &&
    ('#'+r.id+' '+namesFor(r)+' '+r.offence+' '+r.location).toLowerCase().includes(search.trim().toLowerCase()));
  const current = visible.find(r=>r.id===selected) || (selected && !linked ? null : visible[0]);
  useEffect(()=>{
    if(current?.id===selected && matchMedia('(max-width:1279px)').matches)
      document.getElementById('case-details')?.scrollIntoView({block:'start'});
  },[selected,current?.id]);
  return <div className="space-y-5">
    <header className="flex items-center justify-between gap-3 flex-wrap">
      <div><p className="font-semibold text-xs tracking-widest text-indigo-500">{roles(user)}</p>
        <h1 className="text-2xl font-bold mt-1">Pengurusan kes</h1></div>
      <button onClick={refresh} disabled={busy} className="flex gap-2 items-center text-sm"><RefreshCw size={15}/> Muat semula</button>
    </header>
    {error && <p role="alert">{error}</p>}
    <div className="metric-tabs grid grid-cols-2 md:grid-cols-4 gap-3">
      {tabs.map(([key,title,Icon,test])=><button key={key} aria-pressed={key===filter}
        onClick={()=>{setFilter(key);setOwner('');setSearch('');setState('');setAge('');select(null);}}
        className={'text-left p-4 rounded-2xl border border-slate-400/25 '+(key===filter?'bg-[#17275b] text-white':'glass')}>
        <Icon size={18} className="float-right opacity-70"/><strong className="block text-2xl">{cases.filter(test).length}</strong>
        <span className="text-sm">{title}</span>
      </button>)}
    </div>
    <div className="case-filters" data-expanded={expanded}>
      <input aria-label="Cari kes" type="search" className={field} placeholder="No. kes, pelajar atau tempat" value={search} onChange={e=>setSearch(e.target.value)}/>
      <button aria-expanded={expanded} onClick={()=>expand(!expanded)} className="glass text-sm font-semibold px-3 rounded-xl">
        Penapis {[state,owner,age].filter(Boolean).length || ''} {expanded?'−':'+'}
      </button>
      <select className={field} aria-label="Status" value={state} onChange={e=>setState(e.target.value)}>
        <option value="">Semua status</option>
        {states.filter(s=>filter==='closed'?s==='Ditutup':s!=='Ditutup').map(s=><option key={s}>{s}</option>)}
      </select>
      <select aria-label="Pegawai" className={field} value={owner} onChange={e=>setOwner(e.target.value)}>
        <option value="">Semua pegawai</option>
        {[...new Map(cases.filter(r=>r.ownerId).map(r=>[r.ownerId,r.owner]))].map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select>
      <select aria-label="Tempoh" className={field} value={age} onChange={e=>setAge(e.target.value)}>
        <option value="">Semua tempoh</option>
        {[1,3,7].map(n=><option key={n} value={n}>{n} hari atau lebih</option>)}
      </select>
    </div>
    {!current ? <div className={panel}>{busy?'Memuatkan…':<EmptyState icon={Inbox} title="Tiada kes dalam senarai ini">{cases.length?'Pilih status atau penapis lain untuk melihat kes.':'Laporan baharu akan muncul di sini untuk ditugaskan kepada pegawai.'}</EmptyState>}</div> :
      <div className="grid gap-4 xl:grid-cols-[minmax(270px,1fr)_minmax(0,2.5fr)] items-start">
        <div className="space-y-2 max-h-72 xl:sticky xl:top-4 xl:max-h-[75vh] overflow-y-auto">
          {visible.map(r=><button key={r.id} aria-current={r===current} onClick={()=>select(r.id)}
            className={'block w-full rounded-xl text-left p-4 border space-y-1 '+(r===current?'border-indigo-500 bg-indigo-500/10':'border-slate-400/25')}>
            <div className="flex items-center gap-2 flex-wrap text-xs font-semibold">#{r.id} <CaseStatus row={r}/> <span className="ml-auto">{days(r.submittedAt)} hari</span></div>
            <div className="font-bold text-sm">{titleFor(r)}</div>
            <p className="text-sm truncate">{r.offence}</p>
            <p className="text-xs opacity-75">{r.owner || 'Belum ditugaskan'}</p>
          </button>)}
        </div>
        <Detail key={current.id+'-'+current.revision} student={current.id===selected?params.get('student'):null} row={current} track={track} officers={data.officers} user={user} refresh={refresh}/>
      </div>}
  </div>;
}

function Detail({row:r,student,track,officers,user,refresh}){
  const ask=useConfirm();
  const [detail,show] = useState(null);
  const [error,warn] = useState('');
  const [busy,setBusy] = useState(false);

  const path = '/cases/'+r.id;
  useEffect(()=>{
    const controller=new AbortController();
    API.get(path,{signal:controller.signal}).then(res=>{
      if (!controller.signal.aborted) { show(res.data); warn(''); }
    }).catch(()=>{
      if (!controller.signal.aborted) warn('Gagal memuatkan sejarah kes.');
    });
    return ()=>controller.abort();
  },[path,r]);
  const mine = r.ownerId===user.id;
  const closed = r.status==='Ditutup';
  const ku = user.appointments.includes('KU_DISIPLIN');
  const options = [];
  if (!closed && mine) {
    if(r.status==='Disahkan'||r.participants?.some(p=>p.recordId)) options.push('action');
    if(r.outcome) options.push('close');
    options.push('note');
    if(r.status==='Dalam Siasatan') options.push('ask','confirm','reject');
  }
  if(!closed) options.push('assign');
  if(r.ownerId && (mine || ku)) options.push('correct');
  if((mine || ku) && (r.recordId || r.participants?.some(p=>p.recordId))) options.push('rate');
  if(closed && ku) options.push('reopen');
  const [choice,choose] = useState(!closed && mine && !r.outcome?'note':options[0]);
  const corrections=detail?.events.filter(e=>e.actionCode==='correct') || [];
  async function submit(e){
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const payload = {action:choice,revision:r.revision,note:form.get('note')};
    if(choice==='rate') payload.severity=form.get('severity');
    if(form.has('studentId')) payload.studentId=form.get('studentId');
    const selected=r.participants?.find(p=>p.studentId===payload.studentId);
    if(choice==='assign') payload.ownerId=Number(form.get('owner'));
    const effects={
      reopen:'Keputusan individu, pegawai dan tarikh akhir SOP dikekalkan.',
      confirm:'Satu rekod disiplin akan diwujudkan untuk pelajar ini.',
      reject:'Tiada rekod disiplin akan diwujudkan untuk pelajar ini.',
      close:'Intervensi, kaunseling dan laporan SOP yang belum selesai masih perlu disusuli.',
      rate:'Tahap '+payload.severity+' akan direkodkan dalam sejarah kes. Hukuman sedia ada dikekalkan.'
    };
    if(effects[choice] && !await ask('Kes #'+r.id+' · '+(selected?selected.student+' · '+selected.studentId:titleFor(r))+'\n'+effects[choice],labels[choice])) return;
    setBusy(true);
    try {
      await API.post(path,payload);
      await refresh();
      if(['close','reopen','assign'].includes(choice)) track(r.id,choice==='close');
    } catch(err) {
      warn(err.response?.status===409?'Kes telah berubah. Muat semula sebelum meneruskan.':'Tindakan gagal. Semak pegawai, catatan dan akses anda.');
    } finally { setBusy(false); }
  }

  useEffect(()=>{
    if(detail && student && matchMedia('(max-width:1279px)').matches)
      document.getElementById('case-details')?.scrollIntoView({block:'start'});
  },[!!detail,student]);
  return <article id="case-details" className={panel+' space-y-4 text-sm break-words'}>
    <div>
      <div className="flex flex-wrap items-center gap-2 font-bold">Kes #{r.id} <CaseStatus row={r}/>
        {r.outcome && r.outcome!==r.status && <span>· {r.outcome}</span>}
      </div>
      <h2 className="text-lg font-bold mt-1">{r.offence}</h2>
      <p className="text-xs mt-1">{r.code} · {stamp(r.occurredAt)} MYT · {r.location}</p>
      {detail && <Overview row={r} detail={detail}/>}
      <CaseLinks id={r.id} student={student}/>
    </div>
    <details open={!r.ownerId} className="border-y border-slate-400/25 py-3 space-y-3">
      <summary className="font-semibold">Laporan asal · {r.reporter}</summary>
    <dl className="grid sm:grid-cols-2 gap-3 text-xs">
      {Object.entries({'Kejadian (MYT)':stamp(r.occurredAt),'Tempat':r.location,'Pelapor':r.reporter,
        'Dihantar (MYT)':stamp(r.submittedAt),'Pegawai':r.owner || 'Belum ditugaskan','Rekod disiplin':r.participants?r.participants.filter(p=>p.recordId).length:r.recordId?'#'+r.recordId:'—'})
        .map(([label,value])=><div key={label}><dt className="opacity-70">{label}</dt><dd className="font-semibold mt-1">{value}</dd></div>)}
    </dl>
    <p className="whitespace-pre-wrap">{r.description}</p>
    </details>
    {corrections.length>0 && <aside className="border-l-4 border-amber-500 pl-3">
      <b>Pembetulan terkini</b>
      <p className="whitespace-pre-wrap">{corrections[0].note}</p>
      <small>{corrections[0].actor} · {stamp(corrections[0].happenedAt)}</small>
    </aside>}
    {detail && <Evidence files={detail.files} warn={warn}/>}
    {error && <p role="alert" className="text-rose-600">{error}</p>}
    {detail && options.length>0 && <form onSubmit={submit} className="space-y-3 rounded-xl bg-indigo-500/5 p-4">
      <label className="block font-semibold">Tindakan
        <select className={field} value={choice} onChange={e=>choose(e.target.value)}>
          {options.map(o=><option key={o} value={o}>{labels[o]}</option>)}
        </select>
      </label>
      {r.participants && ['confirm','reject','action','rate'].includes(choice) && <label className="block">Pelajar
        <select key={choice} name="studentId" className={field} required defaultValue="">
          <option value="">Pilih pelajar</option>
          {r.participants.filter(p=>p.involvement==='suspect' && (['action','rate'].includes(choice)?p.recordId:!p.outcome))
            .map(p=><option key={p.studentId} value={p.studentId}>{p.student} · {p.studentId}</option>)}
        </select>
      </label>}
      {choice==='assign' && <select aria-label="Pegawai bertugas" name="owner" required className={field} defaultValue={mine?'':user.id}>
        <option value="">Pilih pegawai</option>
        {officers.filter(o=>o.id!==r.ownerId).map(o=><option key={o.id} value={o.id}>{o.id===user.id?'Saya':o.name} · {roles(o)}</option>)}
      </select>}
      {choice==='rate' && <label className="block">Tahap kesalahan
        <select className={field} name="severity" required defaultValue="">
          <option value="">Pilih tahap</option>{['Ringan','Sederhana','Berat'].map(v=><option key={v}>{v}</option>)}
        </select>
        <span className="text-xs">Rujuk seksyen 11.3. Pertimbangkan kesan, pengulangan dan tindakan terdahulu. Nyatakan alasan dalam catatan. Penilaian ini tidak mengubah hukuman.</span>
      </label>}
      {choice==='reopen' && <p>Keputusan individu dan tarikh akhir SOP dikekalkan. Tindakan ini direkodkan dalam sejarah kes.</p>}
      {choice==='correct' && <p>Laporan asal dikekalkan. Pembetulan akan dipaparkan kepada pegawai dalam sejarah kes.</p>}
      <label className="block">{choice==='reopen'?'Sebab membuka semula kes':choice==='correct'?'Butiran pembetulan':choice==='ask'?'Soalan kepada pelapor':'Catatan dalaman'}
        <textarea name="note" key={choice} className={field} maxLength={4000} required={choice!=='assign'||!!r.ownerId} rows={3}
          placeholder={!r.ownerId?'Catatan pilihan':'Nyatakan tindakan atau sebab keputusan'} />
      </label>
      <button disabled={busy} className={button}>{busy?'Menyimpan…':choice==='reopen'?labels.reopen:'Simpan tindakan'}</button>
    </form>}
    <details className="space-y-3">
      <summary className="font-bold">Sejarah kes ({(detail?.events.length || 0)+1})</summary>
    {detail?.events.map(event=><div className="border-l-2 border-indigo-400 pl-3" key={event.revision}>
      <strong>{event.actionCode.startsWith('rate:')?'Tahap kesalahan · '+event.actionCode.slice(5):labels[event.actionCode]}{event.subject && ' · '+event.subject+' · '+event.studentId}{event.actionCode==='assign'?' · '+event.owner:''}</strong>
      <p className="text-xs opacity-75">{stamp(event.happenedAt)} · {event.actor} · {event.status}</p>
      <p className="whitespace-pre-wrap">{event.note}</p>
    </div>)}
    <p className="text-xs opacity-75">{stamp(r.submittedAt)} · Laporan diterima daripada {r.reporter}</p>
    </details>
  </article>;
}
