import { Router } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../supabase.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();

const createTransactionSchema = z.object({
  customer_name: z.string().trim().max(100).optional().default('Umum'),
  payment_method: z.enum(['tunai', 'qris', 'transfer', 'kartu']),
  amount_paid: z.coerce.number().min(0).default(0),
  discount_amount: z.coerce.number().min(0).default(0),
  apply_tax: z.boolean().default(false),
  notes: z.string().trim().max(300).optional().default(''),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid('ID produk tidak valid'),
        quantity: z.coerce.number().int().positive('Jumlah minimal 1'),
        discount_amount: z.coerce.number().min(0).default(0),
      })
    )
    .min(1, 'Keranjang belanja tidak boleh kosong'),
});

router.use(requireAuth);

// GET /api/transactions
router.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const paymentMethod = typeof req.query.payment_method === 'string' ? req.query.payment_method.trim() : '';
    const dateFrom = typeof req.query.date_from === 'string' ? req.query.date_from.trim() : '';
    const dateTo = typeof req.query.date_to === 'string' ? req.query.date_to.trim() : '';
    const page = Math.max(Number(req.query.page || 1), 1);
    const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 200);
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('transactions')
      .select(
        'id, invoice_number, cashier_id, cashier_name, customer_name, subtotal, discount_amount, tax_rate, tax_amount, total_amount, payment_method, amount_paid, change_amount, notes, status, created_at, transaction_items(id, product_sku, product_name, quantity, unit_price, discount_amount, line_total)',
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .range(from, to);

    if (search) {
      const safe = search.replace(/[%_,()]/g, '');
      if (safe) {
        query = query.or(`invoice_number.ilike.%${safe}%,customer_name.ilike.%${safe}%,cashier_name.ilike.%${safe}%`);
      }
    }
    if (status === 'paid' || status === 'void') {
      query = query.eq('status', status);
    }
    if (['tunai', 'qris', 'transfer', 'kartu'].includes(paymentMethod)) {
      query = query.eq('payment_method', paymentMethod);
    }
    if (dateFrom) {
      query = query.gte('created_at', `${dateFrom}T00:00:00+07:00`);
    }
    if (dateTo) {
      query = query.lte('created_at', `${dateTo}T23:59:59+07:00`);
    }

    const { data, error, count } = await query;
    if (error) {
      res.status(500).json({ error: 'Gagal memuat riwayat transaksi.' });
      return;
    }

    const rows = (data || []).map((t) => ({
      ...t,
      subtotal: Number(t.subtotal),
      discount_amount: Number(t.discount_amount),
      tax_rate: Number(t.tax_rate),
      tax_amount: Number(t.tax_amount),
      total_amount: Number(t.total_amount),
      amount_paid: Number(t.amount_paid),
      change_amount: Number(t.change_amount),
      items: (t.transaction_items || []).map((i) => ({
        ...i,
        unit_price: Number(i.unit_price),
        discount_amount: Number(i.discount_amount),
        line_total: Number(i.line_total),
      })),
    }));

    res.json({
      data: rows,
      pagination: { page, limit, total: count ?? rows.length },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/transactions/:id
router.get('/:id', async (req, res, next) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data: trx, error } = await supabase
      .from('transactions')
      .select(
        '*, transaction_items(id, product_id, product_sku, product_name, unit_price, cost_price, quantity, discount_amount, line_total)'
      )
      .eq('id', req.params.id)
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: 'Gagal memuat detail transaksi.' });
      return;
    }
    if (!trx) {
      res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
      return;
    }

    const { data: settings } = await supabase
      .from('store_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    res.json({
      data: {
        ...trx,
        subtotal: Number(trx.subtotal),
        discount_amount: Number(trx.discount_amount),
        tax_rate: Number(trx.tax_rate),
        tax_amount: Number(trx.tax_amount),
        total_amount: Number(trx.total_amount),
        amount_paid: Number(trx.amount_paid),
        change_amount: Number(trx.change_amount),
        items: (trx.transaction_items || []).map((i: Record<string, unknown>) => ({
          ...i,
          unit_price: Number(i.unit_price),
          cost_price: Number(i.cost_price),
          discount_amount: Number(i.discount_amount),
          line_total: Number(i.line_total),
        })),
      },
      store: settings || null,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/transactions
router.post('/', async (req, res, next) => {
  try {
    const parsed = createTransactionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data transaksi tidak valid' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc('create_pos_transaction', {
      p_cashier_id: req.user!.id,
      p_cashier_name: req.user!.name,
      p_customer_name: parsed.data.customer_name || 'Umum',
      p_payment_method: parsed.data.payment_method,
      p_amount_paid: parsed.data.amount_paid,
      p_discount_amount: parsed.data.discount_amount,
      p_apply_tax: parsed.data.apply_tax,
      p_notes: parsed.data.notes || '',
      p_items: parsed.data.items,
    });

    if (error) {
      res.status(400).json({ error: error.message || 'Gagal menyimpan transaksi.' });
      return;
    }

    const { data: settings } = await supabase
      .from('store_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    res.status(201).json({
      message: 'Transaksi berhasil disimpan!',
      data,
      store: settings || null,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/transactions/:id/void
router.post('/:id/void', requireRole('admin'), async (req, res, next) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc('void_pos_transaction', {
      p_transaction_id: req.params.id,
    });

    if (error) {
      res.status(400).json({ error: error.message || 'Gagal membatalkan transaksi.' });
      return;
    }

    res.json({ message: 'Transaksi berhasil di-void dan stok dikembalikan.', data });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/transactions/:id
router.delete('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const supabase = getSupabaseAdmin();

    // Cek status dulu: jika masih paid, void dulu agar stok kembali
    const { data: existing, error: fetchErr } = await supabase
      .from('transactions')
      .select('id, status')
      .eq('id', req.params.id)
      .maybeSingle();

    if (fetchErr) {
      res.status(500).json({ error: 'Gagal memeriksa transaksi.' });
      return;
    }
    if (!existing) {
      res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
      return;
    }

    if (existing.status === 'paid') {
      const { error: voidErr } = await supabase.rpc('void_pos_transaction', {
        p_transaction_id: req.params.id,
      });
      if (voidErr) {
        res.status(400).json({ error: `Gagal mengembalikan stok sebelum hapus: ${voidErr.message}` });
        return;
      }
    }

    const { error: delErr } = await supabase
      .from('transactions')
      .delete()
      .eq('id', req.params.id);

    if (delErr) {
      res.status(500).json({ error: 'Gagal menghapus transaksi.' });
      return;
    }

    res.json({ message: 'Transaksi berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

export default router;
