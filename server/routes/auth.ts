import { Router } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../supabase.js';
import {
  clearAuthCookie,
  hashPassword,
  requireAuth,
  setAuthCookie,
  signAuthToken,
  verifyPassword,
} from '../auth.js';
import type { AuthUser, UserRole } from '../types.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email('Format email tidak valid').transform((v) => v.trim().toLowerCase()),
  password: z.string().min(1, 'Password wajib diisi'),
});

const updateProfileSchema = z.object({
  name: z.string().min(2, 'Nama minimal 2 karakter').max(100).optional(),
  current_password: z.string().optional(),
  new_password: z.string().min(6, 'Password baru minimal 6 karakter').max(100).optional(),
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data login tidak valid' });
      return;
    }

    const { email, password } = parsed.data;
    const supabase = getSupabaseAdmin();

    const { data: user, error } = await supabase
      .from('users')
      .select('id, name, email, password_hash, role, is_active')
      .eq('email', email)
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: 'Gagal memeriksa kredensial di database.' });
      return;
    }

    if (!user) {
      res.status(401).json({ error: 'Email atau password salah.' });
      return;
    }

    if (!user.is_active) {
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi admin.' });
      return;
    }

    const match = await verifyPassword(password, user.password_hash);
    if (!match) {
      res.status(401).json({ error: 'Email atau password salah.' });
      return;
    }

    const authUser: AuthUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as UserRole,
      is_active: user.is_active,
    };

    const token = signAuthToken(authUser);
    setAuthCookie(res, token);

    res.json({
      message: 'Login berhasil',
      user: authUser,
      token,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/logout
router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Logout berhasil' });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// PUT /api/auth/profile
router.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Input tidak valid' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const updates: Record<string, unknown> = {};

    if (parsed.data.name) {
      updates.name = parsed.data.name.trim();
    }

    if (parsed.data.new_password) {
      if (!parsed.data.current_password) {
        res.status(400).json({ error: 'Masukkan password saat ini untuk mengganti password.' });
        return;
      }

      const { data: dbUser, error: fetchErr } = await supabase
        .from('users')
        .select('password_hash')
        .eq('id', req.user!.id)
        .single();

      if (fetchErr || !dbUser) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }

      const valid = await verifyPassword(parsed.data.current_password, dbUser.password_hash);
      if (!valid) {
        res.status(400).json({ error: 'Password saat ini salah.' });
        return;
      }

      updates.password_hash = await hashPassword(parsed.data.new_password);
    }

    if (Object.keys(updates).length === 0) {
      res.json({ user: req.user, message: 'Tidak ada perubahan.' });
      return;
    }

    const { data: updated, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', req.user!.id)
      .select('id, name, email, role, is_active')
      .single();

    if (error || !updated) {
      res.status(500).json({ error: 'Gagal memperbarui profil.' });
      return;
    }

    res.json({ user: updated, message: 'Profil berhasil diperbarui.' });
  } catch (err) {
    next(err);
  }
});

export default router;
