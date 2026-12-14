import { describe, expect, it } from 'vitest';
import { generateOrderInvoicePdf, STOW_INVOICE_THEME } from '../../src/utils/invoicePdf.js';

describe('invoicePdf generator (unit)', () => {
  it('generates a valid STOW Olive & Cream PDF buffer for order items and shipping details', async () => {
    expect(STOW_INVOICE_THEME).toEqual(
      expect.objectContaining({
        olive: '#3F612D',
        oliveDark: '#1D2B14',
        cornsilk: '#FEFADC',
        surface: '#FFFDF0',
        border: '#DEC3A4',
      })
    );

    const pdfBuffer = await generateOrderInvoicePdf({
      _id: '65f3c0000000000000000901',
      orderNumber: 'ORD-STOW-901',
      status: 'Delivered',
      createdAt: '2026-12-10T10:30:00.000Z',
      totalAmount: 84,
      user: { name: 'Amina Noor', email: 'amina@stow.test' },
      shippingAddress: {
        fullName: 'Amina Noor',
        phone: '+1 555-0148',
        street: '420 Timber Yard Rd',
        city: 'Portland',
        postalCode: '97209',
        country: 'United States',
      },
      items: [
        { name: 'Corrugated Birch Crate', quantity: 2, unitPrice: 42 },
      ],
    });

    expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
    expect(pdfBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBuffer.length).toBeGreaterThan(800);
  });

  it('draws themed footer on every page for multi-page orders and handles unknown status safely', async () => {
    const items = Array.from({ length: 28 }, (_, i) => ({
      name: `Warehouse Bin #${i + 1}`,
      quantity: 1 + (i % 4),
      unitPrice: 12.5,
    }));

    const pdfBuffer = await generateOrderInvoicePdf(
      {
        _id: '65f3c0000000000000000999',
        orderNumber: 'ORD-MULTI-28',
        status: 'BackorderedLongCustomStatus',
        createdAt: '2026-12-12T14:00:00.000Z',
        totalAmount: 550,
        shippingAddress: { fullName: 'Multi Buyer', street: '900 Dock Ln', city: 'Tacoma', postalCode: '98401', country: 'US' },
        items,
      },
      { compress: false }
    );

    const rawPdf = pdfBuffer.toString('latin1');
    const tjStrings = rawPdf
      .split('\n')
      .filter((line) => line.endsWith('TJ') || line.endsWith('Tj'))
      .map((line) =>
        Array.from(line.matchAll(/<([0-9a-fA-F]+)>/g), (m) =>
          m[1].length % 2 === 0 ? Buffer.from(m[1], 'hex').toString('latin1') : ''
        ).join('')
      );
    const pageMatches = rawPdf.match(/\/Type \/Page\b/g) || [];
    const footerMatches = tjStrings.filter((text) =>
      text.includes('STOW - Inventory & Dispatch Invoice - ORD-MULTI-28')
    );
    expect(pageMatches.length).toBeGreaterThan(1);
    expect(footerMatches.length).toBe(pageMatches.length);
  });
});
