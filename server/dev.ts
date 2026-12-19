import { app } from './app.js';
import { env, isSupabaseConfigured } from './env.js';

app.listen(env.apiPort, () => {
  console.log(`[API] KasirKu backend berjalan di http://localhost:${env.apiPort}`);
  console.log(`[API] Supabase configured: ${isSupabaseConfigured() ? 'YA' : 'BELUM (isi .env)'}`);
});
