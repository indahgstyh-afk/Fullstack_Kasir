import type { PaymentMethod } from '../types';

export function formatRupiah(amount: number): string {
  const value = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatNumber(amount: number): string {
  return new Intl.NumberFormat('id-ID').format(Number.isFinite(amount) ? amount : 0);
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  tunai: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer',
  kartu: 'Kartu',
};

export interface ParsedCsvProduct {
  row: number;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  cost_price: number;
  sell_price: number;
  stock: number;
  min_stock: number;
  unit: string;
  description: string;
  image_url: string;
  is_active: boolean;
  error?: string;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseProductsCsv(text: string): ParsedCsvProduct[] {
  const cleaned = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = cleaned.split('\n').filter((line) => line.trim().length > 0);
  if (lines.length < 2) return [];

  // Deteksi delimiter otomatis (, atau ;)
  const headerLine = lines[0];
  const commaCount = (headerLine.match(/,/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const idx = (names: string[]) => headers.findIndex((h) => names.includes(h));

  const skuIdx = idx(['sku', 'kode', 'kode_produk']);
  const barcodeIdx = idx(['barcode']);
  const nameIdx = idx(['name', 'nama', 'nama_produk']);
  const catIdx = idx(['category', 'kategori']);
  const costIdx = idx(['cost_price', 'harga_modal', 'harga_beli', 'modal']);
  const sellIdx = idx(['sell_price', 'harga_jual', 'harga', 'price']);
  const stockIdx = idx(['stock', 'stok', 'qty']);
  const minStockIdx = idx(['min_stock', 'stok_min', 'minimal_stok']);
  const unitIdx = idx(['unit', 'satuan']);
  const descIdx = idx(['description', 'deskripsi', 'keterangan']);
  const imgIdx = idx(['image_url', 'gambar', 'foto']);
  const activeIdx = idx(['is_active', 'aktif', 'status']);

  const toNum = (raw: string | undefined, fallback = 0) => {
    if (!raw) return fallback;
    const normalized = raw.replace(/[^\d.-]/g, '');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : NaN;
  };

  const rows: ParsedCsvProduct[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    const get = (colIndex: number) => (colIndex >= 0 ? cols[colIndex] ?? '' : '');

    const sku = get(skuIdx).toUpperCase();
    const name = get(nameIdx);
    const cost_price = toNum(get(costIdx), 0);
    const sell_price = toNum(get(sellIdx), NaN);
    const stock = toNum(get(stockIdx), 0);
    const min_stock = toNum(get(minStockIdx), 5);
    const rawActive = get(activeIdx).toLowerCase();
    const is_active =
      rawActive === '' || rawActive === 'true' || rawActive === '1' || rawActive === 'ya' || rawActive === 'aktif';

    let error: string | undefined;
    if (!sku) error = 'SKU wajib diisi';
    else if (!name) error = 'Nama produk wajib diisi';
    else if (!Number.isFinite(sell_price) || sell_price < 0) error = 'Harga jual tidak valid';
    else if (!Number.isFinite(cost_price) || cost_price < 0) error = 'Harga modal tidak valid';
    else if (!Number.isFinite(stock) || stock < 0) error = 'Stok tidak valid';

    rows.push({
      row: i + 1,
      sku,
      barcode: get(barcodeIdx),
      name,
      category: get(catIdx),
      cost_price: Number.isFinite(cost_price) ? cost_price : 0,
      sell_price: Number.isFinite(sell_price) ? sell_price : 0,
      stock: Number.isFinite(stock) ? Math.floor(stock) : 0,
      min_stock: Number.isFinite(min_stock) ? Math.floor(min_stock) : 5,
      unit: get(unitIdx) || 'pcs',
      description: get(descIdx),
      image_url: get(imgIdx),
      is_active,
      error,
    });
  }

  return rows;
}

export function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
