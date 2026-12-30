export interface StoreSettings {
  id: number;
  store_name: string;
  store_phone: string;
  store_address: string;
  report_email: string;
  default_country_code: string;
  currency_symbol: string;
  updated_at: string;
}

export interface GroceryItem {
  id: string;
  name: string;
  price_paise: number;
  photo_url: string | null;
  photo_path: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  customer_code: string;
  name: string;
  country_code: string;
  phone: string;
  full_phone: string;
  created_at: string;
  updated_at: string;
  bill_count?: number;
  total_spent_paise?: number;
}

export interface Bill {
  id: string;
  bill_number: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  customer_phone: string;
  total_paise: number;
  item_count: number;
  whatsapp_sent_at: string | null;
  created_at: string;
}

export interface BillItem {
  id: string;
  bill_id: string;
  item_id: string | null;
  item_name: string;
  unit_price_paise: number;
  quantity: number;
  line_total_paise: number;
}

export interface BillWithItems extends Bill {
  items: BillItem[];
}

export interface BackupLog {
  id: string;
  execution_id: string | null;
  trigger_type: "scheduled" | "manual" | "restore";
  report_date: string;
  storage_path: string | null;
  email_status: "sent" | "failed" | "skipped";
  email_error: string | null;
  bills_count: number;
  revenue_paise: number;
  created_at: string;
}

export interface StoreBackupPayload {
  version: 1;
  exported_at: string;
  store_settings: StoreSettings[];
  items: GroceryItem[];
  customers: Customer[];
  bills: Bill[];
  bill_items: BillItem[];
}

export interface ItemSalesBreakdown {
  item_name: string;
  quantity_sold: number;
  revenue_paise: number;
}

export interface CustomerDailySummary {
  customer_code: string;
  customer_name: string;
  customer_phone: string;
  bills_count: number;
  items_count: number;
  total_spent_paise: number;
  bill_numbers: string[];
  items_purchased: string;
}

export interface DailyReportSummary {
  report_date: string;
  bills_count: number;
  items_sold_count: number;
  total_revenue_paise: number;
  unique_customers_count: number;
  bills: BillWithItems[];
  item_breakdown: ItemSalesBreakdown[];
  customer_breakdown: CustomerDailySummary[];
}
