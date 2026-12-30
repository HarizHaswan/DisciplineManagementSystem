import {myTime,myDate} from '../services/myTime';
import {useConfirm} from '../components/Confirmation';
import {remaining,stageName} from './SopMonitor';
import {useState,useEffect} from 'react';
import API from '../services/api';

const stages={empty:'Belum disediakan',draft:'Draf · Semakan PGB',returned:'Perlu pindaan',verified:'Disahkan PGB',sent:'Penghantaran direkodkan'};
const field='block w-full mt-1 rounded-lg p-2 border border-slate-400/40 font-normal';
const button='bg-indigo-600 text-white rounded-lg px-4 py-2 font-semibold disabled:opacity-50';
const labels={chronology:'Kronologi kes',actions:'Tindakan sekolah',status:'Status terkini'};
const now=()=>new Date(Date.now()+28800000).toISOString().slice(0,16);
export {myTime};
export const pending=r=>r.sop.milestones.find(m=>!m.status.startsWith('Dihantar'));
export function alertText(r){
  const next=pending(r);
  if(!next) return 'Pelaporan Hari 1, 3 dan 7 lengkap. Semak penyelesaian kolej secara berasingan.';
  if(next.day===1) return 'Tindakan segera · Maklumkan PGB dan laporkan segera kepada PPD/JPN.';
  return 'Laporan seterusnya · Hari '+next.day+' · '+next.status+' · '+myTime(next.due)+' MYT';
}

