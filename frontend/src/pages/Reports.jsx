import Participants, {titleFor} from './Participants';
import { useEffect, useState } from 'react';
import API from '../services/api';

export async function download(file, setError) {
    try {
      const { data } = await API.get('/offences/evidence/' + file.id, { responseType: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(data);
      a.download = file.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch { setError('Gagal memuat turun bukti.'); }
  }

export default function Reports() {
  const [reports, setReports] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    API.get('/offences/reports').then(r => setReports(r.data))
      .catch(() => setError('Gagal memuatkan laporan.'));
  }, []);

  async function reply(event,r) {
    event.preventDefault();
    const note = event.currentTarget.elements.note.value.trim();
    if (!note) return setError('Masukkan penjelasan.');
    try {
      await API.post('/cases/'+r.id,{action:'reply', revision:r.revision, note});
      setReports(rows => rows.map(row => row.id===r.id ? {...row,question:null,status:'Dalam Siasatan'} : row));
      setError('');
    } catch { setError('Semak status terkini dengan memuat semula halaman.'); }
  }

  if (!reports.length && !error) return null;
  return <section className="glass border border-slate-300/50 p-5 rounded-2xl">
    <h2 className="font-bold mb-3">Status laporan ({reports.length})</h2>
    {error && <p role="alert">{error}</p>}
    <div className="max-h-96 overflow-y-auto divide-y divide-slate-400/25">
      {reports.map(r => <details key={r.id} className="py-3 text-sm break-words">
        <summary className="cursor-pointer font-semibold">
          #{r.id} · {titleFor(r)} · {r.offence} <span className="text-indigo-500">({r.status}{r.status === 'Ditutup' && r.outcome && ' · '+r.outcome})</span>
        </summary>
        <Participants row={r}/>
        <p className="mt-3">{new Date(r.occurredAt).toLocaleString('ms-MY',{ timeZone:'Asia/Kuala_Lumpur', dateStyle:'medium',timeStyle:'short' })} MYT · {r.location}</p>
        <p className="my-2 whitespace-pre-wrap">{r.description}</p>
        <p className="text-xs">Pelapor · {r.reporter}</p>
        {r.question && <form onSubmit={e=>reply(e,r)} className="space-y-2 my-4">
          <label className="block">Permintaan penjelasan · {r.question}
            <textarea required name="note" maxLength={4000} className="block w-full p-3 mt-2 rounded-xl" placeholder="Jawapan anda" />
          </label>
          <button className="bg-indigo-600 rounded-xl text-white px-4 py-2">Hantar penjelasan</button>
        </form>}
        {r.files.map(file => <button key={file.id} className="mt-2 block underline break-all" onClick={() => download(file,setError)}>Muat turun · {file.fileName}</button>)}
      </details>)}
    </div>
  </section>;
}
