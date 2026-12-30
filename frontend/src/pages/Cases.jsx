import Participants, {titleFor,namesFor} from './Participants';
import EmptyState from '../components/EmptyState';
import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { RefreshCw, Paperclip, CheckCircle2, ClipboardList, UserRound, Inbox } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { download } from './Reports';

const labels = {
  assign:'Tetapkan pegawai', note:'Catatan siasatan', ask:'Minta penjelasan',
  reply:'Jawapan pelapor', confirm:'Sahkan kes', reject:'Tidak sahkan kes',
  action:'Rekod tindakan', close:'Tutup kes',
};
const states = ['Baharu','Dalam Siasatan','Perlu Penjelasan','Disahkan','Tidak Disahkan','Ditutup'];
const stamp = date => new Date(date).toLocaleString('ms-MY',{
  timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short',
});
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
  const [age,setAge] = useState('');
  const [selected,select] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);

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
  const current = visible.find(r=>r.id===selected) || visible[0];
  return <div className="space-y-5">
    <header className="flex items-center justify-between gap-3 flex-wrap">
      <div><p className="font-semibold text-xs tracking-widest text-indigo-500">{roles(user)}</p>
        <h1 className="text-2xl font-bold mt-1">Pengurusan kes</h1></div>
      <button onClick={refresh} disabled={busy} className="flex gap-2 items-center text-sm"><RefreshCw size={15}/> Muat semula</button>
    </header>
    {error && <p role="alert">{error}</p>}
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      {tabs.map(([key,title,Icon,test])=><button key={key} aria-pressed={key===filter}
        onClick={()=>{setFilter(key);setOwner('');setSearch('');setState('');setAge('');select(null);}}
        className={'text-left p-4 rounded-2xl border border-slate-400/25 '+(key===filter?'bg-[#17275b] text-white':'glass')}>
        <Icon size={18} className="float-right opacity-70"/><strong className="block text-2xl">{cases.filter(test).length}</strong>
        <span className="text-sm">{title}</span>
      </button>)}
    </div>
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <input aria-label="Cari kes" type="search" className={field} placeholder="No. kes, pelajar atau tempat" value={search} onChange={e=>setSearch(e.target.value)}/>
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
      <div className="grid gap-4 xl:grid-cols-[minmax(260px,2fr)_3fr] items-start">
        <div className="space-y-2 max-h-72 xl:max-h-[70vh] overflow-y-auto">
          {visible.map(r=><button key={r.id} onClick={()=>select(r.id)}
            className={'block w-full rounded-xl text-left p-4 border space-y-1 '+(r===current?'border-indigo-500 bg-indigo-500/10':'border-slate-400/25')}>
            <div className="text-xs font-semibold text-indigo-500">#{r.id} · {r.status} · {days(r.submittedAt)} hari</div>
            <div className="font-bold text-sm">{titleFor(r)}</div>
            <p className="text-sm truncate">{r.offence}</p>
            <p className="text-xs opacity-75">{r.owner || 'Belum ditugaskan'}</p>
          </button>)}
        </div>
        <Detail key={current.id+'-'+current.revision} row={current} officers={data.officers} user={user} refresh={refresh}/>
      </div>}
  </div>;
}

