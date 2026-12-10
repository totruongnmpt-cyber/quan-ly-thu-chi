import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { OPS, evalAmount, formatExpr, normalizeExpr } from '@/lib/calc';

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
export const isTouch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

/** Bàn phím tính tiền: số, 000, + − × ÷, xóa, =. Trên điện thoại nằm dưới đáy màn hình như bàn phím; bấm không làm mất con trỏ ở ô số tiền. */
export function CalcPad({ tone, expr, apply, onDone, docked }: { tone: string; expr: string; apply: (v: string) => void; onDone: () => void; docked: boolean }) {
  const keep = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault();
  // Bàn phím nằm đè đáy màn hình: chừa chỗ để cuộn được tới nút Lưu/Bắt đầu phía dưới
  useEffect(() => {
    if (!docked) return;
    document.body.style.paddingBottom = '300px';
    // Bỏ khoảng chừa hơi trễ để cú chạm vào nút phía dưới không bị trượt khi bàn phím đóng
    return () => {
      setTimeout(() => {
        if (!document.querySelector('[data-calcpad-docked]')) document.body.style.paddingBottom = '';
      }, 400);
    };
  }, [docked]);
  const last = expr.match(/\d+$/)?.[0] ?? '';
  const press = (k: string) => {
    if (/^\d$/.test(k)) {
      if (last.length >= 12) return;
      apply(last === '0' ? expr.slice(0, -1) + k : expr + k);
    } else if (k === '000') {
      if (last && last !== '0' && last.length <= 9) apply(expr + '000');
    } else if (OPS.includes(k)) {
      if (!expr) return;
      apply(OPS.includes(expr.slice(-1)) ? expr.slice(0, -1) + k : expr + k);
    } else if (k === '⌫') apply(expr.slice(0, -1));
    else if (k === 'AC') apply('');
    else if (k === '=') {
      const r = evalAmount(expr);
      if (r !== null) apply(String(r));
    }
  };
  const keys = ['AC', '÷', '×', '⌫', '7', '8', '9', '−', '4', '5', '6', '+', '1', '2', '3', 'Xong', '0', '000', '='];
  const label: Record<string, string> = { AC: 'Xóa hết', '⌫': 'Xóa lùi', '÷': 'Chia', '×': 'Nhân', '−': 'Trừ', '+': 'Cộng', '=': 'Bằng', '000': 'Thêm 000' };
  const pad = (
    <div
      className={cx('grid grid-cols-4', docked ? 'safe-bottom fixed inset-x-0 bottom-0 z-[60] gap-px border-t border-line bg-line shadow-pop' : 'mt-2 gap-1.5')}
      onPointerDown={keep}
      onMouseDown={keep}
      role="group"
      data-calcpad-docked={docked ? '' : undefined}
      aria-label="Bàn phím tính tiền"
    >
      {keys.map((k) => {
        if (k === 'Xong')
          return (
            <button key={k} type="button" onClick={onDone} className={cx('row-span-2 text-[18px] font-bold text-white transition active:opacity-80', !docked && 'rounded-xl shadow-sm')} style={{ background: `rgb(var(--c-${tone}))` }}>
              Xong
            </button>
          );
        const op = OPS.includes(k) || k === '=' || k === 'AC' || k === '⌫';
        return (
          <button
            key={k}
            type="button"
            aria-label={label[k] ?? k}
            onClick={() => press(k)}
            className={cx('num font-semibold transition active:opacity-60', docked ? 'h-[52px] text-[22px]' : 'h-11 rounded-xl text-[18px] shadow-sm', op ? 'bg-cream text-ink' : 'bg-surface text-ink')}
            style={op && k !== 'AC' && k !== '⌫' ? { color: `rgb(var(--c-${tone}))` } : undefined}
          >
            {k}
          </button>
        );
      })}
    </div>
  );
  return docked ? createPortal(pad, document.body) : pad;
}

/**
 * Ô nhập số tiền dùng chung: chạm vào là hiện bàn phím tính (+ − × ÷, 000) như màn hình Ghi chép.
 * Trên máy tính vẫn gõ được số và phép tính, Enter để chốt kết quả.
 */
/** Như evalAmount nhưng nhận cả số 0 (ngân sách 0, số dư đầu kỳ 0). */
const evalMoney = (e: string) => (/^0+$/.test(e) ? 0 : evalAmount(e));

export function MoneyInput({
  value,
  onChange,
  autoFocus,
  className,
  big,
  allowNegative,
  placeholder = '0',
  id,
  tone = 'primary',
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  autoFocus?: boolean;
  className?: string;
  big?: boolean;
  allowNegative?: boolean;
  placeholder?: string;
  id?: string;
  tone?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [neg, setNeg] = useState(value !== null && value < 0);
  const abs = value === null ? null : Math.abs(value);
  const [expr, setExpr] = useState(abs === null ? '' : String(abs));
  const [synced, setSynced] = useState(value);
  const [pad, setPad] = useState(false);
  if (value !== synced) {
    setSynced(value);
    if (evalMoney(expr) !== abs) setExpr(abs === null ? '' : String(abs));
  }
  const apply = (next: string, sign = neg) => {
    setExpr(next);
    const n = evalMoney(next);
    const v = n === null ? null : sign ? -n : n;
    setSynced(v);
    onChange(v);
  };
  const touch = isTouch();
  const hasOp = /[+−×÷]/.test(expr);
  const result = evalMoney(expr);
  const done = () => {
    if (result !== null) apply(String(result));
    ref.current?.blur();
    setPad(false);
  };
  return (
    <div className={className}>
      <div className="relative">
        {allowNegative && (
          <button
            type="button"
            aria-label={neg ? 'Số âm' : 'Số dương'}
            onClick={() => {
              setNeg(!neg);
              apply(expr, !neg);
            }}
            className="absolute left-2 top-1/2 -translate-y-1/2 rounded-md px-2 text-sm font-bold text-coffee"
          >
            {neg ? '−' : '+'}
          </button>
        )}
        <input
          ref={ref}
          id={id}
          data-money=""
          className={cx('input num pr-10', big && 'h-14 text-2xl font-semibold', allowNegative && 'pl-9')}
          inputMode={touch ? 'none' : 'numeric'}
          autoComplete="off"
          autoFocus={autoFocus && !touch}
          placeholder={placeholder}
          value={formatExpr(expr)}
          onFocus={() => setPad(true)}
          onClick={() => setPad(true)}
          onBlur={() => setTimeout(() => { if (document.activeElement !== ref.current) setPad(false); }, 250)}
          onChange={(e) => apply(normalizeExpr(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && hasOp) {
              e.preventDefault();
              if (result !== null) apply(String(result));
            }
          }}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">₫</span>
      </div>
      {hasOp && (
        <div className="num mt-1 text-sm font-semibold" style={{ color: `rgb(var(--c-${tone}))` }}>
          {result === null ? <span className="text-muted">Kết quả không hợp lệ</span> : <>= {result.toLocaleString('vi-VN')} ₫</>}
        </div>
      )}
      {pad && touch && <CalcPad docked tone={tone} expr={expr} apply={(v) => apply(v)} onDone={done} />}
    </div>
  );
}
