import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Store, Eye, EyeOff, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

interface HealthStatus {
  status: 'ok' | 'needs_config' | 'db_error' | 'error';
  supabase_configured?: boolean;
  db_connected?: boolean;
  message?: string;
}

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [health, setHealth] = useState<HealthStatus | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setHealth(d))
      .catch(() => setHealth({ status: 'error', message: 'Backend API tidak terjangkau.' }));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email.trim(), password);
      toast.success(`Selamat datang, ${user.name}!`);
      navigate(user.role === 'kasir' ? '/pos' : '/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal login.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-teal-50/40 to-slate-100 p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex w-14 h-14 rounded-2xl bg-brand-700 text-white items-center justify-center shadow-lg shadow-brand-700/20 mb-3">
            <Store className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">KasirKu POS</h1>
          <p className="text-sm text-slate-500 mt-1">
            Aplikasi Point of Sales Modern berbasis React &amp; Supabase
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/60 border border-slate-200/80 p-6 sm:p-7">
          <h2 className="text-lg font-semibold text-slate-900 mb-1">Masuk ke Akun</h2>
          <p className="text-xs text-slate-500 mb-5">
            Gunakan email dan password yang terdaftar oleh administrator toko.
          </p>

          {health && health.status === 'needs_config' && (
            <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Supabase belum dikonfigurasi</p>
                <p className="mt-0.5 leading-relaxed">
                  Salin <code className="bg-amber-100 px-1 rounded">.env.example</code> ke{' '}
                  <code className="bg-amber-100 px-1 rounded">.env</code>, isi kredensial Supabase,
                  dan jalankan <code className="bg-amber-100 px-1 rounded">supabase/schema.sql</code>.
                </p>
              </div>
            </div>
          )}

          {health && health.status === 'db_error' && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Koneksi database bermasalah</p>
                <p className="mt-0.5">{health.message}</p>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@kasirku.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Tampilkan password"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Memproses...' : 'Masuk'}</span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
              <span className="font-medium">Akun Default (dari seed SQL):</span>
              {health?.status === 'ok' && (
                <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                  <CheckCircle2 className="w-3 h-3" /> DB Terhubung
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@kasirku.com');
                  setPassword('admin123');
                }}
                className="text-left p-2 rounded-lg bg-slate-50 hover:bg-brand-50 border border-slate-200 hover:border-brand-200 transition-colors"
              >
                <p className="font-semibold text-slate-800">Admin</p>
                <p className="text-slate-500 truncate">admin@kasirku.com</p>
                <p className="text-slate-400">pass: admin123</p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('kasir@kasirku.com');
                  setPassword('kasir123');
                }}
                className="text-left p-2 rounded-lg bg-slate-50 hover:bg-brand-50 border border-slate-200 hover:border-brand-200 transition-colors"
              >
                <p className="font-semibold text-slate-800">Kasir</p>
                <p className="text-slate-500 truncate">kasir@kasirku.com</p>
                <p className="text-slate-400">pass: kasir123</p>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
