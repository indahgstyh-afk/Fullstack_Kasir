-- =============================================================================
-- KasirKu Point of Sales (POS) — Supabase PostgreSQL Schema & Seed Data
-- =============================================================================
-- Cara pakai:
-- 1. Buka Supabase Dashboard -> SQL Editor -> New Query
-- 2. Paste seluruh isi file ini, lalu klik "Run"
-- 3. Isi environment variable SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, JWT_SECRET
--
-- Akun default (segera ganti password setelah login pertama):
--   Admin : admin@kasirku.com / admin123
--   Kasir : kasir@kasirku.com / kasir123
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- Helper trigger untuk updated_at otomatis
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 1. Tabel Users (Manajemen Pengguna & Autentikasi)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'kasir' CHECK (role IN ('admin', 'kasir')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Tabel Categories (Kategori Produk)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. Tabel Products (Katalog Produk)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  barcode TEXT DEFAULT '',
  name TEXT NOT NULL,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  cost_price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  sell_price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (sell_price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock INTEGER NOT NULL DEFAULT 5 CHECK (min_stock >= 0),
  unit TEXT NOT NULL DEFAULT 'pcs',
  image_url TEXT DEFAULT '',
  description TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_products_updated_at ON products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_products_name ON products (LOWER(name));
CREATE INDEX IF NOT EXISTS idx_products_category ON products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products (barcode);
CREATE INDEX IF NOT EXISTS idx_products_active ON products (is_active);

-- -----------------------------------------------------------------------------
-- 4. Tabel Store Settings (Pengaturan Toko & Struk)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS store_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  store_name TEXT NOT NULL DEFAULT 'KasirKu Store',
  store_address TEXT NOT NULL DEFAULT 'Jl. Merdeka No. 123, Jakarta',
  store_phone TEXT NOT NULL DEFAULT '0812-3456-7890',
  store_email TEXT NOT NULL DEFAULT 'halo@kasirku.com',
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 11.00 CHECK (tax_rate >= 0 AND tax_rate <= 100),
  receipt_footer TEXT NOT NULL DEFAULT 'Terima kasih telah berbelanja! Barang yang sudah dibeli tidak dapat ditukar.',
  receipt_width TEXT NOT NULL DEFAULT '58mm' CHECK (receipt_width IN ('58mm', '80mm')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_store_settings_updated_at ON store_settings;
CREATE TRIGGER trg_store_settings_updated_at
  BEFORE UPDATE ON store_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Tabel Transactions (Header Transaksi Penjualan)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  cashier_id UUID REFERENCES users(id) ON DELETE SET NULL,
  cashier_name TEXT NOT NULL,
  customer_name TEXT DEFAULT 'Umum',
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0),
  tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('tunai', 'qris', 'transfer', 'kartu')),
  amount_paid NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  change_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (change_amount >= 0),
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'void')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_invoice ON transactions (invoice_number);
CREATE INDEX IF NOT EXISTS idx_transactions_cashier ON transactions (cashier_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions (status);

-- -----------------------------------------------------------------------------
-- 6. Tabel Transaction Items (Detail Item Transaksi)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transaction_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  product_sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  unit_price NUMERIC(14,2) NOT NULL CHECK (unit_price >= 0),
  cost_price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  line_total NUMERIC(14,2) NOT NULL CHECK (line_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transaction_items_trx ON transaction_items (transaction_id);
CREATE INDEX IF NOT EXISTS idx_transaction_items_product ON transaction_items (product_id);

-- -----------------------------------------------------------------------------
-- Sequence nomor invoice harian
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS invoice_seq START 1;

-- -----------------------------------------------------------------------------
-- RPC: Buat Transaksi POS secara Atomik (lock stok, hitung ulang harga di DB)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_pos_transaction(
  p_cashier_id UUID,
  p_cashier_name TEXT,
  p_customer_name TEXT,
  p_payment_method TEXT,
  p_amount_paid NUMERIC,
  p_discount_amount NUMERIC,
  p_apply_tax BOOLEAN,
  p_notes TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_item JSONB;
  v_product RECORD;
  v_qty INTEGER;
  v_item_disc NUMERIC(14,2);
  v_line_total NUMERIC(14,2);
  v_subtotal NUMERIC(14,2) := 0;
  v_tax_rate NUMERIC(5,2) := 0;
  v_after_disc NUMERIC(14,2) := 0;
  v_tax_amount NUMERIC(14,2) := 0;
  v_total NUMERIC(14,2) := 0;
  v_change NUMERIC(14,2) := 0;
  v_invoice TEXT;
  v_trx_id UUID;
  v_paid NUMERIC(14,2);
  v_trx RECORD;
  v_items_out JSONB := '[]'::JSONB;
  v_inserted_item RECORD;
BEGIN
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Keranjang transaksi tidak boleh kosong';
  END IF;

  IF p_payment_method NOT IN ('tunai', 'qris', 'transfer', 'kartu') THEN
    RAISE EXCEPTION 'Metode pembayaran tidak valid';
  END IF;

  -- Ambil tarif pajak dari pengaturan toko
  IF COALESCE(p_apply_tax, FALSE) THEN
    SELECT COALESCE(tax_rate, 0) INTO v_tax_rate FROM store_settings WHERE id = 1;
  ELSE
    v_tax_rate := 0;
  END IF;

  -- Hitung subtotal dan validasi/lock stok setiap produk
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::INTEGER, 0);
    v_item_disc := GREATEST(COALESCE((v_item->>'discount_amount')::NUMERIC, 0), 0);

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Jumlah item harus lebih dari 0';
    END IF;

    SELECT * INTO v_product
    FROM products
    WHERE id = (v_item->>'product_id')::UUID
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produk dengan ID % tidak ditemukan', v_item->>'product_id';
    END IF;

    IF NOT v_product.is_active THEN
      RAISE EXCEPTION 'Produk "%" sedang tidak aktif', v_product.name;
    END IF;

    IF v_product.stock < v_qty THEN
      RAISE EXCEPTION 'Stok "%" tidak mencukupi (tersisa %)', v_product.name, v_product.stock;
    END IF;

    v_line_total := GREATEST((v_product.sell_price * v_qty) - v_item_disc, 0);
    v_subtotal := v_subtotal + v_line_total;
  END LOOP;

  -- Hitung diskon, pajak, total
  p_discount_amount := GREATEST(LEAST(COALESCE(p_discount_amount, 0), v_subtotal), 0);
  v_after_disc := v_subtotal - p_discount_amount;
  v_tax_amount := ROUND(v_after_disc * (v_tax_rate / 100.0), 0);
  v_total := v_after_disc + v_tax_amount;

  IF p_payment_method = 'tunai' THEN
    v_paid := COALESCE(p_amount_paid, 0);
    IF v_paid < v_total THEN
      RAISE EXCEPTION 'Nominal pembayaran kurang dari total belanja (total: %, dibayar: %)', v_total, v_paid;
    END IF;
    v_change := v_paid - v_total;
  ELSE
    v_paid := v_total;
    v_change := 0;
  END IF;

  -- Generate nomor invoice unik
  v_invoice := 'INV-' || TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYYMMDD') || '-' || LPAD(nextval('invoice_seq')::TEXT, 4, '0');

  -- Simpan header transaksi
  INSERT INTO transactions (
    invoice_number, cashier_id, cashier_name, customer_name,
    subtotal, discount_amount, tax_rate, tax_amount, total_amount,
    payment_method, amount_paid, change_amount, notes, status
  ) VALUES (
    v_invoice, p_cashier_id, p_cashier_name, COALESCE(NULLIF(TRIM(p_customer_name), ''), 'Umum'),
    v_subtotal, p_discount_amount, v_tax_rate, v_tax_amount, v_total,
    p_payment_method, v_paid, v_change, COALESCE(p_notes, ''), 'paid'
  )
  RETURNING * INTO v_trx;

  v_trx_id := v_trx.id;

  -- Simpan detail item dan kurangi stok
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item->>'quantity')::INTEGER;
    v_item_disc := GREATEST(COALESCE((v_item->>'discount_amount')::NUMERIC, 0), 0);

    SELECT * INTO v_product
    FROM products
    WHERE id = (v_item->>'product_id')::UUID;

    v_line_total := GREATEST((v_product.sell_price * v_qty) - v_item_disc, 0);

    INSERT INTO transaction_items (
      transaction_id, product_id, product_sku, product_name,
      unit_price, cost_price, quantity, discount_amount, line_total
    ) VALUES (
      v_trx_id, v_product.id, v_product.sku, v_product.name,
      v_product.sell_price, v_product.cost_price, v_qty, v_item_disc, v_line_total
    )
    RETURNING * INTO v_inserted_item;

    UPDATE products
    SET stock = stock - v_qty
    WHERE id = v_product.id;

    v_items_out := v_items_out || to_jsonb(v_inserted_item);
  END LOOP;

  RETURN to_jsonb(v_trx) || jsonb_build_object('items', v_items_out);
END;
$$;

-- -----------------------------------------------------------------------------
-- RPC: Void Transaksi & Kembalikan Stok secara Atomik
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION void_pos_transaction(p_transaction_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_trx RECORD;
  v_item RECORD;
BEGIN
  SELECT * INTO v_trx
  FROM transactions
  WHERE id = p_transaction_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan';
  END IF;

  IF v_trx.status = 'void' THEN
    RAISE EXCEPTION 'Transaksi sudah berstatus void';
  END IF;

  FOR v_item IN
    SELECT product_id, quantity
    FROM transaction_items
    WHERE transaction_id = p_transaction_id
      AND product_id IS NOT NULL
  LOOP
    UPDATE products
    SET stock = stock + v_item.quantity
    WHERE id = v_item.product_id;
  END LOOP;

  UPDATE transactions
  SET status = 'void'
  WHERE id = p_transaction_id
  RETURNING * INTO v_trx;

  RETURN to_jsonb(v_trx);
END;
$$;

-- -----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- Backend menggunakan SUPABASE_SERVICE_ROLE_KEY sehingga melewati RLS.
-- Tidak ada policy publik anon agar data toko tetap aman.
-- -----------------------------------------------------------------------------
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_items ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- Supabase Storage Bucket untuk Gambar Produk (public read)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', TRUE)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Seed Data Awal
-- -----------------------------------------------------------------------------
INSERT INTO store_settings (id, store_name, store_address, store_phone, store_email, tax_rate, receipt_footer, receipt_width)
VALUES (
  1,
  'KasirKu Mart & Cafe',
  'Jl. Sudirman No. 45, Jakarta Selatan',
  '0812-3456-7890',
  'kasir@kasirku.com',
  11.00,
  'Terima kasih telah berbelanja di KasirKu! Simpan struk ini sebagai bukti pembayaran.',
  '58mm'
)
ON CONFLICT (id) DO NOTHING;

-- Default users (password di-hash bcrypt cost 10)
INSERT INTO users (name, email, password_hash, role, is_active)
VALUES
  ('Admin Utama', 'admin@kasirku.com', crypt('admin123', gen_salt('bf', 10)), 'admin', TRUE),
  ('Kasir Shift 1', 'kasir@kasirku.com', crypt('kasir123', gen_salt('bf', 10)), 'kasir', TRUE)
ON CONFLICT (email) DO NOTHING;

-- Kategori default
INSERT INTO categories (name, description) VALUES
  ('Minuman', 'Kopi, teh, dan minuman kemasan'),
  ('Makanan', 'Makanan berat dan siap saji'),
  ('Snack', 'Camilan dan kue ringan'),
  ('Kebutuhan Harian', 'Produk kebutuhan sehari-hari')
ON CONFLICT (name) DO NOTHING;

-- Produk contoh
INSERT INTO products (sku, barcode, name, category_id, cost_price, sell_price, stock, min_stock, unit, description, is_active)
SELECT
  v.sku, v.barcode, v.name, c.id, v.cost_price, v.sell_price, v.stock, v.min_stock, v.unit, v.description, TRUE
FROM (VALUES
  ('MNM-001', '8991001001', 'Kopi Susu Gula Aren', 'Minuman', 12000, 22000, 45, 10, 'cup', 'Espresso dengan susu segar dan gula aren'),
  ('MNM-002', '8991001002', 'Es Teh Lemon', 'Minuman', 5000, 12000, 60, 10, 'cup', 'Teh melati dingin dengan perasan lemon segar'),
  ('MNM-003', '8991001003', 'Matcha Latte Dingin', 'Minuman', 15000, 28000, 30, 8, 'cup', 'Matcha Jepang dengan susu segar'),
  ('MNM-004', '8991001004', 'Air Mineral 600ml', 'Minuman', 2500, 5000, 120, 24, 'botol', 'Air mineral botol ukuran sedang'),
  ('MKN-001', '8992001001', 'Nasi Goreng Spesial', 'Makanan', 16000, 30000, 25, 5, 'porsi', 'Nasi goreng dengan telur, ayam suwir, dan kerupuk'),
  ('MKN-002', '8992001002', 'Mie Ayam Jamur', 'Makanan', 14000, 25000, 20, 5, 'porsi', 'Mie ayam klasik dengan topping jamur kecap'),
  ('MKN-003', '8992001003', 'Rice Bowl Chicken Katsu', 'Makanan', 18000, 32000, 18, 5, 'porsi', 'Ayam katsu renyah dengan saus teriyaki'),
  ('SNK-001', '8993001001', 'Croissant Butter', 'Snack', 10000, 20000, 15, 5, 'pcs', 'Croissant hangat berlapis mentega'),
  ('SNK-002', '8993001002', 'Kentang Goreng', 'Snack', 9000, 18000, 35, 8, 'porsi', 'Kentang goreng renyah dengan saus sambal'),
  ('SNK-003', '8993001003', 'Pisang Goreng Keju', 'Snack', 8000, 16000, 4, 5, 'porsi', 'Pisang goreng crispy topping keju dan susu kental manis'),
  ('KBH-001', '8994001001', 'Tisu Wajah 250 Sheets', 'Kebutuhan Harian', 8000, 13000, 40, 10, 'pack', 'Tisu lembut 2 ply isi 250 lembar'),
  ('KBH-002', '8994001002', 'Hand Sanitizer 100ml', 'Kebutuhan Harian', 11000, 18000, 3, 5, 'botol', 'Gel antiseptik praktis ukuran saku')
) AS v(sku, barcode, name, cat_name, cost_price, sell_price, stock, min_stock, unit, description)
LEFT JOIN categories c ON c.name = v.cat_name
ON CONFLICT (sku) DO NOTHING;
