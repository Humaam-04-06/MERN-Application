import Swal from 'sweetalert2/dist/sweetalert2.esm.js';
import 'sweetalert2/dist/sweetalert2.min.css';

const BASE_CUSTOM_CLASSES = {
  popup: 'stow-swal-popup',
  title: 'stow-swal-title',
  htmlContainer: 'stow-swal-html',
  actions: 'stow-swal-actions',
  confirmButton: 'stow-swal-confirm',
  cancelButton: 'stow-swal-cancel',
};

const stowSwal = Swal.mixin({
  background: 'var(--color-surface)',
  color: 'var(--color-ink)',
  buttonsStyling: false,
  customClass: BASE_CUSTOM_CLASSES,
  reverseButtons: true,
});

/** Exposes the configured STOW SweetAlert2 mixin instance for firing or test spying. */
export function getSwal() {
  return stowSwal;
}

/** Shows a themed success confirmation modal using plain text fields only. */
export async function alertSuccess({
  title,
  text,
  confirmButtonText = 'Continue',
  showCancelButton = false,
  cancelButtonText = 'Close',
}) {
  return stowSwal.fire({
    icon: 'success',
    title,
    text,
    confirmButtonText,
    showCancelButton,
    cancelButtonText,
  });
}

/** Shows a themed error/warning alert using plain text fields only. */
export async function alertError({ title, text, confirmButtonText = 'Dismiss' }) {
  return stowSwal.fire({
    icon: 'error',
    title,
    text,
    confirmButtonText,
  });
}

/** Displays a confirmation prompt and returns whether the user confirmed. */
export async function confirmDialog({
  title,
  text,
  confirmButtonText = 'Confirm',
  cancelButtonText = 'Cancel',
  danger = false,
}) {
  const result = await stowSwal.fire({
    icon: danger ? 'warning' : 'question',
    title,
    text,
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText,
    customClass: {
      ...BASE_CUSTOM_CLASSES,
      confirmButton: danger ? 'stow-swal-confirm--danger' : 'stow-swal-confirm',
    },
  });
  return Boolean(result?.isConfirmed);
}

/** Shows SweetAlert2 feedback after cart addition and navigates to /cart when confirmed. */
export async function notifyAddToCartResult({ result, productName, navigate }) {
  if (!result?.added) {
    await alertError({
      title: 'Out of stock',
      text: `${productName || 'This item'} is currently out of stock.`,
    });
    return;
  }

  const promptResult = await alertSuccess({
    title: result.capped ? 'Cart updated to max stock' : 'Added to cart',
    text: result.capped
      ? `Only ${result.quantity} units of ${productName} are available in stock.`
      : `${productName} added to your shopping cart.`,
    confirmButtonText: 'View cart',
    showCancelButton: true,
    cancelButtonText: 'Keep shopping',
  });

  if (promptResult?.isConfirmed && typeof navigate === 'function') {
    navigate('/cart');
  }
}
