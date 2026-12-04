import { ArrowRight, ChevronRight } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { IconBubble } from '@/components/Icon';
import { Field, Modal, Segmented, clsx } from '@/components/ui';
import { useAccounts, useAction, useCategories } from '@/hooks/data';
import { api } from '@/lib/api';
import { nowTimeVN, todayVN, vnd } from '@/lib/format';
import type { Account, Attachment, Category, Transaction } from '@/types';
import { AttachmentPicker } from './Attachments';
import type { TxFormOpen } from './TxFormProvider';

type FormType = 'INCOME' | 'EXPENSE' | 'TRANSFER';

/** "Mục hay dùng": nhớ danh mục vừa chọn trên máy này (chỉ là tiện ích hiển thị, không phải dữ liệu chính). */
const RECENT_KEY = 'mmc_recent_cats';
function readRecent(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'number') : [];
  } catch {
    return [];
  }
}
function pushRecent(id: number) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecent().filter((x) => x !== id)].slice(0, 12)));
  } catch {
    /* bỏ qua nếu trình duyệt chặn lưu */
  }
}

export function TransactionForm({ type: initialType, edit, copyFrom, accountId, onClose }: TxFormOpen & { onClose: () => void }) {
  const src = edit ?? copyFrom;
  const { data: accounts = [] } = useAccounts();
  const { data: categories = [] } = useCategories();
  const [type, setType] = useState<FormType>((src?.transaction_type as FormType) ?? initialType ?? 'EXPENSE');
  const [amount, setAmount] = useState<number | null>(src?.amount ?? null);
  const [account, setAccount] = useState<number | null>(src?.account_id ?? accountId ?? null);
  const [toAccount, setToAccount] = useState<number | null>(src?.transfer_to_account_id ?? null);
  const [category, setCategory] = useState<number | null>(src?.category_id ?? null);
  const [date, setDate] = useState(edit ? edit.transaction_date : todayVN());
  const [time, setTime] = useState(edit ? (edit.transaction_time ?? '') : nowTimeVN());
  const [title, setTitle] = useState(src?.title ?? '');
  const [counterparty, setCounterparty] = useState(src?.counterparty ?? '');
  const [note, setNote] = useState(src?.note ?? '');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [err, setErr] = useState<string | null>(null);

  // Tải danh sách ảnh của giao dịch đang sửa
  useEffect(() => {
    if (edit) api.get<Transaction>(`/transactions/${edit.id}`).then((t) => setFiles(t.attachments ?? []));
  }, [edit]);

  // Mặc định chọn tài khoản đầu tiên
  useEffect(() => {
    if (!account && accounts.length) setAccount(accounts[0].id);
  }, [accounts, account]);

  const cats = useMemo(() => categories.filter((c) => c.type === type), [categories, type]);
  useEffect(() => {
    if (type === 'TRANSFER') return;
    if (category && !cats.some((c) => c.id === category)) setCategory(null);
  }, [type, cats, category]);

  const save = useAction(
    (body: object) => (edit ? api.put<Transaction>(`/transactions/${edit.id}`, body) : api.post<Transaction>('/transactions', body)),
    { success: edit ? 'Đã cập nhật giao dịch' : 'Đã lưu giao dịch' },
  );

  const submit = async (e?: FormEvent, again = false) => {
    e?.preventDefault();
    setErr(null);
    if (!amount || amount <= 0) return setErr('Nhập số tiền lớn hơn 0');
    if (!account) return setErr('Chọn tài khoản');
    if (type === 'TRANSFER' && !toAccount) return setErr('Chọn tài khoản nhận');
    if (type !== 'TRANSFER' && !category) return setErr('Chọn danh mục');
    const body = {
      transaction_type: type,
      transaction_date: date,
      transaction_time: time || null,
      amount,
      account_id: account,
      category_id: type === 'TRANSFER' ? null : category,
      transfer_to_account_id: type === 'TRANSFER' ? toAccount : null,
      title: title.trim(),
      counterparty: counterparty.trim() || null,
      note: note.trim() || null,
      attachment_ids: files.map((f) => f.id),
    };
    try {
      await save.mutateAsync(body);
      if (type !== 'TRANSFER' && category) pushRecent(category);
      if (again) {
        setAmount(null);
        setTitle('');
        setNote('');
        setCounterparty('');
        setFiles([]);
        document.getElementById('tx-amount')?.focus();
      } else onClose();
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  const parents = cats.filter((c) => !c.parent_id);
  const recent = useMemo(() => readRecent().map((id) => cats.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c).slice(0, 4), [cats]);
  const childrenOf = (id: number) => cats.filter((c) => c.parent_id === id);
  const accName = (id: number | null) => accounts.find((a) => a.id === id);

  return (
    <Modal
      open
      onClose={onClose}
      title={edit ? 'Sửa giao dịch' : copyFrom ? 'Nhân bản giao dịch' : 'Ghi chép mới'}
      footer={
        <>
          {!edit && (
            <button type="button" className="btn-outline" disabled={save.isPending} onClick={() => submit(undefined, true)}>
              Lưu & thêm tiếp
            </button>
          )}
          <button type="submit" form="tx-form" className="btn-primary min-w-28" disabled={save.isPending}>
            {save.isPending ? 'Đang lưu...' : 'Lưu'}
          </button>
        </>
      }
    >
      <form
        id="tx-form"
        onSubmit={submit}
        className="space-y-4"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
        }}
      >
        <Segmented
          className="w-full"
          value={type}
          onChange={setType}
          options={[
            { value: 'EXPENSE', label: 'Khoản chi', tone: 'text-expense' },
            { value: 'INCOME', label: 'Khoản thu', tone: 'text-income' },
            { value: 'TRANSFER', label: 'Chuyển tiền', tone: 'text-primary' },
          ]}
        />
        <AmountCard
          type={type}
          amount={amount}
          setAmount={setAmount}
          accounts={accounts}
          account={account}
          setAccount={setAccount}
          showAccounts={type !== 'TRANSFER'}
        />

        {type === 'TRANSFER' ? (
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <Field label="Từ tài khoản">
              <select className="input" value={account ?? ''} onChange={(e) => setAccount(Number(e.target.value))}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <ArrowRight className="mb-3 text-muted" size={18} />
            <Field label="Đến tài khoản">
              <select className="input" value={toAccount ?? ''} onChange={(e) => setToAccount(Number(e.target.value) || null)}>
                <option value="">Chọn...</option>
                {accounts
                  .filter((a) => a.id !== account)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </Field>
            <p className="col-span-3 text-[11px] text-muted">Chuyển tiền nội bộ không tính là thu hay chi; tổng tài sản không đổi.</p>
          </div>
        ) : (
          <>
            {recent.length > 0 && (
              <div>
                <span className="label">Mục hay dùng</span>
                <div className="flex flex-wrap gap-1.5">
                  {recent.map((c) => (
                    <button key={c.id} type="button" onClick={() => setCategory(c.id)} className={clsx('chip h-9 pl-1', category === c.id && 'chip-active')}>
                      <IconBubble name={c.icon} color={c.color} size={24} />
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <span className="label">Danh mục</span>
              <CategoryGrid parents={parents} childrenOf={childrenOf} category={category} setCategory={setCategory} />
            </div>
          </>
        )}
        {type === 'TRANSFER' && account && accName(account) && <p className="-mt-2 text-[11px] text-muted">Số dư hiện tại {accName(account)!.name}: {vnd(accName(account)!.balance)}</p>}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Giờ (tùy chọn)">
            <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        <Field label="Nội dung">
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={type === 'EXPENSE' ? 'Ví dụ: Latte sáng' : type === 'INCOME' ? 'Ví dụ: Lương tháng 11' : 'Ví dụ: Nạp ví'} maxLength={200} />
        </Field>
        {type !== 'TRANSFER' && (
          <Field label={type === 'INCOME' ? 'Người/nguồn chuyển' : 'Nơi chi / người nhận'}>
            <input className="input" value={counterparty} onChange={(e) => setCounterparty(e.target.value)} placeholder="Tùy chọn" maxLength={120} />
          </Field>
        )}
        <Field label="Ghi chú">
          <textarea className="input h-20 py-2" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
        </Field>
        <AttachmentPicker value={files} onChange={setFiles} />
        {err && <p className="rounded-xl bg-expense/10 p-3 text-sm text-expense">{err}</p>}
        <p className="hidden text-[11px] text-muted md:block">Mẹo: nhấn Ctrl + Enter để lưu nhanh.</p>
      </form>
    </Modal>
  );
}

/**
 * Khối nổi bật: số tiền (chữ lớn, màu theo loại) + nguồn tiền ngay bên dưới.
 * Nút "000" thêm 3 số 0 một lần (thường chi từ vài chục nghìn); vẫn gõ số lẻ bình thường.
 */
function AmountCard({
  type,
  amount,
  setAmount,
  accounts,
  account,
  setAccount,
  showAccounts,
}: {
  type: FormType;
  amount: number | null;
  setAmount: (v: number | null) => void;
  accounts: Account[];
  account: number | null;
  setAccount: (id: number) => void;
  showAccounts: boolean;
}) {
  const tone = type === 'EXPENSE' ? 'expense' : type === 'INCOME' ? 'income' : 'primary';
  const ref = useRef<HTMLInputElement>(null);
  const [expr, setExpr] = useState(amount === null ? '' : String(amount));
  const [synced, setSynced] = useState(amount);
  const [pad, setPad] = useState(false);
  // Số tiền bị đặt lại từ bên ngoài (Lưu & thêm tiếp, sửa giao dịch...) thì cập nhật biểu thức theo.
  if (amount !== synced) {
    setSynced(amount);
    if (evalAmount(expr) !== amount) setExpr(amount === null ? '' : String(amount));
  }
  const apply = (next: string) => {
    setExpr(next);
    setAmount(evalAmount(next));
  };
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  const hasOp = /[+−×÷]/.test(expr);
  const result = evalAmount(expr);
  const acc = accounts.find((a) => a.id === account);
  const label = type === 'INCOME' ? 'Nhận vào' : 'Chi từ';
  return (
    <div
      className="-mx-1 rounded-2xl border p-3 shadow-sm"
      style={{ borderColor: `rgb(var(--c-${tone}) / 0.35)`, background: `linear-gradient(135deg, rgb(var(--c-${tone}) / 0.10), rgb(var(--c-${tone}) / 0.03))` }}
    >
      <label htmlFor="tx-amount" className="text-[12px] font-medium text-muted">
        Số tiền
      </label>
      <div className="mt-0.5 flex items-center gap-2">
        <input
          ref={ref}
          id="tx-amount"
          className={clsx('num min-w-0 flex-1 bg-transparent font-bold leading-tight outline-none placeholder:text-muted/40', hasOp ? 'text-[24px]' : 'text-[34px]')}
          style={{ color: `rgb(var(--c-${tone}))` }}
          inputMode={coarse ? 'none' : 'text'}
          autoComplete="off"
          autoFocus
          placeholder="0"
          value={formatExpr(expr)}
          onFocus={() => setPad(true)}
          onClick={() => setPad(true)}
          onBlur={() => setPad(false)}
          onChange={(e) => apply(normalizeExpr(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === '=') {
              e.preventDefault();
              if (result !== null) apply(String(result));
            }
          }}
        />
        <span className="text-xl font-semibold" style={{ color: `rgb(var(--c-${tone}))` }}>
          đ
        </span>
      </div>
      {hasOp && (
        <div className="num text-[15px] font-semibold" style={{ color: `rgb(var(--c-${tone}))` }}>
          {result === null ? <span className="text-muted">Kết quả không hợp lệ</span> : <>= {vnd(result)}</>}
        </div>
      )}
      {pad ? (
        <CalcPad docked={!!coarse} tone={tone} expr={expr} apply={apply} onDone={() => { if (result !== null) apply(String(result)); ref.current?.blur(); setPad(false); }} />
      ) : (
        <button type="button" onClick={() => ref.current?.focus()} className="mt-1 text-[11px] text-muted underline-offset-2 hover:underline">
          Chạm vào số tiền để mở bàn phím tính (+ − × ÷, 000)
        </button>
      )}

      {showAccounts && (
        <div className="mt-3 border-t pt-2.5" style={{ borderColor: `rgb(var(--c-${tone}) / 0.2)` }}>
          <div className="mb-1.5 flex items-baseline justify-between text-[12px]">
            <span className="font-medium text-muted">{label}</span>
            {acc && <span className="text-muted">Số dư: <b className="num text-ink">{vnd(acc.balance)}</b></span>}
          </div>
          <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-0.5">
            {accounts.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAccount(a.id)}
                className={clsx('flex shrink-0 items-center gap-1.5 rounded-xl border-2 px-2.5 py-1.5 text-[13px] font-medium transition', account === a.id ? 'bg-surface shadow-sm' : 'border-transparent bg-surface/60 text-muted')}
                style={account === a.id ? { borderColor: a.color } : undefined}
              >
                <IconBubble name={a.icon} color={a.color} size={22} />
                {a.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const OPS = '+−×÷';
const MAX_AMOUNT = 999_999_999_999;

/** Chuẩn hóa chuỗi gõ tay: bỏ dấu chấm/khoảng trắng, đổi * x / - thành × ÷ −, bỏ phép tính thừa. */
function normalizeExpr(raw: string): string {
  const s = raw
    .replace(/[.\s,]/g, '')
    .replace(/[*xX]/g, '×')
    .replace(/[/:]/g, '÷')
    .replace(/-/g, '−')
    .replace(/[^\d+−×÷]/g, '')
    .replace(/[+−×÷]+(?=[+−×÷])/g, '')
    .replace(/^[+−×÷]+/, '');
  return s.replace(/\d+/g, (d) => d.replace(/^0+(?=\d)/, '').slice(0, 12));
}

/** "50000+20000" -> "50.000 + 20.000" */
function formatExpr(expr: string): string {
  return expr.replace(/\d+/g, (d) => d.replace(/\B(?=(\d{3})+(?!\d))/g, '.')).replace(/([+−×÷])/g, ' $1 ').trimEnd();
}

/** Tính biểu thức (nhân chia trước, cộng trừ sau), làm tròn đến đồng. Không hợp lệ hoặc ≤ 0 thì trả null. */
export function evalAmount(expr: string): number | null {
  const tokens = expr.match(/\d+|[+−×÷]/g);
  if (!tokens) return null;
  if (OPS.includes(tokens[tokens.length - 1])) tokens.pop();
  if (!tokens.length) return null;
  const terms: number[] = [Number(tokens[0])];
  const signs: string[] = [];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const n = Number(tokens[i + 1]);
    if (op === '×') terms[terms.length - 1] *= n;
    else if (op === '÷') {
      if (n === 0) return null;
      terms[terms.length - 1] /= n;
    } else {
      signs.push(op);
      terms.push(n);
    }
  }
  let total = terms[0];
  signs.forEach((op, i) => (total = op === '+' ? total + terms[i + 1] : total - terms[i + 1]));
  const r = Math.round(total);
  return Number.isFinite(r) && r > 0 && r <= MAX_AMOUNT ? r : null;
}

/** Bàn phím tính tiền: số, 000, + − × ÷, xóa, =. Trên điện thoại nằm dưới đáy màn hình như bàn phím; bấm không làm mất con trỏ ở ô số tiền. */
function CalcPad({ tone, expr, apply, onDone, docked }: { tone: string; expr: string; apply: (v: string) => void; onDone: () => void; docked: boolean }) {
  const keep = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault();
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
      className={clsx('grid grid-cols-4', docked ? 'safe-bottom fixed inset-x-0 bottom-0 z-[60] gap-px border-t border-line bg-line shadow-pop' : 'mt-2 gap-1.5')}
      onPointerDown={keep}
      onMouseDown={keep}
      role="group"
      aria-label="Bàn phím tính tiền"
    >
      {keys.map((k) => {
        if (k === 'Xong')
          return (
            <button key={k} type="button" onClick={onDone} className={clsx('row-span-2 text-[18px] font-bold text-white transition active:opacity-80', !docked && 'rounded-xl shadow-sm')} style={{ background: `rgb(var(--c-${tone}))` }}>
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
            className={clsx('num font-semibold transition active:opacity-60', docked ? 'h-[52px] text-[22px]' : 'h-11 rounded-xl text-[18px] shadow-sm', op ? 'bg-cream text-ink' : 'bg-surface text-ink')}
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

/** Lưới danh mục 4 cột; chọn danh mục có mục con thì bảng mục con hiện ngay dưới hàng đó để chọn tiếp. */
function CategoryGrid({
  parents,
  childrenOf,
  category,
  setCategory,
}: {
  parents: Category[];
  childrenOf: (id: number) => Category[];
  category: number | null;
  setCategory: (id: number) => void;
}) {
  const COLS = 4;
  const panelRef = useRef<HTMLDivElement>(null);
  const openParent = parents.find((p) => p.id === category || childrenOf(p.id).some((c) => c.id === category));
  const kids = openParent ? childrenOf(openParent.id) : [];
  const idx = openParent ? parents.indexOf(openParent) : -1;
  const rowEnd = idx < 0 ? -1 : Math.min(parents.length - 1, Math.floor(idx / COLS) * COLS + COLS - 1);
  useEffect(() => {
    if (kids.length) panelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [openParent?.id, kids.length]);
  return (
    <div className="grid grid-cols-4 gap-1">
      {parents.map((c, i) => (
        <Fragment key={c.id}>
          <button
            type="button"
            onClick={() => setCategory(c.id)}
            className={clsx('flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center text-[10.5px] leading-tight transition', openParent?.id === c.id ? 'border-primary bg-primary/10' : 'border-transparent hover:bg-latte/50')}
          >
            <IconBubble name={c.icon} color={c.color} size={40} />
            <span className="line-clamp-2">{c.name}</span>
          </button>
          {i === rowEnd && kids.length > 0 && openParent && (
            <div ref={panelRef} className="col-span-4 my-1 rounded-2xl border p-2.5" style={{ borderColor: openParent.color + '66', background: openParent.color + '14' }}>
              <p className="mb-1.5 flex items-center gap-1 text-[12px] font-medium" style={{ color: openParent.color }}>
                {openParent.name} <ChevronRight size={13} /> chọn chi tiết
              </p>
              <div className="flex flex-wrap gap-1.5">
                {kids.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setCategory(k.id)}
                    className={clsx('flex items-center gap-1.5 rounded-full border bg-surface py-1 pl-1 pr-3 text-[13px] transition', category === k.id ? 'font-semibold shadow-sm' : 'border-transparent')}
                    style={category === k.id ? { borderColor: openParent.color } : undefined}
                  >
                    <IconBubble name={k.icon} color={k.color || openParent.color} size={24} />
                    {k.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Fragment>
      ))}
    </div>
  );
}
