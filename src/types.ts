export type UserRole = 'admin' | 'kasir';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  created_at?: string;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category_id: string | null;
  categories?: { id: string; name: string } | null;
  cost_price: number;
  sell_price: number;
  stock: number;
  min_stock: number;
  unit: string;
  image_url: string;
  description: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface StoreSettings {
  id?: number;
  store_name: string;
  store_address: string;
  store_phone: string;
  store_email: string;
  tax_rate: number;
  receipt_footer: string;
  receipt_width: '58mm' | '80mm';
}

export type PaymentMethod = 'tunai' | 'qris' | 'transfer' | 'kartu';

export interface TransactionItem {
  id?: string;
  product_id?: string | null;
  product_sku: string;
  product_name: string;
  unit_price: number;
  cost_price?: number;
  quantity: number;
  discount_amount: number;
  line_total: number;
}

export interface Transaction {
  id: string;
  invoice_number: string;
  cashier_id?: string | null;
  cashier_name: string;
  customer_name: string;
  subtotal: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  payment_method: PaymentMethod;
  amount_paid: number;
  change_amount: number;
  notes: string;
  status: 'paid' | 'void';
  created_at: string;
  items: TransactionItem[];
}

export interface DashboardData {
  summary: {
    today_revenue: number;
    today_transactions: number;
    total_products: number;
    low_stock_count: number;
    week_revenue: number;
  };
  sales_chart: { date: string; label: string; revenue: number; count: number }[];
  top_products: { name: string; quantity: number; revenue: number }[];
  low_stock_products: {
    id: string;
    sku: string;
    name: string;
    stock: number;
    min_stock: number;
    unit: string;
  }[];
  recent_transactions: {
    id: string;
    invoice_number: string;
    customer_name: string;
    cashier_name: string;
    total_amount: number;
    payment_method: PaymentMethod;
    status: 'paid' | 'void';
    created_at: string;
  }[];
}
