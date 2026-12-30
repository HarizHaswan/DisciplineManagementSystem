export const roles = {suspect:'Pelajar disyaki',victim:'Mangsa',witness:'Saksi'};
export const titleFor = r=>r.participants ? r.participants.length+' pelajar terlibat' : r.student;
export const namesFor = r=>(r.participants || [r]).map(p=>p.student+' '+p.studentId).join(' ');
export const studentViews = r=>r.participants?.map(p=>({...r,...p})) || [r];

export default function Participants({row}) {
  if (!row.participants) return null;
  return <ul className="my-3 divide-y divide-slate-400/20 rounded-xl bg-indigo-500/5 px-3">
    {row.participants.map(p=><li key={p.studentId} className="py-2">
      <strong>{p.student}</strong> · {p.studentId}
      <p>{roles[p.involvement]}{p.involvement==='suspect' && ' · '+(p.outcome || 'Menunggu keputusan')}
        {p.recordId && ' · Rekod #'+p.recordId}</p>
    </li>)}
  </ul>;
}
