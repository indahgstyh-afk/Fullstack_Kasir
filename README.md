# KasirKu — Aplikasi Point of Sales (POS) Fullstack

Aplikasi Point of Sales (POS) sederhana, modern, dan siap produksi menggunakan **React.js + TypeScript + Tailwind CSS**, backend **REST API Express** yang dibundel sebagai **Vercel Serverless Function**, serta database **Supabase PostgreSQL** & **Supabase Storage**.

## Fitur Utama

- **Autentikasi & Otorisasi (JWT + HttpOnly Cookie)** — login aman menggunakan `bcryptjs`, role `admin` dan `kasir`.
- **Dashboard Penjualan** — KPI omzet hari ini, jumlah transaksi, produk aktif, peringatan stok menipis, grafik penjualan 7 hari (`Recharts`), dan top 5 produk terlaris.
- **Kasir / Point of Sales (POS)** — pencarian cepat, dukungan scan barcode (`Enter`), filter kategori, keranjang interaktif, diskon, opsi PPN, pilihan metode pembayaran (`Tunai`, `QRIS`, `Transfer`, `Kartu`), tombol nominal cepat, hitung kembalian otomatis, dan transaksi atomik di PostgreSQL.
- **Cetak Struk Thermal (`58mm` & `80mm`)** — preview langsung setelah bayar dan cetak ulang dari riwayat transaksi melalui `window.print()` dengan CSS `@media print` khusus thermal printer.
- **Katalog Produk & Kategori (CRUD Lengkap)** — upload foto produk ke Supabase Storage, harga modal/jual + margin otomatis, stok minimum, status aktif/nonaktif, export CSV, dan **Upload Katalog Produk Massal via CSV** (auto-upsert by SKU & auto-buat kategori baru).
- **Riwayat Transaksi** — pencarian invoice, filter tanggal/metode/status, export CSV, cetak ulang struk, **Void transaksi** (otomatis mengembalikan stok), dan hapus transaksi.
- **Manajemen User (Admin)** — tambah, edit, reset password, aktif/nonaktifkan akun Admin maupun Kasir.
- **Pengaturan Toko & Struk (Admin)** — nama toko, alamat, nomor telepon, PPN (%), lebar kertas default (`58mm`/`80mm`), dan pesan footer struk.

---

## Teknologi

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, Lucide Icons, Recharts
- **Backend / API:** Express 4, Zod, JWT (`jsonwebtoken`), `bcryptjs`, Multer (1 serverless function di `api/index.ts` agar hemat & lolos batas 12 functions Vercel Hobby Plan)
- **Database & Storage:** Supabase PostgreSQL (RPC atomik `create_pos_transaction` & `void_pos_transaction`), Row Level Security (RLS), Supabase Storage (`product-images`)
- **Deployment:** Vercel

---

## Cara Setup & Menjalankan Lokal

### 1. Install Dependencies
```bash
npm install
```

