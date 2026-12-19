import { Router } from 'express';
import { getSupabaseAdmin } from '../supabase.js';
import { requireAuth } from '../auth.js';

const router = Router();

router.use(requireAuth);

// GET /api/dashboard
router.get('/', async (_req, res, next) => {
  try {
    const supabase = getSupabaseAdmin();

    // Gunakan zona waktu Asia/Jakarta (+07:00) untuk tanggal hari ini
    const nowJakarta = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const todayStr = nowJakarta.toISOString().slice(0, 10);
    const startOf7Days = new Date(nowJakarta.getTime() - 6 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const [productsRes, recentTrxRes, last7DaysRes] = await Promise.all([
      supabase
        .from('products')
        .select('id, sku, name, stock, min_stock, unit, sell_price, is_active')
        .eq('is_active', true),
      supabase
        .from('transactions')
        .select('id, invoice_number, customer_name, cashier_name, total_amount, payment_method, status, created_at')
        .order('created_at', { ascending: false })
        .limit(6),
      supabase
        .from('transactions')
        .select(
          'id, total_amount, status, created_at, transaction_items(product_name, quantity, line_total)'
        )
        .eq('status', 'paid')
        .gte('created_at', `${startOf7Days}T00:00:00+07:00`),
    ]);

    if (productsRes.error || recentTrxRes.error || last7DaysRes.error) {
      res.status(500).json({ error: 'Gagal memuat ringkasan dashboard.' });
      return;
    }

    const products = productsRes.data || [];
    const lowStockProducts = products
      .filter((p) => p.stock <= p.min_stock)
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 6);

    const paidTrx = last7DaysRes.data || [];

    // Hitung grafik 7 hari terakhir
    const dailyMap = new Map<string, { date: string; label: string; revenue: number; count: number }>();
    const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(nowJakarta.getTime() - i * 24 * 60 * 60 * 1000);
      const iso = d.toISOString().slice(0, 10);
      const label = `${dayNames[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
      dailyMap.set(iso, { date: iso, label, revenue: 0, count: 0 });
    }

    let todayRevenue = 0;
    let todayCount = 0;
    const productSales = new Map<string, { name: string; quantity: number; revenue: number }>();

    for (const trx of paidTrx) {
      const jktDate = new Date(new Date(trx.created_at).getTime() + 7 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      const amount = Number(trx.total_amount);

      const bucket = dailyMap.get(jktDate);
      if (bucket) {
        bucket.revenue += amount;
        bucket.count += 1;
      }

      if (jktDate === todayStr) {
        todayRevenue += amount;
        todayCount += 1;
      }

      for (const item of trx.transaction_items || []) {
        const key = item.product_name;
        const curr = productSales.get(key) || { name: key, quantity: 0, revenue: 0 };
        curr.quantity += Number(item.quantity);
        curr.revenue += Number(item.line_total);
        productSales.set(key, curr);
      }
    }

    const topProducts = Array.from(productSales.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    res.json({
      data: {
        summary: {
          today_revenue: todayRevenue,
          today_transactions: todayCount,
          total_products: products.length,
          low_stock_count: products.filter((p) => p.stock <= p.min_stock).length,
          week_revenue: paidTrx.reduce((sum, t) => sum + Number(t.total_amount), 0),
        },
        sales_chart: Array.from(dailyMap.values()),
        top_products: topProducts,
        low_stock_products: lowStockProducts,
        recent_transactions: (recentTrxRes.data || []).map((t) => ({
          ...t,
          total_amount: Number(t.total_amount),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
