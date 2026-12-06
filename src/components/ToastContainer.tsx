import React from 'react';
import { BellRing, CheckCircle2, Clock, X } from 'lucide-react';

export interface ToastNotification {
  id: string;
  title: string;
  message: string;
  timestamp?: string;
  variant?: 'success' | 'info';
  durationMs?: number;
}

interface ToastContainerProps {
  toasts: ToastNotification[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed top-3 inset-x-3 sm:inset-x-auto sm:top-5 sm:right-5 z-[60] flex flex-col gap-2.5 sm:gap-3 sm:w-96 pointer-events-none"
    >
      {toasts.map((toast) => {
        const isInfo = toast.variant === 'info';
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto animate-qr-slide-right rounded-2xl bg-white/95 backdrop-blur-md border shadow-xl shadow-slate-900/10 p-4 flex items-start gap-3 ${
              isInfo ? 'border-blue-200' : 'border-emerald-200'
            }`}
          >
            <div
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                isInfo ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              {isInfo ? <BellRing className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-900">
                {toast.title}
              </p>
              <p className="text-xs text-slate-700 font-medium mt-0.5 break-words">
                {toast.message}
              </p>
              {toast.timestamp && (
                <p className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-mono mt-1.5">
                  <Clock className="h-3 w-3 text-slate-400" />
                  <span>{toast.timestamp}</span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
