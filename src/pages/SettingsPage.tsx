import { useEffect, useState, type FormEvent } from 'react';
import { Save, Loader2, Store } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { StoreSettings } from '../types';
import { useToast } from '../contexts/ToastContext';

const API_LIST = [
  ['GET', '/api/health', 'Status server & koneksi Supabase'],
  ['POST', '/api/auth/login', 'Login & buat JWT cookie/token'],
  ['GET', '/api/auth/me', 'Data user sedang login'],
  ['GET/POST/PUT/DELETE', '/api/users', 'CRUD manajemen user (Admin)'],
  ['GET/POST/PUT/DELETE', '/api/categories', 'CRUD kategori produk'],
  ['GET/POST/PUT/DELETE', '/api/products', 'CRUD katalog produk'],
  ['POST', '/api/products/bulk', 'Upload katalog massal (upsert SKU)'],
  ['POST', '/api/upload', 'Upload foto produk ke Supabase Storage'],
  ['GET/POST/DELETE', '/api/transactions', 'Riwayat & transaksi atomik POS'],
  ['POST', '/api/transactions/:id/void', 'Void transaksi & kembalikan stok'],
  ['GET', '/api/dashboard', 'Ringkasan KPI, grafik & top produk'],
  ['GET/PUT', '/api/settings', 'Pengaturan toko & format struk'],
];

export function SettingsPage() {
  const toast = useToast();
  const [form, setForm] = useState<StoreSettings>({
    store_name: '',
    store_address: '',
    store_phone: '',
    store_email: '',
    tax_rate: 11,
    receipt_footer: '',
    receipt_width: '58mm',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{ data: StoreSettings }>('/api/settings')
      .then((res) => setForm(res.data))
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Gagal memuat pengaturan.'))
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ data: StoreSettings; message: string }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setForm(res.data);
      toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-brand-600" />
        Memuat pengaturan...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Pengaturan Toko &amp; Struk
        </h1>
        <p className="text-sm text-slate-500">
          Informasi ini akan ditampilkan otomatis pada struk belanja thermal.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Store className="w-5 h-5 text-brand-700" />
            <h2 className="font-semibold text-slate-900">Identitas Toko</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Toko *</label>
              <input
                required
                value={form.store_name}
                onChange={(e) => setForm({ ...form, store_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">No. Telepon</label>
              <input
                value={form.store_phone}
                onChange={(e) => setForm({ ...form, store_phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email Toko</label>
              <input
                type="email"
                value={form.store_email}
                onChange={(e) => setForm({ ...form, store_email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">PPN (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={form.tax_rate}
                  onChange={(e) => setForm({ ...form, tax_rate: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Lebar Struk</label>
                <select
                  value={form.receipt_width}
                  onChange={(e) =>
                    setForm({ ...form, receipt_width: e.target.value as '58mm' | '80mm' })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="58mm">58mm</option>
                  <option value="80mm">80mm</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Toko</label>
            <textarea
              rows={2}
              value={form.store_address}
              onChange={(e) => setForm({ ...form, store_address: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Pesan Footer Struk</label>
            <textarea
              rows={2}
              value={form.receipt_footer}
              onChange={(e) => setForm({ ...form, receipt_footer: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 resize-none"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-700 text-white text-sm font-semibold hover:bg-brand-800 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
            </button>
          </div>
        </form>

        {/* Preview Struk */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="font-semibold text-slate-900 text-sm">Preview Header &amp; Footer Struk</h2>
          <div className="bg-slate-100 rounded-xl p-4 flex justify-center">
            <div
              className={`bg-white border border-dashed border-slate-300 rounded-lg p-3.5 font-mono text-center text-slate-900 w-full ${
                form.receipt_width === '58mm' ? 'max-w-[230px] text-[10px]' : 'max-w-[290px] text-[11px]'
              }`}
            >
              <p className="font-bold text-xs">{form.store_name || 'Nama Toko'}</p>
              {form.store_address && <p className="text-slate-600 mt-0.5">{form.store_address}</p>}
              {form.store_phone && <p className="text-slate-600">Telp: {form.store_phone}</p>}
              <div className="my-2.5 border-y border-dashed border-slate-300 py-2 text-left space-y-0.5 text-slate-500">
                <div className="flex justify-between">
                  <span>1x Contoh Produk</span>
                  <span>Rp20.000</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900">
                  <span>TOTAL</span>
                  <span>Rp20.000</span>
                </div>
              </div>
              <p className="text-slate-600">{form.receipt_footer || 'Terima kasih!'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* API Reference Card */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="font-semibold text-slate-900">Daftar REST API Fullstack (Vercel Serverless)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Semua endpoint di-handle oleh satu serverless function (<code className="bg-slate-100 px-1 rounded">api/index.ts</code>) agar kompatibel dengan Vercel Hobby Plan.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
              <tr>
                <th className="px-5 py-2.5">Method</th>
                <th className="px-4 py-2.5">Endpoint</th>
                <th className="px-5 py-2.5">Fungsi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {API_LIST.map(([method, path, desc]) => (
                <tr key={path}>
                  <td className="px-5 py-2.5 font-mono font-semibold text-brand-700">{method}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-800">{path}</td>
                  <td className="px-5 py-2.5 text-slate-600">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
