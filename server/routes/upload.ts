import { Router } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import { getSupabaseAdmin } from '../supabase.js';
import { env } from '../env.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 }, // 3MB (aman di bawah batas Vercel 4.5MB)
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_TYPES.has(file.mimetype)) {
      cb(new Error('Format gambar harus JPG, PNG, WEBP, atau GIF.'));
      return;
    }
    cb(null, true);
  },
});

router.use(requireAuth, requireRole('admin'));

// POST /api/upload — multipart/form-data (field: "file")
router.post('/', (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'File gagal diproses.' });
      return;
    }

    try {
      if (!req.file) {
        res.status(400).json({ error: 'Pilih file gambar terlebih dahulu.' });
        return;
      }

      const supabase = getSupabaseAdmin();
      const ext = EXT_MAP[req.file.mimetype] || 'jpg';
      const fileName = `products/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from(env.storageBucket)
        .upload(fileName, req.file.buffer, {
          contentType: req.file.mimetype,
          upsert: false,
        });

      if (uploadError) {
        res.status(500).json({
          error: `Gagal upload ke Supabase Storage bucket "${env.storageBucket}": ${uploadError.message}. Pastikan bucket sudah dibuat dan bersifat public.`,
        });
        return;
      }

      const { data: publicData } = supabase.storage.from(env.storageBucket).getPublicUrl(fileName);
      res.status(201).json({
        url: publicData.publicUrl,
        path: fileName,
        message: 'Gambar berhasil diunggah.',
      });
    } catch (e) {
      next(e);
    }
  });
});

export default router;
