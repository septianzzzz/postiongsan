import type { GlobalSettings, Order, PackageRecord } from '../types';
import { formatOrderType, formatRupiah, formatShortDate } from './format';
import { resolveOrderItemPackageContents } from './packageDisplay';
import { formatInvoiceNumber } from '../components/InvoiceDocument';
import { getPublicInvoiceUrl } from './invoiceSlug';

export const DEFAULT_WHATSAPP_MESSAGE_FORMAT = `Halo *{nama_pelanggan}*, terima kasih telah memesan di *{nama_usaha}*!

Berikut rincian pesanan Anda:
📄 *No. Pesanan*: {kode_pesanan}
📅 *Tanggal*: {tanggal}
🍽️ *Layanan*: {jenis_pesanan}{info_meja}
📌 *Status*: *{status}*

*Rincian Menu*:
{rincian_item}

💰 *Total Tagihan*: *{total}*

🔗 *Lihat Invoice & Struk Digital*:
{link_invoice}

{info_bank}
_Terima kasih atas pesanan dan kepercayaan Anda!_`;

export interface WhatsAppVariableTag {
  tag: string;
  label: string;
  desc: string;
  example: string;
}

export const WHATSAPP_VARIABLE_TAGS: WhatsAppVariableTag[] = [
  { tag: '{nama_pelanggan}', label: 'Pelanggan', desc: 'Nama pelanggan yang memesan', example: 'Bpk. Hendra Saputra' },
  { tag: '{nama_usaha}', label: 'Nama Usaha', desc: 'Nama resto atau usaha Anda', example: 'SajiPOS' },
  { tag: '{kode_pesanan}', label: 'Kode Pesanan', desc: 'Kode resmi pesanan (cth: ORD-001)', example: 'ORD-008' },
  { tag: '{nomor_invoice}', label: 'No. Invoice', desc: 'Nomor invoice (cth: INV-001)', example: 'INV-008' },
  { tag: '{tanggal}', label: 'Tanggal & Jam', desc: 'Waktu transaksi pesanan', example: '01 Jan 2027, 12:30' },
  { tag: '{jenis_pesanan}', label: 'Jenis Layanan', desc: 'Dine In / Take Away / Antar', example: 'Dine In' },
  { tag: '{nomor_meja}', label: 'Nomor Meja', desc: 'Nomor meja (jika Dine In)', example: 'Meja 04' },
  { tag: '{rincian_item}', label: 'Rincian Menu', desc: 'Daftar nama menu, porsi, dan harga', example: '- 2x Nasi Goreng Spesial (Rp 56.000)\n- 2x Es Teh Manis (Rp 12.000)' },
  { tag: '{total}', label: 'Total Tagihan', desc: 'Total nominal akhir pembayaran', example: 'Rp 78.200' },
  { tag: '{status}', label: 'Status', desc: 'Status pembayaran / pesanan', example: 'Lunas' },
  { tag: '{metode_bayar}', label: 'Metode Bayar', desc: 'Metode pembayaran (Tunai/QRIS/dll)', example: 'QRIS' },
  { tag: '{link_invoice}', label: 'Link Invoice', desc: 'Tautan web publik invoice digital', example: 'https://domain.com/inv-008' },
  { tag: '{info_bank}', label: 'Info Rekening', desc: 'Nomor rekening bank tujuan transfer', example: '💳 Transfer: BCA 1234567890 a.n SajiPOS' },
  { tag: '{catatan}', label: 'Catatan', desc: 'Catatan khusus pesanan pelanggan', example: 'Pedas sedang' },
];

