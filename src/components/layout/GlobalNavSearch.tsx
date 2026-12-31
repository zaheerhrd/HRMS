import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search,
  X,
  ArrowRight,
  Clock,
  Sparkles,
  CornerDownLeft,
  ChevronRight,
  Layers,
  FileText,
  Menu,
} from 'lucide-react';
import {
  searchNavItems,
  QUICK_LAUNCH_ITEMS,
  NavSearchItem,
  SearchResult,
} from './navSearchIndex.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import type { ActiveNavView } from './Sidebar.tsx';

interface GlobalNavSearchProps {
  onNavigate?: (view: ActiveNavView) => void;
  className?: string;
}

export const GlobalNavSearch: React.FC<GlobalNavSearchProps> = ({
  onNavigate,
  className = '',
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [recentViews, setRecentViews] = useState<{ id: string; label: string; view: ActiveNavView; path: string }[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const { roles, dbUser, canAccessView } = useAuth();
  const isSuperAdmin = Boolean(dbUser?.isSuperAdmin);

  // Load recent searches from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('hrms_recent_nav_searches');
      if (saved) {
        setRecentViews(JSON.parse(saved).slice(0, 5));
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const saveRecentView = (item: NavSearchItem) => {
    try {
      const updated = [
        { id: item.id, label: item.label, view: item.view, path: item.path },
        ...recentViews.filter((r) => r.id !== item.id),
      ].slice(0, 5);
      setRecentViews(updated);
      localStorage.setItem('hrms_recent_nav_searches', JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  // Perform search and filter strictly by RBAC permissions
  const searchResults: SearchResult[] = useMemo(() => {
    if (!query.trim()) return [];
    const results = searchNavItems(query, undefined, roles, isSuperAdmin, 24);
    return results
      .filter(
        (res) =>
          canAccessView(res.item.view) &&
          (!res.item.permissionView || canAccessView(res.item.permissionView))
      )
      .slice(0, 12);
  }, [query, roles, isSuperAdmin, canAccessView]);

  // Filter Quick Launch items strictly by RBAC permissions
  const visibleQuickLaunchItems = useMemo(() => {
    return QUICK_LAUNCH_ITEMS.filter((item) => canAccessView(item.view));
  }, [canAccessView]);

  // Filter Recent Views strictly by current user's RBAC permissions
  const visibleRecentViews = useMemo(() => {
    return recentViews.filter((rec) => canAccessView(rec.view));
  }, [recentViews, canAccessView]);

  // Reset selected index when query changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Global keyboard shortcut: Ctrl+K / Cmd+K or "/" to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen(true);
        if (window.innerWidth < 768) {
          setIsMobileModalOpen(true);
          setTimeout(() => mobileInputRef.current?.focus(), 50);
        } else {
          inputRef.current?.focus();
        }
      } else if (e.key === 'Escape') {
        setIsOpen(false);
        setIsMobileModalOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Scroll active item into view
  useEffect(() => {
    if (!listRef.current) return;
    const activeEl = listRef.current.children[selectedIndex] as HTMLElement | undefined;
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedIndex]);

  const handleSelectResult = (item: NavSearchItem) => {
    saveRecentView(item);
    setIsOpen(false);
    setIsMobileModalOpen(false);
    setQuery('');
    onNavigate?.(item.view);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        setIsOpen(true);
      }
      return;
    }

    const maxCount = query.trim() ? searchResults.length : visibleQuickLaunchItems.length;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1 < maxCount ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : Math.max(0, maxCount - 1)));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (query.trim() && searchResults[selectedIndex]) {
        handleSelectResult(searchResults[selectedIndex].item);
      } else if (!query.trim() && visibleQuickLaunchItems[selectedIndex]) {
        handleSelectResult(visibleQuickLaunchItems[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setIsMobileModalOpen(false);
      inputRef.current?.blur();
    }
  };

  // Helper to highlight matching text in title
  const highlightMatch = (text: string, q: string) => {
    if (!q.trim()) return text;
    const regex = new RegExp(`(${q.trim().replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, i) =>
      regex.test(part) ? (
        <mark key={i} className="bg-indigo-100 text-indigo-900 font-bold rounded-xs px-0.5">
          {part}
        </mark>
      ) : (
        <span key={i}>{part}</span>
      )
    );
  };

  // Badge style per item type
  const getTypeBadge = (type: NavSearchItem['itemType']) => {
    switch (type) {
      case 'MENU':
        return (
          <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 shrink-0">
            Module
          </span>
        );
      case 'SUBMENU':
        return (
          <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 shrink-0">
            Submenu
          </span>
        );
      case 'PAGE':
      default:
        return (
          <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
            Page
          </span>
        );
    }
  };

  return (
    <div className={`relative ${className}`}>
      {/* ============================================================ */}
      {/* DESKTOP SEARCH BAR */}
      {/* ============================================================ */}
      <div className="hidden md:flex items-center relative w-full">
        <div className="relative w-full">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4 text-slate-400" />
          </div>

          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!isOpen) setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder="Search HRMS (e.g. Designations, Shift, Salary, Loans)..."
            className="w-full pl-9 pr-20 py-1.5 text-xs bg-slate-50 hover:bg-slate-100/80 focus:bg-white text-slate-900 placeholder:text-slate-400 rounded-lg border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-hidden transition-all shadow-2xs"
            aria-label="Global HRMS Menu & Page Search"
          />

          <div className="absolute inset-y-0 right-0 pr-2 flex items-center gap-1">
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md transition-colors"
                title="Clear query"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <kbd className="hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono text-slate-500 bg-white border border-slate-200 rounded shadow-2xs select-none pointer-events-none">
              Ctrl K
            </kbd>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* MOBILE TRIGGER BUTTON (Displays on smaller screens) */}
      {/* ============================================================ */}
      <div className="md:hidden">
        <button
          type="button"
          onClick={() => {
            setIsMobileModalOpen(true);
            setTimeout(() => mobileInputRef.current?.focus(), 50);
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 transition-colors"
          title="Search HRMS Pages"
          aria-label="Open HRMS Search"
        >
          <Search className="w-3.5 h-3.5 text-slate-500" />
          <span className="text-[11px] font-medium text-slate-500">Search HRMS...</span>
        </button>
      </div>

      {/* ============================================================ */}
      {/* DESKTOP FLOATING DROPDOWN PALETTE */}
      {/* ============================================================ */}
      {isOpen && (
        <div
          ref={dropdownRef}
          className="hidden md:block absolute left-0 right-0 top-full mt-1.5 w-full min-w-[480px] max-w-[620px] bg-white rounded-xl shadow-2xl border border-slate-200/90 overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-100"
          style={{ maxHeight: '520px' }}
        >
          {/* Header indicator */}
          <div className="px-3.5 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-medium">
            <span className="flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-indigo-600" />
              {query.trim() ? (
                <span>
                  Found <strong className="text-slate-800">{searchResults.length}</strong> matching navigation results
                </span>
              ) : (
                <span>Quick Navigation & Frequently Used Masters</span>
              )}
            </span>
            <span className="text-[10px] text-slate-400">Press ↵ to open</span>
          </div>

          {/* Results List */}
          <div
            ref={listRef}
            className="overflow-y-auto max-h-[380px] p-1.5 space-y-0.5 custom-scrollbar"
          >
            {query.trim() ? (
              searchResults.length > 0 ? (
                searchResults.map((result, index) => {
                  const item = result.item;
                  const Icon = item.icon;
                  const isSelected = index === selectedIndex;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectResult(item)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={`w-full flex items-center justify-between p-2.5 rounded-lg text-left transition-colors cursor-pointer group ${
                        isSelected
                          ? 'bg-indigo-50/90 text-indigo-950 border border-indigo-200/60 shadow-xs'
                          : 'hover:bg-slate-50 text-slate-800 border border-transparent'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`p-2 rounded-lg shrink-0 mt-0.5 transition-colors ${
                            isSelected
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'bg-slate-100 text-slate-600 group-hover:bg-indigo-100 group-hover:text-indigo-600'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold leading-tight">
                              {highlightMatch(item.label, query)}
                            </span>
                            {getTypeBadge(item.itemType)}
                            {result.matchedSnippet && result.matchedField === 'alias' && (
                              <span className="text-[10px] text-indigo-700 bg-indigo-50/80 px-1.5 py-0.2 rounded font-medium border border-indigo-100">
                                Match: "{result.matchedSnippet}"
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 truncate">
                            <span className="text-slate-400 font-medium">{item.path}</span>
                          </div>
                          {item.description && (
                            <p className="text-[10px] text-slate-400 truncate mt-0.5">
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 pl-2">
                        {isSelected && (
                          <div className="flex items-center gap-1 text-[11px] font-semibold text-indigo-600 bg-indigo-100/60 px-1.5 py-0.5 rounded">
                            <span>Open</span>
                            <CornerDownLeft className="w-3 h-3" />
                          </div>
                        )}
                        <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 transition-colors" />
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="py-8 text-center px-4">
                  <div className="w-10 h-10 mx-auto mb-2 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                    <Search className="w-5 h-5" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-800">
                    No matching pages found for "{query}"
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-1 max-w-sm mx-auto">
                    Try searching by common terms such as <code className="text-indigo-600 bg-indigo-50 px-1 py-0.5 rounded">Designation</code>, <code className="text-indigo-600 bg-indigo-50 px-1 py-0.5 rounded">Shift</code>, <code className="text-indigo-600 bg-indigo-50 px-1 py-0.5 rounded">Salary</code>, <code className="text-indigo-600 bg-indigo-50 px-1 py-0.5 rounded">EOBI</code>, or <code className="text-indigo-600 bg-indigo-50 px-1 py-0.5 rounded">Loan</code>.
                  </p>
                </div>
              )
            ) : (
              // Empty query state: Quick Launch items & Recent searches
              <div className="space-y-3 p-1">
                {visibleRecentViews.length > 0 && (
                  <div>
                    <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider px-2 mb-1 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>Recently Visited Pages</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                      {visibleRecentViews.map((rec) => (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() => {
                            setIsOpen(false);
                            onNavigate?.(rec.view);
                          }}
                          className="flex items-center justify-between p-2 rounded-lg text-left hover:bg-slate-100 text-slate-700 text-xs transition-colors cursor-pointer group"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="font-semibold block truncate group-hover:text-indigo-600">
                              {rec.label}
                            </span>
                            <span className="text-[10px] text-slate-400 truncate block">
                              {rec.path}
                            </span>
                          </div>
                          <ArrowRight className="w-3 h-3 text-slate-400 group-hover:text-indigo-600 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider px-2 mb-1 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-indigo-500" />
                    <span>Popular & Core Masters</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {visibleQuickLaunchItems.map((item, idx) => {
                      const Icon = item.icon;
                      const isSelected = idx === selectedIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectResult(item)}
                          className={`flex items-center gap-2.5 p-2 rounded-lg text-left text-xs transition-colors cursor-pointer group ${
                            isSelected ? 'bg-indigo-50 text-indigo-950 font-bold' : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="p-1.5 rounded-md bg-slate-100 text-slate-600 group-hover:bg-indigo-100 group-hover:text-indigo-600 shrink-0">
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <span className="font-semibold block truncate group-hover:text-indigo-600">
                              {item.label}
                            </span>
                            <span className="text-[10px] text-slate-400 truncate block">
                              {item.category}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer keyboard shortcuts reminder */}
          <div className="px-3.5 py-2 bg-slate-50/90 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
            <div className="flex items-center gap-3">
              <span>
                <kbd className="px-1 py-0.5 bg-white border border-slate-200 rounded text-slate-600 font-mono">↑</kbd>{' '}
                <kbd className="px-1 py-0.5 bg-white border border-slate-200 rounded text-slate-600 font-mono">↓</kbd>{' '}
                to navigate
              </span>
              <span>
                <kbd className="px-1 py-0.5 bg-white border border-slate-200 rounded text-slate-600 font-mono">↵</kbd>{' '}
                to open
              </span>
              <span>
                <kbd className="px-1 py-0.5 bg-white border border-slate-200 rounded text-slate-600 font-mono">esc</kbd>{' '}
                to close
              </span>
            </div>
            <span className="text-[9px] uppercase tracking-wider font-semibold text-indigo-600">
              Instant HRMS Index
            </span>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MOBILE FULL-SCREEN MODAL PALETTE */}
      {/* ============================================================ */}
      {isMobileModalOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex flex-col p-3 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            {/* Modal Search Header */}
            <div className="p-3 border-b border-slate-100 flex items-center gap-2 bg-slate-50">
              <Search className="w-4 h-4 text-indigo-600 shrink-0" />
              <input
                ref={mobileInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search HRMS modules, pages, or masters..."
                className="flex-1 bg-transparent border-0 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-0"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsMobileModalOpen(false)}
                className="px-2.5 py-1 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
            </div>

            {/* Results / Suggestions list */}
            <div className="overflow-y-auto p-2 space-y-1 flex-1 custom-scrollbar">
              {query.trim() ? (
                searchResults.length > 0 ? (
                  searchResults.map((result) => {
                    const item = result.item;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectResult(item)}
                        className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-indigo-50/70 text-left transition-colors active:bg-indigo-100"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600 shrink-0 mt-0.5">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-slate-900">
                                {highlightMatch(item.label, query)}
                              </span>
                              {getTypeBadge(item.itemType)}
                            </div>
                            <span className="text-[11px] text-slate-400 block truncate mt-0.5">
                              {item.path}
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                      </button>
                    );
                  })
                ) : (
                  <div className="py-12 text-center">
                    <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-700">No pages found matching "{query}"</p>
                    <p className="text-[11px] text-slate-400 mt-1">Try Designations, Shifts, Salary, or Leaves</p>
                  </div>
                )
              ) : (
                <div className="space-y-3 p-1">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Quick Navigation
                  </div>
                  <div className="grid grid-cols-1 gap-1">
                    {visibleQuickLaunchItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectResult(item)}
                          className="flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-slate-50 transition-colors"
                        >
                          <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-semibold text-slate-800 block truncate">
                              {item.label}
                            </span>
                            <span className="text-[10px] text-slate-400 block truncate">
                              {item.path}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
