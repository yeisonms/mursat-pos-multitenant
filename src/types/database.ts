export type TenantBusinessType = "restaurante" | "heladeria" | "retail" | "mixto";

export interface TenantModules {
  usa_mesas: boolean;
  usa_comandas_cocina: boolean;
  usa_domicilios: boolean;
  usa_recetas_insumos: boolean;
  usa_codigo_barras: boolean;
  usa_stock_directo: boolean;
  usa_pedidos_web: boolean;
  usa_finanzas_gastos: boolean;
  usa_conciliacion_transferencias: boolean;
  usa_clientes: boolean;
  usa_creditos: boolean;
  usa_proveedores: boolean;
  auto_impresion_recibo: boolean;
  bloquear_venta_sin_stock: boolean;
  usa_control_empresarial: boolean;
}

export type TenantModuleKey = keyof TenantModules;

export const DEFAULT_TENANT_MODULES: TenantModules = {
  usa_mesas: true,
  usa_comandas_cocina: true,
  usa_domicilios: true,
  usa_recetas_insumos: true,
  usa_codigo_barras: false,
  usa_stock_directo: true,
  usa_pedidos_web: true,
  usa_finanzas_gastos: true,
  usa_conciliacion_transferencias: false,
  usa_clientes: true,
  usa_creditos: false,
  usa_proveedores: false,
  auto_impresion_recibo: false,
  bloquear_venta_sin_stock: true,
  usa_control_empresarial: false,
};

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  business_type: TenantBusinessType;
  logo_url: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  currency_code: string;
  locale: string;
  timezone: string;
  is_active: boolean;
  plan_code: string;
  subscription_status?: "trial" | "active" | "past_due" | "suspended";
  subscription_ends_at?: string | null;
  monthly_price?: number;
  theme_preset?: "mursat-indigo" | "rose-beauty" | "emerald-fresh" | "amber-bistro" | "slate-minimal";
  owner_notes?: string | null;
  transferya_merchant_id?: string | null;
  last_order_number: number;
  active_modules: Partial<TenantModules> | null;
  settings: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
}

export type ProductInventoryMode = "none" | "recipe" | "direct";

export interface Category {
  id: string;
  tenant_id?: string;
  name: string;
  sort_order: number;
  is_visible_online: boolean;
  show_in_app: boolean;
  show_in_store: boolean;
  show_in_qr: boolean;
}

export interface Product {
  id: string;
  tenant_id?: string;
  name: string;
  description: string | null;
  sku?: string | null;
  barcode?: string | null;
  price: number;
  cost: number | null;
  category_id: string | null;
  image_url: string | null;
  is_available: boolean;
  is_tax_included: boolean;
  is_favorite: boolean;
  is_visible_online: boolean;
  track_inventory?: boolean;
  inventory_mode?: ProductInventoryMode;
  stock_quantity?: number;
  min_stock?: number;
}

export interface Order {
  id: string;
  tenant_id?: string;
  order_number: number;
  table_id: string | null;
  waiter_id: string | null;
  customer_id: string | null;
  client_name: string | null;
  general_notes: string | null;
  status: 'pendiente' | 'pendiente_online' | 'en_preparacion' | 'listo' | 'entregado' | 'cerrado' | 'cancelado';
  type: 'mesa' | 'domicilio' | 'recoger';
  total_amount: number;
  tip_amount: number;
  diner_count: number | null;
  created_at: string;
  closed_at: string | null;
  invoice_status: string | null;
  payment_method: string | null;
  delivery_address: string | null;
  delivery_phone: string | null;
  delivery_fee: number | null;
  delivery_person_id?: string | null;
  delivery_settled?: boolean | null;
  delivery_settled_at?: string | null;
  rejection_reason: string | null;
  estimated_time: number | null;
  inventory_deducted?: boolean;
}

export interface SelectedModifier {
  group_id: string;
  group_name: string;
  option_id: string;
  option_name: string;
  price_extra: number;
}

export interface OrderItem {
  id?: string;
  tenant_id?: string;
  order_id?: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  unit_cost?: number | null;
  notes: string | null;
  modifiers?: SelectedModifier[];
}

