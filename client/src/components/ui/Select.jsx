import { ArrowDown01Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { cn } from '../../lib/cn.js';

/** Custom accessible STOW Olive & Cream combobox dropdown replacing native OS <select> menus. */
export const Select = forwardRef(function Select(
  {
    id,
    name,
    value,
    onChange,
    options = [],
    placeholder = 'Select an option',
    disabled = false,
    placement = 'auto',
    className,
    triggerClassName,
    menuClassName,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledby,
    'aria-invalid': ariaInvalid,
    'aria-describedby': ariaDescribedby,
  },
  forwardedRef
) {
  const generatedId = useId();
  const triggerId = id || `stow-select-${generatedId}`;
  const listboxId = `${triggerId}-listbox`;

  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const typeAheadRef = useRef('');
  const typeTimerRef = useRef(0);

  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;
  const [highlightedIndex, setHighlightedIndex] = useState(
    selectedIndex >= 0 ? selectedIndex : 0
  );

  const assignTriggerRef = (node) => {
    triggerRef.current = node;
    if (typeof forwardedRef === 'function') {
      forwardedRef(node);
    } else if (forwardedRef) {
      forwardedRef.current = node;
    }
  };

  useEffect(() => {
    if (open) {
      setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
    }
  }, [open, selectedIndex]);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleFocusIn = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('focusin', handleFocusIn);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('focusin', handleFocusIn);
    };
  }, [open]);

  useEffect(() => () => window.clearTimeout(typeTimerRef.current), []);

  const resolvePlacement = () => {
    if (placement === 'top') {
      setDropUp(true);
      return;
    }
    if (placement === 'bottom') {
      setDropUp(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect && typeof window !== 'undefined') {
      const spaceBelow = window.innerHeight - rect.bottom;
      setDropUp(spaceBelow < 220 && rect.top > spaceBelow);
    } else {
      setDropUp(false);
    }
  };

  const openMenu = () => {
    if (disabled || options.length === 0) return;
    resolvePlacement();
    setOpen(true);
  };

  const toggleMenu = () => {
    if (open) {
      setOpen(false);
    } else {
      openMenu();
    }
  };

  const commitSelection = (option) => {
    if (!option || option.disabled) return;
    onChange?.({ target: { value: option.value, name } });
    setOpen(false);
    triggerRef.current?.focus();
  };

  const moveHighlight = (delta) => {
    if (options.length === 0) return;
    setHighlightedIndex((prev) => (prev + delta + options.length) % options.length);
  };

  const handleKeyDown = (event) => {
    if (disabled) return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!open) {
          openMenu();
        } else {
          moveHighlight(1);
        }
        return;
      case 'ArrowUp':
        event.preventDefault();
        if (!open) {
          openMenu();
        } else {
          moveHighlight(-1);
        }
        return;
      case 'Home':
        if (open) {
          event.preventDefault();
          setHighlightedIndex(0);
        }
        return;
      case 'End':
        if (open) {
          event.preventDefault();
          setHighlightedIndex(Math.max(0, options.length - 1));
        }
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (!open) {
          openMenu();
        } else {
          commitSelection(options[highlightedIndex] || options[0]);
        }
        return;
      case 'Escape':
        if (open) {
          event.preventDefault();
          event.stopPropagation();
          event.nativeEvent?.stopImmediatePropagation?.();
          setOpen(false);
          triggerRef.current?.focus();
        }
        return;
      case 'Tab':
        if (open) setOpen(false);
        return;
      default:
        break;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typeAheadRef.current += event.key.toLowerCase();
      window.clearTimeout(typeTimerRef.current);
      typeTimerRef.current = window.setTimeout(() => {
        typeAheadRef.current = '';
      }, 450);

      const query = typeAheadRef.current;
      const matchIndex = options.findIndex((opt) =>
        String(opt.label || '').toLowerCase().startsWith(query)
      );
      if (matchIndex >= 0) {
        if (!open) openMenu();
        setHighlightedIndex(matchIndex);
      }
    }
  };

  const activeOption = open && options[highlightedIndex] ? options[highlightedIndex] : null;
  const activeOptionId = activeOption ? `${triggerId}-opt-${highlightedIndex}` : undefined;

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        ref={assignTriggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={activeOptionId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedby}
        disabled={disabled}
        onClick={toggleMenu}
        onKeyDown={handleKeyDown}
        className={cn(
          'flex h-10 w-full items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border bg-surface px-3 text-left text-sm text-ink shadow-xs transition-[border-color,box-shadow,background-color] duration-150',
          'hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          'disabled:cursor-not-allowed disabled:opacity-55',
          ariaInvalid && 'border-danger',
          open && 'border-primary ring-2 ring-primary/15',
          triggerClassName
        )}
      >
        <span
          className={cn(
            'truncate',
            !selectedOption && 'text-ink-muted',
            selectedOption?.accent && 'font-medium text-primary'
          )}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={16}
          strokeWidth={1.9}
          className={cn(
            'shrink-0 text-ink-muted transition-transform duration-150',
            open && 'rotate-180 text-primary'
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel || 'Options'}
          className={cn(
            'absolute left-0 z-50 max-h-60 w-full min-w-[12rem] overflow-y-auto rounded-[var(--radius-md)] border border-border bg-surface p-1.5 shadow-xl',
            'ring-1 ring-ink/5 dark:ring-white/10',
            dropUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
            menuClassName
          )}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlightedIndex;
            return (
              <li
                key={`${opt.value}-${idx}`}
                id={`${triggerId}-opt-${idx}`}
                role="option"
                aria-selected={isSelected}
                data-value={opt.value}
                onMouseEnter={() => setHighlightedIndex(idx)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => commitSelection(opt)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-sm transition-colors select-none',
                  opt.accent && 'mt-1 border-t border-border/70 pt-2.5 font-medium text-primary',
                  isSelected
                    ? 'bg-primary/14 font-medium text-primary dark:bg-primary/20'
                    : isHighlighted
                      ? 'bg-surface-muted text-ink'
                      : 'text-ink hover:bg-surface-muted/75'
                )}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && (
                  <HugeiconsIcon
                    icon={Tick02Icon}
                    size={15}
                    strokeWidth={2.2}
                    className="shrink-0 text-primary"
                    aria-hidden="true"
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
});
