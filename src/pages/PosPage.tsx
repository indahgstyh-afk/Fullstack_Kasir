import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Package,
  Printer,
  Banknote,
  QrCode,
  CreditCard,
  Landmark,
  Loader2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatRupiah } from '../lib/format';
import type { Category, PaymentMethod, Product, StoreSettings, Transaction } from '../types';
import { useToast } from '../contexts/ToastContext';
import { ReceiptModal } from '../components/ReceiptModal';

interface CartItem {
  product: Product;
  quantity: number;
}

const PAYMENT_OPTIONS: { value: PaymentMethod; label: string; icon: typeof Banknote }[] = [
  { value: 'tunai', label: 'Tunai', icon: Banknote },
  { value: 'qris', label: 'QRIS', icon: QrCode },
  { value: 'transfer', label: 'Transfer', icon: Landmark },
  { value: 'kartu', label: 'Kartu', icon: CreditCard },
];

export function PosPage() {
  const toast = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [cart, setCart] = useState<CartItem[]>([]);

  const [customerName, setCustomerName] = useState('Umum');
  const [discountInput, setDiscountInput] = useState('0');
  const [applyTax, setApplyTax] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('tunai');
  const [amountPaidInput, setAmountPaidInput] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [receiptTrx, setReceiptTrx] = useState<Transaction | null>(null);
  const [receiptStore, setReceiptStore] = useState<StoreSettings | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [prodRes, catRes, setRes] = await Promise.all([
        apiFetch<{ data: Product[] }>('/api/products?active=true&limit=500'),
        apiFetch<{ data: Category[] }>('/api/categories'),
        apiFetch<{ data: StoreSettings }>('/api/settings'),
      ]);
      setProducts(prodRes.data);
      setCategories(catRes.data);
      setSettings(setRes.data);
      setApplyTax(Boolean(setRes.data.tax_rate > 0));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat data kasir.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCategory !== 'all' && p.category_id !== activeCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, activeCategory]);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      toast.error(`Stok "${product.name}" habis.`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const nextQty = prev[idx].quantity + 1;
        if (nextQty > product.stock) {
          toast.error(`Maksimal stok tersedia: ${product.stock} ${product.unit}.`);
          return prev;
        }
        const clone = [...prev];
        clone[idx] = { ...clone[idx], quantity: nextQty };
        return clone;
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const next = item.quantity + delta;
          if (next > item.product.stock) {
            toast.error(`Stok maksimal ${item.product.stock} ${item.product.unit}.`);
            return item;
          }
          return { ...item, quantity: next };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleBarcodeEnter = (key: string) => {
    if (key !== 'Enter' || !search.trim()) return;
    const q = search.trim().toLowerCase();
    const exact = products.find(
      (p) => p.barcode?.toLowerCase() === q || p.sku.toLowerCase() === q
    );
    if (exact) {
      addToCart(exact);
      setSearch('');
    }
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.sell_price * item.quantity, 0),
    [cart]
  );
  const discountAmount = Math.min(Math.max(Number(discountInput) || 0, 0), subtotal);
  const taxRate = applyTax ? Number(settings?.tax_rate || 0) : 0;
  const taxAmount = Math.round((subtotal - discountAmount) * (taxRate / 100));
  const grandTotal = subtotal - discountAmount + taxAmount;
  const amountPaid = paymentMethod === 'tunai' ? Number(amountPaidInput) || 0 : grandTotal;
  const changeAmount = paymentMethod === 'tunai' ? Math.max(amountPaid - grandTotal, 0) : 0;
  const canPay = cart.length > 0 && (paymentMethod !== 'tunai' || amountPaid >= grandTotal);

  const handleCheckout = async () => {
    if (!canPay) {
      toast.error('Periksa kembali keranjang dan nominal pembayaran.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ data: Transaction; store: StoreSettings | null }>('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: customerName.trim() || 'Umum',
          payment_method: paymentMethod,
          amount_paid: amountPaid,
          discount_amount: discountAmount,
          apply_tax: applyTax,
          notes: notes.trim(),
          items: cart.map((c) => ({
            product_id: c.product.id,
            quantity: c.quantity,
            discount_amount: 0,
          })),
        }),
      });

      toast.success(`Transaksi ${res.data.invoice_number} berhasil!`);
      setReceiptTrx(res.data);
      setReceiptStore(res.store || settings);

      // Reset keranjang & refresh stok
      setCart([]);
      setCustomerName('Umum');
      setDiscountInput('0');
      setAmountPaidInput('');
      setNotes('');
      await fetchData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-5 lg:h-[calc(100vh-3rem)]">
      {/* Left: Product Catalog */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="mb-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => handleBarcodeEnter(e.key)}
              placeholder="Cari nama produk, SKU, atau scan barcode (Enter)..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
            />
          </div>
        </div>

        {/* Categories */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
          <button
            onClick={() => setActiveCategory('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              activeCategory === 'all'
                ? 'bg-brand-700 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            Semua ({products.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                activeCategory === cat.id
                  ? 'bg-brand-700 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto pr-1">
          {loading ? (
            <div className="py-16 flex items-center justify-center text-slate-500 gap-2 text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-brand-600" />
              Memuat katalog produk...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-slate-200">
              <Package className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-600">Produk tidak ditemukan.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 pb-4">
              {filteredProducts.map((product) => {
                const inCart = cart.find((c) => c.product.id === product.id)?.quantity || 0;
                const outOfStock = product.stock <= 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => addToCart(product)}
                    className={`group text-left bg-white rounded-2xl border p-2.5 transition-all flex flex-col ${
                      outOfStock
                        ? 'opacity-55 border-slate-200 cursor-not-allowed'
                        : inCart > 0
                          ? 'border-brand-500 ring-2 ring-brand-500/15 shadow-sm'
                          : 'border-slate-200 hover:border-brand-400 hover:shadow-md'
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full rounded-xl bg-slate-100 overflow-hidden mb-2.5 flex items-center justify-center">
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      ) : (
                        <Package className="w-8 h-8 text-slate-300" />
                      )}
                      {inCart > 0 && (
                        <span className="absolute top-2 right-2 min-w-[24px] h-6 px-1.5 rounded-full bg-brand-700 text-white text-xs font-bold flex items-center justify-center shadow">
                          {inCart}
                        </span>
                      )}
                      <span
                        className={`absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                          outOfStock
                            ? 'bg-rose-600 text-white'
                            : product.stock <= product.min_stock
                              ? 'bg-amber-500 text-white'
                              : 'bg-slate-900/70 text-white'
                        }`}
                      >
                        {outOfStock ? 'Habis' : `Stok: ${product.stock}`}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-400">{product.sku}</p>
                    <p className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2 flex-1">
                      {product.name}
                    </p>
                    <p className="mt-1.5 text-sm font-bold text-brand-700">
                      {formatRupiah(product.sell_price)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right: Cart & Payment Panel */}
      <div className="w-full lg:w-[390px] xl:w-[410px] bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden shrink-0">
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-brand-700" />
            <h2 className="font-semibold text-slate-900">Keranjang</h2>
            <span className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-xs font-bold">
              {cart.reduce((s, c) => s + c.quantity, 0)}
            </span>
          </div>
          {cart.length > 0 && (
            <button
              onClick={() => setCart([])}
              className="text-xs font-medium text-rose-600 hover:underline"
            >
              Kosongkan
            </button>
          )}
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 min-h-[160px] max-h-[340px] lg:max-h-none">
          {cart.length === 0 ? (
            <div className="py-12 px-4 text-center text-slate-400">
              <ShoppingCart className="w-9 h-9 mx-auto mb-2 opacity-40" />
              <p className="text-sm font-medium text-slate-500">Keranjang masih kosong</p>
              <p className="text-xs mt-0.5">Pilih produk di sebelah kiri untuk mulai transaksi.</p>
            </div>
          ) : (
            cart.map(({ product, quantity }) => (
              <div key={product.id} className="px-4 py-3 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 truncate">{product.name}</p>
                  <p className="text-xs text-slate-500">{formatRupiah(product.sell_price)}</p>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100 rounded-lg p-0.5">
                  <button
                    onClick={() => updateQty(product.id, -1)}
                    className="w-7 h-7 rounded-md bg-white text-slate-700 hover:text-brand-700 flex items-center justify-center shadow-sm"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-7 text-center text-xs font-bold">{quantity}</span>
                  <button
                    onClick={() => updateQty(product.id, 1)}
                    className="w-7 h-7 rounded-md bg-white text-slate-700 hover:text-brand-700 flex items-center justify-center shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-right min-w-[78px]">
                  <p className="text-xs font-bold text-slate-900">
                    {formatRupiah(product.sell_price * quantity)}
                  </p>
                  <button
                    onClick={() => removeFromCart(product.id)}
                    className="text-slate-400 hover:text-rose-600 mt-0.5"
                    aria-label="Hapus item"
                  >
                    <Trash2 className="w-3.5 h-3.5 inline" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Checkout Form */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/70 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Pelanggan</label>
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Umum"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Diskon (Rp)</label>
              <input
                type="number"
                min={0}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </div>
          </div>

          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-medium">{formatRupiah(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-rose-600">
                <span>Diskon</span>
                <span>-{formatRupiah(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between items-center text-slate-600">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={applyTax}
                  onChange={(e) => setApplyTax(e.target.checked)}
                  className="rounded border-slate-300 text-brand-700"
                />
                <span>PPN ({settings?.tax_rate ?? 0}%)</span>
              </label>
              <span>{formatRupiah(taxAmount)}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-slate-900 pt-1.5 border-t border-slate-200">
              <span>Total</span>
              <span className="text-brand-700">{formatRupiah(grandTotal)}</span>
            </div>
          </div>

          {/* Payment Method */}
          <div>
            <p className="text-[11px] font-medium text-slate-600 mb-1.5">Metode Pembayaran</p>
            <div className="grid grid-cols-4 gap-1.5">
              {PAYMENT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = paymentMethod === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(opt.value);
                      if (opt.value !== 'tunai') setAmountPaidInput(String(grandTotal));
                    }}
                    className={`flex flex-col items-center gap-1 py-2 rounded-xl border text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-brand-700 text-white border-brand-700'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {paymentMethod === 'tunai' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-600">Uang Diterima (Rp)</span>
                <span className="font-semibold text-emerald-700">
                  Kembali: {formatRupiah(changeAmount)}
                </span>
              </div>
              <input
                type="number"
                min={0}
                value={amountPaidInput}
                onChange={(e) => setAmountPaidInput(e.target.value)}
                placeholder="Masukkan nominal bayar"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
              />
              <div className="grid grid-cols-4 gap-1.5">
                {[grandTotal, 20000, 50000, 100000].map((val, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAmountPaidInput(String(val))}
                    className="py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-brand-50 hover:border-brand-200"
                  >
                    {idx === 0 ? 'Uang Pas' : `${val / 1000}rb`}
                  </button>
                ))}
              </div>
            </div>
          )}

          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan struk (opsional)"
            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500/30"
          />

          <button
            onClick={handleCheckout}
            disabled={!canPay || submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Printer className="w-4 h-4" />
            )}
            <span>{submitting ? 'Memproses...' : 'Bayar & Cetak Struk'}</span>
          </button>
        </div>
      </div>

      <ReceiptModal
        open={Boolean(receiptTrx)}
        transaction={receiptTrx}
        store={receiptStore}
        onClose={() => setReceiptTrx(null)}
        title="Pembayaran Berhasil — Cetak Struk"
      />
    </div>
  );
}