### 2. Setup Database Supabase
1. Buat project baru di [Supabase](https://supabase.com/).
2. Buka **SQL Editor → New Query**.
3. Copy dan jalankan seluruh isi file [`supabase/schema.sql`](supabase/schema.sql).
   - Skrip ini otomatis membuat semua tabel, index, trigger, fungsi RPC transaksi atomik, RLS, bucket storage `product-images`, serta seed data awal (kategori, produk contoh, pengaturan toko, dan 2 akun default).

### 3. Konfigurasi Environment Variable
Salin `.env.example` menjadi `.env`:
```env
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
SUPABASE_STORAGE_BUCKET=product-images
JWT_SECRET=ganti-dengan-random-string-minimal-32-karakter
API_PORT=3001
```
> Ambil `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` dari **Supabase Dashboard → Project Settings → API**. Jangan pernah menaruh `service_role` key di variabel frontend (`VITE_*`).

### 4. Jalankan Development Server
```bash
npm run dev
```
- Frontend React: `http://localhost:5173`
- Backend REST API: `http://localhost:3001/api`

---

## Akun Default (Seed SQL)

| Role | Email | Password | Hak Akses |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@kasirku.com` | `admin123` | Akses penuh (User, Produk, Kategori, Void, Pengaturan) |
| **Kasir** | `kasir@kasirku.com` | `kasir123` | Kasir/POS, lihat katalog & riwayat, cetak struk |

> Segera ganti password default setelah login pertama.

---

## Daftar REST API

| Method | Endpoint | Akses | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Publik | Cek status server & koneksi Supabase |
| `POST` | `/api/auth/login` | Publik | Login (mengembalikan cookie HttpOnly & JWT token) |
| `POST` | `/api/auth/logout` | Publik | Logout & hapus cookie |
| `GET` | `/api/auth/me` | Login | Profil user saat ini |
| `PUT` | `/api/auth/profile` | Login | Update nama / ganti password sendiri |
| `GET` | `/api/users` | Admin | Daftar semua user (`?search=&role=`) |
| `GET` | `/api/users/:id` | Admin | Detail user |
| `POST` | `/api/users` | Admin | Tambah user baru |
| `PUT` | `/api/users/:id` | Admin | Update user / reset password |
| `DELETE` | `/api/users/:id` | Admin | Hapus user |
| `GET` | `/api/categories` | Login | Daftar kategori produk |
| `POST` | `/api/categories` | Admin | Tambah kategori |
| `PUT` | `/api/categories/:id` | Admin | Update kategori |
| `DELETE` | `/api/categories/:id` | Admin | Hapus kategori |
| `GET` | `/api/products` | Login | Daftar produk (`?search=&category_id=&active=&low_stock=&page=&limit=`) |
| `GET` | `/api/products/:id` | Login | Detail produk |
| `POST` | `/api/products` | Admin | Tambah produk |
| `POST` | `/api/products/bulk` | Admin | Upload katalog massal (upsert berdasarkan SKU) |
| `PUT` | `/api/products/:id` | Admin | Update produk |
| `DELETE` | `/api/products/:id` | Admin | Hapus produk |
| `POST` | `/api/upload` | Admin | Upload gambar produk ke Supabase Storage (`multipart/form-data`, field `file`) |
| `GET` | `/api/transactions` | Login | Daftar transaksi (`?search=&status=&payment_method=&date_from=&date_to=`) |
| `GET` | `/api/transactions/:id` | Login | Detail transaksi + data toko untuk struk |
| `POST` | `/api/transactions` | Login | Buat transaksi atomik (validasi harga & stok di DB) |
| `POST` | `/api/transactions/:id/void` | Admin | Batalkan transaksi & kembalikan stok |
| `DELETE` | `/api/transactions/:id` | Admin | Hapus transaksi (kembalikan stok jika masih lunas) |
| `GET` | `/api/dashboard` | Login | KPI harian, grafik 7 hari, produk terlaris, stok menipis |
| `GET` | `/api/settings` | Login | Ambil pengaturan toko & struk |
| `PUT` | `/api/settings` | Admin | Update pengaturan toko & struk |

---

## Format Upload Katalog CSV

Unduh template langsung dari halaman **Katalog Produk → Upload Katalog CSV → Download Template**, atau gunakan file [`public/templates/template-produk.csv`](public/templates/template-produk.csv).

Kolom yang didukung (pemisah `,` atau `;`):
```csv
sku,barcode,name,category,cost_price,sell_price,stock,min_stock,unit,description,image_url,is_active
MNM-101,8991009901,Americano Dingin,Minuman,9000,18000,50,10,cup,Espresso double shot dengan air dingin,,true
```

---

## Deploy ke Vercel

1. Push repository ini ke GitHub.
2. Buka [Vercel Dashboard](https://vercel.com/new) dan import repository `Fullstack_Kasir`.
3. Framework preset otomatis terdeteksi **Vite** (sesuai `vercel.json`).
4. Tambahkan **Environment Variables** di Vercel Project Settings:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_STORAGE_BUCKET` (`product-images`)
   - `JWT_SECRET` (random string minimal 32 karakter)
5. Klik **Deploy**.
