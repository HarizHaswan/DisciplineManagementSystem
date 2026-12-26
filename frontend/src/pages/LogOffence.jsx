import { severityLabel } from '../services/display';
import React, { useState, useEffect } from 'react';
import API from '../services/api';
import { Link } from 'react-router-dom';
import { Search, Phone, RefreshCw, CheckCircle } from 'lucide-react';
import IncidentForm from './IncidentForm';

const LogOffence = () => {
  const [busy,setBusy] = useState(false);
  // Student Lookup States
  const [icInput, setIcInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [student, setStudent] = useState(null);
  const [searchError, setSearchError] = useState('');

  // Offence Form States
  const [offenceTypes, setOffenceTypes] = useState([]);
  const [successRecord, setSuccessRecord] = useState(null);
  // Fetch offence types on component mount
  useEffect(() => {
    const fetchOffenceTypes = async () => {
      try {
        const response = await API.get('/offence-types');
        setOffenceTypes(response.data);
      } catch (err) {
        setSearchError('Gagal memuatkan jenis kesalahan. Muat semula halaman.');
      }
    };
    fetchOffenceTypes();
  }, []);

  const handleIcInputChange = (e) => {
    let value = e.target.value;
    // Allow digits and hyphens only
    value = value.replace(/[^\d-]/g, '');
    setIcInput(value);
    setSearchError('');
  };

  const handleStudentLookup = async (e) => {
    if (e) e.preventDefault();
    if (student || searching) return;
    setSearchError('');

    setSuccessRecord(null);

    // Strip hyphens for API call
    const cleanIC = icInput.replace(/-/g, '');

    if (cleanIC.length !== 12) {
      setSearchError('No. KP mestilah mengandungi 12 digit nombor.');
      return;
    }

    setSearching(true);
    try {
      const response = await API.get(`/students/ic/${cleanIC}`);
      setStudent(response.data);
    } catch (err) {
      console.error('Student lookup failed:', err);
      setStudent(null);
      setSearchError('Tiada rekod pelajar ditemui dengan No. KP ini. Sila semak semula.');
    } finally {
      setSearching(false);
    }
  };

  const handleReset = () => {
    setIcInput('');
    setStudent(null);
    setSearchError('');
    setSuccessRecord(null);
  };

  // Helper count of past offences by severity
  const getOffenceCountsBySeverity = () => {
    if (!student) return { pending: 0, minor: 0, moderate: 0, serious: 0 };
    const counts = { pending: 0, minor: 0, moderate: 0, serious: 0 };
    student.records.forEach((r) => {
      const cat = r.offenceType.category.toLowerCase();
      if (cat === 'belum dinilai') counts.pending++;
      else if (cat === 'minor') counts.minor++;
      else if (cat === 'medium' || cat === 'moderate') counts.moderate++;
      else if (cat === 'major' || cat === 'serious') counts.serious++;
    });
    return counts;
  };

  const severityCounts = getOffenceCountsBySeverity();

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <header className="report-hero">
        <p className="kicker">Kolej Vokasional Arau</p>
        <h1 className="text-2xl font-bold mt-2">Laporan salah laku pelajar</h1>
        <p className="text-sm text-slate-300 mt-2">Cari pelajar, semak maklumat dan lengkapkan butiran kejadian.</p>
      </header>
      {successRecord && <div role="status" className="p-5 rounded-xl bg-emerald-500/10 flex items-center gap-3 flex-wrap">
        <CheckCircle className="text-emerald-500"/> Laporan #{successRecord} diterima untuk semakan.
        <Link className="underline font-semibold" to="/offences">Lihat laporan</Link>
      </div>}
      {/* CARD 1: Cari Pelajar */}
      <div className="glass border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800/60 pb-4">
          <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
            1
          </span>
          <h3 className="font-sans font-bold text-slate-900 dark:text-white text-base">Cari pelajar</h3>
        </div>

        <form onSubmit={handleStudentLookup} className="space-y-2">
          <label htmlFor="student-ic" className="text-sm font-semibold block">
            Nombor Kad Pengenalan Pelajar
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <input
                type="text" id="student-ic" inputMode="numeric" maxLength={14}
                disabled={!!student || searching} value={icInput}
                onChange={handleIcInputChange}
                placeholder="Masukkan 12 digit nombor KP"
                className="w-full rounded-xl py-3 px-4 text-sm font-mono placeholder-slate-400 dark:placeholder-slate-600 focus:bg-white dark:focus:bg-slate-950 transition-all"
                required
              />
            </div>
            <div className="flex gap-2 flex-wrap">
              <button
                type="submit"
                disabled={!!student || searching || icInput.length < 12}
                className="flex items-center justify-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-70 disabled:cursor-not-allowed rounded-xl text-sm font-semibold text-white transition-all cursor-pointer shadow-sm active:scale-[0.98]"
              >
                <Search size={16} />
                Cari
              </button>
              <button
                type="button"
                disabled={busy || searching} onClick={handleReset}
                className="flex items-center justify-center gap-2 px-5 py-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-650 dark:text-slate-300 transition-all cursor-pointer"
              >
                <RefreshCw size={14} />
                Set semula
              </button>
            </div>
          </div>
          {searching && <p className="text-[11px] text-indigo-600 dark:text-indigo-400">Menghubungi pangkalan data...</p>}
          {searchError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{searchError}</p>}
        </form>
      </div>

      {/* CARD 2: Maklumat Pelajar (Displays below Card 1) */}
      {student && (
        <div className="glass border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
          <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800/60 pb-4">
            <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
              2
            </span>
            <h3 className="font-sans font-bold text-slate-900 dark:text-white text-base">Maklumat Pelajar</h3>
          </div>

          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-6 border-b border-slate-100 dark:border-slate-800/60">
            {/* Left Info Panel */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 flex-1 w-full">
              {/* Avatar circle */}
              <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-750 dark:text-slate-200 flex items-center justify-center font-display font-extrabold text-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                {student.name.charAt(0)}
              </div>
              {/* Info Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-y-4 gap-x-6 flex-1">
                <div>
                  <span className="text-xs font-medium text-slate-500 block">Nama Penuh</span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white block mt-0.5">{student.name}</span>
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-500 block">No. Pelajar</span>
                  <span className="text-sm text-slate-700 dark:text-slate-300 font-mono block mt-0.5">{student.studentNumber}</span>
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-500 block">Kelas</span>
                  <span className="text-sm text-slate-700 dark:text-slate-300 block mt-0.5">{student.className}</span>
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-500 block">No. Telefon Penjaga</span>
                  <span className="text-sm text-slate-700 dark:text-slate-300 block mt-0.5 flex items-center gap-1 font-mono">
                    <Phone size={12} className="text-emerald-600 dark:text-emerald-400 text-xs" />
                    {student.parentPhone}
                  </span>
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-500 block">No. IC / Pasport</span>
                  <span className="text-sm text-slate-600 dark:text-slate-400 font-mono block mt-0.5">{student.icNumber}</span>
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-500 block">Ibu Bapa / Penjaga</span>
                  <span className="text-sm text-slate-700 dark:text-slate-300 block mt-0.5">{student.parentName}</span>
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-500 block">Kohort</span>
                  <span className="text-sm text-slate-700 dark:text-slate-300 block mt-0.5 font-mono">{student.cohort}</span>
                </div>
              </div>
            </div>

            {/* Right Score Box */}
            <div className="w-full md:w-36 rounded-xl border border-rose-200 dark:border-rose-500/20 bg-rose-50/40 dark:bg-rose-500/5 p-4 flex flex-col items-center justify-center text-center shadow-sm">
              <span className="text-4xl font-black text-rose-600 dark:text-rose-450">{student.records.length}</span>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mt-1">Kesalahan</span>

            </div>
          </div>

          {/* Section: Past Records */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h4 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Rekod Lepas</h4>
              <div className={student.records.length ? "flex flex-wrap gap-2" : "hidden"}>
                {severityCounts.pending > 0 && <span className="text-xs">{severityCounts.pending} x Belum dinilai</span>}
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/20 text-blue-650 dark:text-blue-400 border border-blue-150 dark:border-blue-900/30">
                  {severityCounts.minor} × Ringan
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 border border-amber-150 dark:border-amber-900/30">
                  {severityCounts.moderate} × Sederhana
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950/20 text-rose-750 dark:text-rose-450 border border-rose-150 dark:border-rose-900/30">
                  {severityCounts.serious} × Berat
                </span>
              </div>
            </div>

            {student.records.length === 0 ? (
              <p className="text-slate-400 dark:text-slate-500 text-xs py-2 italic">Tiada rekod kesalahan terdahulu.</p>
            ) : (
              <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 bg-slate-50/50 dark:bg-slate-950/10">
                {student.records.map((rec) => {
                  const recDate = new Date(rec.date).toLocaleDateString('ms-MY', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  });
                  return (
                    <div key={rec.id} className="p-3.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 hover:bg-slate-100/30 dark:hover:bg-slate-900/10 text-xs">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-slate-500 dark:text-slate-400 font-mono w-20 shrink-0">{recDate}</span>
                        <span
                          className={`inline-flex items-center justify-center w-[72px] shrink-0 py-0.5 rounded font-bold uppercase tracking-wider text-[9px] ${rec.offenceType.category === 'Major'
                            ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                            : rec.offenceType.category === 'Medium'
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                              : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                            }`}
                        >
                          {severityLabel(rec.offenceType.category)}
                        </span>
                        <span className="text-slate-900 dark:text-slate-100 font-semibold">{rec.offenceType.name}</span>
                      </div>
                      <span className="text-slate-500 dark:text-slate-450 italic max-w-sm truncate" title={rec.description}>
                        {rec.description}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {student && <IncidentForm student={student} types={offenceTypes} busy={busy} setBusy={setBusy}
        saved={id => {handleReset();setSuccessRecord(id);document.querySelector('main')?.scrollTo(0,0);}} />}
    </div>
  );
};

export default LogOffence;
