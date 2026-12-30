import {useEffect,useState} from 'react';
import {Users,Files,ShieldCheck,GraduationCap,Download,RefreshCw,SlidersHorizontal} from 'lucide-react';
import {BarChart,Bar,CartesianGrid,XAxis,YAxis,Tooltip,ResponsiveContainer} from 'recharts';
import API from '../services/api';

const panel='glass rounded-2xl min-w-0 p-5';
const field='block w-full min-w-0 mt-1 rounded-lg p-2.5 text-sm font-normal';
const icons=[Users,Files,ShieldCheck,GraduationCap];
const months=['Jan','Feb','Mac','Apr','Mei','Jun','Jul','Ogos','Sep','Okt','Nov','Dis'];
const colors=['#2454a6','#0d9488','#d97706','#64748b','#8351b7'];
const endpoint='/analytics/dashboard';

function Distribution({title,rows,unit='rekod',limit=6}){
  const [all,expand]=useState(false);
  const max=Math.max(1,...rows.map(r=>r.count));
  return <section className={panel}>
    <div className="flex items-center justify-between gap-2 mb-4">
      <h2 className="font-bold">{title}</h2><span className="text-xs opacity-70">{unit}</span>
    </div>
    {!rows.length && <p className="text-sm opacity-70">Tiada data dalam pilihan ini.</p>}
    <div className="space-y-3">
      {rows.slice(0,all?rows.length:limit).map(({name,count},i)=><div key={name}>
        <div className="flex justify-between gap-3 text-sm mb-1"><span className="break-words min-w-0">{name}</span><b>{count}</b></div>
        <div className="rounded-full bg-slate-400/15 h-2"><div className="h-full rounded-full" style={{width:100*count/max+'%',background:colors[i%5]}}/></div>
      </div>)}
    </div>
    {rows.length>limit && <button className="text-sm font-semibold mt-3 underline" onClick={()=>expand(!all)}>{all?'Ringkaskan':'Lihat semua ('+rows.length+')'}</button>}
  </section>;
}

function Trend({sections}){
  const [yearly,toggle]=useState(false);
  const data=sections[yearly?'Trend tahunan':'Trend bulanan'].map(r=>({...r,label:yearly?r.name:months[Number(r.name.slice(5))-1]+' '+r.name.slice(0,4)}));
  return <section className={panel+' xl:col-span-2'}>
    <div className="flex justify-between gap-2 flex-wrap items-center">
      <h2 className="font-bold">Trend rekod disiplin</h2>
      <div className="flex gap-1">{['Bulanan','Tahunan'].map((name,i)=><button key={name} onClick={()=>toggle(!!i)}
        aria-pressed={yearly===!!i} className={'px-3 py-1.5 text-xs rounded-lg font-semibold '+(yearly===!!i?'text-white bg-[#17275b]':'bg-indigo-500/10')}>{name}</button>)}</div>
    </div>
    <p className="text-xs mt-1 mb-4 opacity-75">Mengikut tarikh kejadian · Tempoh dengan rekod sahaja</p>
    {data.length?<ResponsiveContainer width="100%" height={218}>
      <BarChart data={data} margin={{left:-25,right:8,top:10}}>
        <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="#94a3b855"/>
        <XAxis dataKey="label" fontSize={11} stroke="currentColor" minTickGap={14}/>
        <YAxis allowDecimals={false} fontSize={11} stroke="currentColor" axisLine={false} tickLine={false}/>
        <Tooltip contentStyle={{background:'var(--bg-card)',borderRadius:10}} cursor={{fill:'#64748b15'}}/>
        <Bar dataKey="count" name="Rekod" fill="#315ab8" maxBarSize={60} radius={[6,6,0,0]} isAnimationActive={false}/>
      </BarChart>
    </ResponsiveContainer>:<p>Tiada rekod disiplin.</p>}
  </section>;
}

