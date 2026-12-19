import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { isSupabaseConfigured } from './env.js';
import { getSupabaseAdmin } from './supabase.js';

import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import categoryRoutes from './routes/categories.js';
import productRoutes from './routes/products.js';
import uploadRoutes from './routes/upload.js';
import transactionRoutes from './routes/transactions.js';
import dashboardRoutes from './routes/dashboard.js';
import settingsRoutes from './routes/settings.js';

export const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '4mb' }));

// Health check & status konfigurasi database
app.get('/api/health', async (_req, res) => {
  const configured = isSupabaseConfigured();
  if (!configured) {
    res.json({
      status: 'needs_config',
      supabase_configured: false,
      message: 'SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum diisi.',
      timestamp: new Date().toISOString(),
    });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from('store_settings').select('id').limit(1);
    res.json({
      status: error ? 'db_error' : 'ok',
      supabase_configured: true,
      db_connected: !error,
      ...(error ? { message: error.message } : {}),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      status: 'error',
      supabase_configured: true,
      db_connected: false,
      message: err instanceof Error ? err.message : 'Unknown error',
    });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/settings', settingsRoutes);

// 404 handler untuk API
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: `Endpoint API tidak ditemukan: ${req.method} ${req.originalUrl}` });
});

// Global error handler
app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[API Error]', err.message);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Terjadi kesalahan pada server.',
  });
});
