import { AlertTriangle, Check, Lock, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ItemArt } from './ItemArt';

export { Logo, Mark } from './Mark';

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-ink-soft">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-line-strong border-t-link" />
      {label}
    </div>
  );
}

export function Notice({ tone = 'error', children }: { tone?: 'error' | 'good' | 'info'; children: ReactNode }) {
  const look = { error: 'border-red-200 bg-red-50 text-red-800', good: 'border-emerald-200 bg-emerald-50 text-emerald-900', info: 'border-link-line bg-link-wash text-link' }[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm', look)}>
      {tone === 'error' && <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
      {tone === 'good' && <Check className="mt-0.5 h-4 w-4 shrink-0" />}
      <div>{children}</div>
    </div>
  );
}

export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="panel flex flex-col items-center gap-3 px-6 py-12 text-center">
      <p className="text-ink-soft">{message}</p>
      <button className="btn-quiet" onClick={retry}>Try again</button>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <div className="mt-1 max-w-sm text-ink-soft">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      {children(id)}
      {(error || hint) && <p className={cx('mt-1.5 text-sm', error ? 'text-red-700' : 'text-ink-soft')}>{error || hint}</p>}
    </div>
  );
}

const CHIP = {
  blue: 'bg-link-line/50 text-link', gold: 'bg-accent-tint text-ink', green: 'bg-emerald-50 text-emerald-800',
  red: 'bg-red-50 text-red-800', plain: 'bg-shelf text-ink-soft',
};
export function Chip({ tone = 'plain', children }: { tone?: keyof typeof CHIP; children: ReactNode }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[13px] font-semibold', CHIP[tone])}>{children}</span>;
}

/** Native dialog: focus stays inside, Escape closes it, and focus returns afterwards. */
export function Dialog({ title, onClose, children, side }: { title: string; onClose: () => void; children: ReactNode; side?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    // The page behind stays where it is, also when the wheel turns over the dimmed part.
    const hold = (e: Event) => {
      const target = e.target as Element;
      const over = target.closest('dialog');
      if (!over || over === target || (over.scrollHeight <= over.clientHeight && !target.closest('textarea'))) e.preventDefault();
    };
    document.addEventListener('wheel', hold, { passive: false });
    document.addEventListener('touchmove', hold, { passive: false });
    return () => {
      document.removeEventListener('wheel', hold);
      document.removeEventListener('touchmove', hold);
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      className={cx(
        'm-0 max-h-none max-w-none bg-card p-0 text-ink shadow-lift backdrop:bg-black/50',
        side
          ? 'ml-auto h-dvh w-full animate-slide sm:w-[460px]'
          : 'mt-auto max-h-[92dvh] w-full animate-rise rounded-t-2xl sm:m-auto sm:w-[460px] sm:rounded-2xl',
      )}
    >
      <div className="flex max-h-[inherit] min-h-full flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-line bg-card py-2 pl-5 pr-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-lg text-ink-soft hover:bg-shelf"><X className="h-5 w-5" /></button>
        </header>
        <div className="flex-1 p-5">{children}</div>
      </div>
    </dialog>
  );
}

/** Asks before something that cannot be undone. */
export function Confirm({ title, children, action, busy, error, onConfirm, onClose }: {
  title: string; children: ReactNode; action: string; busy: boolean; error?: string; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="text-ink-soft">{children}</p>
      {error && <div className="mt-4"><Notice>{error}</Notice></div>}
      <div className="mt-6 flex justify-end gap-2">
        <button className="btn-quiet" onClick={onClose}>Cancel</button>
        <button className="btn-danger" disabled={busy} onClick={onConfirm}>{action}</button>
      </div>
    </Dialog>
  );
}

interface Pictured { photo_url: string | null; description: string; category: string; sensitive: boolean; photo_hidden?: boolean }
export function ItemPicture({ item, className }: { item: Pictured; className?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={cx('relative overflow-hidden bg-shelf', className)}>
      {item.photo_url && !item.sensitive && !broken
        ? <img src={item.photo_url} alt={item.description} loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover" />
        : <ItemArt description={item.description} category={item.category} />}
      {(item.sensitive || item.photo_hidden) && (
        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-deep px-2 py-1 text-xs font-semibold text-on-deep">
          <Lock className="h-3 w-3" /> {item.sensitive ? 'No photo' : 'Photo hidden'}
        </span>
      )}
    </div>
  );
}

export function Segmented<Value extends string>({ label, value, options, onChange }: {
  label: string; value: Value; options: { value: Value; label: string; count?: number }[]; onChange: (value: Value) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 overflow-x-auto rounded-lg bg-line/60 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx('min-h-[38px] flex-1 whitespace-nowrap rounded-md px-3 text-sm font-semibold transition-colors',
            o.value === value ? 'bg-card text-ink shadow-sm' : 'text-ink-soft hover:text-ink')}
        >
          {o.label}{!!o.count && <span className="ml-1.5 rounded bg-accent px-1.5 py-0.5 text-xs tabular-nums text-on-accent">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ── Short confirmations at the bottom of the screen ─────────────────────────

interface Toast { text: string; undo?: () => void }
const ToastContext = createContext<(text: string, undo?: () => void) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const show = useCallback((text: string, undo?: () => void) => {
    clearTimeout(timer.current);
    setToast({ text, undo });
    timer.current = setTimeout(() => setToast(null), undo ? 9000 : 4500);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-16">
        {toast && (
          <div className="pointer-events-auto flex animate-rise items-center gap-4 rounded-lg bg-deep px-4 py-3 font-medium text-on-deep shadow-lift">
            {toast.text}
            {toast.undo && <button className="font-semibold text-accent-soft underline" onClick={() => { toast.undo?.(); setToast(null); }}>Undo</button>}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