export interface Table {
  id: string;
  tenant_id?: string;
  name: string;
  area_id: string | null;
  capacity: number;
  status: 'libre' | 'ocupada' | 'reservada';
  x_position: number | null;
  y_position: number | null;
  shape: 'square' | 'round';
  size_label: 'small' | 'medium';
  current_order_id: string | null;
  current_waiter_id: string | null;
  printed_control?: boolean;
  qr_token?: string | null;
}

export interface TableOrderRequestItem {
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  extras_total?: number;
  notes?: string | null;
  modifiers?: SelectedModifier[];
}

export interface TableOrderRequest {
  id: string;
  tenant_id: string;
  table_id: string;
  order_id: string | null;
  diner_name: string | null;
  notes: string | null;
  items: TableOrderRequestItem[];
  total_amount: number;
  status: 'pendiente' | 'aprobado' | 'rechazado';
  rejection_reason: string | null;
  processed_by: string | null;
  processed_at: string | null;
  created_at: string;
}

export interface WaiterCallNotifyRoles {
  mesero: boolean;
  admin: boolean;
  cajero: boolean;
}

export interface TableWaiterCall {
  id: string;
  tenant_id: string;
  table_id: string;
  diner_name: string | null;
  reason: string;
  note: string | null;
  status: 'pendiente' | 'atendido';
  attended_by: string | null;
  attended_at: string | null;
  created_at: string;
}

export interface Area {
  id: string;
  tenant_id?: string;
  name: string;
}

export type PrinterPaperWidth = "80mm" | "58mm";
export type PrinterConnectionType =
  | "network"
  | "usb_windows"
  | "usb_browser"
  | "bluetooth_rawbt";

export interface Printer {
  id: string;
  tenant_id?: string;
  name: string;
  ip_address: string | null;
  port: number | null;
  paper_width?: PrinterPaperWidth | null;
  connection_type?: PrinterConnectionType | null;
  device_name?: string | null;
  auto_cut?: boolean | null;
  is_active?: boolean | null;
}

export interface CategoryPrinter {
  id: string;
  tenant_id?: string;
  category_id: string;
  printer_id: string;
}

export interface ModifierGroup {
  id: string;
  tenant_id?: string;
  name: string;
  public_name: string | null;
  price_logic: 'sum' | 'max' | 'average';
  min_selection: number;
  max_selection: number;
}

export interface ModifierOption {
  id: string;
  tenant_id?: string;
  group_id: string;
  name: string;
  price_extra: number;
}

export interface ProductModifier {
  tenant_id?: string;
  product_id: string;
  group_id: string;
}

export interface Customer {
  id: string;
  tenant_id?: string;
  name: string;
  phone: string | null;
  address?: string | null;
  notes: string | null;
  created_at?: string;
}

export type CreditTransactionType = "charge" | "payment";

