import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Select } from '../../src/components/ui/Select.jsx';

const DEMO_OPTIONS = [
  { value: '', label: 'Select a category' },
  { value: 'crates', label: 'Storage & Crates' },
  { value: 'hardware', label: 'Dispatch Hardware' },
  { value: '__custom__', label: '+ Custom category...', accent: true },
];

function ControlledSelect({ onSelectSpy, disabled = false }) {
  const [val, setVal] = useState('crates');
  return (
    <div>
      <label htmlFor="demo-select">Category</label>
      <Select
        id="demo-select"
        value={val}
        disabled={disabled}
        options={DEMO_OPTIONS}
        onChange={(e) => {
          setVal(e.target.value);
          onSelectSpy?.(e.target.value);
        }}
      />
      <button type="button">Outside target</button>
    </div>
  );
}

describe('STOW custom Select combobox (unit)', () => {
  it('opens listbox on click, selects option cleanly, and closes on outside pointerdown', () => {
    const spy = vi.fn();
    render(<ControlledSelect onSelectSpy={spy} />);

    const combobox = screen.getByLabelText('Category');
    expect(combobox).toHaveAttribute('role', 'combobox');
    expect(combobox).toHaveAttribute('aria-expanded', 'false');
    expect(combobox).toHaveTextContent('Storage & Crates');

    fireEvent.click(combobox);
    expect(combobox).toHaveAttribute('aria-expanded', 'true');
    const listbox = screen.getByRole('listbox');
    expect(listbox).toBeInTheDocument();

    const customOpt = screen.getByRole('option', { name: /\+ Custom category/i });
    fireEvent.click(customOpt);
    expect(spy).toHaveBeenCalledWith('__custom__');
    expect(combobox).toHaveAttribute('aria-expanded', 'false');
    expect(combobox).toHaveTextContent('+ Custom category...');

    // Reopen and close via outside pointerdown
    fireEvent.click(combobox);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside target' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports keyboard ArrowDown/ArrowUp/Enter/Escape without propagating Escape to parent modals', () => {
    const spy = vi.fn();
    const parentKeys = [];
    render(
      <div onKeyDown={(e) => parentKeys.push(e.key)}>
        <ControlledSelect onSelectSpy={spy} />
      </div>
    );

    const combobox = screen.getByLabelText('Category');
    combobox.focus();

    fireEvent.keyDown(combobox, { key: 'ArrowDown' });
    expect(combobox).toHaveAttribute('aria-expanded', 'true');

    fireEvent.keyDown(combobox, { key: 'ArrowDown' });
    fireEvent.keyDown(combobox, { key: 'Enter' });
    expect(spy).toHaveBeenCalledWith('hardware');
    expect(combobox).toHaveAttribute('aria-expanded', 'false');

    fireEvent.keyDown(combobox, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(combobox, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(parentKeys).not.toContain('Escape');
  });

  it('respects disabled state and passes aria-invalid + aria-describedby', () => {
    render(
      <>
        <label htmlFor="err-select">Status</label>
        <Select
          id="err-select"
          value=""
          disabled
          aria-invalid="true"
          aria-describedby="err-msg"
          options={[{ value: '', label: 'Pick one' }]}
          onChange={() => {}}
        />
      </>
    );

    const combobox = screen.getByLabelText('Status');
    expect(combobox).toBeDisabled();
    expect(combobox).toHaveAttribute('aria-invalid', 'true');
    expect(combobox).toHaveAttribute('aria-describedby', 'err-msg');
    fireEvent.click(combobox);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
