export type RouteKey =
  | 'dashboard'
  | 'pos'
  | 'input-pesanan'
  | 'rekap-harian'
  | 'rekap-event'
  | 'rekap-pesanan'
  | 'menu-makanan'
  | 'pelanggan'
  | 'pengaturan-global'
  | 'pengaturan-pos'
  | 'pengaturan-pesanan'
  | 'pengaturan-event'
  | 'pengaturan-invoice'
  | 'pengaturan-menu'
  | 'pengaturan-user'
  | 'pengaturan-role'
  | 'pengaturan-database';

export type DatabaseMode = 'memori' | 'eksternal';
export type StorageProvider = 'lokal' | 'object_storage';
export type AllowedImageFormat = 'PNG' | 'JPG' | 'WEBP' | 'SVG';
export type BackupInterval = 'harian' | 'mingguan' | 'bulanan';

export type OrderType = 'dine_in' | 'take_away' | 'antar';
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

export interface MenuItem {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  price: number;
  description: string;
  imageUrl?: string;
  available: boolean;
}

export interface OrderItem {
  menuItemId: string;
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
  amountPaid?: number;
  change?: number;
  status: OrderStatus;
  cashierName: string;
  note?: string;
}

export interface EventRecord {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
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
  permissions: Record<RouteKey, PermissionSet>;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning';
}