export interface CreditTransaction {
  id: string;
  tenant_id?: string;
  customer_id: string;
  order_id: string | null;
  cash_register_id: string | null;
  payment_id: string | null;
  type: CreditTransactionType;
  amount: number;
  payment_method: string | null;
  notes: string | null;
  transaction_date: string;
  created_by: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Supplier {
  id: string;
  tenant_id?: string;
  name: string;
  tax_id: string | null;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  address: string | null;
  credit_days: number;
  payment_details: string | null;
  specialty_tags: string[];
  notes: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface SupplierCatalogItem {
  id: string;
  tenant_id?: string;
  supplier_id: string;
  category_id: string | null;
  product_id: string | null;
  supply_item_id: string | null;
  custom_label: string | null;
  supplier_sku: string | null;
  last_cost: number | null;
  notes: string | null;
  created_at?: string;
}

export type SupplierInvoiceStatus = "pendiente" | "parcial" | "pagada";

export type SupplierInvoiceItemType = "product" | "supply" | "custom";

export interface SupplierInvoiceItem {
  id: string;
  tenant_id?: string;
  invoice_id: string;
  supplier_id: string;
  item_type: SupplierInvoiceItemType;
  product_id: string | null;
  supply_item_id: string | null;
  description: string;
  quantity: number;
  unit_cost: number;
  line_total: number;
  applied_to_inventory: boolean;
  inventory_movement_id: string | null;
  created_at?: string;
}

export interface SupplierInvoice {
  id: string;
  tenant_id?: string;
  supplier_id: string;
  invoice_number: string | null;
  issue_date: string;
  due_date: string;
  total_amount: number;
  paid_amount: number;
  status: SupplierInvoiceStatus;
  notes: string | null;
  created_by: string | null;
  created_at?: string;
  updated_at?: string;
}

export type SupplierPaymentOrigin = "caja" | "banco";

export interface SupplierPayment {
  id: string;
  tenant_id?: string;
  supplier_id: string;
  invoice_id: string;
  cash_register_id: string | null;
  expense_id: string | null;
  amount: number;
  payment_date: string;
  payment_method: string;
  origin: SupplierPaymentOrigin;
  notes: string | null;
  created_by: string | null;
  created_at?: string;
}

export interface PaymentMethod {
  id: string;
  tenant_id?: string;
  name: string;
  is_active: boolean;
  created_at: string;
}

export interface TransferReconciliation {
  id: string;
  tenant_id?: string;
  order_id: string;
  cash_register_id: string | null;
  shift_date: string;
  status: "auto_matched" | "manual_matched" | "manual_approved";
  transferya_notification_id: string | null;
  transferya_snapshot: Record<string, unknown> | null;
  notes: string | null;
  verified_by: string | null;
  verified_at: string;
}

export interface CashRegister {
  id: string;
  tenant_id?: string;
  opened_at: string;
  closed_at: string | null;
  opened_by: string | null;
  start_amount: number;
  end_amount: number | null;
  total_sold: number;
  total_withdrawn: number;
  difference: number | null;
  status: string;
}

export interface ExpenseCategory {
  id: string;
  tenant_id?: string;
  name: string;
  created_at: string;
}

export interface Expense {
  id: string;
  tenant_id?: string;
  expense_date: string;
  amount: number;
  category_id: string;
  supplier_id?: string | null;
  provider: string | null;
  payment_method: string | null;
  receipt_type: string | null;
  notes: string | null;
  cash_register_id: string | null;
  created_at: string;
  expense_categories?: ExpenseCategory;
  cash_registers?: CashRegister;
}

export type SupplyCategory =
  | "insumo"
  | "fruta"
  | "helado"
  | "topping"
  | "lacteo"
  | "empaque"
  | "bebida"
  | "otro";

export type SupplyUnit =
  | "und"
  | "g"
  | "kg"
  | "ml"
  | "l"
  | "oz"
  | "bola"
  | "porcion";

export interface SupplyItem {
  id: string;
  tenant_id?: string;
  sku: string | null;
  name: string;
  category: SupplyCategory;
  unit: SupplyUnit;
  current_stock: number;
  min_stock: number;
  unit_cost: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type RecipeOrderTypeScope =
  | "all"
  | "mesa"
  | "llevar_domicilio"
  | "domicilio"
  | "recoger";

export interface ProductRecipeItem {
  id: string;
  tenant_id?: string;
  product_id: string;
  supply_item_id: string;
  quantity_per_unit: number;
  waste_percentage: number;
  applies_to_order_type: RecipeOrderTypeScope;
  notes: string | null;
  created_at?: string;
  supply_items?: Pick<SupplyItem, "id" | "name" | "unit" | "unit_cost" | "is_active">;
}

export interface ModifierOptionRecipeItem {
  id: string;
  tenant_id?: string;
  modifier_option_id: string;
  supply_item_id: string;
  quantity_per_selection: number;
  created_at?: string;
  supply_items?: Pick<SupplyItem, "id" | "name" | "unit" | "unit_cost" | "is_active">;
}

export type InventoryMovementType =
  | "inventario_inicial"
  | "compra_entrada"
  | "venta_salida"
  | "reversion_cancelacion"
  | "merma_desperdicio"
  | "ajuste_positivo"
  | "ajuste_negativo";

export interface InventoryMovement {
  id: string;
  tenant_id?: string;
  supply_item_id: string | null;
  product_id?: string | null;
  movement_type: InventoryMovementType;
  quantity: number;
  previous_stock: number;
  new_stock: number;
  unit_cost: number;
  total_cost: number;
  reference_order_id: string | null;
  reference_order_item_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  supply_items?: Pick<SupplyItem, "id" | "name" | "unit" | "category"> | null;
  products?: Pick<Product, "id" | "name" | "sku" | "barcode"> | null;
}