export default function Dashboard(){
  const [data,setData]=useState(null);
  const [filters,set]=useState({});
  const [query,apply]=useState({});
  const [error,warn]=useState('');
  const [loading,wait]=useState(true);
  const [downloading,download]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    wait(true);warn('');
    API.get(endpoint,{params:query,signal:controller.signal}).then(res=>setData(res.data))
      .catch(()=>{if(!controller.signal.aborted)warn('Analisis gagal dimuatkan. Semak penapis dan cuba lagi.');})
      .finally(()=>{if(!controller.signal.aborted)wait(false);});
    return ()=>controller.abort();
  },[query]);
  async function save(format){
    download(format);warn('');
    try{
      const res=await API.get(endpoint,{params:{...query,format},responseType:'blob'});
      const a=document.createElement('a');
      a.href=URL.createObjectURL(res.data);
      a.download='KV-Arau-Analisis-'+new Date(Date.now()+28800000).toISOString().slice(0,10)+'.'+format;
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch{warn('Muat turun gagal. Semak akses anda dan cuba lagi.');}
    finally{download('');}
  }
  const unapplied=Object.keys({...filters,...query}).some(k=>(filters[k]||'')!==(query[k]||''));
  const options=data?.options;
  const change=(key,value)=>set({...filters,[key]:value,...(key==='group'?{code:''}:{})});
  function select(key,label,items){
    return <label className="min-w-0">{label}<select className={field} value={filters[key]||''} onChange={e=>change(key,e.target.value)}>
      <option value="">Semua</option>
      {items.map(([v,text])=><option key={v} value={v}>{text}</option>)}
    </select></label>;
  }
  const sections=data?.sections;
  const dist=(title,unit,limit)=><Distribution title={title} unit={unit} rows={sections[title]} limit={limit}/>;
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold">Analisis Kesalahan</h1>
        <p className="text-sm mt-1 opacity-75">Kolej Vokasional Arau · Tarikh kejadian (MYT)</p></div>
      <div className="flex gap-2">
        <button aria-label="Muat semula" disabled={loading} onClick={()=>apply({...query})} className="p-3"><RefreshCw size={16}/></button>
        {['pdf','xlsx'].map(f=><button key={f} disabled={!data||loading||!!downloading||!!error||unapplied} onClick={()=>save(f)}
          className={'flex gap-2 items-center rounded-xl font-semibold text-sm px-4 py-2 disabled:opacity-50 '+(f==='pdf'?'glass':'bg-[#204b9d] text-white')}>
          <Download size={15}/>{downloading===f?'Menjana…':f==='pdf'?'PDF':'Excel'}</button>)}
      </div>
    </header>
    {options && <details className={panel}>
      <summary className="text-sm font-semibold"><SlidersHorizontal size={15} className="inline mr-2"/>Penapis laporan · {data.filters}</summary>
      <form className="mt-4" onSubmit={e=>{e.preventDefault();apply(Object.fromEntries(Object.entries(filters).filter(([,v])=>v)));}}>
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 text-xs font-semibold">
          {select('year','Tahun',options.years.map(v=>[v,v]))}
          {select('month','Bulan',months.map((m,i)=>[String(i+1).padStart(2,'0'),m]))}
          <label>Dari<input className={field} type="date" value={filters.from||''} onChange={e=>change('from',e.target.value)}/></label>
          <label>Hingga<input className={field} type="date" min={filters.from} value={filters.to||''} onChange={e=>change('to',e.target.value)}/></label>
          {select('programme','Program / Kursus',options.programmes.map(v=>[v,v]))}
          {select('group','Kumpulan salah laku',Object.entries(options.groups))}
          {select('code','Jenis kesalahan',options.offences.filter(o=>!filters.group||o.group===filters.group).map(o=>[o.code,o.code+' · '+o.name]))}
          {select('status','Status kes',[['open','Terbuka'],['closed','Ditutup']])}
        </div>
        <div className="flex flex-wrap justify-end gap-4 mt-4 text-sm">
          {unapplied && <span className="mr-auto self-center text-xs">Tapis laporan untuk mengemas kini paparan dan mengaktifkan eksport.</span>}
          <button type="button" onClick={()=>{set({});apply({});}}>Set semula</button>
          <button className="rounded-lg bg-[#204b9d] text-white px-4 py-2 font-semibold">Tapis laporan</button>
        </div>
      </form>
    </details>}
    {error && <p role="alert">{error}</p>}
    {loading?<p role="status">Memuatkan analisis…</p>:data && <>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {data.summary.slice(0,4).map(([label,value],i)=>{
          const Icon=icons[i];
          return <div key={label} className="glass p-4 rounded-2xl">
            <Icon size={21} className="float-right text-indigo-500"/>
            <p className="text-xs font-semibold">{label}</p><b className="block text-3xl mt-2">{value}</b>
          </div>;
        })}
      </div>
      <p className="text-xs opacity-80">Jumlah pelajar dan staf merujuk seluruh kolej. Setiap kejadian dikira sekali. Rekod disiplin hanya bagi pelajar yang disahkan.</p>
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
        {data.summary.slice(4).map(([label,value])=><div key={label} className="glass rounded-xl p-4">
          <p className="text-xs">{label}</p><b className="text-xl">{value}</b>
          {label==='SOP tepat masa' && <span className="text-xs ml-2">{data.onTime} / {data.due}</span>}
        </div>)}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Trend sections={sections}/>
        {dist('Kumpulan salah laku')}
        {dist('Jenis kesalahan','rekod',5)}
        {dist('Program / Kursus')}
        {dist('Tahap kesalahan')}
      </div>
      {sections['Tahap kesalahan'].some(r=>r.name==='Belum dinilai'&&r.count>0) && <p className="text-sm border-l-4 border-amber-400 pl-3">Penilaian diperlukan. Pegawai kes atau KU Disiplin boleh memilih “Nilai tahap kesalahan” dalam Pengurusan Kes. Rujuk seksyen 11.3.</p>}
      <h2 className="font-bold text-lg">Kes dan penglibatan</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {dist('Status kes','kes')}{dist('Bentuk kejadian','kes')}{dist('Penglibatan pelajar','penglibatan')}
        {dist('Rekod mengikut pelajar','pelajar')}
        <section className={panel+' xl:col-span-2'}>
          <h2 className="font-bold">Rekod tertinggi mengikut pelajar</h2>
          <p className="text-xs mt-1 mb-3">Rekod berulang dikira selepas rekod pertama setiap pelajar dalam pilihan ini. Nama pelajar dikecualikan daripada eksport.</p>
          {data.topStudents.map(s=><div key={s.id} className="flex justify-between gap-2 text-sm border-t border-slate-400/25 py-2">
            <div>{s.name}<p className="text-xs">{s.program}</p></div><b>{s.count}</b>
          </div>)}
        </section>
      </div>
      <h2 className="font-bold text-lg">Tindakan dan pemantauan</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {dist('Keberkesanan intervensi','intervensi')}{dist('Status kaunseling','rujukan')}
        {dist('Pelaporan SOP 1:3:7','laporan')}{dist('Amaran dan serahan','tindakan')}
      </div>
      <p className="text-xs">SOP tepat masa ialah peratus laporan yang dihantar mengikut masa daripada semua laporan yang dihantar atau tertunggak. Laporan yang masih dalam tempoh tidak dikira sehingga dihantar.</p>
    </>}
  </div>;
}
