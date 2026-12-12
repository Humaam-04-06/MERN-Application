import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AuthContext } from './AuthContext.jsx';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const auth = useContext(AuthContext);
  const wasAuthenticatedRef = useRef(false);

  useEffect(() => {
    if (!auth) return;
    if (wasAuthenticatedRef.current && !auth.isAuthenticated) {
      itemsRef.current = [];
      setItems([]);
    }
    wasAuthenticatedRef.current = Boolean(auth.isAuthenticated);
  }, [auth?.isAuthenticated]);

  const addItem = useCallback((product, quantity = 1) => {
    const stock = Math.floor(Number(product?.stock) || 0);
    const price = Number(product?.price);
    if (!product || !product._id || stock <= 0 || !Number.isFinite(price) || price < 0) {
      return { added: false, quantity: 0, capped: false };
    }

    const qtyToAdd = Math.max(1, Math.floor(Number(quantity) || 1));
    const prev = itemsRef.current;
    const idx = prev.findIndex((item) => item.productId === product._id);

    let nextItems;
    let finalQty;
    let capped;

    if (idx === -1) {
      finalQty = Math.min(qtyToAdd, stock);
      capped = qtyToAdd > stock;
      nextItems = [
        ...prev,
        {
          productId: product._id,
          name: product.name,
          price,
          imageUrl: product.imageUrl || '',
          stock,
          quantity: finalQty,
        },
      ];
    } else {
      const requested = prev[idx].quantity + qtyToAdd;
      finalQty = Math.min(requested, stock);
      capped = requested > stock;
      nextItems = prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              stock,
              price,
              quantity: finalQty,
            }
          : item
      );
    }

    itemsRef.current = nextItems;
    setItems(nextItems);
    return { added: true, quantity: finalQty, capped };
  }, []);

  const updateQuantity = useCallback((productId, nextQuantity) => {
    const parsed = Math.floor(Number(nextQuantity) || 0);
    const prev = itemsRef.current;
    if (parsed <= 0) {
      const nextItems = prev.filter((item) => item.productId !== productId);
      itemsRef.current = nextItems;
      setItems(nextItems);
      return { quantity: 0, capped: false };
    }

    let finalQty = parsed;
    let capped = false;
    const nextItems = prev.map((item) => {
      if (item.productId !== productId) return item;
      finalQty = Math.min(parsed, item.stock);
      capped = parsed > item.stock;
      return { ...item, quantity: finalQty };
    });

    itemsRef.current = nextItems;
    setItems(nextItems);
    return { quantity: finalQty, capped };
  }, []);

  const removeItem = useCallback((productId) => {
    setItems((prev) => {
      const next = prev.filter((item) => item.productId !== productId);
      itemsRef.current = next;
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    itemsRef.current = [];
    setItems([]);
  }, []);

  const value = useMemo(() => {
    const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
    const rawSubtotal = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    const subtotal = Math.round(rawSubtotal * 100) / 100;

    return {
      items,
      totalItems,
      subtotal,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
    };
  }, [items, addItem, updateQuantity, removeItem, clearCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside CartProvider');
  }
  return ctx;
}
