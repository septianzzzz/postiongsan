import { useEffect, useMemo, useRef, useState } from 'react';
import type { Customer } from '../types';

interface CustomerAutocompleteProps {
  id: string;
  value: string;
  customers: Customer[];
  placeholder?: string;
  required?: boolean;
  inputClassName?: string;
  onChange: (value: string) => void;
  onSelectCustomer: (customer: Customer) => void;
}

export function CustomerAutocomplete({
  id,
  value,
  customers,
  placeholder,
  required,
  inputClassName,
  onChange,
  onSelectCustomer,
}: CustomerAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const matches = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return [];
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [customers, value]);

  const showDropdown = open && value.trim().length > 0;

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSelect = (customer: Customer) => {
    onSelectCustomer(customer);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown || matches.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % matches.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? matches.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && matches[activeIndex]) {
      e.preventDefault();
      handleSelect(matches[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <input
        id={id}
        type="text"
        required={required}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showDropdown}
        aria-controls={`${id}-listbox`}
        value={value}
        onFocus={() => {
          if (value.trim().length > 0) setOpen(true);
        }}
        onChange={(e) => {
          const next = e.target.value;
          onChange(next);
          setOpen(next.trim().length > 0);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={
          inputClassName ||
          'w-full h-10 px-3 rounded-lg bg-white border border-[#D0D5DD] text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F5132] focus:outline-none'
        }
      />

      {showDropdown && (
        <div
          id={`${id}-listbox`}
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#E4E7EC] rounded-lg shadow-lg overflow-hidden max-h-60 overflow-y-auto"
        >
          {matches.length === 0 ? (
            <p className="px-3 py-2.5 text-[12.5px] text-[#6B7280]">
              Tidak ditemukan di data pelanggan. Nama baru tetap dapat digunakan.
            </p>
          ) : (
            matches.map((customer, index) => (
              <button
                key={customer.id}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(customer);
                }}
                onMouseEnter={() => setActiveIndex(index)}
                className={`w-full text-left px-3 py-2.5 border-b border-[#F2F4F7] last:border-b-0 transition-colors cursor-pointer ${
                  index === activeIndex ? 'bg-[#EBF3EE]' : 'bg-white hover:bg-[#F8F9FA]'
                }`}
              >
                <p className="text-[13.5px] font-medium text-[#111827] truncate">
                  {customer.name}
                </p>
                <p className="text-[12px] text-[#6B7280] tabular-nums truncate mt-0.5">
                  {[customer.phone, customer.address].filter(Boolean).join(' · ') || 'Tanpa detail kontak'}
                </p>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
