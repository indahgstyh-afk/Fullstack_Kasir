import { useEffect, useState } from 'react';
import {
  Search,
  Printer,
  Ban,
  Trash2,
  Download,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { downloadCsvFile, formatDateTime, formatRupiah, PAYMENT_LABELS } from '../lib/format';
import type { StoreSettings, Transaction } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ReceiptModal } from '../components/ReceiptModal';
import { ConfirmModal } from '../components/ConfirmModal';

export function TransactionsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [store, setStore] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [selectedTrx, setSelectedTrx] = useState<Transaction | null>(null);
  const [voidTarget, setVoidTarget] = useState<Transaction | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (methodFilter) params.set('payment_method', methodFilter);
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);
      params.set('limit', '100');

      const [trxRes, setRes] = await Promise.all([
        apiFetch<{ data: Transaction[] }>(`/api/transactions?${params.toString()}`),
        apiFetch<{ data: StoreSettings }>('/api/settings'),
      ]);
      setTransactions(trxRes.data);
      setStore(setRes.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat riwayat transaksi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter, methodFilter, dateFrom, dateTo]);

  const totalPaid = transactions
    .filter((t) => t.status === 'paid')
    .reduce((sum, t) => sum + t.total_amount, 0);

  const openReceipt = async (trx: Transaction) => {
    try {
      const res = await apiFetch<{ data: Transaction; store: StoreSettings | null }>(
        `/api/transactions/${trx.id}`
      );
      setStore(res.store || store);
      setSelectedTrx(res.data);
    } catch {
      setSelectedTrx(trx);
    }
  };

  const handleVoid = async () => {
    if (!voidTarget) return;
    setBusy(true);
    try {
      await apiFetch(`/api/transactions/${voidTarget.id}/void`, { method: 'POST' });
      toast.success(`Transaksi ${voidTarget.invoice_number} berhasil di-void.`);
      setVoidTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal melakukan void.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiFetch(`/api/transactions/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success(`Transaksi ${deleteTarget.invoice_number} berhasil dihapus.`);
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus transaksi.');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = () => {
    downloadCsvFile(
      'riwayat-transaksi-kasirku.csv',
      ['invoice_number', 'tanggal', 'kasir', 'pelanggan', 'subtotal', 'diskon', 'pajak', 'total', 'metode', 'status'],
      transactions.map((t) => [
        t.invoice_number,
        formatDateTime(t.created_at),
        t.cashier_name,
        t.customer_name || 'Umum',
        t.subtotal,
        t.discount_amount,
        t.tax_amount,
        t.total_amount,
        PAYMENT_LABELS[t.payment_method],
        t.status,
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Riwayat Transaksi
          </h1>
          <p className="text-sm text-slate-500">
            Cari transaksi, cetak ulang struk thermal, export laporan, atau void transaksi.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Cari no. invoice, pelanggan, kasir (Enter)..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="">Semua Metode</option>
          <option value="tunai">Tunai</option>
          <option value="qris">QRIS</option>
          <option value="transfer">Transfer</option>
          <option value="kartu">Kartu</option>
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="">Semua Status</option>
          <option value="paid">Lunas</option>
          <option value="void">Void</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600 font-medium">
            {transactions.length} transaksi ditemukan
          </span>
          <span className="font-bold text-brand-800">
            Total Lunas: {formatRupiah(totalPaid)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Invoice</th>
                <th className="px-4 py-3">Kasir / Pelanggan</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Metode</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-brand-600" />
                    Memuat transaksi...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    Belum ada transaksi pada filter ini.
                  </td>
                </tr>
              ) : (
                transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <p className="font-mono text-xs font-semibold text-slate-900">{t.invoice_number}</p>
                      <p className="text-[11px] text-slate-500">{formatDateTime(t.created_at)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-900 font-medium">{t.customer_name || 'Umum'}</p>
                      <p className="text-xs text-slate-500">Kasir: {t.cashier_name}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {t.items?.length || 0} item
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {PAYMENT_LABELS[t.payment_method]}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatRupiah(t.total_amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          t.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {t.status === 'paid' ? 'Lunas' : 'Void'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openReceipt(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 text-xs font-semibold"
                          title="Lihat & cetak struk"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Struk</span>
                        </button>
                        {isAdmin && t.status === 'paid' && (
                          <button
                            onClick={() => setVoidTarget(t)}
                            className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50"
                            title="Void transaksi & kembalikan stok"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            onClick={() => setDeleteTarget(t)}
                            className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Hapus transaksi"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {dateTo && (
          <div className="px-5 py-2 text-xs text-slate-500 border-t border-slate-100">
            Sampai tanggal: {dateTo}
            <button onClick={() => setDateTo('')} className="ml-2 text-brand-700 underline">
              Reset
            </button>
          </div>
        )}
      </div>

      <ReceiptModal
        open={Boolean(selectedTrx)}
        transaction={selectedTrx}
        store={store}
        onClose={() => setSelectedTrx(null)}
        title="Cetak Ulang Struk"
      />
      <ConfirmModal
        open={Boolean(voidTarget)}
        title="Void Transaksi?"
        description={`Transaksi ${voidTarget?.invoice_number} akan dibatalkan (status Void) dan stok produk akan dikembalikan otomatis.`}
        confirmLabel="Ya, Void"
        danger={false}
        loading={busy}
        onConfirm={handleVoid}
        onCancel={() => setVoidTarget(null)}
      />
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Transaksi?"
        description={`Transaksi ${deleteTarget?.invoice_number} akan dihapus permanen. Jika masih Lunas, stok akan dikembalikan terlebih dahulu.`}
        confirmLabel="Hapus"
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
