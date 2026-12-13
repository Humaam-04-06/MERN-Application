import { useCallback, useEffect, useRef } from 'react';

/**
 * Preserves keyboard focus across button variant transitions inside a grouped
 * control bar and handles Arrow/Home/End keyboard navigation across options.
 */
export function useFocusPreservingSelection(
  selectedKey,
  onSelect,
  { attrName = 'data-selection-key', keys = [] } = {}
) {
  const containerRef = useRef(null);
  const pendingFocusKeyRef = useRef(null);

  useEffect(() => {
    const key = pendingFocusKeyRef.current;
    if (key === null || !containerRef.current) return;
    pendingFocusKeyRef.current = null;
    const wrappers = containerRef.current.querySelectorAll(`[${attrName}]`);
    for (const wrapper of wrappers) {
      if (wrapper.getAttribute(attrName) === key) {
        wrapper.querySelector('button')?.focus();
        break;
      }
    }
  }, [selectedKey, attrName]);

  const selectWithFocus = useCallback(
    (focusKey, nextValue = focusKey) => {
      if (containerRef.current?.contains(document.activeElement)) {
        pendingFocusKeyRef.current = focusKey;
      }
      onSelect(nextValue);
    },
    [onSelect]
  );

  const handleGroupKeyDown = useCallback(
    (event) => {
      if (!keys.length) return;
      const currentIndex = keys.indexOf(selectedKey);
      let nextIndex = -1;

      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        nextIndex = currentIndex >= 0 ? (currentIndex + 1) % keys.length : 0;
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        nextIndex =
          currentIndex >= 0 ? (currentIndex - 1 + keys.length) % keys.length : keys.length - 1;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = keys.length - 1;
      }

      if (nextIndex >= 0) {
        event.preventDefault();
        const nextKey = keys[nextIndex];
        selectWithFocus(nextKey, nextKey);
      }
    },
    [keys, selectedKey, selectWithFocus]
  );

  return { containerRef, selectWithFocus, handleGroupKeyDown };
}
