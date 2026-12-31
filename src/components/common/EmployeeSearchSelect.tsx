import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { Search, ChevronDown, X, Check, User } from 'lucide-react';
import {
  NormalizedEmployeeOption,
  normalizeEmployeeOptions,
  filterSelectableEmployees,
  filterAndRankEmployees,
  findSelectedEmployeeOption,
  isUuidLike,
  resolveEmployeeDisplayState,
} from '../../utils/employeeSearch.ts';

export interface EmployeeSearchSelectProps {
  employees: any[];
  value: string;
  onChange: (value: string, option?: NormalizedEmployeeOption | null) => void;
  getValue?: (emp: any) => string;
  placeholder?: string;
  emptyLabel?: string;
  allowClear?: boolean;
  disabled?: boolean;
  required?: boolean;
  includeDepartment?: boolean;
  /** When false (default), inactive/separated employees are excluded from selectable options. */
  includeInactive?: boolean;
  size?: 'sm' | 'md';
  theme?: 'light' | 'dark';
  className?: string;
  id?: string;
  name?: string;
  'aria-label'?: string;
}

export const EmployeeSearchSelect: React.FC<EmployeeSearchSelectProps> = ({
  employees,
  value,
  onChange,
  getValue,
  placeholder = '-- Select Employee --',
  emptyLabel,
  allowClear = false,
  disabled = false,
  required = false,
  includeDepartment = false,
  includeInactive = false,
  size = 'md',
  theme = 'light',
  className = '',
  id,
  name,
  'aria-label': ariaLabel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
    maxHeight: number;
  }>({ top: 0, left: 0, width: 280, openUpward: false, maxHeight: 280 });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const highlightSourceRef = useRef<'init' | 'keyboard' | 'mouse'>('init');

  const allNormalizedOptions = useMemo(
    () => normalizeEmployeeOptions(employees, getValue),
    [employees, getValue]
  );

  // Keep already-selected historical records displayable, while excluding inactive/separated
  // employees from selectable options unless includeInactive={true}.
  const normalizedOptions = useMemo(
    () => filterSelectableEmployees(allNormalizedOptions, includeInactive),
    [allNormalizedOptions, includeInactive]
  );

  const selectedOption = useMemo(
    () => findSelectedEmployeeOption(allNormalizedOptions, value),
    [allNormalizedOptions, value]
  );

  const filteredOptions = useMemo(
    () => filterAndRankEmployees(normalizedOptions, searchQuery),
    [normalizedOptions, searchQuery]
  );

  const showEmptyRow = Boolean(emptyLabel) || (!required && allowClear);
  const resolvedEmptyLabel = emptyLabel || placeholder;

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    const spaceBelow = viewportHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(320, Math.max(160, openUpward ? spaceAbove - 52 : spaceBelow - 52));
    const dropdownWidth = Math.max(rect.width, 280);
    const left = Math.min(
      Math.max(8, rect.left),
      Math.max(8, viewportWidth - dropdownWidth - 8)
    );

    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left,
      width: dropdownWidth,
      openUpward,
      maxHeight,
    });
  }, []);

  const openDropdown = () => {
    if (disabled) return;
    updatePosition();
    setSearchQuery('');
    const targetVal = selectedOption ? selectedOption.value : value;
    const currentIdx = normalizedOptions.findIndex((o) => o.value === targetVal);
    highlightSourceRef.current = 'init';
    setHighlightIndex(currentIdx >= 0 ? currentIdx : 0);
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const timer = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleScrollOrResize = (e: Event) => {
      if (dropdownRef.current && dropdownRef.current.contains(e.target as Node)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      cancelAnimationFrame(timer);
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    highlightSourceRef.current = 'init';
    setHighlightIndex(0);
  }, [searchQuery]);

  const handleSelect = (option: NormalizedEmployeeOption | null) => {
    onChange(option ? option.value : '', option);
    setIsOpen(false);
    setSearchQuery('');
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredOptions.length === 0) return;
      highlightSourceRef.current = 'keyboard';
      setHighlightIndex((prev) => Math.min(filteredOptions.length - 1, prev + 1));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredOptions.length === 0) return;
      highlightSourceRef.current = 'keyboard';
      setHighlightIndex((prev) => Math.max(0, prev - 1));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredOptions[highlightIndex];
      if (target) {
        handleSelect(target);
      }
    }
  };

  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    // Never auto-scroll on mouse hover — doing so moves partially clipped options
    // out from under the cursor between mousedown and mouseup and swallows clicks.
    if (highlightSourceRef.current === 'mouse') return;
    const item = listRef.current.querySelector(`[data-emp-idx="${highlightIndex}"]`) as HTMLElement | null;
    if (item && typeof item.scrollIntoView === 'function') {
      item.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightIndex, isOpen]);

  const isDark = theme === 'dark';
  const sizeClasses =
    size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm';

  const triggerClasses = isDark
    ? 'bg-slate-800 border-slate-700 text-white hover:border-slate-500 focus:ring-2 focus:ring-blue-500 disabled:opacity-50'
    : 'bg-white border-slate-300 text-slate-800 hover:border-slate-400 focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-500';

  const { displayLabel, isShowingPlaceholder } = resolveEmployeeDisplayState({
    selectedOption,
    value,
    placeholder,
    emptyLabel,
    includeDepartment,
  });

  const hasClearableSelection =
    allowClear &&
    !disabled &&
    Boolean(selectedOption || (value && !isUuidLike(value)));

  const effectiveRequiredValue =
    selectedOption ? value : isUuidLike(value) ? '' : value;

  return (
    <div className={`relative ${className}`}>
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={effectiveRequiredValue}
          onChange={() => {}}
          className="sr-only pointer-events-none"
        />
      )}

      <div className="relative flex items-center">
        <button
          ref={triggerRef}
          id={id}
          name={name}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          onClick={() => (isOpen ? setIsOpen(false) : openDropdown())}
          className={`w-full flex items-center justify-between gap-2 border rounded-lg text-left transition-colors focus:outline-none ${sizeClasses} ${
            hasClearableSelection ? 'pr-12' : ''
          } ${triggerClasses}`}
        >
          <span
            className={`truncate flex-1 ${
              isShowingPlaceholder ? 'text-slate-400' : ''
            }`}
          >
            {displayLabel}
          </span>

          <ChevronDown
            className={`w-4 h-4 shrink-0 transition-transform ${
              isOpen ? 'rotate-180' : ''
            } text-slate-400`}
          />
        </button>

        {hasClearableSelection && (
          <button
            type="button"
            aria-label="Clear selection"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              handleSelect(null);
            }}
            className={`absolute right-7 p-0.5 rounded transition-colors ${
              isDark
                ? 'text-slate-400 hover:bg-slate-700 hover:text-white'
                : 'text-slate-400 hover:bg-slate-200/70 hover:text-slate-700'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isOpen &&
        typeof document !== 'undefined' &&
        ReactDOM.createPortal(
          <div
            ref={dropdownRef}
            role="listbox"
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              ...(coords.openUpward
                ? { bottom: `${window.innerHeight - coords.top}px` }
                : { top: `${coords.top}px` }),
              zIndex: 9999,
            }}
            className={`rounded-xl shadow-2xl border overflow-hidden ${
              isDark
                ? 'bg-slate-900 border-slate-700 text-white'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div
              className={`p-2 border-b ${
                isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-slate-50/70'
              }`}
            >
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type Employee ID or Name..."
                  className={`w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border focus:outline-none focus:ring-2 ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-white placeholder-slate-400 focus:ring-blue-500'
                      : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400 focus:ring-indigo-500'
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search query"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className={`absolute right-2 top-1/2 -translate-y-1/2 ${
                      isDark ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div
              ref={listRef}
              style={{ maxHeight: `${coords.maxHeight}px` }}
              className="overflow-y-auto py-1"
            >
              {showEmptyRow && !searchQuery.trim() && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(null)}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                    !value
                      ? isDark
                        ? 'bg-blue-600/20 text-blue-300 font-semibold'
                        : 'bg-indigo-50 text-indigo-700 font-semibold'
                      : isDark
                      ? 'text-slate-300 hover:bg-slate-800'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{resolvedEmptyLabel}</span>
                  {!value && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              )}

              {filteredOptions.length === 0 ? (
                <div
                  className={`px-4 py-6 text-center text-xs ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  <User className="w-5 h-5 mx-auto mb-1 opacity-40" />
                  No employees matching "{searchQuery}"
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = Boolean(selectedOption && selectedOption.value === opt.value);
                  const isHighlighted = idx === highlightIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-emp-idx={idx}
                      onMouseEnter={() => {
                        highlightSourceRef.current = 'mouse';
                        setHighlightIndex(idx);
                      }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSelect(opt)}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? isDark
                            ? 'bg-blue-600/25 text-blue-200'
                            : 'bg-indigo-50 text-indigo-800'
                          : isHighlighted
                          ? isDark
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-900'
                          : isDark
                          ? 'text-slate-200 hover:bg-slate-800'
                          : 'text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {opt.code && (
                            <span
                              className={`inline-flex shrink-0 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                                isDark
                                  ? 'bg-slate-700 text-slate-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {opt.code}
                            </span>
                          )}
                          <span className="text-xs font-semibold truncate">{opt.name}</span>
                        </div>
                        {(opt.department || opt.designation) && (
                          <div
                            className={`text-[11px] truncate mt-0.5 ${
                              isDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {[opt.designation, opt.department].filter(Boolean).join(' • ')}
                          </div>
                        )}
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-indigo-500" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

