import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { EventRecord, GlobalSettings, Order } from '../types';
import { formatDateIndo, formatOrderType, formatRupiah, formatShortDate } from './format';
import { formatEventDateRange } from './eventStatus';

function fmtRp(amount: number): string {
  return formatRupiah(amount).replace(/\u00a0/g, ' ');
}

// ==========================================
// 1. REKAP HARIAN PDF
// ==========================================
export interface RekapHarianPdfParams {
  date: string;
  orders: Order[];
  settings?: GlobalSettings;
  businessName?: string;
}

export function downloadRekapHarianPdf({
  date,
  orders,
  settings,
  businessName,
}: RekapHarianPdfParams): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  const validOrders = orders.filter((o) => o.status !== 'Dibatalkan');
  const totalRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
  const dineInCount = validOrders.filter((o) => o.orderType === 'dine_in').length;
  const takeAwayCount = validOrders.filter((o) => o.orderType === 'take_away').length;
  const antarCount = validOrders.filter((o) => o.orderType === 'antar').length;
  const canceledCount = orders.length - validOrders.length;
  const avgOrder = validOrders.length > 0 ? totalRevenue / validOrders.length : 0;

  const titleName = businessName || settings?.businessName || 'SajiPOS';

  // Header
  let cursorY = margin;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 81, 50); // #0F5132
  doc.text(titleName, margin, cursorY + 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text('LAPORAN REKAP TRANSAKSI HARIAN', margin, cursorY + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  doc.text(`Tanggal Transaksi: ${formatDateIndo(date)}`, margin, cursorY + 15);

  doc.text(
    `Dicetak: ${formatShortDate(new Date().toISOString().split('T')[0])}`,
    pageWidth - margin,
    cursorY + 15,
    { align: 'right' },
  );

  cursorY += 19;
  doc.setDrawColor(228, 231, 236);
  doc.setLineWidth(0.3);
  doc.line(margin, cursorY, pageWidth - margin, cursorY);
  cursorY += 5;

  // Summary KPI Cards (4 boxes)
  const cardWidth = (pageWidth - margin * 2 - 9) / 4;
  const cardHeight = 16;
  const cards = [
    { label: 'Total Pendapatan', value: fmtRp(totalRevenue), sub: `${validOrders.length} transaksi aktif` },
    { label: 'Total Transaksi', value: `${orders.length}`, sub: `${canceledCount} dibatalkan` },
    { label: 'Dine In / Take Away', value: `${dineInCount} / ${takeAwayCount}${antarCount ? ` / ${antarCount}` : ''}`, sub: 'Distribusi pesanan' },
    { label: 'Rata-rata Transaksi', value: fmtRp(avgOrder), sub: 'Per transaksi berhasil' },
  ];

  cards.forEach((card, idx) => {
    const x = margin + idx * (cardWidth + 3);
    doc.setFillColor(248, 249, 250);
    doc.setDrawColor(228, 231, 236);
    doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(card.label, x + 2.5, cursorY + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(17, 24, 39);
    doc.text(card.value, x + 2.5, cursorY + 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(156, 163, 175);
    doc.text(card.sub, x + 2.5, cursorY + 13.5);
  });

  cursorY += cardHeight + 6;

  // Table Data
  const tableRows = orders.map((o, idx) => [
    String(idx + 1),
    o.code,
    o.time,
    o.customerName || 'Pelanggan Umum',
    formatOrderType(o.orderType),
    o.paymentMethod,
    o.status,
    fmtRp(o.total),
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [['No', 'Kode', 'Jam', 'Pelanggan', 'Jenis', 'Pembayaran', 'Status', 'Total']],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
      textColor: [17, 24, 39],
      lineColor: [228, 231, 236],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 81, 50], // #0F5132
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 26, fontStyle: 'bold' },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 'auto' },
      4: { cellWidth: 22 },
      5: { cellWidth: 24 },
      6: { cellWidth: 20, halign: 'center' },
      7: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
    },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  cursorY = (lastTable?.finalY ?? cursorY + 20) + 6;

  // Total summary below table
  if (cursorY > pageHeight - 20) {
    doc.addPage();
    cursorY = margin;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(17, 24, 39);
  doc.text(`Total Transaksi: ${orders.length} pesanan`, margin, cursorY);

  doc.setTextColor(15, 81, 50);
  doc.text(`Total Pendapatan (Non-Batal): ${fmtRp(totalRevenue)}`, pageWidth - margin, cursorY, {
    align: 'right',
  });

  doc.save(`rekap-harian-${date}.pdf`);
}

// ==========================================
// 2. REKAP PESANAN PDF (Landscape)
// ==========================================
export interface RekapPesananPdfParams {
  orders: Order[];
  events: EventRecord[];
  settings?: GlobalSettings;
  businessName?: string;
  filterInfo?: string;
}

export function downloadRekapPesananPdf({
  orders,
  events,
  settings,
  businessName,
  filterInfo,
}: RekapPesananPdfParams): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  const eventMap = Object.fromEntries(events.map((e) => [e.id, e.name]));
  const validOrders = orders.filter((o) => o.status !== 'Dibatalkan');
  const totalRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
  const titleName = businessName || settings?.businessName || 'SajiPOS';

  // Header
  let cursorY = margin;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 81, 50);
  doc.text(titleName, margin, cursorY + 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text('LAPORAN REKAP PESANAN (INPUT PESANAN)', margin, cursorY + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  const subtitle = filterInfo ? `Filter: ${filterInfo}` : `Jumlah Data: ${orders.length} pesanan`;
  doc.text(subtitle, margin, cursorY + 15);

  doc.text(
    `Tanggal Cetak: ${formatShortDate(new Date().toISOString().split('T')[0])}`,
    pageWidth - margin,
    cursorY + 15,
    { align: 'right' },
  );

  cursorY += 18;
  doc.setDrawColor(228, 231, 236);
  doc.setLineWidth(0.3);
  doc.line(margin, cursorY, pageWidth - margin, cursorY);
  cursorY += 5;

  // Table Data
  const tableRows = orders.map((o, idx) => [
    String(idx + 1),
    o.code,
    `${formatShortDate(o.date)} ${o.time}`,
    o.customerName || 'Pelanggan Umum',
    formatOrderType(o.orderType),
    o.orderType === 'dine_in' ? o.tableNumber || '-' : o.pickupNote || '-',
    o.eventId ? eventMap[o.eventId] || '-' : 'Reguler',
    o.paymentMethod,
    o.paymentType === 'sebagian' ? 'Sebagian' : 'Lunas',
    fmtRp(o.total),
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [
      ['No', 'Kode', 'Tanggal & Jam', 'Pelanggan', 'Jenis', 'Meja / Info', 'Event', 'Metode Bayar', 'Status', 'Total'],
    ],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
      textColor: [17, 24, 39],
      lineColor: [228, 231, 236],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 81, 50],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 26, fontStyle: 'bold' },
      2: { cellWidth: 28, halign: 'center' },
      3: { cellWidth: 'auto' },
      4: { cellWidth: 22 },
      5: { cellWidth: 32 },
      6: { cellWidth: 30 },
      7: { cellWidth: 26 },
      8: { cellWidth: 22, halign: 'center' },
      9: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
    },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  cursorY = (lastTable?.finalY ?? cursorY + 20) + 6;

  if (cursorY > pageHeight - 20) {
    doc.addPage();
    cursorY = margin;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(17, 24, 39);
  doc.text(`Total Pesanan Ditampilkan: ${orders.length} pesanan`, margin, cursorY);

  doc.setTextColor(15, 81, 50);
  doc.text(`Total Nominal (Non-Batal): ${fmtRp(totalRevenue)}`, pageWidth - margin, cursorY, {
    align: 'right',
  });

  doc.save('rekap-pesanan.pdf');
}

// ==========================================
// 3. REKAP EVENT PDF
// ==========================================
export interface RekapEventDetailPdfParams {
  event: EventRecord;
  orders: Order[];
  settings?: GlobalSettings;
  businessName?: string;
}

export function downloadRekapEventDetailPdf({
  event,
  orders,
  settings,
  businessName,
}: RekapEventDetailPdfParams): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  const validOrders = orders.filter((o) => o.status !== 'Dibatalkan');
  const totalRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
  const titleName = businessName || settings?.businessName || 'SajiPOS';

  // Header
  let cursorY = margin;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 81, 50);
  doc.text(titleName, margin, cursorY + 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text(`LAPORAN RINCIAN EVENT: ${event.name.toUpperCase()}`, margin, cursorY + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(
    `Tanggal: ${formatEventDateRange(event.date, event.endDate)}  ·  Lokasi: ${event.location}  ·  Penyelenggara: ${event.organizer}`,
    margin,
    cursorY + 15,
  );

  doc.text(
    `Status Event: ${event.status}`,
    pageWidth - margin,
    cursorY + 15,
    { align: 'right' },
  );

  cursorY += 18;
  doc.setDrawColor(228, 231, 236);
  doc.setLineWidth(0.3);
  doc.line(margin, cursorY, pageWidth - margin, cursorY);
  cursorY += 5;

  // 3 Summary Cards
  const cardWidth = (pageWidth - margin * 2 - 6) / 3;
  const cardHeight = 15;
  const cards = [
    { label: 'Total Pendapatan Event', value: fmtRp(totalRevenue) },
    { label: 'Capaian Pesanan', value: `${validOrders.length} / ${event.targetOrders} target` },
    { label: 'Status Event', value: event.status },
  ];

  cards.forEach((card, idx) => {
    const x = margin + idx * (cardWidth + 3);
    doc.setFillColor(248, 249, 250);
    doc.setDrawColor(228, 231, 236);
    doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(card.label, x + 3, cursorY + 4.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(17, 24, 39);
    doc.text(card.value, x + 3, cursorY + 10.5);
  });

  cursorY += cardHeight + 6;

  // Table Data (No Item Column as requested)
  const tableRows = orders.map((o, idx) => [
    String(idx + 1),
    o.code,
    `${formatShortDate(o.date)} ${o.time}`,
    o.customerName || 'Pelanggan Umum',
    formatOrderType(o.orderType),
    o.paymentMethod,
    o.status,
    fmtRp(o.total),
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [['No', 'Kode', 'Tanggal & Jam', 'Pelanggan', 'Jenis', 'Pembayaran', 'Status', 'Total']],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
      textColor: [17, 24, 39],
      lineColor: [228, 231, 236],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 81, 50],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 26, fontStyle: 'bold' },
      2: { cellWidth: 26, halign: 'center' },
      3: { cellWidth: 'auto' },
      4: { cellWidth: 22 },
      5: { cellWidth: 26 },
      6: { cellWidth: 22, halign: 'center' },
      7: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
    },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  cursorY = (lastTable?.finalY ?? cursorY + 20) + 6;

  if (cursorY > pageHeight - 20) {
    doc.addPage();
    cursorY = margin;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(17, 24, 39);
  doc.text(`Total Pesanan Terkait: ${orders.length} pesanan`, margin, cursorY);

  doc.setTextColor(15, 81, 50);
  doc.text(`Total Pendapatan: ${fmtRp(totalRevenue)}`, pageWidth - margin, cursorY, {
    align: 'right',
  });

  const safeEventName = event.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`rekap-event-${safeEventName}.pdf`);
}

// ==========================================
// 4. REKAP MENU MAKANAN PDF
// ==========================================
export interface RekapMenuPdfRow {
  code: string;
  name: string;
  categoryName: string;
  unitPrice: number;
  qty: number;
  orderCount: number;
  revenue: number;
}

export interface RekapMenuPdfParams {
  rows: RekapMenuPdfRow[];
  totalOrders: number;
  filterInfo: string;
  filenameSlug?: string;
  settings?: GlobalSettings;
  businessName?: string;
}

export function downloadRekapMenuPdf({
  rows,
  totalOrders,
  filterInfo,
  filenameSlug,
  settings,
  businessName,
}: RekapMenuPdfParams): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  const totalRevenue = rows.reduce((sum, r) => sum + r.revenue, 0);
  const totalQty = rows.reduce((sum, r) => sum + r.qty, 0);
  const titleName = businessName || settings?.businessName || 'SajiPOS';

  // Header
  let cursorY = margin;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 81, 50);
  doc.text(titleName, margin, cursorY + 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text('LAPORAN REKAP MENU MAKANAN', margin, cursorY + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  const subtitleLines = doc.splitTextToSize(`Filter: ${filterInfo}`, pageWidth - margin * 2 - 40);
  doc.text(subtitleLines, margin, cursorY + 15);

  doc.text(
    `Dicetak: ${formatShortDate(new Date().toISOString().split('T')[0])}`,
    pageWidth - margin,
    cursorY + 15,
    { align: 'right' },
  );

  cursorY += 15 + subtitleLines.length * 4 + 2;
  doc.setDrawColor(228, 231, 236);
  doc.setLineWidth(0.3);
  doc.line(margin, cursorY, pageWidth - margin, cursorY);
  cursorY += 5;

  // Summary KPI Cards (4 boxes)
  const cardWidth = (pageWidth - margin * 2 - 9) / 4;
  const cardHeight = 16;
  const cards = [
    { label: 'Total Pendapatan Menu', value: fmtRp(totalRevenue), sub: 'Transaksi non-batal' },
    { label: 'Total Porsi Terjual', value: `${totalQty}`, sub: 'Akumulasi qty item' },
    { label: 'Varian Menu Terjual', value: `${rows.length}`, sub: 'Menu unik terjual' },
    { label: 'Transaksi Tercakup', value: `${totalOrders}`, sub: 'Sesuai filter aktif' },
  ];

  cards.forEach((card, idx) => {
    const x = margin + idx * (cardWidth + 3);
    doc.setFillColor(248, 249, 250);
    doc.setDrawColor(228, 231, 236);
    doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(card.label, x + 2.5, cursorY + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(17, 24, 39);
    doc.text(card.value, x + 2.5, cursorY + 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(156, 163, 175);
    doc.text(card.sub, x + 2.5, cursorY + 13.5);
  });

  cursorY += cardHeight + 6;

  // Table Data
  const tableRows = rows.map((r, idx) => [
    String(idx + 1),
    r.code || '-',
    r.name,
    r.categoryName || 'Umum',
    fmtRp(r.unitPrice),
    String(r.qty),
    String(r.orderCount),
    fmtRp(r.revenue),
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [['No', 'Kode', 'Nama Menu', 'Kategori', 'Harga Satuan', 'Qty', 'Trx', 'Total Penjualan']],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
      textColor: [17, 24, 39],
      lineColor: [228, 231, 236],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 81, 50],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 20, fontStyle: 'bold' },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 28 },
      4: { cellWidth: 25, halign: 'right' },
      5: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      6: { cellWidth: 14, halign: 'center' },
      7: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
    },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  cursorY = (lastTable?.finalY ?? cursorY + 20) + 6;

  if (cursorY > pageHeight - 20) {
    doc.addPage();
    cursorY = margin;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(17, 24, 39);
  doc.text(`Total Porsi Terjual: ${totalQty} porsi (${rows.length} varian)`, margin, cursorY);

  doc.setTextColor(15, 81, 50);
  doc.text(`Total Penjualan: ${fmtRp(totalRevenue)}`, pageWidth - margin, cursorY, {
    align: 'right',
  });

  doc.save(`${filenameSlug || 'rekap-menu-makanan'}.pdf`);
}

// ==========================================
// 5. REKAP PAKET PDF
// ==========================================
export interface RekapPaketPdfRow {
  code: string;
  name: string;
  pax: number;
  contents: string;
  unitPrice: number;
  qty: number;
  totalPax: number;
  orderCount: number;
  revenue: number;
}

export interface RekapPaketPdfParams {
  rows: RekapPaketPdfRow[];
  totalOrders: number;
  filterInfo: string;
  filenameSlug?: string;
  settings?: GlobalSettings;
  businessName?: string;
}

export function downloadRekapPaketPdf({
  rows,
  totalOrders,
  filterInfo,
  filenameSlug,
  settings,
  businessName,
}: RekapPaketPdfParams): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  const totalRevenue = rows.reduce((sum, r) => sum + r.revenue, 0);
  const totalQty = rows.reduce((sum, r) => sum + r.qty, 0);
  const totalPeople = rows.reduce((sum, r) => sum + r.totalPax, 0);
  const titleName = businessName || settings?.businessName || 'SajiPOS';

  let cursorY = margin;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 81, 50);
  doc.text(titleName, margin, cursorY + 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text('LAPORAN REKAP PAKET MAKANAN', margin, cursorY + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  const subtitleLines = doc.splitTextToSize(`Filter: ${filterInfo}`, pageWidth - margin * 2 - 40);
  doc.text(subtitleLines, margin, cursorY + 15);

  doc.text(
    `Dicetak: ${formatShortDate(new Date().toISOString().split('T')[0])}`,
    pageWidth - margin,
    cursorY + 15,
    { align: 'right' },
  );

  cursorY += 15 + subtitleLines.length * 4 + 2;
  doc.setDrawColor(228, 231, 236);
  doc.setLineWidth(0.3);
  doc.line(margin, cursorY, pageWidth - margin, cursorY);
  cursorY += 5;

  const cardWidth = (pageWidth - margin * 2 - 9) / 4;
  const cardHeight = 16;
  const cards = [
    { label: 'Total Pendapatan Paket', value: fmtRp(totalRevenue), sub: 'Transaksi non-batal' },
    { label: 'Total Paket Terjual', value: `${totalQty} paket`, sub: `${rows.length} varian paket` },
    { label: 'Total Kapasitas (Orang)', value: `${totalPeople} orang`, sub: 'Akumulasi pax terjual' },
    { label: 'Transaksi Tercakup', value: `${totalOrders}`, sub: 'Sesuai filter aktif' },
  ];

  cards.forEach((card, idx) => {
    const x = margin + idx * (cardWidth + 3);
    doc.setFillColor(248, 249, 250);
    doc.setDrawColor(228, 231, 236);
    doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(card.label, x + 3, cursorY + 4.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    doc.text(card.value, x + 3, cursorY + 9.4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(156, 163, 175);
    doc.text(card.sub, x + 3, cursorY + 13.6);
  });

  cursorY += cardHeight + 6;

  const tableRows = rows.map((r, idx) => [
    String(idx + 1),
    r.code || '-',
    r.name,
    `${r.pax} orang`,
    r.contents || '-',
    fmtRp(r.unitPrice),
    String(r.qty),
    `${r.totalPax} orang`,
    fmtRp(r.revenue),
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [['No', 'Kode', 'Nama Paket', 'Kapasitas', 'Isi / Keterangan', 'Harga Paket', 'Qty', 'Total Orang', 'Total Penjualan']],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
      textColor: [17, 24, 39],
      lineColor: [228, 231, 236],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 81, 50],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 20, fontStyle: 'bold' },
      2: { cellWidth: 42 },
      3: { cellWidth: 22, halign: 'center' },
      4: { cellWidth: 'auto' },
      5: { cellWidth: 28, halign: 'right' },
      6: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: 24, halign: 'center' },
      8: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
    },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  cursorY = (lastTable?.finalY ?? cursorY + 20) + 6;

  if (cursorY > pageHeight - 20) {
    doc.addPage();
    cursorY = margin;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(17, 24, 39);
  doc.text(
    `Total: ${totalQty} paket terjual (${totalPeople} orang · ${rows.length} varian)`,
    margin,
    cursorY,
  );

  doc.setTextColor(15, 81, 50);
  doc.text(`Total Penjualan: ${fmtRp(totalRevenue)}`, pageWidth - margin, cursorY, {
    align: 'right',
  });

  doc.save(`${filenameSlug || 'rekap-paket'}.pdf`);
}

// ==========================================
// 6. AKUMULASI BAHAN PDF
// ==========================================
export interface AkumulasiBahanPdfRow {
  name: string;
  category: string;
  totalQtyText: string;
  currentStockText: string;
  stockDiffText: string;
  isShortage: boolean;
  orderCount: number;
  menuBreakdownText: string;
}

export interface AkumulasiBahanPdfParams {
  rows: AkumulasiBahanPdfRow[];
  orderCount: number;
  shortageCount: number;
  periodLabel: string;
  statusLabel: string;
  categoryLabel?: string;
  filenameSlug?: string;
  settings?: GlobalSettings;
  businessName?: string;
}

export function downloadAkumulasiBahanPdf({
  rows,
  orderCount,
  shortageCount,
  periodLabel,
  statusLabel,
  categoryLabel,
  filenameSlug,
  settings,
  businessName,
}: AkumulasiBahanPdfParams): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const titleName = businessName || settings?.businessName || 'SajiPOS';

  let cursorY = margin;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 81, 50);
  doc.text(titleName, margin, cursorY + 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text('LAPORAN AKUMULASI KEBUTUHAN BAHAN', margin, cursorY + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  const filterInfo = [
    `Periode: ${periodLabel}`,
    `Status: ${statusLabel}`,
    categoryLabel && categoryLabel !== 'all' ? `Kategori: ${categoryLabel}` : '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(filterInfo, margin, cursorY + 15);
  doc.text(
    `Dicetak: ${formatShortDate(new Date().toISOString().split('T')[0])}`,
    pageWidth - margin,
    cursorY + 15,
    { align: 'right' },
  );

  cursorY += 19;
  doc.setDrawColor(228, 231, 236);
  doc.setLineWidth(0.3);
  doc.line(margin, cursorY, pageWidth - margin, cursorY);
  cursorY += 5;

  // 3 KPI Summary Cards
  const cardWidth = (pageWidth - margin * 2 - 6) / 3;
  const cardHeight = 16;
  const cards = [
    { label: 'Transaksi Dihitung', value: String(orderCount), sub: 'Sesuai filter pesanan' },
    { label: 'Jenis Bahan Terpakai', value: String(rows.length), sub: 'Dari komposisi menu & paket' },
    {
      label: 'Bahan Kurang dari Stok',
      value: String(shortageCount),
      sub: shortageCount > 0 ? 'Perlu pengadaan ulang' : 'Semua stok mencukupi',
    },
  ];

  cards.forEach((card, idx) => {
    const x = margin + idx * (cardWidth + 3);
    doc.setFillColor(248, 249, 250);
    doc.setDrawColor(228, 231, 236);
    doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(card.label, x + 3, cursorY + 4.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    if (idx === 2 && shortageCount > 0) {
      doc.setTextColor(190, 18, 60);
    } else if (idx === 1) {
      doc.setTextColor(15, 81, 50);
    } else {
      doc.setTextColor(17, 24, 39);
    }
    doc.text(card.value, x + 3, cursorY + 9.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(156, 163, 175);
    doc.text(card.sub, x + 3, cursorY + 13.6);
  });

  cursorY += cardHeight + 6;

  const tableRows = rows.map((r, idx) => [
    String(idx + 1),
    r.name,
    r.category,
    r.totalQtyText,
    r.currentStockText,
    r.stockDiffText,
    String(r.orderCount),
    r.menuBreakdownText || '-',
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [
      ['No', 'Nama Bahan', 'Kategori', 'Total Kebutuhan', 'Stok Saat Ini', 'Selisih Stok', 'Pesanan', 'Rincian Menu'],
    ],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.5, right: 3, bottom: 2.5, left: 3 },
      textColor: [17, 24, 39],
      lineColor: [228, 231, 236],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 81, 50],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 42, fontStyle: 'bold' },
      2: { cellWidth: 28 },
      3: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
      4: { cellWidth: 26, halign: 'right' },
      5: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
      6: { cellWidth: 18, halign: 'center' },
      7: { cellWidth: 'auto' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const row = rows[data.row.index];
        if (row?.isShortage) {
          data.cell.styles.textColor = [190, 18, 60];
        } else if (row?.stockDiffText && row.stockDiffText !== '-') {
          data.cell.styles.textColor = [21, 128, 61];
        }
      }
    },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  cursorY = (lastTable?.finalY ?? cursorY + 20) + 6;
  if (cursorY > pageHeight - 16) {
    doc.addPage();
    cursorY = margin;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(
    `Total: ${rows.length} jenis bahan dari ${orderCount} transaksi pesanan (${shortageCount} bahan kurang dari stok saat ini).`,
    margin,
    cursorY,
  );

  doc.save(`${filenameSlug || 'akumulasi-bahan'}.pdf`);
}



