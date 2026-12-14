import { api } from './api.js';

export async function extractInvoiceErrorMessage(error, fallback = 'Could not download invoice PDF.') {
  const payload = error?.response?.data;
  if (payload && typeof Blob !== 'undefined' && payload instanceof Blob) {
    try {
      const text = await payload.text();
      const parsed = JSON.parse(text);
      if (typeof parsed?.error?.message === 'string' && parsed.error.message.trim()) {
        return parsed.error.message.trim();
      }
    } catch {
      return fallback;
    }
  }
  if (typeof payload?.error?.message === 'string' && payload.error.message.trim()) {
    return payload.error.message.trim();
  }
  return fallback;
}

/** Downloads an order's STOW-themed PDF invoice via authenticated blob request. */
export async function downloadOrderInvoice(orderId, orderNumber) {
  const cleanId = encodeURIComponent(String(orderId || '').trim());
  const res = await api.get(`/orders/${cleanId}/invoice`, { responseType: 'blob' });

  const safeOrderNum = String(orderNumber || orderId || 'order')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 64) || 'order';
  const filename = `stow-invoice-${safeOrderNum}.pdf`;

  const blob =
    res.data instanceof Blob ? res.data : new Blob([res.data], { type: 'application/pdf' });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  return filename;
}
