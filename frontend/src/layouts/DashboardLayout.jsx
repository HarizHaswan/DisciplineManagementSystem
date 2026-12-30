import ConfirmationProvider from '../components/Confirmation';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  ChartColumn, ClipboardList, HeartHandshake, Users, FilePenLine, Files, Mail,
  LogOut, Menu, X, KeyRound, ShieldCheck, Sun, Moon, CalendarDays, UserCog,
} from 'lucide-react';

export default function DashboardLayout({ children }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const menuButton = useRef(null);
  const closeButton = useRef(null);
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');
  const [today, setToday] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setToday(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const wide = matchMedia('(min-width:1024px)');
    const close = () => setOpen(false);
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, [open]);
  function dismiss() {
    setOpen(false);
    requestAnimationFrame(() => menuButton.current?.focus());
  }

  const admin = user.isAdmin;
  const groups = [
    ['Utama', [
      ['/', 'Analisis Kesalahan', ChartColumn, user.canViewAnalytics],
      ['/students', 'Direktori Pelajar', Users, true],
    ]],
    ['Disiplin', [
      ['/log-offence', 'Rekod Kesalahan', FilePenLine, true],
      ['/offences', 'Senarai Kesalahan', Files, true],
      ['/cases', 'Pengurusan Kes', ShieldCheck, user.canReviewCases],
      ['/followup', 'Susulan & SOP 1:3:7', ClipboardList, user.canFollowUp],
      ['/counselling', 'Rujukan Kaunseling', HeartHandshake, user.canCounsel],
      ['/warning-letters', 'Surat Amaran', Mail, true],
    ]],
    ['Tetapan', [
      ['/accounts', 'Pengguna', UserCog, admin],
      ['/password', 'Kata Laluan', KeyRound, true],
    ]],
  ];
  const role = user.appointments?.map(a => a.replaceAll('_',' ')).join(' · ') || (admin ? 'Pentadbir' : 'Pensyarah');
  return <div className="workspace" onKeyDown={e => { if (open && e.key === 'Escape') dismiss(); }}>
    <a className="skip-nav" href="#page-main">Langkau ke kandungan</a>
    {open && <div className="fixed inset-0 z-40 bg-slate-950/45 lg:hidden" onClick={dismiss}/>}
    <aside id="sidebar" className={'rail '+(open?'is-open':'')}>
      <div className="brand">
        <img src="/kv-arau-logo.jpg" alt="Kolej Vokasional Arau" width="1600" height="532"/>
        <button className="icon-btn lg:hidden" ref={closeButton} aria-label="Tutup menu" onClick={dismiss}><X size={20}/></button>
      </div>
      <nav aria-label="Menu utama">
        {groups.map(([title,items]) => {
          const visible = items.filter(([path,,,allowed]) => allowed);
          return visible.length > 0 && <section key={title}>
            <h2>{title}</h2>
            {visible.map(([path,name,Icon]) =>
              <Link key={path} to={path} onClick={()=>setOpen(false)}
                aria-current={pathname===path ? 'page' : undefined}>
                <Icon size={18} strokeWidth={1.8}/>{name}
              </Link>)}
          </section>;
        })}
      </nav>
      <button className="signout" onClick={()=>{logout();navigate('/login');}}><LogOut size={18}/>Log keluar</button>
    </aside>
    <div className="flex flex-col flex-1 min-w-0" inert={open}>
      <header className="toolbar">
        <button className="icon-btn lg:hidden" ref={menuButton} onClick={()=>setOpen(true)} aria-label="Buka menu" aria-controls="sidebar" aria-expanded={open}><Menu size={21}/></button>
        <strong className="hidden sm:block">Sistem Pengurusan Disiplin</strong>
        <strong className="sm:hidden truncate">{groups.flatMap(([,links])=>links).find(([path])=>pathname===path)?.[1] || 'KV Arau'}</strong>
        <div className="flex-1"/>
        <span className="hidden xl:flex items-center gap-2 text-sm"><CalendarDays size={16}/>{today.toLocaleDateString('ms-MY',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kuala_Lumpur'})}</span>
        <button className="icon-btn" onClick={()=>setDark(!dark)} title={dark?'Mod cerah':'Mod gelap'}>{dark?<Sun size={19}/>:<Moon size={18}/>}</button>
        <div className="identity" title={user.name+' · '+role}>
          <span>{user.name.slice(0,1).toUpperCase()}</span>
          <div className="hidden sm:block min-w-0"><b className="block truncate">{user.name}</b><small className="block truncate">{role}</small></div>
        </div>
      </header>
      <main id="page-main" tabIndex={-1} className="flex-1 overflow-y-auto min-w-0" key={pathname}>
        <ConfirmationProvider><div className="page-body">{children}</div></ConfirmationProvider>
      </main>
    </div>
  </div>;
}
