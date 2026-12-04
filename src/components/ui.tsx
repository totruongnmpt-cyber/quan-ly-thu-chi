import { useSetPageTitle } from '@/app/pageTitle';
import clsx from 'clsx';
import { AlertTriangle, Loader2, MoreVertical, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { formatAmountInput, parseAmountInput, vnd } from '@/lib/format';

export { clsx };

// ---------- Money ----------
export function Money({ value, className, sign, colored, type }: { value: number | null | undefined; className?: string; sign?: boolean; colored?: boolean; type?: 'income' | 'expense' | 'neutral' }) {
  const tone = type ?? (colored ? ((value ?? 0) > 0 ? 'income' : (value ?? 0) < 0 ? 'expense' : 'neutral') : 'neutral');
  return (
    <span className={clsx('money num whitespace-nowrap', colored || type ? (tone === 'income' ? 'text-income' : tone === 'expense' ? 'text-expense' : '') : '', className)}>
      {vnd(value, { sign })}
    </span>
  );
}

// ---------- Card ----------
export function Card({ children, className, title, action, pad = true, onClick, band }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode; pad?: boolean; onClick?: () => void; band?: ReactNode }) {
  if (band)
    return (
      <section className={clsx('card overflow-hidden', className)} onClick={onClick}>
        <div className="relative flex items-center gap-2.5 overflow-hidden bg-gradient-to-r from-deep to-primary px-4 py-3 text-white md:px-5">
          {band}
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <svg viewBox="0 0 120 40" className="pointer-events-none absolute -right-2 top-0 h-full w-28" aria-hidden>
            <path d="M40 40 C50 14 80 4 118 6 C104 30 76 42 40 40 Z" fill="#fff" opacity=".12" />
            <path d="M40 40 C66 24 90 14 118 6" stroke="#fff" strokeOpacity=".25" strokeWidth="1.2" fill="none" />
          </svg>
          {action}
        </div>
        <div className={clsx(pad && 'p-4 md:p-5')}>{children}</div>
      </section>
    );
  return (
    <section className={clsx('card', pad && 'p-4 md:p-5', className)} onClick={onClick}>
      {(title || action) && (
        <div className={clsx('mb-3 flex items-center justify-between gap-2', !pad && 'px-4 pt-4 md:px-5')}>
          {typeof title === 'string' ? <h2 className="section-title">{title}</h2> : title}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  useSetPageTitle(title);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [sheet, setSheet] = useState(false);
  useEffect(() => setTarget(document.getElementById('appbar-actions')), []);
  return (
    <>
      <div className="mb-5 hidden flex-wrap items-end justify-between gap-3 lg:flex">
        <div>
          <h1 className="page-title">{title}</h1>
          {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {/* Điện thoại: các nút phụ gom vào menu ⋮ trên thanh tiêu đề, như ứng dụng */}
      {actions &&
        target &&
        createPortal(
          <button className="btn-ghost h-10 w-10 rounded-full p-0 lg:hidden" onClick={() => setSheet(true)} aria-label="Thêm thao tác">
            <MoreVertical size={20} />
          </button>,
          target,
        )}
      {sheet && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setSheet(false)}>
          <div className="animate-fade absolute inset-0 bg-deep/40" />
          <div className="animate-sheet safe-bottom absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface p-3 shadow-pop">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
            <div className="flex flex-col gap-1 pb-2 [&_button]:h-12 [&_button]:w-full [&_button]:justify-start [&_button]:gap-3 [&_button]:rounded-2xl [&_button]:border-0 [&_button]:bg-transparent [&_button]:px-4 [&_button]:text-[15px] [&_button]:font-medium [&_button]:text-ink [&_button]:shadow-none [&_button:active]:bg-latte/60">{actions}</div>
          </div>
        </div>
      )}
    </>
  );
}

/** Thanh tab kiểu ứng dụng: gạch chân, cuộn ngang trên điện thoại. */
export function TabBar<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="no-scrollbar no-print sticky top-14 z-10 -mx-4 mb-4 overflow-x-auto border-b border-line bg-cream/95 px-4 backdrop-blur lg:static lg:top-0 lg:mx-0 lg:rounded-xl lg:border lg:bg-surface lg:px-1">
      <div role="tablist" className="flex min-w-max gap-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={value === t.id}
            onClick={() => onChange(t.id)}
            className={clsx('relative h-11 px-3 text-sm font-medium transition-colors', value === t.id ? 'text-primary' : 'text-muted hover:text-ink')}
          >
            {t.label}
            {value === t.id && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-primary" />}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('animate-spin text-primary', className)} size={20} />;
}

export function Loading({ label = 'Đang tải...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
      <Spinner /> {label}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-expense/30 bg-expense/10 p-3 text-sm text-expense">
      <AlertTriangle size={18} className="mt-0.5 shrink-0" />
      <span>{(error as Error)?.message ?? 'Có lỗi xảy ra'}</span>
    </div>
  );
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      {icon && <div className="mb-3 text-gold">{icon}</div>}
      <p className="font-serif text-lg text-deep dark:text-ink">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'income' | 'expense' | 'warning' | 'primary' | 'gold' | 'rose'; className?: string }) {
  const tones: Record<string, string> = {
    neutral: 'bg-latte/60 text-coffee',
    income: 'bg-income/10 text-income',
    expense: 'bg-expense/10 text-expense',
    warning: 'bg-warning/15 text-warning',
    primary: 'bg-primary/10 text-primary',
    gold: 'bg-gold/20 text-coffee',
    rose: 'bg-rose/25 text-expense',
  };
  return <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', tones[tone], className)}>{children}</span>;
}

export function Progress({ value, tone, className, height = 8 }: { value: number | null; tone?: string; className?: string; height?: number }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className={clsx('w-full overflow-hidden rounded-full bg-latte/70', className)} style={{ height }}>
      <div className={clsx('h-full rounded-full transition-all', tone ?? 'bg-primary')} style={{ width: `${v}%` }} />
    </div>
  );
}

