import {myDate as format} from '../services/myTime';
import {useConfirm} from '../components/Confirmation';
import { useEffect, useRef, useState } from 'react';
import { CalendarClock, LockKeyhole, RefreshCw } from 'lucide-react';
import API from '../services/api';
import { myTime } from './Lampiran';

const base='/followup/referrals';
const localNow=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,16);

const dayOf=d=>new Date(Date.parse(d)+8*3600000).toISOString().slice(0,10);
const panel='glass rounded-2xl p-5 min-w-0 space-y-4 text-sm';
const input='block w-full min-w-0 rounded-lg p-2.5 text-sm border border-slate-400/40';
const states=['Baharu','Dalam bimbingan','Susulan','Selesai'];
const tones=['bg-blue-100 text-blue-900','bg-indigo-100 text-indigo-900','bg-amber-100 text-amber-900','bg-emerald-100 text-emerald-900'];
const tabs=['Semua rujukan','Rujukan baharu','Dalam bimbingan','Susulan','Selesai','Lewat susulan'];
const due=r=>r.status!=='Selesai' && r.notes[0]?.nextDate;
const late=(r,today)=>due(r) && due(r)<today;

function Status({value}){
  return <span className={'inline-block rounded-full px-2.5 py-1 font-semibold text-xs '+tones[states.indexOf(value)]}>{value}</span>;
}

export default function Counselling(){
  const [rows,setRows]=useState([]);
  const [tab,setTab]=useState(0);
  const [selected,select]=useState(null);
  const [search,setSearch]=useState('');
  const [programme,setProgramme]=useState('');
  const [date,setDate]=useState('');
  const [busy,setBusy]=useState(true);
  const [message,notify]=useState('');
  const [today,setToday]=useState(()=>localNow().slice(0,10));
  const request=useRef(0);
  async function refresh(saved){
    const n=++request.current;
    setBusy(true);
    try{
      const {data}=await API.get(base);
      if(n!==request.current) return;
      setRows(data);
      setToday(localNow().slice(0,10));
      if(saved){setTab(0);select(saved);notify('Sesi disimpan.');}
      else notify('');
    }catch{
      notify(saved?'Sesi disimpan. Muat semula untuk menyemak rekod.':'Gagal memuatkan rujukan. Semak akses anda.');
      setRows([]);
    }finally{if(n===request.current) setBusy(false);}
  }
  useEffect(()=>{
    refresh();
    const timer=setInterval(()=>setToday(localNow().slice(0,10)),60000);
    return ()=>{clearInterval(timer);request.current++;};
  },[]);
  const upcoming=rows.filter(r=>due(r) && due(r)<=new Date(Date.parse(today)+7*86400000).toISOString().slice(0,10))
    .sort((a,b)=>due(a).localeCompare(due(b)));
  const matches=(r,i)=>i===0 || (i===5?late(r,today):r.status===states[i-1]);
  const visible=rows.filter(r=>matches(r,tab) && (!programme || programme===r.programme) &&
    (!date || date===dayOf(r.recordedAt)) &&
    ['#'+r.reportId,r.details.person,r.student,r.studentNumber].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const row=visible.find(r=>r.id===selected) || visible[0];
  function filter(i){
    setTab(i);select(null);setSearch('');setProgramme('');setDate('');notify('');
  }
  return <div className="space-y-5">
    <header className="flex flex-wrap gap-3 justify-between items-center">
      <div><p className="font-semibold text-xs tracking-widest text-indigo-500">KAUNSELOR</p>
        <h1 className="text-2xl font-bold mt-1">Rujukan kaunseling</h1></div>
      <button className="flex items-center gap-2 text-sm" disabled={busy} onClick={()=>refresh()}><RefreshCw size={15}/> Muat semula</button>
    </header>
    <div className="metric-tabs grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
      {tabs.map((label,i)=><button key={label} aria-pressed={tab===i} onClick={()=>filter(i)}
        className={'text-left rounded-2xl p-4 border border-slate-400/20 '+(tab===i?'bg-[#17275b] text-white':'glass')}>
        <strong className="block text-2xl">{rows.filter(r=>matches(r,i)).length}</strong>
        <span className="text-sm">{label}</span>
      </button>)}
    </div>
    {!!upcoming.length && <details className="glass rounded-xl p-4 text-sm">
      <summary className="font-semibold">Peringatan sesi · {upcoming.filter(r=>late(r,today)).length} lewat · {upcoming.filter(r=>due(r)===today).length} hari ini · {upcoming.filter(r=>due(r)>today).length} dalam 7 hari akan datang</summary>
      {upcoming.map(r=><button key={r.id} className="block mt-3 text-left hover:underline" onClick={()=>{filter(0);select(r.id);}}>
        {format(due(r))} · Kes #{r.reportId} · {r.student || r.details.person}
      </button>)}
    </details>}
    <p className="flex items-center gap-2 text-xs"><LockKeyhole size={15} className="shrink-0"/> Hanya kaunselor yang ditugaskan boleh membaca catatan sulit. Pegawai kes boleh menyemak status rujukan.</p>
    <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_auto] items-end text-xs">
      <label>Carian<input className={input} type="search" placeholder="Nama, no. pelajar atau no. kes" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <label>Program / Kursus<select className={input} value={programme} onChange={e=>setProgramme(e.target.value)}>
        <option value="">Semua program</option>{[...new Set(rows.map(r=>r.programme).filter(Boolean))].sort().map(p=><option key={p}>{p}</option>)}
      </select></label>
      <label>Tarikh rujukan<input type="date" className={input} value={date} onChange={e=>setDate(e.target.value)}/></label>
      <button className="p-3 font-semibold" onClick={()=>filter(0)}>Set semula</button>
    </div>
    {message && <p role="status">{message}</p>}
    {!row?<div className={panel}>{busy?'Memuatkan…':rows.length?'Tiada rujukan sepadan.':'Belum ada rujukan.'}</div>:
    <div className="grid xl:grid-cols-[minmax(280px,1fr)_minmax(0,2fr)] gap-4 items-start">
      <div className="max-h-64 xl:max-h-[70vh] overflow-auto space-y-2">
        {visible.map(r=><button key={r.id} onClick={()=>{select(r.id);notify('');}} aria-current={r===row}
          className={'block w-full rounded-xl border p-4 text-left space-y-2 text-xs '+(r===row?'border-indigo-500 bg-indigo-500/10':'border-slate-400/25')}>
          <div className="flex gap-2 justify-between items-center flex-wrap">Kes #{r.reportId} · {r.details.target}<Status value={r.status}/></div>
          <strong className="block text-sm break-words">{r.student || r.details.person}</strong>
          <p>{r.studentNumber} · {r.notes.length} sesi</p>
          {due(r) && <p className={'font-semibold '+(late(r,today)?'text-rose-600':'')}>{late(r,today)?'Lewat susulan':'Sesi seterusnya'} · {format(due(r))}</p>}
        </button>)}
      </div>
      <section className={panel+' break-words'}>
        <div className="flex items-center gap-3 justify-between flex-wrap">
          <b>Kes #{row.reportId} · Rujukan #{row.id} · {row.details.target}</b><Status value={row.status}/>
        </div>
        <div><h2 className="text-lg font-bold">{row.student || row.details.person}</h2>
          <p>{[row.studentNumber,row.programme].filter(Boolean).join(' · ')}</p></div>
        <div className="border-l-2 border-indigo-400 pl-3">
          <p className="text-xs mb-1">{myTime(row.recordedAt)} MYT · {row.sender}</p>
          <p className="whitespace-pre-wrap">{row.details.reason}</p>
        </div>
        {due(row) && <p className="flex items-center gap-2"><CalendarClock size={16}/>{late(row,today)?'Lewat susulan':'Sesi seterusnya'} · {format(due(row))}</p>}
        {row.status!=='Selesai' && <Session key={row.id+'-'+row.notes.length} row={row} refresh={refresh} busy={busy}/>}
        <h3 className="font-bold">Sejarah sesi ({row.notes.length})</h3>
        {row.notes.map((n,i)=><details key={n.id} className="rounded-xl border border-slate-400/25 p-3">
          <summary className="font-semibold">Sesi {row.notes.length-i} · {n.status} · {n.sessionAt?myTime(n.sessionAt):'Direkodkan '+myTime(n.recordedAt)} MYT</summary>
          <div className="mt-3 space-y-2">
            <p className="text-xs">{n.sessionAt?'Direkodkan '+myTime(n.recordedAt)+' MYT':'Tarikh dan masa sesi asal tidak direkodkan.'}</p>
            <p className="whitespace-pre-wrap">{n.privateNote}</p>
            {n.nextDate && <p>Tarikh susulan · {format(n.nextDate)}</p>}
          </div>
        </details>)}
      </section>
    </div>}
  </div>;
}

