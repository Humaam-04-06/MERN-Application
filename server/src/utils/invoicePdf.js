import PDFDocument from 'pdfkit';

export const STOW_INVOICE_THEME = Object.freeze({
  olive: '#3F612D',
  oliveMid: '#2F4B21',
  oliveDark: '#1D2B14',
  cornsilk: '#FEFADC',
  surface: '#FFFDF0',
  surfaceAlt: '#F9F3DB',
  surfaceMuted: '#F6D4BA',
  peach: '#F3B391',
  sunbeam: '#FEEA00',
  inkMuted: '#3A492F',
  border: '#DEC3A4',
  danger: '#B42318',
  dangerSoft: '#FEE4E2',
});

const STATUS_BADGE_MAP = {
  Pending: { bg: '#F6D4BA', fg: '#1D2B14' },
  Processing: { bg: '#FEFADC', fg: '#2F4B21' },
  Shipped: { bg: '#F3B391', fg: '#1D2B14' },
  Delivered: { bg: '#3F612D', fg: '#FEFADC' },
  Cancelled: { bg: '#FEE4E2', fg: '#B42318' },
};

function sanitizePdfText(value, fallback = '') {
  const cleaned = String(value ?? '')
    .replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function formatMoney(value) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? `$${num.toFixed(2)}` : '$0.00';
}

