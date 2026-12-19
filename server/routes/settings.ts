import { Router } from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../supabase.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();

const settingsSchema = z.object({
  store_name: z.string().trim().min(1, 'Nama toko wajib diisi').max(100),
  store_address: z.string().trim().max(250).default(''),
  store_phone: z.string().trim().max(40).default(''),
  store_email: z.string().trim().max(100).default(''),
  tax_rate: z.coerce.number().min(0).max(100).default(0),
  receipt_footer: z.string().trim().max(300).default('Terima kasih telah berbelanja!'),
  receipt_width: z.enum(['58mm', '80mm']).default('58mm'),
});

router.use(requireAuth);

// GET /api/settings
router.get('/', async (_req, res, next) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('store_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: 'Gagal memuat pengaturan toko.' });
      return;
    }

    res.json({
      data: data
        ? { ...data, tax_rate: Number(data.tax_rate) }
        : {
            id: 1,
            store_name: 'KasirKu Store',
            store_address: '',
            store_phone: '',
            store_email: '',
            tax_rate: 11,
            receipt_footer: 'Terima kasih telah berbelanja!',
            receipt_width: '58mm',
          },
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings
router.put('/', requireRole('admin'), async (req, res, next) => {
  try {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Pengaturan tidak valid' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('store_settings')
      .upsert({ id: 1, ...parsed.data }, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) {
      res.status(500).json({ error: 'Gagal menyimpan pengaturan toko.' });
      return;
    }

    res.json({
      data: { ...data, tax_rate: Number(data.tax_rate) },
      message: 'Pengaturan toko berhasil disimpan.',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
