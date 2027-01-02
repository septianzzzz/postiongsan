export type RouteKey =
  | 'dashboard'
  | 'pos'
  | 'input-pesanan'
  | 'rekap-harian'
  | 'rekap-event'
  | 'rekap-pesanan'
  | 'rekap-menu'
  | 'rekap-paket'
  | 'menu-makanan'
  | 'paket'
  | 'pelanggan'
  | 'lain-bahan'
  | 'lain-kalender'
  | 'lain-perlengkapan'
  | 'pengaturan-global'
  | 'pengaturan-pos'
  | 'pengaturan-meja'
  | 'pengaturan-pesanan'
  | 'pengaturan-event'
  | 'pengaturan-invoice'
  | 'pengaturan-menu'
  | 'pengaturan-bahan'
  | 'pengaturan-perlengkapan'
  | 'pengaturan-user'
  | 'pengaturan-role'
  | 'pengaturan-database';

export type DatabaseMode = 'memori' | 'eksternal';
export type StorageProvider = 'lokal' | 'filebrowser' | 'object_storage';
export type AllowedImageFormat = 'PNG' | 'JPG' | 'WEBP' | 'SVG';
export type BackupInterval = 'harian' | 'mingguan' | 'bulanan';

export type OrderType = 'dine_in' | 'take_away' | 'antar';
export type OrderSource = 'pos' | 'input_pesanan';
export type PaymentMethod = 'Tunai' | 'QRIS' | 'Transfer Bank' | 'Kartu Debit';
export type PaymentType = 'lunas' | 'sebagian';
export type OrderStatus = 'Menunggu' | 'Diproses' | 'Selesai' | 'Dibatalkan';
export type EventStatus = 'Terjadwal' | 'Berlangsung' | 'Selesai';

export interface Category {
  id: string;
  name: string;
  description: string;
  active: boolean;
  sortOrder: number;
}

export interface MenuCompositionItem {
  ingredientId?: string;
  name: string;
  qty: number;
  unit: string;
}

export interface MenuItem {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  price: number;
  description: string;
  imageUrl?: string;
  compositions?: MenuCompositionItem[];
  available: boolean;
}

export interface PackageItem {
  menuItemId: string;
  name: string;
  qty: number;
}

export interface PackageRecord {
  id: string;
  code: string;
  name: string;
  pax: number; // Kapasitas jumlah orang / porsi per paket
  price: number;
  description: string;
  imageUrl?: string;
  items: PackageItem[];
  available: boolean;
}

export interface OrderItem {
  menuItemId: string;
  itemType?: 'menu' | 'paket';
  packageId?: string;
  packagePax?: number;
  packageItems?: PackageItem[];
  name: string;
  categoryName: string;
  price: number;
  qty: number;
  note?: string;
}

export interface Order {
  id: string;
  code: string;
  slug?: string;
  source?: OrderSource;
  inputDate?: string; // YYYY-MM-DD (tanggal penginputan)
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  orderType: OrderType;
  customerName: string;
  customerPhone?: string;
  tableNumber?: string;
  pickupNote?: string;
  eventId?: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  taxAmount: number;
  serviceCharge: number;
  shippingFee?: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentType?: PaymentType;
  partialPaymentAmount?: number;
  settlementAmount?: number;
  settlementNote?: string;
  settlementDate?: string;
  amountPaid?: number;
  change?: number;
  status: OrderStatus;
  cashierName: string;
  note?: string;
}

export interface EventRecord {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD (Tanggal Mulai)
  endDate?: string; // YYYY-MM-DD (Tanggal Selesai)
  location: string;
  organizer: string;
  targetOrders: number;
  status: EventStatus;
  description: string;
}

