import { Router } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../supabase.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();

const productSchema = z.object({
  sku: z.string().trim().min(1, 'SKU wajib diisi').max(50),
  barcode: z.string().trim().max(80).optional().default(''),
  name: z.string().trim().min(1, 'Nama produk wajib diisi').max(150),
  category_id: z.string().uuid().nullable().optional(),
  cost_price: z.coerce.number().min(0, 'Harga modal tidak boleh negatif').default(0),
  sell_price: z.coerce.number().min(0, 'Harga jual tidak boleh negatif'),
  stock: z.coerce.number().int('Stok harus bilangan bulat').min(0, 'Stok tidak boleh negatif').default(0),
  min_stock: z.coerce.number().int().min(0).default(5),
  unit: z.string().trim().min(1).max(30).default('pcs'),
  image_url: z.string().trim().max(500).optional().default(''),
  description: z.string().trim().max(500).optional().default(''),
  is_active: z.boolean().default(true),
});

const bulkProductItemSchema = z.object({
  sku: z.string().trim().min(1, 'SKU wajib diisi').max(50),
  barcode: z.string().trim().max(80).optional().default(''),
  name: z.string().trim().min(1, 'Nama produk wajib diisi').max(150),
  category: z.string().trim().max(60).optional().default(''),
  cost_price: z.coerce.number().min(0).default(0),
  sell_price: z.coerce.number().min(0),
  stock: z.coerce.number().int().min(0).default(0),
  min_stock: z.coerce.number().int().min(0).default(5),
  unit: z.string().trim().min(1).max(30).default('pcs'),
  description: z.string().trim().max(500).optional().default(''),
  image_url: z.string().trim().max(500).optional().default(''),
  is_active: z.boolean().optional().default(true),
});

const bulkSchema = z.object({
  items: z.array(bulkProductItemSchema).min(1, 'Daftar produk kosong').max(500, 'Maksimal 500 produk per upload'),
});

router.use(requireAuth);

