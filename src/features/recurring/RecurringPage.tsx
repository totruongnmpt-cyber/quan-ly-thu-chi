import { useQuery } from '@tanstack/react-query';
import { Check, Info, Pencil, Plus, Repeat, SkipForward, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { IconBubble } from '@/components/Icon';
import { Badge, Card, Empty, ErrorBox, Field, Loading, Modal, Money, MoneyInput, PageHeader, Segmented, useConfirm } from '@/components/ui';
import { useAccounts, useAction, useCategories } from '@/hooks/data';
import { api } from '@/lib/api';
import { dmy, FREQ_LABEL, todayVN } from '@/lib/format';
import type { Recurring } from '@/types';

export function RecurringPage() {
  const q = useQuery({ queryKey: ['recurring'], queryFn: () => api.get<Recurring[]>('/recurring') });
  const [form, setForm] = useState<{ item?: Recurring } | null>(null);
  const [confirmItem, setConfirmItem] = useState<Recurring | null>(null);
  const skip = useAction((id: number) => api.post<{ next_due_date: string }>(`/recurring/${id}/skip`), { success: (r) => `Đã bỏ qua kỳ này. Kỳ tiếp theo: ${dmy(r.next_due_date)}` });
  const items = q.data ?? [];
  const due = items.filter((r) => r.is_due);
  return (
    <div>
      <PageHeader
        title="Giao dịch định kỳ"
        subtitle="Lương, tiền nhà, điện nước, học phí, dịch vụ..."
        actions={
          <button className="btn-primary btn-sm" onClick={() => setForm({})}>
            <Plus size={14} /> Thêm khoản định kỳ
          </button>
        }
      />
      <p className="mb-4 flex gap-2 rounded-xl bg-latte/40 p-3 text-xs text-coffee">
        <Info size={15} className="shrink-0" />
        Ứng dụng không tự ghi thu/chi. Khi đến kỳ, khoản định kỳ hiện ở mục “Chờ xác nhận” kèm thông báo; bạn bấm Xác nhận thì giao dịch mới được ghi.
      </p>
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {due.length > 0 && (
        <Card title={`Chờ xác nhận (${due.length})`} className="mb-5 border-warning/40">
          <ul className="divide-y divide-line">
            {due.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                <IconBubble name={r.category_icon} color={r.category_color} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{r.title}</div>
                  <div className="text-xs text-muted">
                    Kỳ {dmy(r.next_due_date)} · {r.account_name}
                  </div>
                </div>
                <Money value={r.amount} type={r.transaction_type === 'INCOME' ? 'income' : 'expense'} className="font-semibold" />
                <div className="flex gap-2">
                  <button className="btn-outline btn-sm" onClick={() => skip.mutate(r.id)}>
                    <SkipForward size={14} /> Bỏ qua
                  </button>
                  <button className="btn-primary btn-sm" onClick={() => setConfirmItem(r)}>
                    <Check size={14} /> Xác nhận
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {q.data && !items.length && (
        <Card>
          <Empty icon={<Repeat size={36} />} title="Chưa có khoản định kỳ" text="Thêm lương, tiền thuê nhà hoặc các gói đăng ký để được nhắc đúng hạn." action={<button className="btn-primary" onClick={() => setForm({})}>Thêm khoản định kỳ</button>} />
        </Card>
      )}
      {items.length > 0 && (
        <Card title="Tất cả khoản định kỳ" pad={false} className="pb-2">
          <ul className="divide-y divide-line">
            {items.map((r) => (
              <li key={r.id} className={`flex items-center gap-3 px-4 py-3 md:px-5 ${r.is_active ? '' : 'opacity-60'}`}>
                <IconBubble name={r.category_icon} color={r.category_color} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-medium">
                    {r.title}
                    <Badge>{FREQ_LABEL[r.frequency]}</Badge>
                    {!r.is_active && <Badge>Tạm dừng</Badge>}
                  </div>
                  <div className="text-xs text-muted">
                    {r.category_name} · {r.account_name} · kỳ tới {dmy(r.next_due_date)}
                    {r.end_date ? ` · đến ${dmy(r.end_date)}` : ''}
                  </div>
                </div>
                <Money value={r.amount} type={r.transaction_type === 'INCOME' ? 'income' : 'expense'} className="font-semibold" />
                <button className="btn-ghost h-8 w-8 p-0" onClick={() => setForm({ item: r })} aria-label="Sửa">
                  <Pencil size={15} />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {form && <RecurringForm item={form.item} onClose={() => setForm(null)} />}
      {confirmItem && <ConfirmDue item={confirmItem} onClose={() => setConfirmItem(null)} />}
    </div>
  );
}

function ConfirmDue({ item, onClose }: { item: Recurring; onClose: () => void }) {
  const { data: accounts = [] } = useAccounts();
  const [amount, setAmount] = useState<number | null>(item.amount);
  const [date, setDate] = useState(item.next_due_date);
  const [account, setAccount] = useState(item.account_id);
  const save = useAction(() => api.post(`/recurring/${item.id}/confirm`, { amount, transaction_date: date, account_id: account }), { success: 'Đã ghi giao dịch', onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title={`Xác nhận: ${item.title}`}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Hủy
          </button>
          <button className="btn-primary" disabled={!amount || save.isPending} onClick={() => save.mutate()}>
            Ghi giao dịch
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Số tiền thực tế" hint="Điều chỉnh nếu kỳ này khác thường lệ (ví dụ tiền điện).">
          <MoneyInput value={amount} onChange={setAmount} autoFocus big />
        </Field>
        <Field label="Ngày giao dịch">
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Tài khoản">
          <select className="input" value={account} onChange={(e) => setAccount(Number(e.target.value))}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </Modal>
  );
}

function RecurringForm({ item, onClose }: { item?: Recurring; onClose: () => void }) {
  const { data: accounts = [] } = useAccounts();
  const { data: cats = [] } = useCategories();
  const confirm = useConfirm();
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>(item?.transaction_type ?? 'EXPENSE');
  const [title, setTitle] = useState(item?.title ?? '');
  const [amount, setAmount] = useState<number | null>(item?.amount ?? null);
  const [cat, setCat] = useState<number | null>(item?.category_id ?? null);
  const [account, setAccount] = useState<number | null>(item?.account_id ?? null);
  const [freq, setFreq] = useState<Recurring['frequency']>(item?.frequency ?? 'MONTHLY');
  const [next, setNext] = useState(item?.next_due_date ?? todayVN());
  const [end, setEnd] = useState(item?.end_date ?? '');
  const [active, setActive] = useState(item ? !!item.is_active : true);
  const [note, setNote] = useState(item?.note ?? '');
  const body = { title, transaction_type: type, amount, category_id: cat, account_id: account ?? accounts[0]?.id, frequency: freq, next_due_date: next, end_date: end || null, is_active: active, note: note || null };
  const save = useAction(() => (item ? api.put(`/recurring/${item.id}`, body) : api.post('/recurring', body)), { success: 'Đã lưu khoản định kỳ', onSuccess: onClose });
  const del = useAction(() => api.del(`/recurring/${item!.id}`), { success: 'Đã xóa khoản định kỳ', onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title={item ? 'Sửa khoản định kỳ' : 'Khoản định kỳ mới'}
      footer={
        <>
          {item && (
            <button
              className="btn-ghost btn-sm mr-auto text-expense"
              onClick={async () => {
                if (await confirm({ title: 'Xóa khoản định kỳ?', message: 'Các giao dịch đã ghi trước đây vẫn được giữ nguyên.', danger: true, confirmText: 'Xóa' })) del.mutate();
              }}
            >
              <Trash2 size={14} /> Xóa
            </button>
          )}
          <button className="btn-ghost" onClick={onClose}>
            Hủy
          </button>
          <button className="btn-primary" disabled={save.isPending || !title.trim() || !amount || !cat} onClick={() => save.mutate()}>
            Lưu
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented
          className="w-full"
          value={type}
          onChange={(v) => {
            setType(v);
            setCat(null);
          }}
          options={[
            { value: 'EXPENSE', label: 'Khoản chi', tone: 'text-expense' },
            { value: 'INCOME', label: 'Khoản thu', tone: 'text-income' },
          ]}
        />
        <Field label="Tên khoản">
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="Ví dụ: Tiền thuê nhà" maxLength={120} />
        </Field>
        <Field label="Số tiền mỗi kỳ">
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Danh mục">
            <select className="input" value={cat ?? ''} onChange={(e) => setCat(Number(e.target.value) || null)}>
              <option value="">Chọn...</option>
              {cats
                .filter((c) => c.type === type)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Tài khoản">
            <select className="input" value={account ?? accounts[0]?.id ?? ''} onChange={(e) => setAccount(Number(e.target.value))}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Tần suất">
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(FREQ_LABEL).map(([k, v]) => (
              <button key={k} type="button" className={`chip ${freq === k ? 'chip-active' : ''}`} onClick={() => setFreq(k as Recurring['frequency'])}>
                {v}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kỳ tiếp theo">
            <input type="date" className="input" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Field label="Ngày kết thúc (tùy chọn)">
            <input type="date" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <Field label="Ghi chú">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
        {item && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Đang hoạt động
          </label>
        )}
      </div>
    </Modal>
  );
}