function Session({row,refresh,busy}){
  const ask=useConfirm();
  const [status,setStatus]=useState(row.status==='Baharu'?states[1]:row.status);
  const [now]=useState(localNow);
  const [date,setDate]=useState(now.slice(0,10));
  const [error,warn]=useState('');
  const [saving,setSaving]=useState(false);
  async function save(e){
    e.preventDefault();
    const data=Object.fromEntries(new FormData(e.currentTarget));
    if(!data.nextDate) delete data.nextDate;
    if(status==='Selesai' && !await ask('Tamatkan sesi kaunseling untuk '+row.details.person+'? Sesi baharu tidak boleh ditambah selepas ini.','Tamatkan kaunseling')) return;
    warn('');setSaving(true);
    try{
      await API.post(base+'/'+row.id,{...data,status,version:row.notes[0]?.id || 0});
      await refresh(row.id);
    }catch(err){warn(err.response?.data?.message || 'Gagal menyimpan sesi. Semak maklumat dan cuba lagi.');}
    finally{setSaving(false);}
  }
  return <form onSubmit={save} className="rounded-xl bg-indigo-500/5 p-4 space-y-3">
    <h3 className="font-bold">Sesi {row.notes.length+1}</h3>
    <div className="grid sm:grid-cols-2 gap-3">
      <label>Tarikh sesi<input className={input} type="date" name="date" required max={localNow().slice(0,10)} value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label>Masa sesi (MYT)<input className={input} type="time" name="time" required defaultValue={now.slice(11)}/></label>
      <label>Status sesi<select className={input} value={status} onChange={e=>setStatus(e.target.value)}>
        {states.slice(1).map(s=><option key={s}>{s}</option>)}</select></label>
      {status!=='Selesai' && <label>Tarikh sesi seterusnya (pilihan)<input className={input} type="date" name="nextDate"/></label>}
    </div>
    <label className="block">Catatan sulit<textarea className={input} name="note" rows={4} maxLength={2000} required/></label>
    {error && <p role="alert">{error}</p>}
    <button disabled={busy||saving} className="rounded-lg bg-indigo-600 px-4 py-2.5 text-white font-semibold disabled:opacity-50">{saving?'Menyimpan…':'Simpan sesi'}</button>
  </form>;
}