function Detail({row:r,officers,user,refresh}){
  const [detail,show] = useState(null);
  const [error,warn] = useState('');
  const [busy,setBusy] = useState(false);
  const [choice,choose] = useState('assign');
  const path = '/cases/'+r.id;
  useEffect(()=>{
    API.get(path).then(res=>show(res.data)).catch(()=>warn('Gagal memuatkan sejarah kes.'));
  },[path]);
  const mine = r.ownerId===user.id;
  const options = ['assign'];
  if (mine) {
    options.push('note');
    if(r.status==='Dalam Siasatan') options.push('ask','confirm','reject');
    if(r.status==='Disahkan'||r.participants?.some(p=>p.recordId)) options.push('action');
    if(r.outcome) options.push('close');
  }
  async function submit(e){
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const payload = {action:choice,revision:r.revision,note:form.get('note')};
    if(form.has('studentId')) payload.studentId=form.get('studentId');
    const selected=r.participants?.find(p=>p.studentId===payload.studentId);
    if(choice==='assign') payload.ownerId=Number(form.get('owner'));
    if(['confirm','reject','close'].includes(choice) &&
       !window.confirm(labels[choice]+' #'+r.id+' untuk '+(selected?selected.student+' · '+selected.studentId:titleFor(r))+'?'+(choice==='confirm'?' Satu rekod disiplin akan diwujudkan.':''))) return;
    setBusy(true);
    try {
      await API.post(path,payload);
      await refresh();
    } catch(err) {
      warn(err.response?.status===409?'Kes telah berubah. Muat semula sebelum meneruskan.':'Tindakan gagal. Semak pegawai, catatan dan akses anda.');
    } finally { setBusy(false); }
  }

  return <article className={panel+' space-y-4 text-sm break-words'}>
    <div>
      <p className="text-indigo-500 font-bold">#{r.id} · {r.status}{r.status==='Ditutup' && ' · '+r.outcome}</p>
      <h2 className="text-lg font-bold mt-1">{titleFor(r)}{!r.participants && ' · '+r.studentId}</h2>
      <Participants row={r}/>
      <p>{r.code} · {r.offence}</p>
    </div>
    <dl className="grid sm:grid-cols-2 gap-3 text-xs">
      {Object.entries({'Kejadian (MYT)':stamp(r.occurredAt),'Tempat':r.location,'Pelapor':r.reporter,
        'Dihantar (MYT)':stamp(r.submittedAt),'Pegawai':r.owner || 'Belum ditugaskan','Rekod disiplin':r.participants?r.participants.filter(p=>p.recordId).length:r.recordId?'#'+r.recordId:'—'})
        .map(([label,value])=><div key={label}><dt className="opacity-70">{label}</dt><dd className="font-semibold mt-1">{value}</dd></div>)}
    </dl>
    <p className="whitespace-pre-wrap">{r.description}</p>
    <Link className="block text-indigo-500 font-bold" to={'/followup?id='+r.id}>Intervensi, amaran dan SOP 1:3:7 →</Link>
    {detail?.files.map(file=><button key={file.id} className="flex items-center gap-2 underline break-all" onClick={()=>download(file,warn)}><Paperclip size={16}/>{file.fileName}</button>)}
    {error && <p role="alert" className="text-rose-600">{error}</p>}
    {detail && r.status!=='Ditutup' && <form onSubmit={submit} className="space-y-3 rounded-xl bg-indigo-500/5 p-4">
      <label className="block font-semibold">Tindakan
        <select className={field} value={choice} onChange={e=>choose(e.target.value)}>
          {options.map(o=><option key={o} value={o}>{labels[o]}</option>)}
        </select>
      </label>
      {r.participants && ['confirm','reject','action'].includes(choice) && <label className="block">Pelajar
        <select key={choice} name="studentId" className={field} required defaultValue="">
          <option value="">Pilih pelajar</option>
          {r.participants.filter(p=>p.involvement==='suspect' && (choice==='action'?p.recordId:!p.outcome))
            .map(p=><option key={p.studentId} value={p.studentId}>{p.student} · {p.studentId}</option>)}
        </select>
      </label>}
      {choice==='assign' && <select aria-label="Pegawai bertugas" name="owner" required className={field} defaultValue={mine?'':user.id}>
        <option value="">Pilih pegawai</option>
        {officers.filter(o=>o.id!==r.ownerId).map(o=><option key={o.id} value={o.id}>{o.id===user.id?'Saya':o.name} · {roles(o)}</option>)}
      </select>}
      <label className="block">{choice==='ask'?'Soalan kepada pelapor':'Catatan dalaman'}
        <textarea name="note" key={choice} className={field} maxLength={4000} required={choice!=='assign'||!!r.ownerId} rows={3}
          placeholder={!r.ownerId?'Catatan pilihan':'Nyatakan tindakan atau sebab keputusan'} />
      </label>
      <button disabled={busy} className={button}>{busy?'Menyimpan…':'Simpan tindakan'}</button>
    </form>}
    <h3 className="font-bold">Sejarah kes</h3>
    {detail?.events.map(event=><div className="border-l-2 border-indigo-400 pl-3" key={event.revision}>
      <strong>{labels[event.actionCode]}{event.subject && ' · '+event.subject+' · '+event.studentId}{event.actionCode==='assign'?' · '+event.owner:''}</strong>
      <p className="text-xs opacity-75">{stamp(event.happenedAt)} · {event.actor} · {event.status}</p>
      <p className="whitespace-pre-wrap">{event.note}</p>
    </div>)}
    <p className="text-xs opacity-75">{stamp(r.submittedAt)} · Laporan diterima daripada {r.reporter}</p>
  </article>;
}