// GET /api/products
router.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categoryId = typeof req.query.category_id === 'string' ? req.query.category_id.trim() : '';
    const active = typeof req.query.active === 'string' ? req.query.active.trim() : '';
    const lowStock = req.query.low_stock === 'true';
    const page = Math.max(Number(req.query.page || 1), 1);
    const limit = Math.min(Math.max(Number(req.query.limit || 200), 1), 500);
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('products')
      .select(
        'id, sku, barcode, name, category_id, cost_price, sell_price, stock, min_stock, unit, image_url, description, is_active, created_at, updated_at, categories(id, name)',
        { count: 'exact' }
      )
      .order('name', { ascending: true })
      .range(from, to);

    if (search) {
      const safe = search.replace(/[%_,()]/g, '');
      if (safe) {
        query = query.or(`name.ilike.%${safe}%,sku.ilike.%${safe}%,barcode.ilike.%${safe}%`);
      }
    }
    if (categoryId) {
      query = query.eq('category_id', categoryId);
    }
    if (active === 'true') {
      query = query.eq('is_active', true);
    } else if (active === 'false') {
      query = query.eq('is_active', false);
    }

    const { data, error, count } = await query;
    if (error) {
      res.status(500).json({ error: 'Gagal memuat katalog produk.' });
      return;
    }

    let rows = (data || []).map((row) => ({
      ...row,
      cost_price: Number(row.cost_price),
      sell_price: Number(row.sell_price),
    }));

    if (lowStock) {
      rows = rows.filter((p) => p.stock <= p.min_stock);
    }

    res.json({
      data: rows,
      pagination: {
        page,
        limit,
        total: lowStock ? rows.length : count ?? rows.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/products/bulk (harus di atas /:id)
router.post('/bulk', requireRole('admin'), async (req, res, next) => {
  try {
    const parsed = bulkSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Format data katalog tidak valid',
        issues: parsed.error.issues.slice(0, 10),
      });
      return;
    }

    const supabase = getSupabaseAdmin();

    // Ambil kategori yang sudah ada
    const { data: existingCategories, error: catErr } = await supabase
      .from('categories')
      .select('id, name');
    if (catErr) {
      res.status(500).json({ error: 'Gagal membaca kategori.' });
      return;
    }

    const categoryMap = new Map<string, string>();
    for (const c of existingCategories || []) {
      categoryMap.set(c.name.trim().toLowerCase(), c.id);
    }

    // Buat kategori baru otomatis jika belum ada
    const newCategoryNames = new Set<string>();
    for (const item of parsed.data.items) {
      const catName = item.category?.trim();
      if (catName && !categoryMap.has(catName.toLowerCase())) {
        newCategoryNames.add(catName);
      }
    }

    if (newCategoryNames.size > 0) {
      const { data: insertedCats, error: insertCatErr } = await supabase
        .from('categories')
        .upsert(
          Array.from(newCategoryNames).map((name) => ({ name, description: '' })),
          { onConflict: 'name' }
        )
        .select('id, name');

      if (!insertCatErr && insertedCats) {
        for (const c of insertedCats) {
          categoryMap.set(c.name.trim().toLowerCase(), c.id);
        }
      }
    }

    // Deduplikasi berdasarkan SKU (baris terakhir menang)
    const deduped = new Map<string, Record<string, unknown>>();
    for (const item of parsed.data.items) {
      const catId = item.category ? categoryMap.get(item.category.trim().toLowerCase()) || null : null;
      deduped.set(item.sku.toUpperCase(), {
        sku: item.sku.toUpperCase(),
        barcode: item.barcode || '',
        name: item.name,
        category_id: catId,
        cost_price: item.cost_price,
        sell_price: item.sell_price,
        stock: item.stock,
        min_stock: item.min_stock,
        unit: item.unit || 'pcs',
        description: item.description || '',
        image_url: item.image_url || '',
        is_active: item.is_active ?? true,
      });
    }

    const payload = Array.from(deduped.values());
    const { data, error } = await supabase
      .from('products')
      .upsert(payload, { onConflict: 'sku' })
      .select('id, sku, name');

    if (error) {
      res.status(500).json({ error: `Gagal mengimpor katalog: ${error.message}` });
      return;
    }

    res.status(201).json({
      message: `${data?.length || payload.length} produk berhasil diimpor / diperbarui.`,
      count: data?.length || payload.length,
      data,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:id
router.get('/:id', async (req, res, next) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('products')
      .select(
        'id, sku, barcode, name, category_id, cost_price, sell_price, stock, min_stock, unit, image_url, description, is_active, created_at, updated_at, categories(id, name)'
      )
      .eq('id', req.params.id)
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: 'Gagal memuat detail produk.' });
      return;
    }
    if (!data) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }
    res.json({
      data: {
        ...data,
        cost_price: Number(data.cost_price),
        sell_price: Number(data.sell_price),
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/products
router.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data produk tidak valid' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('products')
      .insert({
        ...parsed.data,
        sku: parsed.data.sku.toUpperCase(),
        category_id: parsed.data.category_id || null,
      })
      .select(
        'id, sku, barcode, name, category_id, cost_price, sell_price, stock, min_stock, unit, image_url, description, is_active, created_at, updated_at, categories(id, name)'
      )
      .single();

    if (error) {
      if (error.code === '23505') {
        res.status(409).json({ error: 'SKU produk sudah digunakan.' });
        return;
      }
      res.status(500).json({ error: 'Gagal menambahkan produk.' });
      return;
    }

    res.status(201).json({
      data: { ...data, cost_price: Number(data.cost_price), sell_price: Number(data.sell_price) },
      message: 'Produk berhasil ditambahkan.',
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/products/:id
router.put('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const parsed = productSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data produk tidak valid' });
      return;
    }

    const updates: Record<string, unknown> = { ...parsed.data };
    if (typeof updates.sku === 'string') {
      updates.sku = updates.sku.toUpperCase();
    }
    if ('category_id' in updates && !updates.category_id) {
      updates.category_id = null;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('products')
      .update(updates)
      .eq('id', req.params.id)
      .select(
        'id, sku, barcode, name, category_id, cost_price, sell_price, stock, min_stock, unit, image_url, description, is_active, created_at, updated_at, categories(id, name)'
      )
      .maybeSingle();

    if (error) {
      if (error.code === '23505') {
        res.status(409).json({ error: 'SKU produk sudah digunakan produk lain.' });
        return;
      }
      res.status(500).json({ error: 'Gagal memperbarui produk.' });
      return;
    }
    if (!data) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }

    res.json({
      data: { ...data, cost_price: Number(data.cost_price), sell_price: Number(data.sell_price) },
      message: 'Produk berhasil diperbarui.',
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/products/:id
router.delete('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('products')
      .delete()
      .eq('id', req.params.id)
      .select('id')
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: 'Gagal menghapus produk.' });
      return;
    }
    if (!data) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }

    res.json({ message: 'Produk berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

export default router;
