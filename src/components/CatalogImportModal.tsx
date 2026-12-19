import { useState, useRef } from 'react';
import { X, FileSpreadsheet, Download, CheckCircle2, AlertCircle, Upload } from 'lucide-react';
import { parseProductsCsv, formatRupiah, type ParsedCsvProduct } from '../lib/format';
import { apiFetch } from '../lib/api';
import { useToast } from '../contexts/ToastContext';

interface CatalogImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

export function CatalogImportModal({ open, onClose, onImported }: CatalogImportModalProps) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ParsedCsvProduct[]>([]);
  const [importing, setImporting] = useState(false);

  if (!open) return null;

  const validRows = rows.filter((r) => !r.error);
  const invalidRows = rows.filter((r) => Boolean(r.error));

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    const parsed = parseProductsCsv(text);
    if (parsed.length === 0) {
      toast.error('File CSV kosong atau header kolom tidak terbaca.');
      setRows([]);
      return;
    }
    setRows(parsed);
  };

  const handleImport = async () => {
    if (validRows.length === 0) {
      toast.error('Tidak ada baris produk yang valid untuk diimpor.');
      return;
    }
    setImporting(true);
    try {
      const payload = validRows.map(({ row: _row, error: _err, ...item }) => item);
      const res = await apiFetch<{ message: string; count: number }>('/api/products/bulk', {
        method: 'POST',
        body: JSON.stringify({ items: payload }),
      });
      toast.success(res.message);
      setRows([]);
      setFileName('');
      onImported();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengimpor katalog produk.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">Upload Katalog Produk (CSV)</h3>
              <p className="text-xs text-slate-500">
                Produk dengan SKU sama akan otomatis diperbarui (upsert). Kategori baru dibuat otomatis.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-sm text-slate-600">
              <p className="font-medium text-slate-900">Format Kolom CSV</p>
              <p className="text-xs mt-0.5 font-mono text-slate-500">
                sku, barcode, name, category, cost_price, sell_price, stock, min_stock, unit, description, image_url, is_active
              </p>
            </div>
            <a
              href="/templates/template-produk.csv"
              download
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-100 shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Download Template</span>
            </a>
          </div>

          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className="border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center cursor-pointer hover:border-brand-500 hover:bg-brand-50/30 transition-colors"
          >
            <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-800">
              {fileName ? `File dipilih: ${fileName}` : 'Klik atau tarik file CSV ke sini'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Mendukung pemisah koma (,) atau titik koma (;). Maksimal 500 produk per upload.
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </div>

          {rows.length > 0 && (
            <>
              <div className="flex flex-wrap gap-3 text-xs font-medium">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {validRows.length} baris valid siap diimpor
                </span>
                {invalidRows.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 text-rose-700">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {invalidRows.length} baris bermasalah (akan dilewati)
                  </span>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase tracking-wide border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">Baris</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Nama Produk</th>
                      <th className="px-3 py-2">Kategori</th>
                      <th className="px-3 py-2 text-right">Harga Jual</th>
                      <th className="px-3 py-2 text-right">Stok</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.slice(0, 100).map((r) => (
                      <tr key={r.row} className={r.error ? 'bg-rose-50/50' : ''}>
                        <td className="px-3 py-2 text-slate-500">#{r.row}</td>
                        <td className="px-3 py-2 font-mono font-medium">{r.sku || '-'}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{r.name || '-'}</td>
                        <td className="px-3 py-2 text-slate-600">{r.category || '-'}</td>
                        <td className="px-3 py-2 text-right">{formatRupiah(r.sell_price)}</td>
                        <td className="px-3 py-2 text-right">{r.stock} {r.unit}</td>
                        <td className="px-3 py-2">
                          {r.error ? (
                            <span className="text-rose-600 font-medium">{r.error}</span>
                          ) : (
                            <span className="text-emerald-600 font-medium">Siap</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {rows.length > 100 && (
                  <p className="text-xs text-slate-500 text-center py-2 bg-slate-50 border-t border-slate-100">
                    Menampilkan 100 dari {rows.length} baris preview.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-4 border-t border-slate-100 flex justify-end gap-2.5 bg-slate-50/50">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            onClick={handleImport}
            disabled={importing || validRows.length === 0}
            className="px-5 py-2 rounded-xl bg-brand-700 text-white text-sm font-semibold hover:bg-brand-800 disabled:opacity-50"
          >
            {importing ? 'Mengimpor...' : `Impor ${validRows.length} Produk`}
          </button>
        </div>
      </div>
    </div>
  );
}