export function formatWhatsAppMessage(
  template: string | undefined,
  order: Order,
  settings: GlobalSettings,
  packages?: PackageRecord[],
): string {
  const rawTemplate = template?.trim() ? template : DEFAULT_WHATSAPP_MESSAGE_FORMAT;

  const invoiceNo = formatInvoiceNumber(order.code, settings.invoicePrefix);
  const itemsText = order.items
    .map((item) => {
      const baseLine = `- ${item.qty}x ${item.name} (${formatRupiah(item.price * item.qty)})`;
      const packageContents = resolveOrderItemPackageContents(item, packages);
      if (packageContents.length === 0) return baseLine;
      const subLines = packageContents.map((sub) => `  • ${sub.qty}x ${sub.name}`).join('\n');
      return `${baseLine}\n${subLines}`;
    })
    .join('\n');

  const infoMeja =
    order.orderType === 'dine_in' && order.tableNumber
      ? ` (${order.tableNumber})`
      : '';

  const bankText =
    settings.invoiceBankAccount && settings.invoiceBankName
      ? `💳 *Pembayaran Transfer Bank*:\n${settings.invoiceBankName} - *${settings.invoiceBankAccount}*\na.n. ${settings.invoiceBankHolder || settings.businessName}`
      : '';

  const isPaid =
    order.paymentType !== 'sebagian' &&
    (order.status === 'Selesai' || order.paymentType === 'lunas');
  const displayStatus = isPaid
    ? 'Lunas'
    : order.paymentType === 'sebagian'
    ? 'Sebagian'
    : order.status;

  const invoiceUrl = getPublicInvoiceUrl(order, settings.invoicePrefix);

  const replacements: Record<string, string> = {
    '{nama_pelanggan}': order.customerName || 'Pelanggan',
    '{customer_name}': order.customerName || 'Pelanggan',
    '{nama_usaha}': settings.businessName || 'SajiPOS',
    '{business_name}': settings.businessName || 'SajiPOS',
    '{kode_pesanan}': order.code,
    '{order_code}': order.code,
    '{nomor_invoice}': invoiceNo,
    '{invoice_number}': invoiceNo,
    '{tanggal}': `${formatShortDate(order.date)}, ${order.time}`,
    '{date}': `${formatShortDate(order.date)}, ${order.time}`,
    '{jam}': order.time,
    '{time}': order.time,
    '{jenis_pesanan}': formatOrderType(order.orderType),
    '{order_type}': formatOrderType(order.orderType),
    '{nomor_meja}': order.tableNumber || '-',
    '{table_number}': order.tableNumber || '-',
    '{info_meja}': infoMeja,
    '{rincian_item}': itemsText || '- (Belum ada menu)',
    '{items}': itemsText || '- (Belum ada menu)',
    '{subtotal}': formatRupiah(order.subtotal),
    '{diskon}': formatRupiah(order.discount),
    '{pajak}': formatRupiah(order.taxAmount),
    '{service_charge}': formatRupiah(order.serviceCharge),
    '{ongkir}': formatRupiah(order.shippingFee || 0),
    '{total}': formatRupiah(order.total),
    '{status}': displayStatus,
    '{metode_bayar}': order.paymentMethod,
    '{link_invoice}': invoiceUrl,
    '{invoice_link}': invoiceUrl,
    '{info_bank}': bankText,
    '{bank_info}': bankText,
    '{catatan}': order.note || '',
    '{note}': order.note || '',
  };

  let result = rawTemplate;
  for (const [placeholder, val] of Object.entries(replacements)) {
    result = result.split(placeholder).join(val);
  }

  // Bersihkan spasi kosong ganda berlebih bila {info_bank} kosong
  result = result.replace(/\n{3,}/g, '\n\n').trim();

  return result;
}

export function generateSampleWhatsAppMessage(
  template: string | undefined,
  settings: GlobalSettings,
): string {
  const sampleOrder: Order = {
    id: 'ord-sample',
    code: 'ORD-008',
    source: 'pos',
    date: '2027-01-01',
    time: '12:30',
    orderType: 'dine_in',
    customerName: 'Bpk. Hendra Saputra',
    customerPhone: '081234567890',
    tableNumber: 'Meja 04',
    items: [
      {
        menuItemId: 'm-sample-1',
        name: 'Nasi Goreng Spesial',
        categoryName: 'Makanan',
        price: 28000,
        qty: 2,
      },
      {
        menuItemId: 'm-sample-2',
        name: 'Es Teh Manis',
        categoryName: 'Minuman',
        price: 6000,
        qty: 2,
      },
    ],
    subtotal: 68000,
    discount: 0,
    taxAmount: 6800,
    serviceCharge: 3400,
    total: 78200,
    paymentMethod: 'QRIS',
    paymentType: 'lunas',
    status: 'Selesai',
    cashierName: 'Kasir Utama',
    note: 'Pedas sedang, kerupuk dipisah',
  };

  return formatWhatsAppMessage(template, sampleOrder, settings);
}

export function buildWhatsAppShareUrl(
  order: Order,
  settings: GlobalSettings,
  packages?: PackageRecord[],
): string {
  const message = formatWhatsAppMessage(settings.whatsappMessageFormat, order, settings, packages);
  const cleanPhone = (order.customerPhone || '').replace(/[^0-9]/g, '');

  if (cleanPhone) {
    const intlPhone = cleanPhone.startsWith('0') ? `62${cleanPhone.slice(1)}` : cleanPhone;
    return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
  }

  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function openWhatsAppShare(
  order: Order,
  settings: GlobalSettings,
  packages?: PackageRecord[],
): void {
  const url = buildWhatsAppShareUrl(order, settings, packages);
  window.open(url, '_blank', 'noopener,noreferrer');
}
