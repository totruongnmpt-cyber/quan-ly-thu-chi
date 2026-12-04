import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { IconBubble } from '@/components/Icon';
import { Field, Modal, MoneyInput, Segmented, clsx } from '@/components/ui';
import { useAccounts, useAction, useCategories } from '@/hooks/data';
import { api } from '@/lib/api';
import { nowTimeVN, todayVN, vnd } from '@/lib/format';
import type { Attachment, Transaction } from '@/types';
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
        <Field label="Số tiền">
          <MoneyInput id="tx-amount" value={amount} onChange={setAmount} autoFocus big />
        </Field>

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
              <div className="grid grid-cols-4 gap-1 sm:grid-cols-5">
                {parents.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={clsx('flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center text-[10.5px] leading-tight transition', category === c.id ? 'border-primary bg-primary/10' : 'border-transparent hover:bg-latte/50')}
                  >
                    <IconBubble name={c.icon} color={c.color} size={40} />
                    <span className="line-clamp-2">{c.name}</span>
                  </button>
                ))}
              </div>
              {parents
                .filter((p) => childrenOf(p.id).length && (category === p.id || childrenOf(p.id).some((c) => c.id === category)))
                .map((p) => (
                  <div key={p.id} className="mt-2 flex flex-wrap gap-1.5">
                    {childrenOf(p.id).map((c) => (
                      <button key={c.id} type="button" onClick={() => setCategory(c.id)} className={clsx('chip', category === c.id && 'chip-active')}>
                        {c.name}
                      </button>
                    ))}
                  </div>
                ))}
            </div>
            <Field label={type === 'INCOME' ? 'Nhận vào tài khoản' : 'Chi từ tài khoản'}>
              <div className="flex flex-wrap gap-1.5">
                {accounts.map((a) => (
                  <button key={a.id} type="button" onClick={() => setAccount(a.id)} className={clsx('chip', account === a.id && 'chip-active')}>
                    <span className="h-2 w-2 rounded-full" style={{ background: a.color }} />
                    {a.name}
                  </button>
                ))}
              </div>
            </Field>
          </>
        )}
        {account && accName(account) && <p className="-mt-2 text-[11px] text-muted">Số dư hiện tại {accName(account)!.name}: {vnd(accName(account)!.balance)}</p>}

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