export function levelTone(level: string) {
  return level === 'OVER' ? 'bg-expense' : level === 'DANGER' ? 'bg-warning' : level === 'WARNING' ? 'bg-gold' : 'bg-income';
}

// ---------- Form controls ----------
export function Field({ label, children, hint, error, className }: { label?: string; children: ReactNode; hint?: ReactNode; error?: string | null; className?: string }) {
  return (
    <label className={clsx('block', className)}>
      {label && <span className="label">{label}</span>}
      {children}
      {hint && !error && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-[11px] text-expense">{error}</span>}
    </label>
  );
}

export function MoneyInput({
  value,
  onChange,
  autoFocus,
  className,
  big,
  allowNegative,
  placeholder = '0',
  id,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  autoFocus?: boolean;
  className?: string;
  big?: boolean;
  allowNegative?: boolean;
  placeholder?: string;
  id?: string;
}) {
  const [neg, setNeg] = useState(value !== null && value < 0);
  const text = value === null ? '' : formatAmountInput(String(Math.abs(value)));
  return (
    <div className={clsx('relative', className)}>
      {allowNegative && (
        <button type="button" onClick={() => { setNeg(!neg); if (value) onChange(-value); }} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-md px-2 text-sm font-bold text-coffee">
          {neg ? '−' : '+'}
        </button>
      )}
      <input
        id={id}
        className={clsx('input num pr-10', big && 'h-14 text-2xl font-semibold', allowNegative && 'pl-9')}
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          const n = parseAmountInput(e.target.value);
          onChange(n === null ? null : neg ? -n : n);
        }}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">₫</span>
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; tone?: string }[]; className?: string }) {
  return (
    <div className={clsx('inline-flex rounded-xl bg-latte/60 p-1', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx('flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition', value === o.value ? clsx('bg-surface shadow-sm', o.tone ?? 'text-deep dark:text-ink') : 'text-coffee hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------- Modal / Sheet ----------
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true">
      <div className="animate-fade absolute inset-0 bg-deep/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className={clsx('animate-sheet relative flex max-h-[94dvh] w-full flex-col rounded-t-3xl bg-surface shadow-pop md:rounded-3xl', wide ? 'md:max-w-3xl' : 'md:max-w-lg')}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h3 className="font-serif text-xl font-semibold text-deep dark:text-ink">{title}</h3>
          <button type="button" className="btn-ghost h-9 w-9 rounded-full p-0" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="safe-bottom flex items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- Confirm dialog ----------
interface ConfirmOpts {
  title: string;
  message: ReactNode;
  confirmText?: string;
  danger?: boolean;
  requireText?: string;
}
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [typed, setTyped] = useState('');
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => { setTyped(''); setState({ ...o, resolve }); }), []);
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        onClose={() => close(false)}
        title={state?.title ?? ''}
        footer={
          <>
            <button className="btn-ghost" onClick={() => close(false)}>
              Hủy
            </button>
            <button className={state?.danger ? 'btn-danger' : 'btn-primary'} disabled={!!state?.requireText && typed.trim() !== state.requireText} onClick={() => close(true)} autoFocus>
              {state?.confirmText ?? 'Đồng ý'}
            </button>
          </>
        }
      >
        <div className="text-sm leading-relaxed text-ink">{state?.message}</div>
        {state?.requireText && (
          <Field label={`Gõ "${state.requireText}" để xác nhận`} className="mt-4">
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
          </Field>
        )}
      </Modal>
    </ConfirmCtx.Provider>
  );
}

// ---------- Toast ----------
interface ToastItem {
  id: number;
  text: string;
  tone: 'ok' | 'error';
}
const ToastCtx = createContext<(text: string, tone?: 'ok' | 'error') => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const idRef = useRef(0);
  const push = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
    const id = ++idRef.current;
    setItems((s) => [...s, { id, text, tone }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), tone === 'error' ? 5000 : 2600);
  }, []);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ message: string; tone?: 'ok' | 'error' }>).detail;
      push(d.message, d.tone ?? 'ok');
    };
    window.addEventListener('mmc:toast', on);
    return () => window.removeEventListener('mmc:toast', on);
  }, [push]);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6">
        {items.map((t) => (
          <div key={t.id} className={clsx('animate-sheet pointer-events-auto max-w-md rounded-2xl px-4 py-3 text-sm shadow-pop', t.tone === 'error' ? 'bg-expense text-white' : 'bg-deep text-white')}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function StatCard({ label, value, icon, tone, sub, onClick }: { label: string; value: ReactNode; icon?: ReactNode; tone?: string; sub?: ReactNode; onClick?: () => void }) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp onClick={onClick} className={clsx('card flex flex-col items-start gap-1 p-4 text-left', onClick && 'transition hover:-translate-y-0.5 hover:shadow-pop')}>
      <div className="flex w-full items-center justify-between gap-2">
        <span className="text-xs font-medium text-coffee">{label}</span>
        {icon && <span className={clsx('rounded-full p-1.5', tone ?? 'bg-primary/10 text-primary')}>{icon}</span>}
      </div>
      <div className="num text-lg font-semibold md:text-xl">{value}</div>
      {sub && <div className="text-[11px] text-muted">{sub}</div>}
    </Comp>
  );
}
