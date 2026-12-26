import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Lock, User, AlertCircle, Eye, EyeOff, ArrowRight } from 'lucide-react';

const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const { login, user, token } = useAuth();
  const [pending,setPending] = useState(false);
  const navigate = useNavigate();

  // If already logged in, redirect accordingly
  useEffect(() => {
    if (token && user) {
      navigate(user.canReviewCases ? '/cases' : user.canDirect ? '/followup' : user.canCounsel ? '/counselling' : '/log-offence');
    }
  }, [token, user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password.trim()) {
      setError('Sila isi semua ruangan.');
      return;
    }

    if (pending) return;
    setPending(true);
    const result = await login(username, password);
    setPending(false);
    if (!result.success) {
      setError(result.message);
    }
  };

  return (
    <div className="login-screen">
      <section className="login-photo">
        <img className="campus" src="/kv-arau-campus.jpg" alt="Kampus Kolej Vokasional Arau"/>
        <img className="login-brand" src="/kv-arau-logo.jpg" alt="Logo Kolej Vokasional Arau"/>
        <div>
          <p className="kicker">Kolej Vokasional Arau</p>
          <h1>Sistem Pengurusan<br/>Disiplin Pelajar</h1>
        </div>
      </section>
      <section className="login-panel">
        <div className="login-form">
          <h2>Log masuk</h2>
          <p>Pensyarah dan guru, gunakan nombor telefon yang didaftarkan.</p>
          {error && <div role="alert" className="flex gap-2 items-center text-sm mt-5 text-rose-600"><AlertCircle size={18}/>{error}</div>}
          <form onSubmit={handleSubmit}>
            <label htmlFor="username">Nombor telefon atau nama pengguna</label>
            <div className="relative">
              <User size={18}/>
              <input id="username" autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} placeholder="01X-XXXXXXX atau nama pengguna" required/>
            </div>
            <label htmlFor="password">Kata laluan</label>
            <div className="relative">
              <Lock size={18}/>
              <input id="password" autoComplete="current-password" type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Kata laluan" required/>
              <button type="button" className="icon-btn absolute right-2 top-1/2 -translate-y-1/2" onClick={()=>setShowPassword(!showPassword)}
                aria-label={showPassword?'Sembunyikan kata laluan':'Papar kata laluan'}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button>
            </div>
            <button className="login-submit" disabled={pending}>{pending?'Menyemak…':'Log masuk'} <ArrowRight size={18}/></button>
          </form>
          <small>Untuk bantuan akses, hubungi pentadbir sistem.</small>
        </div>
        <footer>© {new Date().getFullYear()} Kolej Vokasional Arau</footer>
      </section>
    </div>
  );
};

export default Login;
