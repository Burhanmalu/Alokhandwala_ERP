'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface MultiSelectOption {
  value: string;
  label: string;
  count?: number;
}

interface MultiSelectFilterProps {
  label?: string;
  placeholder?: string;
  options: MultiSelectOption[];
  selectedValues: string[];
  onChange: (nextValues: string[]) => void;
  disabled?: boolean;
  loading?: boolean;
  emptyMessage?: string;
  className?: string;
  searchableThreshold?: number;
}

/**
 * Reusable Alokhandwala ERP multi-select filter dropdown.
 * - Empty `selectedValues` means "All / No restriction".
 * - Stays open while toggling checkboxes; closes on outside click or Escape.
 * - Includes Select All (available options only) and Clear (this filter only).
 */
export default function MultiSelectFilter({
  label,
  placeholder = 'All',
  options,
  selectedValues,
  onChange,
  disabled = false,
  loading = false,
  emptyMessage = 'No options available',
  className = '',
  searchableThreshold = 7,
}: MultiSelectFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const availableValues = useMemo(() => options.map((o) => o.value), [options]);
  const availableSet = useMemo(() => new Set(availableValues), [availableValues]);

  // Only count selections that exist in currently available options
  const activeSelected = useMemo(
    () => selectedValues.filter((v) => availableSet.has(v)),
    [selectedValues, availableSet]
  );

  const allSelected =
    options.length > 0 && activeSelected.length === options.length;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, query]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen && query) {
      setQuery('');
    }
  }, [isOpen, query]);

  const toggleOption = (val: string) => {
    if (disabled) return;
    if (activeSelected.includes(val)) {
      onChange(activeSelected.filter((v) => v !== val));
    } else {
      onChange([...activeSelected, val]);
    }
  };

  const handleSelectAll = () => {
    if (disabled || options.length === 0) return;
    onChange([...availableValues]);
  };

  const handleClear = () => {
    if (disabled) return;
    onChange([]);
  };

  const triggerText = useMemo(() => {
    if (loading) return 'Loading...';
    if (activeSelected.length === 0) return placeholder;
    if (activeSelected.length === 1) {
      const found = options.find((o) => o.value === activeSelected[0]);
      return found ? found.label : '1 selected';
    }
    if (allSelected) return `All selected (${options.length})`;
    return `${activeSelected.length} selected`;
  }, [loading, activeSelected, placeholder, options, allSelected]);

  return (
    <div ref={containerRef} className={`relative text-xs ${className}`}>
      {label && (
        <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#9c826e] mb-1">
          {label}
        </label>
      )}

      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          activeSelected.length > 0
            ? 'bg-[#faf6ee] border-[#8f6541] text-[#24160c] font-semibold'
            : 'bg-[#fbf9f5] border-[#d6c7b2] text-[#24160c] hover:bg-white'
        }`}
      >
        <span className="truncate">{triggerText}</span>
        <div className="flex items-center gap-1 shrink-0">
          {activeSelected.length > 0 && (
            <span
              role="button"
              tabIndex={-1}
              title="Clear selection"
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              className="p-0.5 rounded hover:bg-[#ebdcc9] text-[#6b1d2f] transition"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#8f6541] transition-transform ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute left-0 right-0 sm:min-w-[230px] z-50 mt-1 bg-white border border-[#d6c7b2] rounded-lg shadow-lg overflow-hidden"
        >
          {/* Select All / Clear Header */}
          <div className="px-2.5 py-1.5 bg-[#faf6ee] border-b border-[#e8decb] flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={handleSelectAll}
              disabled={options.length === 0 || allSelected}
              className="font-bold text-[#24160c] hover:text-[#6b1d2f] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Select All
            </button>
            <span className="text-[10px] text-[#9c826e] font-mono">
              {activeSelected.length}/{options.length}
            </span>
            <button
              type="button"
              onClick={handleClear}
              disabled={activeSelected.length === 0}
              className="font-bold text-[#6b1d2f] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Clear
            </button>
          </div>

          {/* Search box for longer lists */}
          {options.length >= searchableThreshold && (
            <div className="p-1.5 border-b border-[#f0e8db] bg-[#fbf9f5]">
              <div className="relative">
                <Search className="w-3 h-3 text-[#9c826e] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter options..."
                  className="w-full pl-6 pr-2 py-1 text-[11px] bg-white border border-[#d6c7b2] rounded text-[#24160c] placeholder:text-[#9c826e] focus:outline-none focus:border-[#8f6541]"
                />
              </div>
            </div>
          )}

          {/* Options List */}
          <div className="max-h-56 overflow-y-auto divide-y divide-[#f5efe6]">
            {loading ? (
              <div className="p-3 text-center text-[11px] text-[#9c826e]">Loading options...</div>
            ) : filteredOptions.length === 0 ? (
              <div className="p-3 text-center text-[11px] text-[#9c826e]">{emptyMessage}</div>
            ) : (
              filteredOptions.map((opt) => {
                const checked = activeSelected.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={checked}
                    onClick={() => toggleOption(opt.value)}
                    className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left text-xs transition cursor-pointer ${
                      checked
                        ? 'bg-[#faf6ee] text-[#24160c] font-semibold'
                        : 'bg-white text-[#4d301c] hover:bg-[#fbf9f5]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition ${
                          checked
                            ? 'bg-[#24160c] border-[#24160c] text-[#f3c669]'
                            : 'bg-white border-[#c7b39b]'
                        }`}
                      >
                        {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {opt.count !== undefined && (
                      <span className="text-[10px] font-mono text-[#9c826e] shrink-0">
                        {opt.count}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
