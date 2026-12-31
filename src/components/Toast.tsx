import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const icon =
    toast.tone === 'success' ? (
      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
    ) : toast.tone === 'warning' ? (
      <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
    ) : (
      <Info className="w-4 h-4 text-[#0F5132] shrink-0" />
    );

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 max-w-sm bg-white border border-[#D0D5DD] shadow-lg rounded-lg px-4 py-3 flex items-center gap-3"
    >
      {icon}
      <p className="text-[13.5px] font-medium text-[#111827] flex-1">{toast.text}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Tutup notifikasi"
        className="text-[#6B7280] hover:text-[#111827] cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
