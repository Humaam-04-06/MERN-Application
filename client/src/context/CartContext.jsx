import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { sanitizeImageUrl } from '../lib/sanitizeUrl.js';
import { AuthContext } from './AuthContext.jsx';

const CartContext = createContext(null);

export const CART_STORAGE_KEY = 'stow_cart_v1';
export const MAX_CART_LINES = 50;
export const MAX_ITEM_QUANTITY = 1000;

function sanitizeStoredItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const productId = typeof raw.productId === 'string' ? raw.productId.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const price = Number(raw.price);
  const stock = Math.floor(Number(raw.stock) || 0);
  const quantity = Math.floor(Number(raw.quantity) || 0);

  if (!productId || !name || !Number.isFinite(price) || price < 0 || stock <= 0 || quantity < 1) {
    return null;
  }

  const maxAllowed = Math.min(stock, MAX_ITEM_QUANTITY);
  return {
    productId,
    name: name.slice(0, 120),
    price,
    imageUrl: sanitizeImageUrl(raw.imageUrl),
    stock,
    quantity: Math.min(quantity, maxAllowed),
  };
}

function loadStoredCart() {
  if (typeof window === 'undefined' || !window.sessionStorage) return [];
  try {
    const raw = window.sessionStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeStoredItem).filter(Boolean).slice(0, MAX_CART_LINES);
  } catch {
    return [];
  }
}

function saveStoredCart(items) {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    if (!Array.isArray(items) || items.length === 0) {
      window.sessionStorage.removeItem(CART_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore sessionStorage quota or restricted-mode errors gracefully
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => loadStoredCart());
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const auth = useContext(AuthContext);
  const wasAuthenticatedRef = useRef(false);

  const commitItems = useCallback((nextItems) => {
    itemsRef.current = nextItems;
    saveStoredCart(nextItems);
    setItems(nextItems);
  }, []);

  useEffect(() => {
    if (!auth) return;
    if (wasAuthenticatedRef.current && !auth.isAuthenticated) {
      commitItems([]);
    }
    wasAuthenticatedRef.current = Boolean(auth.isAuthenticated);
  }, [auth?.isAuthenticated, commitItems]);

  const addItem = useCallback(
    (product, quantity = 1) => {
      const stock = Math.floor(Number(product?.stock) || 0);
      const price = Number(product?.price);
      if (!product || !product._id || stock <= 0 || !Number.isFinite(price) || price < 0) {
        return { added: false, quantity: 0, capped: false };
      }

      const maxAllowed = Math.min(stock, MAX_ITEM_QUANTITY);
      const qtyToAdd = Math.max(1, Math.floor(Number(quantity) || 1));
      const prev = itemsRef.current;
      const idx = prev.findIndex((item) => item.productId === product._id);

      if (idx === -1 && prev.length >= MAX_CART_LINES) {
        return { added: false, quantity: 0, capped: true, limitReached: true };
      }

      let nextItems;
      let finalQty;
      let capped;

      if (idx === -1) {
        finalQty = Math.min(qtyToAdd, maxAllowed);
        capped = qtyToAdd > maxAllowed;
        nextItems = [
          ...prev,
          {
            productId: String(product._id),
            name: String(product.name || 'Item').slice(0, 120),
            price,
            imageUrl: sanitizeImageUrl(product.imageUrl),
            stock,
            quantity: finalQty,
          },
        ];
      } else {
        const requested = prev[idx].quantity + qtyToAdd;
        finalQty = Math.min(requested, maxAllowed);
        capped = requested > maxAllowed;
        nextItems = prev.map((item, i) =>
          i === idx
            ? {
                ...item,
                name: String(product.name || item.name).slice(0, 120),
                imageUrl: sanitizeImageUrl(product.imageUrl),
                stock,
                price,
                quantity: finalQty,
              }
            : item
        );
      }

      commitItems(nextItems);
      return { added: true, quantity: finalQty, capped };
    },
    [commitItems]
  );

  const updateQuantity = useCallback(
    (productId, nextQuantity) => {
      const parsed = Math.floor(Number(nextQuantity) || 0);
      const prev = itemsRef.current;
      if (parsed <= 0) {
        commitItems(prev.filter((item) => item.productId !== productId));
        return { quantity: 0, capped: false };
      }

      let finalQty = parsed;
      let capped = false;
      const nextItems = prev.map((item) => {
        if (item.productId !== productId) return item;
        const maxAllowed = Math.min(item.stock, MAX_ITEM_QUANTITY);
        finalQty = Math.min(parsed, maxAllowed);
        capped = parsed > maxAllowed;
        return { ...item, quantity: finalQty };
      });

      commitItems(nextItems);
      return { quantity: finalQty, capped };
    },
    [commitItems]
  );

  const removeItem = useCallback(
    (productId) => {
      const next = itemsRef.current.filter((item) => item.productId !== productId);
      commitItems(next);
    },
    [commitItems]
  );

  const clearCart = useCallback(() => {
    commitItems([]);
  }, [commitItems]);

  const reconcileProducts = useCallback(
    (freshProducts = [], missingProductIds = []) => {
      const byId = new Map();
      for (const prod of freshProducts) {
        if (prod?._id) byId.set(String(prod._id), prod);
      }
      const missingSet = new Set(missingProductIds.map((id) => String(id)));

      const prev = itemsRef.current;
      let changed = false;
      const removedNames = [];
      const adjustedNames = [];
      const nextItems = [];

      for (const item of prev) {
        if (missingSet.has(item.productId)) {
          changed = true;
          removedNames.push(item.name);
          continue;
        }
        const fresh = byId.get(item.productId);
        if (!fresh) {
          nextItems.push(item);
          continue;
        }

        const freshStock = Math.floor(Number(fresh.stock) || 0);
        const freshPrice = Number(fresh.price);
        if (fresh.isActive === false || freshStock <= 0 || !Number.isFinite(freshPrice) || freshPrice < 0) {
          changed = true;
          removedNames.push(item.name);
          continue;
        }

        const maxAllowed = Math.min(freshStock, MAX_ITEM_QUANTITY);
        const clampedQty = Math.min(item.quantity, maxAllowed);
        const cleanImage = sanitizeImageUrl(fresh.imageUrl);
        const cleanName = String(fresh.name || item.name).slice(0, 120);

        if (
          clampedQty !== item.quantity ||
          freshPrice !== item.price ||
          freshStock !== item.stock ||
          cleanName !== item.name ||
          cleanImage !== item.imageUrl
        ) {
          changed = true;
          adjustedNames.push(cleanName);
        }

        nextItems.push({
          ...item,
          name: cleanName,
          price: freshPrice,
          stock: freshStock,
          imageUrl: cleanImage,
          quantity: clampedQty,
        });
      }

      if (changed) {
        commitItems(nextItems);
      }

      return { changed, removedNames, adjustedNames };
    },
    [commitItems]
  );

  const value = useMemo(() => {
    const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
    const rawSubtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const subtotal = Math.round(rawSubtotal * 100) / 100;

    return {
      items,
      totalItems,
      subtotal,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      reconcileProducts,
    };
  }, [items, addItem, updateQuantity, removeItem, clearCart, reconcileProducts]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside CartProvider');
  }
  return ctx;
}
