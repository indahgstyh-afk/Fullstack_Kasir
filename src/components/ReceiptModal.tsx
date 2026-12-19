import { useState } from 'react';
import { Printer, X, CheckCircle2 } from 'lucide-react';
import type { StoreSettings, Transaction } from '../types';
import { formatDateTime, formatRupiah, PAYMENT_LABELS } from '../lib/format';

interface ReceiptModalProps {
  open: boolean;
  transaction: Transaction | null;
  store: StoreSettings | null;
  onClose: () => void;
  title?: string;
}

export function ReceiptModal({ open, transaction, store, onClose, title }: ReceiptModalProps) {
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>(store?.receipt_width || '58mm');

  if (!open || !transaction) return null;

  const storeName = store?.store_name || 'KasirKu Store';
  const storeAddress = store?.store_address || '';
  const storePhone = store?.store_phone || '';
  const footer = store?.receipt_footer || 'Terima kasih telah berbelanja!';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header Modal */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between no-print">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <h3 className="font-semibold text-slate-900">{title || 'Struk Transaksi'}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Width selector */}
        <div className="px-5 pt-3 flex items-center justify-between text-xs no-print">
          <span className="text-slate-500 font-medium">Ukuran kertas thermal:</span>
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            {(['58mm', '80mm'] as const).map((w) => (
              <button
                key={w}
                onClick={() => setPaperWidth(w)}
                className={`px-3 py-1 rounded-md font-medium transition-colors ${
                  paperWidth === w
                    ? 'bg-white text-brand-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        {/* Printable Receipt Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-slate-100/70 flex justify-center">
          <div
            id="receipt-print-area"
            className={`bg-white text-slate-900 font-mono shadow-sm border border-dashed border-slate-300 rounded-lg p-4 w-full ${
              paperWidth === '58mm' ? 'receipt-58mm max-w-[260px] text-[11px]' : 'receipt-80mm max-w-[330px] text-xs'
            }`}
          >
            {/* Store Header */}
            <div className="text-center border-b border-dashed border-slate-400 pb-2.5 mb-2.5">
              <p className="font-bold text-sm tracking-tight">{storeName}</p>
              {storeAddress && <p className="text-[10px] leading-snug mt-0.5 text-slate-700">{storeAddress}</p>}
              {storePhone && <p className="text-[10px] text-slate-700">Telp: {storePhone}</p>}
            </div>

            {/* Meta Info */}
            <div className="space-y-0.5 border-b border-dashed border-slate-400 pb-2 mb-2 text-[10px]">
              <div className="flex justify-between gap-2">
                <span>No. Struk</span>
                <span className="font-semibold text-right">{transaction.invoice_number}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Tanggal</span>
                <span className="text-right">{formatDateTime(transaction.created_at)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Kasir</span>
                <span className="text-right">{transaction.cashier_name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Pelanggan</span>
                <span className="text-right">{transaction.customer_name || 'Umum'}</span>
              </div>
              {transaction.status === 'void' && (
                <div className="mt-1 py-0.5 text-center border border-slate-900 font-bold tracking-widest">
                  *** VOID / DIBATALKAN ***
                </div>
              )}
            </div>

            {/* Items */}
            <div className="space-y-1.5 border-b border-dashed border-slate-400 pb-2 mb-2">
              {transaction.items.map((item, idx) => (
                <div key={item.id || idx}>
                  <p className="font-medium leading-tight">{item.product_name}</p>
                  <div className="flex justify-between text-[10px] text-slate-700">
                    <span>
                      {item.quantity} x {formatRupiah(item.unit_price)}
                      {item.discount_amount > 0 ? ` (-${formatRupiah(item.discount_amount)})` : ''}
                    </span>
                    <span className="font-medium text-slate-900">{formatRupiah(item.line_total)}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Totals */}
            <div className="space-y-1 border-b border-dashed border-slate-400 pb-2 mb-2">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatRupiah(transaction.subtotal)}</span>
              </div>
              {transaction.discount_amount > 0 && (
                <div className="flex justify-between">
                  <span>Diskon</span>
                  <span>-{formatRupiah(transaction.discount_amount)}</span>
                </div>
              )}
              {transaction.tax_amount > 0 && (
                <div className="flex justify-between">
                  <span>PPN ({transaction.tax_rate}%)</span>
                  <span>{formatRupiah(transaction.tax_amount)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-xs pt-1 border-t border-dotted border-slate-300">
                <span>TOTAL</span>
                <span>{formatRupiah(transaction.total_amount)}</span>
              </div>
              <div className="flex justify-between pt-0.5">
                <span>Bayar ({PAYMENT_LABELS[transaction.payment_method]})</span>
                <span>{formatRupiah(transaction.amount_paid)}</span>
              </div>
              <div className="flex justify-between">
                <span>Kembalian</span>
                <span>{formatRupiah(transaction.change_amount)}</span>
              </div>
            </div>

            {transaction.notes && (
              <p className="text-[10px] text-slate-600 mb-2">Catatan: {transaction.notes}</p>
            )}

            {/* Footer */}
            <div className="text-center text-[10px] text-slate-700 leading-snug pt-1">
              <p>{footer}</p>
              <p className="mt-1.5 text-[9px] text-slate-400">Powered by KasirKu POS</p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="px-5 py-4 border-t border-slate-100 flex gap-2.5 no-print">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
          >
            Tutup
          </button>
          <button
            onClick={handlePrint}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-700 text-white text-sm font-semibold hover:bg-brand-800 transition-colors shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Struk</span>
          </button>
        </div>
      </div>
    </div>
  );
}
