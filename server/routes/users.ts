import { Router } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../supabase.js';
import { hashPassword, requireAuth, requireRole } from '../auth.js';

const router = Router();

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100),
  email: z.string().trim().toLowerCase().email('Format email tidak valid'),
  password: z.string().min(6, 'Password minimal 6 karakter').max(100),
  role: z.enum(['admin', 'kasir']).default('kasir'),
  is_active: z.boolean().default(true),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100).optional(),
  email: z.string().trim().toLowerCase().email('Format email tidak valid').optional(),
  password: z.string().min(6, 'Password minimal 6 karakter').max(100).optional().or(z.literal('')),
  role: z.enum(['admin', 'kasir']).optional(),
  is_active: z.boolean().optional(),
});

// Semua endpoint manajemen user khusus Admin
router.use(requireAuth, requireRole('admin'));

// GET /api/users
router.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const role = typeof req.query.role === 'string' ? req.query.role.trim() : '';

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('users')
      .select('id, name, email, role, is_active, created_at, updated_at')
      .order('created_at', { ascending: false });

    if (search) {
      const safe = search.replace(/[%_,()]/g, '');
      if (safe) {
        query = query.or(`name.ilike.%${safe}%,email.ilike.%${safe}%`);
      }
    }
    if (role === 'admin' || role === 'kasir') {
      query = query.eq('role', role);
    }

    const { data, error } = await query;
    if (error) {
      res.status(500).json({ error: 'Gagal memuat daftar pengguna.' });
      return;
    }

    res.json({ data: data || [] });
  } catch (err) {
    next(err);
  }
});

// GET /api/users/:id
router.get('/:id', async (req, res, next) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('users')
      .select('id, name, email, role, is_active, created_at, updated_at')
      .eq('id', req.params.id)
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: 'Gagal memuat data pengguna.' });
      return;
    }
    if (!data) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

// POST /api/users
router.post('/', async (req, res, next) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pengguna tidak valid' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const passwordHash = await hashPassword(parsed.data.password);

    const { data, error } = await supabase
      .from('users')
      .insert({
        name: parsed.data.name,
        email: parsed.data.email,
        password_hash: passwordHash,
        role: parsed.data.role,
        is_active: parsed.data.is_active,
      })
      .select('id, name, email, role, is_active, created_at, updated_at')
      .single();

    if (error) {
      if (error.code === '23505') {
        res.status(409).json({ error: 'Email sudah terdaftar.' });
        return;
      }
      res.status(500).json({ error: 'Gagal membuat pengguna baru.' });
      return;
    }

    res.status(201).json({ data, message: 'Pengguna berhasil ditambahkan.' });
  } catch (err) {
    next(err);
  }
});

// PUT /api/users/:id
router.put('/:id', async (req, res, next) => {
  try {
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pengguna tidak valid' });
      return;
    }

    if (req.params.id === req.user!.id && parsed.data.is_active === false) {
      res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
      return;
    }
    if (req.params.id === req.user!.id && parsed.data.role === 'kasir') {
      res.status(400).json({ error: 'Anda tidak dapat menurunkan role akun Anda sendiri.' });
      return;
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.email !== undefined) updates.email = parsed.data.email;
    if (parsed.data.role !== undefined) updates.role = parsed.data.role;
    if (parsed.data.is_active !== undefined) updates.is_active = parsed.data.is_active;
    if (parsed.data.password && parsed.data.password.length >= 6) {
      updates.password_hash = await hashPassword(parsed.data.password);
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', req.params.id)
      .select('id, name, email, role, is_active, created_at, updated_at')
      .maybeSingle();

    if (error) {
      if (error.code === '23505') {
        res.status(409).json({ error: 'Email sudah digunakan pengguna lain.' });
        return;
      }
      res.status(500).json({ error: 'Gagal memperbarui pengguna.' });
      return;
    }
    if (!data) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    res.json({ data, message: 'Pengguna berhasil diperbarui.' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/users/:id
router.delete('/:id', async (req, res, next) => {
  try {
    if (req.params.id === req.user!.id) {
      res.status(400).json({ error: 'Anda tidak dapat menghapus akun Anda sendiri.' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('users')
      .delete()
      .eq('id', req.params.id)
      .select('id')
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: 'Gagal menghapus pengguna.' });
      return;
    }
    if (!data) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    res.json({ message: 'Pengguna berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

export default router;