export interface GlobalSettings {
  businessName: string;
  logoUrl?: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  receiptFooter: string;
  whatsappMessageFormat: string;
  currency: 'IDR';
  taxPercent: number;
  serviceChargePercent: number;
  orderCodePrefix: string;
  defaultOrderType: OrderType;
  autoPrintReceipt: boolean;
  showUnavailableInPos: boolean;
  showPhotosInMenu: boolean;
  defaultMenuSort: 'name' | 'price_asc' | 'price_desc';
  enabledPaymentMethods: PaymentMethod[];
  defaultOrderStatus: OrderStatus;
  requireTableForDineIn: boolean;
  requirePhoneInOrder: boolean;
  enableEventLinking: boolean;
  allowDiscountInPos: boolean;
  defaultEventTargetOrders: number;
  defaultEventStatus: EventStatus;
  requireEventLocation: boolean;
  showCompletedEventsInDropdown: boolean;
  orderInputCodePrefix: string;
  eventOrderCodePrefix: string;
  invoicePrefix: string;
  invoiceBankName: string;
  invoiceBankAccount: string;
  invoiceBankHolder: string;
  invoiceTerms: string;
  invoiceShowLogo: boolean;
  invoiceShowTax: boolean;
  invoiceShowBankInfo: boolean;
  invoiceShowSignature: boolean;
  databaseMode: DatabaseMode;
  databaseProvider: string;
  databaseHost: string;
  databaseName: string;
  autoBackupEnabled: boolean;
  autoBackupInterval: BackupInterval;
  storageProvider: StorageProvider;
  storageBucketName: string;
  storageBaseUrl: string;
  storageMaxFileSizeMb: number;
  storageAllowedFormats: AllowedImageFormat[];
  storageAutoCompress: boolean;
  ingredientCategories: string[];
  ingredientUnits: string[];
  defaultIngredientCategory: string;
  defaultIngredientUnit: string;
  defaultIngredientMinStock: number;
  ingredientStockStep: number;
  showIngredientLowStockAlert: boolean;
  equipmentCategories: string[];
  equipmentUnits: string[];
  defaultEquipmentCategory: string;
  defaultEquipmentUnit: string;
  defaultEquipmentPriority: EquipmentPriority;
  defaultEquipmentStatus: EquipmentStatus;
  hideCompletedEquipmentByDefault: boolean;
  requireEquipmentEstimatedPrice: boolean;
  tableAreas: string[];
}

export type TableStatus = 'tersedia' | 'dipesan' | 'reservasi';

export interface TableRecord {
  id: string;
  number: string;
  area?: string;
  capacity: number;
  status: TableStatus;
  reservedBy?: string;
  reservedNote?: string;
  activeOrderId?: string;
  active: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  createdAt: string; // YYYY-MM-DD
}

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  authUid?: string;
  passwordHash?: string;
  email?: string;
  roleId: string;
  outlet?: string;
  active: boolean;
  hidden?: boolean;
  lastActive: string;
}

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete';

export interface PermissionSet {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  isSystem?: boolean;
  hideUsersFromList?: boolean;
  permissions: Record<RouteKey, PermissionSet>;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning';
}

export interface IngredientRecord {
  id: string;
  name: string;
  category: string;
  stock: number;
  minStock: number;
  unit: string;
  unitPrice?: number;
  supplier?: string;
  note?: string;
  updatedDate?: string; // YYYY-MM-DD
}

export type CalendarEventCategory = 'Jadwal' | 'Belanja' | 'Persiapan' | 'Libur' | 'Lainnya';

export interface CalendarEventRecord {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  category: CalendarEventCategory;
  note?: string;
  done: boolean;
}

export type EquipmentPriority = 'Rendah' | 'Sedang' | 'Tinggi';
export type EquipmentStatus = 'Perlu Dibeli' | 'Dipesan' | 'Tersedia';

export interface EquipmentNeed {
  id: string;
  name: string;
  category: string;
  qty: number;
  unit: string;
  estimatedPrice?: number;
  priority: EquipmentPriority;
  status: EquipmentStatus;
  neededDate?: string; // YYYY-MM-DD
  note?: string;
}

