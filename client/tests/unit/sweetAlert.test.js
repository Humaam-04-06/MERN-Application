import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  alertError,
  alertSuccess,
  confirmDialog,
  getSwal,
} from '../../src/lib/sweetAlert.js';

describe('sweetAlert STOW wrapper (unit)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('invokes SweetAlert2 with STOW custom classes and returns confirmation outcome', async () => {
    const fireSpy = vi.spyOn(getSwal(), 'fire').mockResolvedValue({ isConfirmed: true });

    const confirmed = await confirmDialog({
      title: 'Remove item?',
      text: 'This removes the item from your selection.',
      confirmButtonText: 'Yes, remove',
      danger: true,
    });

    expect(confirmed).toBe(true);
    expect(fireSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Remove item?',
        text: 'This removes the item from your selection.',
        showCancelButton: true,
        confirmButtonText: 'Yes, remove',
        customClass: expect.objectContaining({
          popup: 'stow-swal-popup',
          confirmButton: expect.stringContaining('stow-swal-confirm--danger'),
        }),
      })
    );
  });

  it('exposes alertSuccess and alertError helpers using icon presets', async () => {
    const fireSpy = vi
      .spyOn(getSwal(), 'fire')
      .mockResolvedValue({ isConfirmed: false, isDismissed: true });

    await alertSuccess({ title: 'Added to cart', text: '1 unit added.' });
    expect(fireSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        icon: 'success',
        title: 'Added to cart',
        text: '1 unit added.',
      })
    );

    await alertError({ title: 'Out of stock', text: 'Cannot add more units.' });
    expect(fireSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        icon: 'error',
        title: 'Out of stock',
        text: 'Cannot add more units.',
      })
    );
  });
});
