import {useEffect,useState} from 'react';

import {myDate as formatDay} from '../services/myTime';
export {formatDay};
const localDay=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
export function useDay(){
  const [day,setDay]=useState(localDay);
  useEffect(()=>{
    const timer=setInterval(()=>setDay(localDay()),60000);
    return ()=>clearInterval(timer);
  },[]);
  return day;
}

const styles={
  'Dijadualkan':'bg-blue-100 text-blue-900',
  'Perlu dinilai':'bg-amber-100 text-amber-900',
  'Lewat':'bg-rose-100 text-rose-900',
  'Selesai':'bg-emerald-100 text-emerald-900',
};
export const phase=(due,day)=>due<day?'Lewat':due===day?'Perlu dinilai':'Dijadualkan';
export function Badge({status}){
  return <span className={'inline-block text-xs px-2 py-1 rounded-full font-semibold '+styles[status]}>{status}</span>;
}
export const openPlans=r=>r.events.filter(e=>e.kind==='intervention' && !r.events.some(x=>x.kind==='result' && x.details.interventionId===e.id));
const referrals=r=>r.events.filter(e=>e.kind==='referral' && e.referralStatus!=='Selesai');
export const pending=r=>openPlans(r).length>0 || referrals(r).length>0;

export function Reminders({rows,day,select}){
  const plans=rows.flatMap(r=>openPlans(r).map(e=>({r,e}))).sort((a,b)=>a.e.details.due.localeCompare(b.e.details.due));
  const active=rows.flatMap(r=>referrals(r).map(e=>({r,e})));
  const counts=new Map([['Intervensi',plans.length]]);
  for(const {e} of active){
    const key='Kaunseling · '+e.details.target;
    counts.set(key,(counts.get(key)||0)+1);
  }
  const overdue=plans.filter(({e})=>e.details.due<day).length;
  const today=plans.filter(({e})=>e.details.due===day).length;
  return <details className="glass rounded-xl p-4 text-sm">
    <summary className="font-semibold">Perlu susulan · {rows.filter(pending).length} kes · {plans.length+active.length} aktiviti
      {overdue>0 && <span className="ml-2 text-rose-600">{overdue} intervensi lewat</span>}
      {today>0 && <span className="ml-2 text-amber-700">{today} perlu dinilai hari ini</span>}
    </summary>
    <div className="flex flex-wrap gap-2 my-3">{[...counts].map(([label,n])=>
      <span key={label} className="rounded-lg bg-indigo-500/10 px-3 py-2">{label} <b>{n}</b></span>)}</div>
    <div className="divide-y divide-slate-400/20 max-h-72 overflow-auto">
      {[...plans,...active].map(({r,e})=><button key={e.id} onClick={()=>select(r.id,e.details.studentId || r.studentId)}
        className="flex w-full gap-2 justify-between items-center flex-wrap text-left py-3 hover:underline">
        <span>Kes #{r.id} · {e.details.person} · {e.kind==='referral'?'Kaunseling':e.details.category}</span>
        {e.kind==='referral'?<b>{e.referralStatus}</b>:<span>{formatDay(e.details.due)} <Badge status={phase(e.details.due,day)}/></span>}
      </button>)}
    </div>
  </details>;
}

export function Plans({row,day}){
  const plans=row.events.filter(e=>e.kind==='intervention');
  if(!plans.length) return null;
  return <section className="space-y-2">
    <h3 className="font-bold">Pemantauan intervensi</h3>
    {plans.map(({id,details:d})=>{
      const result=row.events.find(e=>e.kind==='result' && e.details.interventionId===id)?.details;
      return <div key={id} className="p-3 border border-slate-400/25 rounded-xl space-y-1">
        <div className="flex gap-2 items-center flex-wrap justify-between">
          <b>#{id} · {d.category} · {d.person}</b>
          <Badge status={result?'Selesai':phase(d.due,day)}/>
        </div>
        <p className="text-xs">Tarikh susulan · {formatDay(d.due)}</p>
        <details open={!result} className="space-y-2">
        <summary className="font-semibold text-xs">{result?'Pelan dan penilaian':'Pelan tindakan'}</summary>
        <p className="whitespace-pre-wrap">{d.plan}</p>
        {result && <div className="border-l-2 border-indigo-400 pl-3">
          <b>{result.effectiveness || 'Penilaian terdahulu'}</b>
          <p className="whitespace-pre-wrap">{result.evaluation}</p>
          {result.earlyReason && <p>Sebab penilaian awal · {result.earlyReason}</p>}
        </div>}
        </details>
      </div>;
    })}
  </section>;
}
