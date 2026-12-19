import { Router } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../supabase.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Nama kategori wajib diisi').max(60),
  description: z.string().trim().max(200).optional().default(''),
});

router.use(requireAuth);

// GET /api/categories
router.get('/', async (_req, res, next) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, description, created_at')
      .order('name', { ascending: true });

    if (error) {
      res.status(500).json({ error: 'Gagal memuat kategori.' });
      return;
    }

    res.json({ data: data || [] });
  } catch (err) {
    next(err);
  }
});

// POST /api/categories
router.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data kategori tidak valid' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('categories')
      .insert(parsed.data)
      .select('id, name, description, created_at')
      .single();

    if (error) {
      if (error.code === '23505') {
        res.status(409).json({ error: 'Nama kategori sudah ada.' });
        return;
      }
      res.status(500).json({ error: 'Gagal menambahkan kategori.' });
      return;
    }

    res.status(201).json({ data, message: 'Kategori berhasil ditambahkan.' });
  } catch (err) {
    next(err);
  }
});

// PUT /api/categories/:id
router.put('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data kategori tidak valid' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('categories')
      .update(parsed.data)
      .eq('id', req.params.id)
      .select('id, name, description, created_at')
      .maybeSingle();

    if (error) {
      if (error.code === '23505') {
        res.status(409).json({ error: 'Nama kategori sudah digunakan.' });
        return;
      }
      res.status(500).json({ error: 'Gagal memperbarui kategori.' });
      return;
    }
    if (!data) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }

    res.json({ data, message: 'Kategori berhasil diperbarui.' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/categories/:id
router.delete('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('categories')
      .delete()
      .eq('id', req.params.id)
      .select('id')
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: 'Gagal menghapus kategori.' });
      return;
    }
    if (!data) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }

    res.json({ message: 'Kategori berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

export default router;
