import {useConfirm} from '../components/Confirmation';
import { useEffect, useState } from 'react';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';

const field = 'rounded-lg border border-slate-400/50 bg-page-bg px-3 py-2 w-full';
const button = 'rounded-lg bg-indigo-600 text-white px-4 py-2 font-semibold disabled:opacity-50';
const panel = 'glass text-sm space-y-4 rounded-2xl p-5';
const message = error => error.response?.data?.message || 'Operasi gagal. Muat semula dan cuba lagi.';

export function PasswordForm() {
  const { logout } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const { currentPassword, newPassword, confirm } = Object.fromEntries(new FormData(event.currentTarget));
    if (confirm !== newPassword) return setError('Kata laluan tidak sepadan.');
    if (new TextEncoder().encode(newPassword).length > 72) return setError('Maksimum 72 bait.');
    setBusy(true);
    try {
      await API.post('/auth/password', { currentPassword, newPassword });
      logout();
    } catch (err) { setError(message(err)); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className={panel + ' max-w-lg mx-auto'}>
    <h1 className="text-xl font-bold">Tukar kata laluan</h1>
    {['Kata laluan semasa','Kata laluan baharu (minimum 10 aksara)','Sahkan kata laluan baharu'].map((label,i) =>
      <label className="block" key={label}>{label}
        <input type="password" className={field} required minLength={i ? 10 : 1}
          autoComplete={i ? 'new-password' : 'current-password'} name={['currentPassword','newPassword','confirm'][i]} />
      </label>)}
    <p>Selepas menyimpan, log masuk semula dengan kata laluan baharu.</p>
    <p role="alert">{error}</p>
    <button disabled={busy} className={button}>Simpan kata laluan</button>
  </form>;
}

export default function Accounts() {
  const ask=useConfirm();
  const { user } = useAuth();
  const [{ users, positions }, setData] = useState({ users: [], positions: {} });
  const [selected, select] = useState(null);
  const [search, filter] = useState('');
  const [notice, notify] = useState('');
  const [credential, show] = useState(null);
  const [busy, setBusy] = useState(false);
  async function load() {
    try { setData((await API.get('/auth/users')).data); }
    catch (err) { notify(message(err)); }
  }
  useEffect(() => { load(); }, []);
  async function resetPassword() {
    if (!await ask('Tetapkan semula kata laluan ' + selected.name + ' (' + selected.username +
      ') kepada kata laluan lalai? Semua sesi aktif pengguna ini akan ditamatkan.')) return;
    setBusy(true);
    try {
      await API.post('/auth/users/' + selected.id + '/reset-password',
        { sessionVersion: selected.sessionVersion, confirmed: true });
      notify('Kata laluan ' + selected.name + ' telah ditetapkan semula kepada kata laluan lalai.');
      select(null);
      await load();
    } catch (err) { notify(message(err)); }
    finally { setBusy(false); }
  }
  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    try {
      if (selected) {
        const { id, role, appointments, active, sessionVersion } = selected;
        await API.put('/auth/users/' + id, { role, appointments, active, sessionVersion });
        notify('Akses dikemas kini. Pengguna perlu log masuk semula.');
        select(null);
      } else {
        const { data } = await API.post('/auth/register', Object.fromEntries(new FormData(form)));
        show(data);
        form.reset();
        notify('');
      }
      await load();
    } catch (err) { notify(message(err)); }
    finally { setBusy(false); }
  }
  return <section className="space-y-5">
    <h1 className="font-bold text-2xl">Pengurusan pengguna</h1>
    <section className={panel}>
      <h2 className="font-bold">Pegawai pengurusan kes dan susulan</h2>
      <p className="text-sm">Pilih pengguna dan simpan jawatan kolej untuk memberikan akses kepada kes. Pengguna perlu log masuk semula.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {Object.entries(positions).map(([code,label]) => {
          const assigned = users.filter(u=>u.active && u.appointments.includes(code));
          return <div key={code} className="text-sm">
            <b>{label}</b>
            {assigned.length ? assigned.map(u=><p key={u.id}>{u.name}</p>) :
              <p className="text-amber-700 dark:text-amber-300">Belum ditetapkan</p>}
          </div>;
        })}
      </div>
    </section>
    {credential && <div className={panel}>
      <p>Kata laluan awal untuk <b>{credential.user.username}</b> dipaparkan sekali sahaja. Serahkan secara peribadi.</p>
      <code className="block break-all select-all">{credential.temporaryPassword}</code>
      <button className={button} onClick={() => show(null)}>Tutup</button>
    </div>}
    <p role="status">{notice}</p>
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <div className={panel}>
        <input className={field} placeholder="Cari nama atau nama pengguna" aria-label="Cari pengguna" value={search} onChange={e => filter(e.target.value)} />
        <div className="max-h-96 overflow-auto divide-y divide-slate-400/20">
          {users.filter(u => (u.name+' '+u.username).toLowerCase().includes(search.toLowerCase())).map(u =>
            <button key={u.id} disabled={busy || u.id === user.id} onClick={() => {select(u);notify('');}}
              className={'block text-left w-full py-3 px-2 rounded-lg hover:bg-indigo-400/10 '+(selected?.id === u.id ? 'bg-indigo-400/15' : '')}>
              <b>{u.name}</b> {u.id === user.id && '(Anda)'}
              <small className="block">{[u.username,u.isAdmin && u.role!=='ADMIN' ? 'TEACHER + ADMIN' : u.role,...u.appointments,u.active ? 'Aktif' : 'Tidak aktif'].join(' · ')}</small>
            </button>)}
        </div>
        <button disabled={busy} onClick={() => select(null)} className={button}>+ Pengguna baharu</button>
      </div>
      <form className={panel} onSubmit={save} key={selected?.id || 'new'}>
        <h2 className="font-bold">{selected?.name || 'Pengguna baharu'}</h2>
        {!selected && <>
          <label className="block">Nama penuh<input required minLength={2} className={field} name="name" /></label>
          <label className="block">Nama pengguna<input required minLength={3} className={field} name="username" /></label>
        </>}
        <label className="block">Peranan sistem
          <select name="role" className={field} defaultValue={selected?.role || 'TEACHER'}
            onChange={e => selected && select({...selected,role:e.target.value})}>
            <option value="TEACHER">Pensyarah</option><option value="ADMIN">Pentadbir sistem</option>
          </select>
        </label>
        {selected && <>
          <label className="block"><input type="checkbox" checked={selected.active}
            onChange={e => select({...selected,active:e.target.checked})} /> Akaun aktif</label>
          {selected.active && selected.role === 'TEACHER' &&
            <button type="button" disabled={busy || !!credential} className={button} onClick={resetPassword}>
              Tetapkan Semula Kata Laluan
            </button>}
          <fieldset className="space-y-2"><legend className="font-bold">Jawatan kolej</legend>
            {Object.entries(positions).map(([code,label]) => <label key={code} className="block">
              <input type="checkbox" checked={selected.appointments.includes(code)}
                onChange={e => select({...selected, appointments:e.target.checked ?
                  [...selected.appointments,code] : selected.appointments.filter(c => c !== code)})} /> {label}{code==='KU_DISIPLIN' && <strong className="text-indigo-600"> · Akses penuh pentadbir sistem</strong>}
            </label>)}
          </fieldset>
        </>}
        <button className={button} disabled={busy || (!selected && !!credential)}>{selected ? 'Simpan akses' : 'Cipta akaun'}</button>
      </form>
    </div>
  </section>;
}
