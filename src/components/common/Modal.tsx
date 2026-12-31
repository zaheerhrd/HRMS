import React, { useEffect, useState } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import {
  formatElapsedTime,
  RequestActivitySnapshot,
  subscribeRequestActivity,
} from '../../utils/uiLabels.ts';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | '6xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = '2xl',
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
    '5xl': 'max-w-5xl',
    '6xl': 'max-w-6xl',
  }[maxWidth];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="flex min-h-full items-center justify-center p-4">
        <div
          className={`relative w-full ${maxWidthClasses} bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden transform transition-all`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
              {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 max-h-[calc(85vh-120px)] overflow-y-auto">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Compact revolving dot-in-circle indicator used across backup & save controls.
 */
export const OrbitSpinner: React.FC<{ className?: string; size?: 'xs' | 'sm' | 'md' }> = ({
  className = '',
  size = 'sm',
}) => {
  const dim = size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-5 h-5' : 'w-4 h-4';
  return (
    <span
      className={`hrms-orbit-spinner hrms-no-auto-spinner ${dim} ${className}`}
      aria-hidden="true"
    />
  );
};

/**
 * Global non-blocking activity bar & floating status indicator.
 * Automatically activates whenever any mutating /api/* request is in flight.
 */
export const GlobalActivityIndicator: React.FC = () => {
  const [activity, setActivity] = useState<RequestActivitySnapshot>({
    activeCount: 0,
    activeLabel: '',
    startedAt: null,
    lastSavedAt: null,
    lastSavedLabel: null,
  });
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showSavedToast, setShowSavedToast] = useState(false);

  useEffect(() => {
    return subscribeRequestActivity(setActivity);
  }, []);

  useEffect(() => {
    if (activity.activeCount === 0 || !activity.startedAt) {
      setElapsedSec(0);
      return;
    }
    const update = () => {
      setElapsedSec(Math.floor((Date.now() - activity.startedAt!) / 1000));
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [activity.activeCount, activity.startedAt]);

  useEffect(() => {
    if (activity.activeCount === 0 && activity.lastSavedAt && Date.now() - activity.lastSavedAt < 2500) {
      setShowSavedToast(true);
      const timer = window.setTimeout(() => setShowSavedToast(false), 1800);
      return () => window.clearTimeout(timer);
    }
    if (activity.activeCount > 0) {
      setShowSavedToast(false);
    }
  }, [activity.activeCount, activity.lastSavedAt]);

  const isBusy = activity.activeCount > 0;

  if (!isBusy && !showSavedToast) return null;

  return (
    <>
      {isBusy && (
        <div
          className="fixed top-0 left-0 right-0 z-[9999] h-1 bg-indigo-100/80 overflow-hidden pointer-events-none"
          role="progressbar"
          aria-label={activity.activeLabel || 'Saving changes'}
        >
          <div className="h-full w-2/5 bg-gradient-to-r from-indigo-500 via-sky-500 to-emerald-500 rounded-full hrms-progress-indeterminate" />
        </div>
      )}

      <div className="fixed bottom-5 right-5 z-[9998] pointer-events-none">
        {isBusy ? (
          <div
            className="bg-slate-900/95 text-white border border-slate-700/80 shadow-2xl rounded-xl px-4 py-3 min-w-[240px] max-w-[320px] backdrop-blur-sm animate-in fade-in slide-in-from-bottom-2 duration-150"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-3">
              <OrbitSpinner size="md" className="text-indigo-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate">
                    {activity.activeLabel || 'Saving changes...'}
                  </span>
                  {elapsedSec >= 1 && (
                    <span className="text-[10px] font-mono text-indigo-300 shrink-0">
                      {formatElapsedTime(elapsedSec)}
                    </span>
                  )}
                </div>
                {activity.activeCount > 1 && (
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {activity.activeCount} operations in progress
                  </p>
                )}
              </div>
            </div>
            <div className="mt-2.5 h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full w-1/2 bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 rounded-full hrms-progress-indeterminate" />
            </div>
          </div>
        ) : showSavedToast && activity.lastSavedLabel ? (
          <div
            className="bg-emerald-950/95 text-emerald-100 border border-emerald-700/80 shadow-xl rounded-xl px-3.5 py-2 flex items-center gap-2 text-xs font-medium backdrop-blur-sm animate-in fade-in slide-in-from-bottom-2 duration-150"
            role="status"
            aria-live="polite"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{activity.lastSavedLabel}</span>
          </div>
        ) : null}
      </div>
    </>
  );
};
