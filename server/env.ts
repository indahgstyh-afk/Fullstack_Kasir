import dotenv from 'dotenv';

dotenv.config();

export const env = {
  supabaseUrl: process.env.SUPABASE_URL?.trim() || '',
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '',
  storageBucket: process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'product-images',
  jwtSecret: process.env.JWT_SECRET?.trim() || '',
  nodeEnv: process.env.NODE_ENV || 'development',
  apiPort: Number(process.env.API_PORT || 3001),
  isProd: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
};

export function isSupabaseConfigured(): boolean {
  return Boolean(
    env.supabaseUrl &&
      env.supabaseServiceKey &&
      !env.supabaseUrl.includes('your-project-id') &&
      !env.supabaseServiceKey.includes('your-supabase-service-role-key')
  );
}

export function getJwtSecret(): string {
  if (env.jwtSecret && env.jwtSecret.length >= 16) {
    return env.jwtSecret;
  }
  if (env.isProd) {
    throw new Error('JWT_SECRET environment variable belum dikonfigurasi (minimal 16 karakter).');
  }
  return 'kasirku-dev-only-secret-change-in-production-2026';
}
