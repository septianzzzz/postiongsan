import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AlertTriangle, Info, Trash2, X } from 'lucide-react';

export type DialogTone = 'danger' | 'warning' | 'primary';

export interface ConfirmOptions {
  title: string;
  message: string;
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
}

export interface AlertOptions {
  title: string;
  message: string;
  detail?: string;
  confirmLabel?: string;
  tone?: DialogTone;
}

type PendingDialog =
  | {
      id: number;
      kind: 'confirm';
      options: ConfirmOptions;
      resolve: (value: boolean) => void;
    }
  | {
      id: number;
      kind: 'alert';
      options: AlertOptions;
      resolve: () => void;
    };

interface DialogContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  alert: (options: AlertOptions) => Promise<void>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog harus digunakan di dalam DialogProvider.');
  }
  return ctx;
}

const TONE_ICON_STYLES: Record<DialogTone, string> = {
  danger: 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]',
  warning: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
  primary: 'bg-[#EBF3EE] text-[#0F5132] border-[#BBF7D0]',
};

const TONE_BUTTON_STYLES: Record<DialogTone, string> = {
  danger: 'bg-[#BE123C] hover:bg-[#9F1239] text-white',
  warning: 'bg-[#B45309] hover:bg-[#92400E] text-white',
  primary: 'bg-[#0F5132] hover:bg-[#0B3E26] text-white',
};

export function DialogProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<PendingDialog[]>([]);
  const current = queue[0] ?? null;

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setQueue((prev) => [
        ...prev,
        { id: Date.now() + Math.random(), kind: 'confirm', options, resolve },
      ]);
    });
  }, []);

  const alert = useCallback((options: AlertOptions) => {
    return new Promise<void>((resolve) => {
      setQueue((prev) => [
        ...prev,
        { id: Date.now() + Math.random(), kind: 'alert', options, resolve },
      ]);
    });
  }, []);

  const closeCurrent = useCallback((accepted: boolean) => {
    setQueue((prev) => {
      const [head, ...rest] = prev;
      if (head) {
        if (head.kind === 'confirm') {
          head.resolve(accepted);
        } else {
          head.resolve();
        }
      }
      return rest;
    });
  }, []);

  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeCurrent(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, closeCurrent]);

  const value = useMemo(() => ({ confirm, alert }), [confirm, alert]);

  const tone: DialogTone = current?.options.tone ?? 'primary';

  return (
    <DialogContext.Provider value={value}>
      {children}

      {current && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#111827]/45"
          role="dialog"
          aria-modal="true"
          aria-labelledby="website-dialog-title"
          onClick={() => closeCurrent(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-xl shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E7EC] flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${TONE_ICON_STYLES[tone]}`}
                >
                  {tone === 'danger' ? (
                    <Trash2 className="w-4 h-4" />
                  ) : tone === 'warning' ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <Info className="w-4 h-4" />
                  )}
                </div>
                <h3
                  id="website-dialog-title"
                  className="font-display text-[16px] font-semibold text-[#111827] leading-snug"
                >
                  {current.options.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => closeCurrent(false)}
                aria-label="Tutup dialog"
                className="p-1 rounded-md text-[#6B7280] hover:bg-[#F2F4F7] hover:text-[#111827] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-[13.5px] text-[#374151] leading-relaxed">
                {current.options.message}
              </p>
              {current.options.detail && (
                <div className="px-3.5 py-2.5 rounded-lg bg-[#F8F9FA] border border-[#E4E7EC] text-[13px] font-medium text-[#111827]">
                  {current.options.detail}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-[#E4E7EC] flex items-center justify-end gap-2.5">
              {current.kind === 'confirm' && (
                <button
                  type="button"
                  onClick={() => closeCurrent(false)}
                  className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white hover:bg-[#F2F4F7] text-[13px] font-medium text-[#374151] transition-colors cursor-pointer"
                >
                  {current.options.cancelLabel || 'Batal'}
                </button>
              )}
              <button
                type="button"
                autoFocus
                onClick={() => closeCurrent(true)}
                className={`px-4 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${TONE_BUTTON_STYLES[tone]}`}
              >
                {current.options.confirmLabel ||
                  (current.kind === 'confirm' ? 'Ya, Lanjutkan' : 'Mengerti')}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}
