import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { EventRecord, GlobalSettings, Order, PackageRecord } from '../types';
import { formatOrderType, formatRupiah, formatShortDate } from './format';
import { resolveOrderItemPackageContents } from './packageDisplay';
import { formatInvoiceNumber } from '../components/InvoiceDocument';

function fmtRp(amount: number): string {
  return formatRupiah(amount).replace(/\u00a0/g, ' ');
}

async function loadLogoAsDataUrl(url: string): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' } | null> {
  if (!url) return null;
  if (url.startsWith('data:image/png')) return { dataUrl: url, format: 'PNG' };
  if (url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg')) {
    return { dataUrl: url, format: 'JPEG' };
  }
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 128;
    canvas.height = img.naturalHeight || 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return { dataUrl: canvas.toDataURL('image/png'), format: 'PNG' };
  } catch {
    return null;
  }
}

export async function downloadInvoicePdf(
  order: Order,
  settings: GlobalSettings,
  events: EventRecord[],
  packages?: PackageRecord[],
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;

  const linkedEvent = order.eventId ? events.find((e) => e.id === order.eventId) : undefined;
  const eventName = linkedEvent?.name;
  const invoiceNo = formatInvoiceNumber(order.code, settings.invoicePrefix);
  const lokasiLabel =
    linkedEvent?.location ||
    (order.orderType === 'dine_in' ? order.tableNumber : order.pickupNote) ||
    settings.address ||
    '-';
  const totalItemCount = order.items.reduce((sum, item) => sum + item.qty, 0);
  const isPaid = order.paymentType !== 'sebagian' && order.status === 'Selesai';
  const hasSettlementInfo =
    order.settlementAmount !== undefined ||
    Boolean(order.settlementDate) ||
    Boolean(order.settlementNote?.trim());

  let cursorY = margin;

  // Header Left: Logo + Business Info
  let textStartX = margin;
  if (settings.invoiceShowLogo && settings.logoUrl) {
    const logo = await loadLogoAsDataUrl(settings.logoUrl);
    if (logo) {
      try {
        doc.addImage(logo.dataUrl, logo.format, margin, cursorY, 14, 14);
        textStartX = margin + 17;
      } catch {
        // Abaikan jika format gambar tidak didukung
      }
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(17, 24, 39);
  doc.text(settings.businessName || 'SajiPOS', textStartX, cursorY + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);

  const addressLines = settings.address
    ? doc.splitTextToSize(settings.address, 95)
    : [];
  let leftHeaderY = cursorY + 9.5;
  if (addressLines.length > 0) {
    doc.text(addressLines, textStartX, leftHeaderY);
    leftHeaderY += addressLines.length * 4;
  }
  const contactLine = [settings.phone, settings.email].filter(Boolean).join(' · ');
  if (contactLine) {
    doc.text(contactLine, textStartX, leftHeaderY);
    leftHeaderY += 4.5;
  }

  // Header Right: INVOICE title + number + status
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(15, 81, 50);
  doc.text('INVOICE', pageWidth - margin, cursorY + 5.5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(17, 24, 39);
  doc.text(invoiceNo, pageWidth - margin, cursorY + 11, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  if (isPaid) {
    doc.setTextColor(21, 128, 61);
  } else {
    doc.setTextColor(180, 83, 9);
  }
  doc.text(
    isPaid
      ? 'Lunas'
      : order.paymentType === 'sebagian'
      ? 'Status: Sebagian'
      : `Status: ${order.status}`,
    pageWidth - margin,
    cursorY + 16,
    { align: 'right' },
  );

  cursorY = Math.max(leftHeaderY, cursorY + 20) + 3;
  doc.setDrawColor(228, 231, 236);
  doc.setLineWidth(0.3);
  doc.line(margin, cursorY, pageWidth - margin, cursorY);
  cursorY += 7;

  // Bill To & Order Details (2 Columns)
  const leftColStartY = cursorY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text('NAMA PEMESAN', margin, cursorY);

  cursorY += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(17, 24, 39);
  doc.text(order.customerName || 'Pelanggan Umum', margin, cursorY);
  cursorY += 5;

  const drawLeftMeta = (label: string, value: string) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(label, margin, cursorY);
    doc.setTextColor(17, 24, 39);
    const valLines = doc.splitTextToSize(value, 65);
    doc.text(valLines, margin + 25, cursorY);
    cursorY += Math.max(1, valLines.length) * 4.5;
  };

  drawLeftMeta('No. WhatsApp', order.customerPhone || '-');
  drawLeftMeta('Lokasi', lokasiLabel);
  if (eventName) {
    drawLeftMeta('Event', eventName);
  }

  let rightY = leftColStartY;
  const drawRightMeta = (label: string, value: string) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(label, pageWidth - margin - 46, rightY, { align: 'right' });
    doc.setTextColor(17, 24, 39);
    doc.text(value, pageWidth - margin, rightY, { align: 'right' });
    rightY += 4.8;
  };

  drawRightMeta('Ref. Pesanan', order.code);
  drawRightMeta('Tanggal Pesanan', formatShortDate(order.date));
  drawRightMeta('Jam Pesanan', order.time);
  drawRightMeta('Jenis Pesanan', formatOrderType(order.orderType));
  drawRightMeta('Jumlah Item', `${totalItemCount} item`);
  drawRightMeta(
    'Metode Bayar',
    `${order.paymentMethod}${order.paymentType === 'sebagian' ? ' · Sebagian' : ''}`,
  );

  cursorY = Math.max(cursorY, rightY) + 5;

  // Items Table
  const tableRows = order.items.map((item) => {
    const packageContents = resolveOrderItemPackageContents(item, packages);
    const lines = [item.name];
    if (packageContents.length > 0) {
      for (const sub of packageContents) {
        lines.push(`  - ${sub.qty}x ${sub.name}`);
      }
    }
    if (item.note) {
      lines.push(item.note);
    }
    return [lines.join('\n'), String(item.qty), fmtRp(item.price), fmtRp(item.price * item.qty)];
  });

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [['Deskripsi Menu', 'Qty', 'Harga', 'Jumlah']],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: { top: 3, right: 3.5, bottom: 3, left: 3.5 },
      textColor: [17, 24, 39],
      lineColor: [228, 231, 236],
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: [248, 249, 250],
      textColor: [75, 85, 99],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 'auto', halign: 'left' },
      1: { cellWidth: 16, halign: 'center' },
      2: { cellWidth: 34, halign: 'right' },
      3: { cellWidth: 36, halign: 'right', fontStyle: 'bold' },
    },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  cursorY = (lastTable?.finalY ?? cursorY + 20) + 8;

  // Check page space for summary + signature
  if (cursorY > pageHeight - (hasSettlementInfo ? 95 : 75)) {
    doc.addPage();
    cursorY = margin;
  }

  // Summary Left: Bank Info + Settlement Info + Terms
  const summaryStartY = cursorY;
  let leftSummaryY = summaryStartY;
  const leftBoxWidth = 92;

  if (settings.invoiceShowBankInfo && settings.invoiceBankAccount) {
    const bankLines = [
      `${settings.invoiceBankName} · ${settings.invoiceBankAccount}`,
      `a.n. ${settings.invoiceBankHolder}`,
    ];
    doc.setFillColor(248, 249, 250);
    doc.setDrawColor(228, 231, 236);
    doc.roundedRect(margin, leftSummaryY, leftBoxWidth, 19, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(17, 24, 39);
    doc.text('Informasi Transfer', margin + 3.5, leftSummaryY + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(75, 85, 99);
    doc.text(bankLines[0], margin + 3.5, leftSummaryY + 10.5);
    doc.setTextColor(107, 114, 128);
    doc.text(bankLines[1], margin + 3.5, leftSummaryY + 15);
    leftSummaryY += 23;
  }

  if (hasSettlementInfo) {
    const noteText = order.settlementNote?.trim() || '-';
    const noteLines = doc.splitTextToSize(noteText, leftBoxWidth - 32);
    const rowCount =
      (order.settlementAmount !== undefined ? 1 : 0) + (order.settlementDate ? 1 : 0);
    const boxHeight = 11 + rowCount * 4.8 + Math.max(1, noteLines.length) * 4.2 + 2;

    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(margin, leftSummaryY, leftBoxWidth, boxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 81, 50);
    doc.text('Informasi Pelunasan', margin + 3.5, leftSummaryY + 5.5);

    let lineY = leftSummaryY + 10.5;
    doc.setFontSize(8.5);
    if (order.settlementAmount !== undefined) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(75, 85, 99);
      doc.text('Nominal', margin + 3.5, lineY);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(17, 24, 39);
      doc.text(fmtRp(order.settlementAmount), margin + leftBoxWidth - 3.5, lineY, {
        align: 'right',
      });
      lineY += 4.8;
    }
    if (order.settlementDate) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(75, 85, 99);
      doc.text('Tanggal Pelunasan', margin + 3.5, lineY);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(17, 24, 39);
      doc.text(formatShortDate(order.settlementDate), margin + leftBoxWidth - 3.5, lineY, {
        align: 'right',
      });
      lineY += 4.8;
    }
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(75, 85, 99);
    doc.text('Keterangan', margin + 3.5, lineY);
    doc.setTextColor(17, 24, 39);
    doc.text(noteLines, margin + leftBoxWidth - 3.5, lineY, { align: 'right' });

    leftSummaryY += boxHeight + 4;
  }

  if (settings.invoiceTerms) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(107, 114, 128);
    const termsLines = doc.splitTextToSize(settings.invoiceTerms, leftBoxWidth);
    doc.text(termsLines, margin, leftSummaryY);
    leftSummaryY += termsLines.length * 4;
  }

  // Summary Right: Totals
  let rightSummaryY = summaryStartY + 3;
  const summaryLabelX = pageWidth - margin - 42;
  const drawSummaryRow = (
    label: string,
    value: string,
    options?: { bold?: boolean; color?: [number, number, number]; topBorder?: boolean },
  ) => {
    if (options?.topBorder) {
      doc.setDrawColor(228, 231, 236);
      doc.line(pageWidth - margin - 68, rightSummaryY - 3.5, pageWidth - margin, rightSummaryY - 3.5);
      rightSummaryY += 1.5;
    }
    doc.setFont('helvetica', options?.bold ? 'bold' : 'normal');
    doc.setFontSize(options?.bold ? 10 : 9);
    doc.setTextColor(options?.bold ? 17 : 107, options?.bold ? 24 : 114, options?.bold ? 39 : 128);
    doc.text(label, summaryLabelX, rightSummaryY, { align: 'right' });

    const valColor = options?.color ?? [17, 24, 39];
    doc.setTextColor(valColor[0], valColor[1], valColor[2]);
    doc.text(value, pageWidth - margin, rightSummaryY, { align: 'right' });
    rightSummaryY += 5.5;
  };

  drawSummaryRow('Subtotal', fmtRp(order.subtotal));
  if (order.discount > 0) {
    drawSummaryRow('Diskon', `-${fmtRp(order.discount)}`, { color: [180, 83, 9] });
  }
  if (settings.invoiceShowTax) {
    drawSummaryRow('Pajak', fmtRp(order.taxAmount));
    if (order.serviceCharge > 0) {
      drawSummaryRow('Service Charge', fmtRp(order.serviceCharge));
    }
  }
  if (order.shippingFee !== undefined && order.shippingFee > 0) {
    drawSummaryRow('Ongkos Kirim', fmtRp(order.shippingFee));
  }
  drawSummaryRow('Total Tagihan', fmtRp(order.total), {
    bold: true,
    color: [15, 81, 50],
    topBorder: true,
  });

  if (order.paymentType === 'sebagian' && order.partialPaymentAmount !== undefined) {
    drawSummaryRow('Bayar Sebagian', fmtRp(order.partialPaymentAmount));
    drawSummaryRow(
      'Sisa Pembayaran',
      fmtRp(Math.max(0, order.total - order.partialPaymentAmount)),
      { bold: true, color: [180, 83, 9] },
    );
  }

  // Signature near bottom of A4
  if (settings.invoiceShowSignature) {
    const afterSummaryY = Math.max(leftSummaryY, rightSummaryY) + 12;
    const sigY = Math.max(afterSummaryY, pageHeight - margin - 26);
    const sigCenterX = pageWidth - margin - 24;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text('Hormat kami,', sigCenterX, sigY, { align: 'center' });

    doc.setDrawColor(208, 213, 221);
    doc.line(pageWidth - margin - 48, sigY + 15, pageWidth - margin, sigY + 15);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    doc.text(order.cashierName || settings.businessName, sigCenterX, sigY + 20, { align: 'center' });
  }

  doc.save(`Invoice-${invoiceNo}.pdf`);
}