export default function Lampiran({row,user,refresh,source,clock,requested}){
  const ask=useConfirm();
  const [data,set]=useState(null);
  const [day,choose]=useState(pending(row)?.day||7);
  const [error,warn]=useState('');
  const [busy,wait]=useState(false);
  const [notice,notify]=useState('');
  const [counter,reload]=useState(0);
  useEffect(()=>{
    if(requested?.id===row.id){choose(requested.day);warn('');notify('');}
  },[requested,row.id]);
  const path='/followup/sop/'+row.id+'/';
  useEffect(()=>{
    let active=true;
    API.get(path+'1/info').then(r=>{if(active)set(r.data);})
      .catch(()=>{if(active)warn('Gagal memuatkan Lampiran D. Muat semula.');});
    return ()=>{active=false;};
  },[path,source,counter]);
  const doc=data?.documents.find(x=>x.day===day);
  const milestone=row.sop.milestones.find(m=>m.day===day);
  const prepare=user.appointments.includes('KU_DISIPLIN');
  const edit=prepare && ['empty','draft','returned'].includes(doc?.stage);
  const earlier=data?.documents.filter(x=>x.day<day) || [];
  const previous=earlier.filter(x=>x.submission).at(-1);
  async function save(e,action){
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const values=Object.fromEntries(form);
    const payload=action==='draft'?{form:{...values,pictures:form.has('pictures'),files:form.getAll('files').map(Number)}}:values;
    if(action==='verified')payload.reviewed=form.has('reviewed');
    if(action==='sent')payload.confirmed=form.has('confirmed');
    const effects={
      draft:'Draf ini akan tersedia untuk semakan Pengarah.',
      verified:'PDF yang disahkan akan diarkibkan. Penghantaran kepada PPD/JPN perlu dibuat melalui saluran rasmi.',
      returned:'Pegawai perlu meminda dan menyimpan semula draf sebelum pengesahan.',
      sent:'Rekod ini mengesahkan penghantaran yang telah dibuat melalui saluran rasmi. Sistem tidak menghantar laporan.'
    };
    if(!await ask('Lampiran D · Kes #'+row.id+' · Hari '+day+'\n'+effects[action],
      {draft:'Simpan draf',verified:'Sahkan Lampiran D',returned:'Pulangkan draf',sent:'Rekod penghantaran'}[action])) return;
    wait(true);warn('');notify('');
    try{
      await API.post(path+day+'/'+action,{...payload,version:data.version});
      notify('Disimpan · '+stages[action]);set(null);reload(n=>n+1);await refresh();
    }catch(err){warn(err.response?.data?.message||'Gagal menyimpan. Muat semula.');}
    finally{wait(false);}
  }
  async function pdf(preview,receipt=false){
    wait(true);warn('');
    try{
      const r=await API.get(path+day+'/pdf'+(receipt?'?receipt=1':''),{responseType:'blob'});
      const a=document.createElement('a');
      a.href=URL.createObjectURL(r.data);
      if(preview){a.target='_blank';a.rel='noopener';}
      else a.download='Lampiran-D-'+row.id+'-H'+day+(receipt?'-Serahan':'')+'.pdf';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    }catch(err){
      let message='Gagal membuka PDF.';
      try{message=JSON.parse(await err.response.data.text()).message||message;}catch{}
      warn(message);
    }finally{wait(false);}
  }
  return <section className="glass rounded-2xl p-5 space-y-4 text-sm break-words">
    <h2 className="font-bold text-base">Lampiran D · SOP 1:3:7 · Kes #{row.id}</h2>
    <p>{row.offence} · {myTime(row.occurredAt)} MYT · {row.location}</p>
    {error && <p role="alert" className="text-rose-600">{error}</p>}
    {notice && <p role="status" className="text-emerald-700">{notice}</p>}
    {doc && <>
      <div className="grid sm:grid-cols-3 gap-2">{data.documents.map((x,i)=>
        <button key={x.day} disabled={busy} aria-pressed={day===x.day} onClick={()=>{choose(x.day);warn('');notify('');}}
          className="sop-day rounded-xl p-3 border text-left space-y-1 border-slate-400/30">
          <b className="block">Hari {x.day} · {row.sop.milestones[i].status}</b>
          <span className="block text-xs">{myTime(row.sop.milestones[i].due)} MYT</span>
          <span className="block text-xs">{x.legacy?'Rekod terdahulu':x.submission?'Penghantaran direkodkan':stageName({...row.sop.milestones[i],stage:x.stage})}</span>
          {!x.submission && <span className="block text-xs font-semibold">{remaining(row.sop.milestones[i],clock)}</span>}
        </button>)}</div>
      <dl className="grid grid-cols-2 lg:grid-cols-4 border border-slate-400/30 rounded-xl overflow-hidden">
        {[
          ['Draf disediakan',doc.draftedAt?myTime(doc.draftedAt):doc.legacy?'Tiada rekod':'Belum disediakan'],
          ['Tarikh Hari '+day,myDate(milestone.due)],
          ['Pengesahan PGB',doc.verified?myTime(doc.verified.at):doc.legacy?'Tiada rekod':'Belum disahkan'],
          ['Penghantaran',doc.submission?myTime(doc.submission.sentAt):'Belum direkodkan']
        ].map(([label,value])=><div key={label} className="bg-slate-400/5 p-3">
          <dt className="text-xs opacity-80">{label}</dt><dd className="font-semibold mt-1">{value}</dd>
        </div>)}
      </dl>
      <p className="text-xs">Kod sekolah · {data.school.code||'—'}　JPN · {data.school.jpn||'—'}　PPD · {data.school.ppd||'—'}　Penerima · {data.school.destination||'—'}</p>
      {!data.school.ready && <p className="border-l-4 border-amber-400 pl-3">Maklumat sekolah dan penerima belum disahkan. Draf dan pratonton tersedia. Lapor kes segera melalui saluran rasmi tanpa menunggu sistem.</p>}
      {doc.stage==='empty' && !prepare && <p>Menunggu draf daripada Ketua Unit Disiplin.</p>}
      {doc.legacy && <p>Ringkasan rekod terdahulu sahaja. Butiran individu dan pengesahan asal tidak diarkibkan.</p>}
      {doc.submission && <p>Rujukan {doc.submission.destination} · {doc.submission.reference} · {myTime(doc.submission.sentAt)} MYT</p>}
      {doc.note && <p>Catatan PGB · {doc.note}</p>}
      {doc.prepared && <div className="grid sm:grid-cols-2 gap-3">
        <div className="border-l-2 border-indigo-500 pl-3"><p className="text-xs">Disediakan oleh · {doc.prepared.position}</p><b>{doc.prepared.name}</b></div>
        <div className="border-l-2 border-slate-400 pl-3"><p className="text-xs">Disahkan oleh · Pengarah</p><b>{doc.verified?.name||'Belum disahkan'}</b></div>
      </div>}
      {doc.form && <p className="text-xs">PDF tersimpan · {doc.form.files.length} lampiran asal{doc.form.pictures?' · Halaman bukti bergambar disertakan':''}</p>}
      {doc.stage!=='empty' && <div className="flex flex-wrap gap-4 font-semibold text-indigo-600 underline">
        <button disabled={busy} onClick={()=>pdf(true)}>Pratonton {doc.legacy?'rekod lama':'Lampiran D'}</button>
        <button disabled={busy} onClick={()=>pdf(false)}>Muat turun PDF</button>
        {doc.submission && !doc.legacy && <button disabled={busy} onClick={()=>pdf(false,true)}>Muat turun salinan dengan rekod penghantaran</button>}
      </div>}
      {day>1 && <p className="font-semibold">Kemas kini kronologi, tindakan sekolah dan status terkini berdasarkan laporan {day===7?'Hari 1 dan Hari 3':'Hari 1'}.</p>}
      {earlier.map(x=>x.submission?<details key={x.day}><summary className="cursor-pointer font-semibold">Rujuk perkembangan Hari {x.day}</summary>
        {Object.entries(labels).map(([k,v])=><p key={k} className="my-2 whitespace-pre-wrap"><b>{v}</b> · {x.submission[k]}</p>)}</details>:
        <p key={x.day} className="border-l-4 border-amber-500 pl-3">Penghantaran Hari {x.day} belum direkodkan. Semak laporan terdahulu dengan PGB.</p>)}
      <fieldset className="space-y-3 min-w-0" disabled={busy} key={day+'-'+data.version}>
        {edit && <form className="space-y-3" onSubmit={e=>save(e,'draft')}>
          <label className="block font-semibold">Tajuk kes / isu / aduan<input className={field} name="title" required maxLength={300} defaultValue={doc.form?.title||row.offence}/></label>
          <label className="block font-semibold">Sumber<select required className={field} name="source" defaultValue={doc.form?.source||previous?.form?.source||''}>
            <option value="">Pilih sumber</option>{data.sources.map(s=><option key={s}>{s}</option>)}</select></label>
          <p className="text-xs">Satu perkara setiap baris. Semak fakta dan elakkan catatan sulit kaunseling.</p>
          {Object.entries(labels).map(([k,v])=><label key={k} className="block font-semibold">{v}
            <textarea className={field} required name={k} rows={3} maxLength={2000} defaultValue={doc.form?.[k]||''}/></label>)}
          <b>Lampiran berkaitan sahaja</b>
          {!data.available.length && <p>Tiada bukti dalam laporan.</p>}
          {data.available.map(f=><label className="block" key={f.id}><input type="checkbox" name="files" value={f.id} defaultChecked={doc.form?.files.includes(f.id)}/> {f.fileName}</label>)}
          {data.available.some(f=>f.mime?.startsWith('image/')) && <label className="block rounded-lg bg-indigo-500/5 p-3">
            <input name="pictures" type="checkbox" defaultChecked={doc.form?.pictures||false}/> <b>Sertakan halaman bukti bergambar</b>
            <span className="block mt-1 text-xs">Gambar JPG dan PNG yang dipilih akan kelihatan dalam cetakan. Simpan draf untuk mengemas kini pratonton.</span>
          </label>}
          <p className="text-xs">Fail asal yang dipilih kekal dalam panel lampiran PDF, termasuk apabila halaman bergambar tidak dipilih.</p>
          <button className={button}>Simpan draf Hari {day} untuk semakan PGB</button>
        </form>}
        {user.canDirect && doc.stage==='draft' && <form onSubmit={e=>save(e,'verified')} className="space-y-3">
          <label className="block"><input type="checkbox" required name="reviewed"/> Saya telah menyemak PDF, butiran individu, sumber dan lampiran.</label>
          {milestone.status==='Akan datang' && <p>Pengesahan tersedia mulai Hari {day}.</p>}
          <button className={button} disabled={!data.school.ready||milestone.status==='Akan datang'||doc.prepared.id===user.id}>Sahkan Lampiran D</button>
        </form>}
        {user.canDirect && doc.stage==='verified' && <form onSubmit={e=>save(e,'sent')} className="space-y-3">
          <p>Sistem tidak menghantar laporan. Gunakan PDF yang disahkan untuk penghantaran melalui saluran rasmi.</p>
          <label className="block">No. rujukan<input name="reference" className={field} required maxLength={191}/></label>
          <label className="block">Masa dihantar (MYT)<input type="datetime-local" className={field} name="sentAt" required max={now()}/></label>
          <label className="block"><input required type="checkbox" name="confirmed"/> Saya mengesahkan laporan ini telah dihantar.</label>
          <button className={button}>Rekod penghantaran PPD/JPN</button>
        </form>}
        {user.canDirect && ['verified','draft'].includes(doc.stage) && <details><summary className="cursor-pointer">Pulangkan untuk pindaan sebelum penghantaran</summary>
          <form onSubmit={e=>save(e,'returned')}><textarea className={field} name="note" required maxLength={2000} placeholder="Sebab pindaan"/><button className="underline">Pulangkan draf</button></form></details>}
      </fieldset>
      <details><summary className="cursor-pointer font-semibold">Sejarah penghantaran dan semakan</summary>
        {data.documents.filter(x=>x.submission).map(x=><p className="mt-2" key={x.day}>Hari {x.day} · {x.submission.destination} · {myTime(x.submission.sentAt)} MYT · {x.submission.reference}</p>)}
        {data.history.map(h=><p key={h.id} className="text-xs mt-2">{myTime(h.at)} · Hari {h.day} · {stages[h.stage]} · {h.name} {h.note}</p>)}
      </details>
    </>}
  </section>;
}
