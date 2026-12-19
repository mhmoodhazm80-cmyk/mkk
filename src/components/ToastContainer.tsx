import { CheckCircle2, AlertTriangle, X } from 'lucide-react';
import type { ToastMessage } from '../types/elgenius';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:right-auto sm:left-5 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border shadow-xl text-sm font-medium min-w-[260px] max-w-md animate-[elgeniusFadeUp_0.25s_ease-out] ${
            t.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100'
              : 'bg-rose-950/95 border-rose-500/40 text-rose-100'
          }`}
        >
          {t.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <span className="flex-1">{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="إغلاق التنبيه"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'تأكيد',
  danger = true,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div
        className="w-full max-w-md rounded-2xl border p-6 shadow-2xl animate-[elgeniusFadeUp_0.2s_ease-out]"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <h3 className="text-lg font-bold mb-2">{title}</h3>
        <p className="text-sm leading-relaxed mb-6" style={{ color: 'var(--text-muted)' }}>
          {message}
        </p>
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm font-semibold border hover:bg-white/5 transition-colors cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-sm font-bold text-white transition-colors cursor-pointer ${
              danger
                ? 'bg-rose-600 hover:bg-rose-500'
                : 'bg-cyan-600 hover:bg-cyan-500'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface LogoModalProps {
  open: boolean;
  appName: string;
  appSubtitle: string;
  logoSrc: string;
  onClose: () => void;
}

export function LogoModal({
  open,
  appName,
  appSubtitle,
  logoSrc,
  onClose,
}: LogoModalProps) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm rounded-2xl border p-6 text-center shadow-2xl animate-[elgeniusFadeUp_0.22s_ease-out]"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 left-3 p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
          aria-label="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mx-auto w-56 h-56 relative flex items-center justify-center my-3">
          <span className="logo-ring-spinner" aria-hidden="true" />
          <img
            src={logoSrc}
            alt={appName}
            referrerPolicy="no-referrer"
            className="relative z-10 w-52 h-52 rounded-full object-cover border-2 border-cyan-400/70 shadow-[0_0_35px_rgba(6,182,212,0.45)]"
          />
        </div>

        <h3 className="brand-elgenius text-3xl font-extrabold mt-2">{appName}</h3>
        <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
          {appSubtitle}
        </p>
      </div>
    </div>
  );
}
