import {useConfirm} from '../components/Confirmation';
import { roles } from './Participants';
import { useState } from 'react';
import { CloudUpload, FileText, Send, X, MapPin, Paperclip } from 'lucide-react';
import API from '../services/api';
import { prepareEvidence } from '../services/evidence';

const malaysiaNow = () => new Date(Date.now() + 28800000).toISOString().slice(0,16);
const field = 'mt-2 block w-full min-w-0 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-3 text-sm font-normal focus:ring-2 focus:ring-indigo-500';
const groupOf = item => item.code.startsWith('KPM-') && item.description
  ? item.description.split(' | ')[0] : 'Rekod terdahulu';

export default function IncidentForm({ people, choosing, children, types, saved, busy, setBusy }) {
  const ask=useConfirm();
  const [group, choose] = useState('');
  const [files, attach] = useState([]);
  const [preparing, setPreparing] = useState(false);
  const [error, warn] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());
  const groups = [...new Set(types.map(groupOf))].sort();
  const options = group ? types.filter(item => groupOf(item) === group) : types;

  async function add(list) {
    const selected = Array.from(list);
    if (busy || !selected.length) return;
    if (files.length + selected.length > 3) return warn('Maksimum tiga fail bagi setiap laporan.');
    warn('');
    setBusy(true);
    setPreparing(true);
    try {
      const next = [...files];
      for (const file of selected) next.push(await prepareEvidence(file));
      attach(next);
    } catch (err) {
      warn('Fail baharu tidak ditambah. ' + err.message);
    } finally {
      setPreparing(false);
      setBusy(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (choosing) return warn('Pilih pelajar atau batalkan carian dahulu.');
    const data = new FormData(e.currentTarget);
    const hour = Number(data.get('hour')) % 12 + (data.get('period') === 'PM' ? 12 : 0);
    data.set('time', String(hour).padStart(2, '0') + ':' + data.get('minute'));
    for (const key of ['hour', 'minute', 'period']) data.delete(key);
    if (data.get('date')+'T'+data.get('time') > malaysiaNow()) return warn('Masa kejadian belum berlaku.');
    if (!data.get('location').trim() || data.get('description').trim().length < 5)
      return warn('Masukkan tempat dan sekurang-kurangnya 5 aksara untuk keterangan.');
    const student = people.find(p=>p.involvement==='suspect');
    if (!student || people.some(p=>!p.involvement)) return warn('Pilih peranan setiap pelajar dan sekurang-kurangnya seorang pelajar disyaki.');
    if (people.length>1) {
      const summary = Object.entries(roles).map(([role,label])=>label+' ('+people.filter(p=>p.involvement===role).length+')').join(' · ');
      if (!await ask('Hantar satu laporan untuk '+people.length+' pelajar?\n'+summary+'\n'+people.map(p=>p.name+' — '+roles[p.involvement]).join('\n'))) return;
      data.set('participants',JSON.stringify(people.map(p=>({studentId:p.studentNumber,involvement:p.involvement}))));
    }
    data.set('studentId',student.studentNumber);
    data.set('requestId',requestId);
    files.forEach(({file}) => data.append('evidence',file));
    setBusy(true);
    warn('');
    try {
      const result = await API.post('/offences', data, { headers: { 'Content-Type': 'multipart/form-data' } });
      saved(result.data.id);
    } catch (err) {
      warn(err.response?.data?.message || 'Penghantaran belum disahkan. Cuba semula tanpa mengubah laporan.');
    } finally { setBusy(false); }
  }

  return <div className="space-y-6">
    <form id="incident-report" onSubmit={submit} className="glass rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
    <fieldset disabled={busy} className="min-w-0 p-5 sm:p-7 space-y-6 text-sm font-semibold">
      <h2 className="flex items-center gap-3 text-base"><span className="rounded-full bg-indigo-600 text-white text-xs px-2 py-1">3</span> Butiran kejadian</h2>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="sm:col-span-2">Kumpulan salah laku
          <select className={field} value={group} onChange={e => choose(e.target.value)}>
            <option value="">Semua kumpulan A–Q</option>
            {groups.map(g => <option key={g}>{g}</option>)}
          </select>
        </label>
        <label className="sm:col-span-2">Jenis kesalahan
          <select key={group} name="offenceTypeId" required defaultValue="" className={field}>
            <option value="">{options.length ? 'Pilih jenis kesalahan' : 'Tiada padanan'}</option>
            {options.map(o => <option key={o.id} value={o.id}>{o.code} · {o.name}</option>)}
          </select>
        </label>
        <label>Tarikh kejadian
          <input className={field} name="date" type="date" required defaultValue={malaysiaNow().slice(0,10)} max={malaysiaNow().slice(0,10)} />
        </label>
        <fieldset className="min-w-0">
          <legend>Masa kejadian <span className="font-normal text-slate-500">(Waktu Malaysia)</span></legend>
          <div className="grid grid-cols-3 gap-2">
            <select className={field} name="hour" aria-label="Jam" required defaultValue="">
              <option value="" disabled>Jam</option>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={i+1}>{i+1}</option>)}
            </select>
            <select className={field} name="minute" aria-label="Minit" required defaultValue="">
              <option value="" disabled>Minit</option>
              {Array.from({ length: 60 }, (_, i) => <option key={i}>{String(i).padStart(2, '0')}</option>)}
            </select>
            <select className={field} name="period" aria-label="AM atau PM" required defaultValue="">
              <option value="" disabled>AM/PM</option>
              <option>AM</option>
              <option>PM</option>
            </select>
          </div>
        </fieldset>
        <label className="sm:col-span-2"><MapPin size={15} className="inline" /> Tempat kejadian
          <input className={field} name="location" required maxLength={200} placeholder="Contoh: Bengkel Elektrik, Blok B" />
        </label>
        <label className="sm:col-span-2">Keterangan kesalahan
          <textarea className={field} name="description" required minLength={5} maxLength={4000} rows={4}
            placeholder="Terangkan apa yang berlaku dan siapa yang terlibat." />
        </label>
      </div>
      <div className="space-y-3">
        <p className="flex gap-2 items-center"><Paperclip size={16}/> Bukti kejadian <span className="font-normal">(pilihan)</span></p>
        <label onDragOver={e => e.preventDefault()} onDrop={e => {e.preventDefault(); if (!busy) add(e.dataTransfer.files);}}
          className="relative flex flex-col items-center text-center gap-2 p-5 border-2 border-dashed rounded-xl border-indigo-300 bg-indigo-500/5 cursor-pointer focus-within:ring-2">
          <CloudUpload className="text-indigo-500" />
          Pilih fail atau seret ke sini
          <span className="font-normal text-xs">Maksimum 3 fail · JPG atau PNG sehingga 20 MB · PDF sehingga 5 MB</span>
          <span className="font-normal text-xs">Gambar dimampatkan secara automatik jika sesuai. Had akhir 5 MB setiap fail.</span>
          <input type="file" multiple accept=".jpg,.jpeg,.png,.pdf" className="sr-only"
            onChange={e => {add(e.target.files);e.target.value='';}} />
        </label>
        {preparing && <p role="status">Menyediakan fail bukti…</p>}
        {files.map(({file:f,originalSize},i) => <div key={i} className="flex items-center gap-2 text-xs">
          <FileText size={16}/><span className="truncate">{f.name}</span>
          <span className="shrink-0">{originalSize > f.size && <>{Math.ceil(originalSize/1024)} KB → </>}{Math.ceil(f.size/1024)} KB</span>
          <button type="button" className="ml-auto p-2" aria-label={'Buang '+f.name} onClick={() => attach(files.filter((_,j)=>j!==i))}><X size={16}/></button>
        </div>)}
      </div>
    </fieldset>
    </form>
    <div className="glass rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-7 space-y-5 text-sm">
      {children}
      {error && <p role="alert" className="text-rose-600">{error}</p>}
      <div className="flex flex-wrap justify-between items-center gap-4 border-t border-slate-300/50 pt-5">
        <p className="text-xs font-normal">Laporan akan disenaraikan untuk semakan.</p>
        <button form="incident-report" type="submit" disabled={busy||choosing} className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl px-6 py-3.5 w-full sm:w-auto disabled:opacity-60">
          <Send size={16}/> {preparing ? 'Menyediakan fail…' : busy ? 'Menghantar…' : 'Simpan & Tindakan'}
        </button>
      </div>
    </div>
  </div>;
}