function formatDateLabel(value) {
  if (!value) return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'N/A';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function paintPageBackdrop(doc) {
  doc.save();
  doc.rect(0, 0, doc.page.width, doc.page.height).fill(STOW_INVOICE_THEME.cornsilk);
  doc.restore();
}

function drawInvoiceFooter(doc, margin, contentWidth, orderNumber) {
  const footerY = doc.page.height - margin - 22;
  doc.save();
  doc
    .moveTo(margin, footerY - 8)
    .lineTo(margin + contentWidth, footerY - 8)
    .strokeColor(STOW_INVOICE_THEME.border)
    .stroke();

  doc
    .fillColor(STOW_INVOICE_THEME.inkMuted)
    .font('Helvetica')
    .fontSize(8.5)
    .text(
      `STOW - Inventory & Dispatch Invoice - ${orderNumber}`,
      margin,
      footerY,
      { width: contentWidth, align: 'center', lineBreak: false }
    );
  doc.restore();
}

function drawTableHeader(doc, startX, width, y) {
  doc.save();
  doc.roundedRect(startX, y, width, 26, 6).fill(STOW_INVOICE_THEME.oliveDark);
  doc.fillColor(STOW_INVOICE_THEME.cornsilk).font('Helvetica-Bold').fontSize(9);
  doc.text('ITEM', startX + 12, y + 8, { width: width - 210 });
  doc.text('QTY', startX + width - 190, y + 8, { width: 40, align: 'center' });
  doc.text('UNIT PRICE', startX + width - 142, y + 8, { width: 64, align: 'right' });
  doc.text('LINE TOTAL', startX + width - 70, y + 8, { width: 58, align: 'right' });
  doc.restore();
  return y + 30;
}

/**
 * Generates an Olive & Cream STOW-themed PDF invoice buffer for an order.
 */
export function generateOrderInvoicePdf(order, { compress = true } = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 44,
      compress,
      info: {
        Title: `STOW Invoice ${sanitizePdfText(order?.orderNumber, 'Order')}`,
        Author: 'STOW Inventory & Order Management',
      },
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const margin = 44;
    const contentWidth = doc.page.width - margin * 2;
    const orderNumber = sanitizePdfText(order?.orderNumber, String(order?._id || 'ORDER'));

    paintPageBackdrop(doc);
    drawInvoiceFooter(doc, margin, contentWidth, orderNumber);
    doc.on('pageAdded', () => {
      paintPageBackdrop(doc);
      drawInvoiceFooter(doc, margin, contentWidth, orderNumber);
    });

    const statusLabel = sanitizePdfText(order?.status, 'Pending');
    const statusBadge = STATUS_BADGE_MAP[statusLabel] || STATUS_BADGE_MAP.Pending;
    const placedDate = formatDateLabel(order?.createdAt);
    const shipping = order?.shippingAddress || {};
    const customerName = sanitizePdfText(
      order?.user?.name || shipping.fullName,
      'STOW Customer'
    );
    const customerEmail = sanitizePdfText(order?.user?.email, '');

    // Top Dark Olive Header Banner
    doc.roundedRect(margin, margin, contentWidth, 84, 12).fill(STOW_INVOICE_THEME.oliveDark);
    doc
      .rect(margin, margin + 78, contentWidth, 6)
      .fill(STOW_INVOICE_THEME.olive);

    doc
      .fillColor(STOW_INVOICE_THEME.cornsilk)
      .font('Helvetica-Bold')
      .fontSize(22)
      .text('STOW', margin + 20, margin + 18);

    doc
      .fillColor(STOW_INVOICE_THEME.surfaceMuted)
      .font('Helvetica')
      .fontSize(9.5)
      .text('Stockroom & Dispatch Ledger', margin + 20, margin + 45);

    doc
      .fillColor(STOW_INVOICE_THEME.sunbeam)
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('OFFICIAL INVOICE', margin + contentWidth - 190, margin + 18, {
        width: 170,
        align: 'right',
      });

    doc
      .fillColor(STOW_INVOICE_THEME.cornsilk)
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(orderNumber, margin + contentWidth - 220, margin + 35, {
        width: 200,
        align: 'right',
      });

    doc
      .fillColor(STOW_INVOICE_THEME.border)
      .font('Helvetica')
      .fontSize(9)
      .text(`Issued ${placedDate}`, margin + contentWidth - 220, margin + 54, {
        width: 200,
        align: 'right',
      });

    // Dispatch & Summary Cards
    let cursorY = margin + 104;
    const cardGap = 14;
    const cardWidth = (contentWidth - cardGap) / 2;
    const cardHeight = 112;

    // Left Card: Shipping Details
    doc
      .roundedRect(margin, cursorY, cardWidth, cardHeight, 10)
      .fillAndStroke(STOW_INVOICE_THEME.surface, STOW_INVOICE_THEME.border);
    doc
      .fillColor(STOW_INVOICE_THEME.olive)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('DISPATCH DESTINATION', margin + 14, cursorY + 12);

    const addressLines = [
      sanitizePdfText(shipping.fullName, customerName),
      sanitizePdfText(shipping.street, 'Standard stockroom dispatch'),
      [sanitizePdfText(shipping.city), sanitizePdfText(shipping.postalCode)]
        .filter(Boolean)
        .join(', '),
      sanitizePdfText(shipping.country),
      shipping.phone ? `Tel: ${sanitizePdfText(shipping.phone)}` : '',
    ].filter(Boolean);

    doc.fillColor(STOW_INVOICE_THEME.oliveDark).font('Helvetica').fontSize(9.5);
    let addrY = cursorY + 29;
    for (const line of addressLines.slice(0, 5)) {
      doc.text(line, margin + 14, addrY, { width: cardWidth - 28, ellipsis: true });
      addrY += 14;
    }

    // Right Card: Customer & Order Status
    const rightCardX = margin + cardWidth + cardGap;
    doc
      .roundedRect(rightCardX, cursorY, cardWidth, cardHeight, 10)
      .fillAndStroke(STOW_INVOICE_THEME.surface, STOW_INVOICE_THEME.border);
    doc
      .fillColor(STOW_INVOICE_THEME.olive)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('BILLING & STATUS', rightCardX + 14, cursorY + 12);

    doc
      .fillColor(STOW_INVOICE_THEME.oliveDark)
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(customerName, rightCardX + 14, cursorY + 30, {
        width: cardWidth - 28,
        ellipsis: true,
      });

    if (customerEmail) {
      doc
        .fillColor(STOW_INVOICE_THEME.inkMuted)
        .font('Helvetica')
        .fontSize(9)
        .text(customerEmail, rightCardX + 14, cursorY + 45, {
          width: cardWidth - 28,
          ellipsis: true,
        });
    }

    doc
      .fillColor(STOW_INVOICE_THEME.inkMuted)
      .font('Helvetica')
      .fontSize(9)
      .text(`Placed: ${placedDate}`, rightCardX + 14, cursorY + 62, {
        width: cardWidth - 28,
      });

    // Status Pill
    doc
      .roundedRect(rightCardX + 14, cursorY + 80, 98, 20, 10)
      .fill(statusBadge.bg);
    doc
      .fillColor(statusBadge.fg)
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(statusLabel.toUpperCase(), rightCardX + 18, cursorY + 86, {
        width: 90,
        align: 'center',
        ellipsis: true,
        lineBreak: false,
      });

    // Line Items Table
    cursorY += cardHeight + 20;
    cursorY = drawTableHeader(doc, margin, contentWidth, cursorY);

    const items = Array.isArray(order?.items) ? order.items : [];
    const safeBottomLimit = doc.page.height - 135;

    if (items.length === 0) {
      doc
        .roundedRect(margin, cursorY, contentWidth, 28, 6)
        .fillAndStroke(STOW_INVOICE_THEME.surface, STOW_INVOICE_THEME.border);
      doc
        .fillColor(STOW_INVOICE_THEME.inkMuted)
        .font('Helvetica')
        .fontSize(9.5)
        .text('No line items recorded for this order.', margin + 12, cursorY + 9);
      cursorY += 34;
    } else {
      items.forEach((item, index) => {
        if (cursorY + 26 > safeBottomLimit) {
          doc.addPage();
          cursorY = drawTableHeader(doc, margin, contentWidth, margin);
        }

        const qty = Math.max(0, Number(item?.quantity) || 0);
        const unitPrice = Math.max(0, Number(item?.unitPrice) || 0);
        const lineTotal = qty * unitPrice;
        const rowBg =
          index % 2 === 1 ? STOW_INVOICE_THEME.surfaceAlt : STOW_INVOICE_THEME.surface;

        doc
          .rect(margin, cursorY, contentWidth, 26)
          .fillAndStroke(rowBg, STOW_INVOICE_THEME.border);

        doc
          .fillColor(STOW_INVOICE_THEME.oliveDark)
          .font('Helvetica')
          .fontSize(9.5)
          .text(sanitizePdfText(item?.name, 'Catalog Item'), margin + 12, cursorY + 8, {
            width: contentWidth - 210,
            ellipsis: true,
          });

        doc
          .fillColor(STOW_INVOICE_THEME.inkMuted)
          .font('Helvetica')
          .fontSize(9.5)
          .text(String(qty), margin + contentWidth - 190, cursorY + 8, {
            width: 40,
            align: 'center',
          });

        doc.text(formatMoney(unitPrice), margin + contentWidth - 142, cursorY + 8, {
          width: 64,
          align: 'right',
        });

        doc
          .fillColor(STOW_INVOICE_THEME.oliveDark)
          .font('Helvetica-Bold')
          .text(formatMoney(lineTotal), margin + contentWidth - 70, cursorY + 8, {
            width: 58,
            align: 'right',
          });

        cursorY += 26;
      });
    }

    // Invoice Total Callout (keep safely above footer margin)
    if (cursorY + 96 > doc.page.height - margin) {
      doc.addPage();
      cursorY = margin;
    } else {
      cursorY += 16;
    }

    const totalBoxW = 220;
    const totalBoxX = margin + contentWidth - totalBoxW;
    doc
      .roundedRect(totalBoxX, cursorY, totalBoxW, 48, 10)
      .fill(STOW_INVOICE_THEME.olive);

    doc
      .fillColor(STOW_INVOICE_THEME.surfaceMuted)
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('INVOICE TOTAL', totalBoxX + 14, cursorY + 10);

    doc
      .fillColor(STOW_INVOICE_THEME.cornsilk)
      .font('Helvetica-Bold')
      .fontSize(16)
      .text(formatMoney(order?.totalAmount), totalBoxX + 14, cursorY + 23, {
        width: totalBoxW - 28,
        align: 'right',
      });

    doc.end();
  });
}
