import type {
  Category,
  Customer,
  EventRecord,
  GlobalSettings,
  MenuItem,
  Order,
  PackageRecord,
  RoleDefinition,
  RouteKey,
  TableRecord,
  UserAccount,
} from '../types';

export const PRESET_MENU_IMAGES: Array<{ label: string; url: string }> = [];

export const MODULE_LIST: Array<{ key: RouteKey; label: string; group: string }> = [
  { key: 'dashboard', label: 'Dashboard', group: 'Utama' },
  { key: 'pos', label: 'Point of Sale', group: 'Operasional' },
  { key: 'input-pesanan', label: 'Input Pesanan', group: 'Operasional' },
  { key: 'rekap-harian', label: 'Rekap Harian', group: 'Rekap' },
  { key: 'rekap-event', label: 'Rekap Event', group: 'Rekap' },
  { key: 'rekap-pesanan', label: 'Rekap Pesanan', group: 'Rekap' },
  { key: 'rekap-menu', label: 'Rekap Menu Makanan', group: 'Rekap' },
  { key: 'rekap-paket', label: 'Rekap Paket', group: 'Rekap' },
  { key: 'menu-makanan', label: 'Menu Makanan', group: 'Katalog' },
  { key: 'paket', label: 'Paket', group: 'Katalog' },
  { key: 'pelanggan', label: 'Pelanggan', group: 'Katalog' },
  { key: 'pengaturan-global', label: 'Pengaturan Global', group: 'Pengaturan' },
  { key: 'pengaturan-pos', label: 'Pengaturan Point of Sale', group: 'Pengaturan' },
  { key: 'pengaturan-meja', label: 'Pengaturan Nomor Meja', group: 'Pengaturan' },
  { key: 'pengaturan-pesanan', label: 'Pengaturan Pesanan', group: 'Pengaturan' },
  { key: 'pengaturan-event', label: 'Pengaturan Event', group: 'Pengaturan' },
  { key: 'pengaturan-invoice', label: 'Pengaturan Invoice', group: 'Pengaturan' },
  { key: 'pengaturan-menu', label: 'Pengaturan Menu Makanan', group: 'Pengaturan' },
  { key: 'pengaturan-user', label: 'User', group: 'Pengaturan' },
  { key: 'pengaturan-role', label: 'Modul Role User', group: 'Pengaturan' },
  { key: 'pengaturan-database', label: 'Database & Storage', group: 'Pengaturan' },
];

import { DEFAULT_WHATSAPP_MESSAGE_FORMAT } from '../utils/whatsappMessage';

export const INITIAL_SETTINGS: GlobalSettings = {
  businessName: 'SajiPOS',
  tagline: '',
  address: '',
  phone: '',
  email: '',
  receiptFooter: '',
  whatsappMessageFormat: DEFAULT_WHATSAPP_MESSAGE_FORMAT,
  currency: 'IDR',
  taxPercent: 0,
  serviceChargePercent: 0,
  orderCodePrefix: 'ORD',
  defaultOrderType: 'dine_in',
  autoPrintReceipt: false,
  showUnavailableInPos: true,
  showPhotosInMenu: true,
  defaultMenuSort: 'name',
  enabledPaymentMethods: ['Tunai', 'QRIS', 'Transfer Bank', 'Kartu Debit'],
  defaultOrderStatus: 'Menunggu',
  requireTableForDineIn: false,
  requirePhoneInOrder: false,
  enableEventLinking: true,
  allowDiscountInPos: true,
  defaultEventTargetOrders: 0,
  defaultEventStatus: 'Terjadwal',
  requireEventLocation: false,
  showCompletedEventsInDropdown: true,
  orderInputCodePrefix: 'PSN',
  eventOrderCodePrefix: 'EVT',
  invoicePrefix: 'INV',
  invoiceBankName: '',
  invoiceBankAccount: '',
  invoiceBankHolder: '',
  invoiceTerms: '',
  invoiceShowLogo: true,
  invoiceShowTax: true,
  invoiceShowBankInfo: true,
  invoiceShowSignature: true,
  databaseMode: 'memori',
  databaseProvider: '',
  databaseHost: '',
  databaseName: '',
  autoBackupEnabled: false,
  autoBackupInterval: 'harian',
  storageProvider: 'filebrowser',
  storageBucketName: 'sajipos',
  storageBaseUrl: 'https://browser.septianari.my.id',
  storageMaxFileSizeMb: 5,
  storageAllowedFormats: ['PNG', 'JPG', 'WEBP'],
  storageAutoCompress: true,
};

export const INITIAL_CATEGORIES: Category[] = [];
export const INITIAL_MENU_ITEMS: MenuItem[] = [];
export const INITIAL_PACKAGES: PackageRecord[] = [];
export const INITIAL_EVENTS: EventRecord[] = [];
export const INITIAL_ORDERS: Order[] = [];
export const INITIAL_ROLES: RoleDefinition[] = [];
export const INITIAL_USERS: UserAccount[] = [];
export const INITIAL_CUSTOMERS: Customer[] = [];
export const INITIAL_TABLES: TableRecord[] = [];
