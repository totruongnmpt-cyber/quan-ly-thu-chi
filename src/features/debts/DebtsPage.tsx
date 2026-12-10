import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Ban, Download, HandCoins, Info, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Card, Empty, ErrorBox, Field, Loading, Modal, Money, MoneyInput, PageHeader, Progress, Segmented, useConfirm } from '@/components/ui';
import { useAccounts, useAction } from '@/hooks/data';
import { api, download } from '@/lib/api';
import { dmy, todayVN, vnd } from '@/lib/format';
import type { Debt } from '@/types';

const ST: Record<string, [string, 'primary' | 'income' | 'neutral']> = { OPEN: ['Đang mở', 'primary'], PAID: ['Đã tất toán', 'income'], CANCELLED: ['Đã hủy', 'neutral'] };

export function DebtsPage() {
  const [sp, setSp] = useSearchParams();
  const type = sp.get('type') ?? '';
  const [status, setStatus] = useState('OPEN');
  const q = useQuery({ queryKey: ['debts', type, status], queryFn: () => api.get<{ items: Debt[]; totals: { receivable: number; payable: number; overdue: number } }>(`/debts?type=${type}&status=${status === 'ALL' ? '' : status}`) });
  const newType = sp.get('new');
  const [form, setForm] = useState<{ debt?: Debt; type?: 'RECEIVABLE' | 'PAYABLE'; person?: string } | null>(newType === 'RECEIVABLE' || newType === 'PAYABLE' ? { type: newType } : null);
  const [pay, setPay] = useState<Debt | null>(null);
  const [detail, setDetail] = useState<number | null>(null);
  return (
    <div>
      <PageHeader
        title="Công nợ"
        subtitle="Theo dõi khoản cho vay và đi vay"
        actions={
          <>
            <button className="btn-outline btn-sm" onClick={() => download('/debts/export?format=xlsx')}>
              <Download size={14} /> Excel
            </button>
            <button className="btn-primary btn-sm" onClick={() => setForm({ type: 'RECEIVABLE' })}>
              <Plus size={14} /> Thêm khoản nợ
            </button>
          </>
        }
      />
      {q.data && (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <Card>
            <div className="text-xs text-coffee">Người khác nợ mình (phải thu)</div>
            <Money value={q.data.totals.receivable} type="income" className="text-xl font-semibold" />
          </Card>
          <Card>
            <div className="text-xs text-coffee">Mình nợ người khác (phải trả)</div>
            <Money value={q.data.totals.payable} type="expense" className="text-xl font-semibold" />
          </Card>
          <Card>
            <div className="text-xs text-coffee">Khoản quá hạn</div>
            <div className="text-xl font-semibold">{q.data.totals.overdue}</div>
          </Card>
        </div>
      )}
      <div className="mb-4 grid grid-cols-2 gap-2">
        <button className="btn h-12 bg-income text-[15px] font-semibold text-white shadow-sm" onClick={() => setForm({ type: 'RECEIVABLE' })}>
          <Plus size={18} /> Cho vay / Người nợ mình
        </button>
        <button className="btn h-12 bg-expense text-[15px] font-semibold text-white shadow-sm" onClick={() => setForm({ type: 'PAYABLE' })}>
          <Plus size={18} /> Đi vay / Mình nợ
        </button>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Segmented
          value={type || 'ALL'}
          onChange={(v) => setSp(v === 'ALL' ? {} : { type: v }, { replace: true })}
          options={[
            { value: 'ALL', label: 'Tất cả' },
            { value: 'RECEIVABLE', label: 'Phải thu' },
            { value: 'PAYABLE', label: 'Phải trả' },
          ]}
        />
        <Segmented
          value={status}
          onChange={setStatus}
          options={[
            { value: 'OPEN', label: 'Đang mở' },
            { value: 'PAID', label: 'Đã tất toán' },
            { value: 'ALL', label: 'Tất cả' },
          ]}
        />
      </div>
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {q.data && !q.data.items.length && (
        <Card>
          <Empty icon={<HandCoins size={36} />} title="Không có khoản công nợ" action={<button className="btn-primary" onClick={() => setForm({ type: 'RECEIVABLE' })}>Thêm khoản nợ</button>} />
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {q.data?.items.map((d) => (
          <Card key={d.id}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <button className="text-left font-semibold hover:text-primary" onClick={() => setDetail(d.id)}>
                  {d.debt_type === 'RECEIVABLE' ? `${d.person_name} nợ mình` : `Mình nợ ${d.person_name}`}
                </button>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge tone={d.debt_type === 'RECEIVABLE' ? 'income' : 'expense'}>{d.debt_type === 'RECEIVABLE' ? 'Phải thu' : 'Phải trả'}</Badge>
                  <Badge tone={ST[d.status][1]}>{ST[d.status][0]}</Badge>
                  {d.is_overdue && (
                    <Badge tone="expense">
                      <AlertCircle size={11} /> Quá hạn
                    </Badge>
                  )}
                  {d.is_demo ? <Badge tone="gold">DEMO</Badge> : null}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-muted">Còn lại</div>
                <Money value={d.remaining} className="text-lg font-semibold" />
              </div>
            </div>
            <Progress className="mt-3" value={(d.paid_amount * 100) / d.principal_amount} tone="bg-income" />
            <div className="mt-2 text-[12px] text-muted">
              Đã {d.debt_type === 'RECEIVABLE' ? 'thu' : 'trả'} {vnd(d.paid_amount)} / gốc {vnd(d.principal_amount)} · phát sinh {dmy(d.start_date)}
              {d.due_date ? ` · hạn ${dmy(d.due_date)}` : ''}
            </div>
            <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
              <button className="btn-primary h-11" disabled={d.status !== 'OPEN'} onClick={() => setPay(d)}>
                {d.debt_type === 'RECEIVABLE' ? 'Thu nợ' : 'Trả nợ'}
              </button>
              <button className="btn-outline h-11 px-3" onClick={() => setForm({ type: d.debt_type, person: d.person_name })} aria-label={d.debt_type === 'RECEIVABLE' ? 'Cho vay thêm' : 'Vay thêm'}>
                <Plus size={16} /> {d.debt_type === 'RECEIVABLE' ? 'Cho vay thêm' : 'Vay thêm'}
              </button>
              <button className="btn-outline h-11 px-3" onClick={() => setForm({ debt: d })} aria-label="Sửa">
                <Pencil size={16} /> Sửa
              </button>
            </div>
            <IncludeToggle debt={d} />
          </Card>
        ))}
      </div>
      {form && <DebtForm debt={form.debt} initialType={form.type} initialPerson={form.person} names={[...new Set((q.data?.items ?? []).map((x) => x.person_name))]} onClose={() => setForm(null)} />}
      {pay && <PaymentForm debt={pay} onClose={() => setPay(null)} />}
      {detail && <DebtDetail id={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

function DebtForm({ debt, initialType, initialPerson, names = [], onClose }: { debt?: Debt; initialType?: 'RECEIVABLE' | 'PAYABLE'; initialPerson?: string; names?: string[]; onClose: () => void }) {
  const { data: accounts = [] } = useAccounts();
  const confirm = useConfirm();
  const [type, setType] = useState<'RECEIVABLE' | 'PAYABLE'>(debt?.debt_type ?? initialType ?? 'RECEIVABLE');
  const [person, setPerson] = useState(debt?.person_name ?? initialPerson ?? '');
  const [amount, setAmount] = useState<number | null>(debt?.principal_amount ?? null);
  const [start, setStart] = useState(debt?.start_date ?? todayVN());
  const [due, setDue] = useState(debt?.due_date ?? '');
  const [note, setNote] = useState(debt?.note ?? '');
  const [record, setRecord] = useState(!!debt?.disbursement_transaction_id);
  const [account, setAccount] = useState<number | null>(debt?.disbursement_transaction_id ? debt.account_id : null);
  const save = useAction(
    () =>
      debt
        ? api.put(`/debts/${debt.id}`, { debt_type: type, person_name: person, principal_amount: amount, start_date: start, due_date: due || null, note: note || null, record_cash_flow: record, account_id: record ? account : null })
        : api.post('/debts', { debt_type: type, person_name: person, principal_amount: amount, start_date: start, due_date: due || null, note: note || null, record_cash_flow: record, account_id: record ? account : null }),
    { success: 'Đã lưu khoản công nợ', onSuccess: onClose },
  );
  const setStatus = useAction((status: string) => api.post(`/debts/${debt!.id}/status`, { status }), { success: 'Đã cập nhật trạng thái', onSuccess: onClose });
  const del = useAction(() => api.del(`/debts/${debt!.id}`), { success: 'Đã xóa khoản công nợ', onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title={debt ? 'Sửa khoản công nợ' : 'Khoản công nợ mới'}
      footer={
        <>
          {debt && (
            <div className="mr-auto flex gap-1">
              {debt.status === 'CANCELLED' ? (
                <button className="btn-outline h-11 px-3" onClick={() => setStatus.mutate('OPEN')} title="Mở lại">
                  <RotateCcw size={16} /> Mở lại
                </button>
              ) : (
                <button className="btn-outline h-11 px-3" onClick={() => setStatus.mutate('CANCELLED')} title="Hủy khoản nợ (xóa nợ)">
                  <Ban size={16} /> Hủy nợ
                </button>
              )}
              <button
                className="btn-outline h-11 px-3 text-expense"
                title="Xóa"
                onClick={async () => {
                  if (await confirm({ title: 'Xóa khoản công nợ?', message: 'Mọi lần thanh toán và giao dịch dòng tiền liên kết sẽ bị xóa, số dư tài khoản được hoàn nguyên.', danger: true, confirmText: 'Xóa' })) del.mutate();
                }}
              >
                <Trash2 size={16} /> Xóa
              </button>
            </div>
          )}
          <button className="btn-ghost" onClick={onClose}>
            Hủy
          </button>
          <button className="btn-primary" disabled={save.isPending || !person.trim() || !amount || (record && !account)} onClick={() => save.mutate()}>
            Lưu
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented
          className="w-full"
          value={type}
          onChange={setType}
          options={[
            { value: 'RECEIVABLE', label: 'Cho vay (người nợ mình)' },
            { value: 'PAYABLE', label: 'Đi vay (mình nợ)' },
          ]}
        />
        {debt && type !== debt.debt_type && (
          <p className="rounded-xl bg-gold/10 p-2.5 text-[12px]">Đổi loại khoản nợ: các giao dịch tiền đã ghi cho khoản này sẽ được đảo chiều theo, số dư tài khoản tự tính lại.</p>
        )}
        <Field label="Tên đối tượng">
          <input className="input" list="debt-names" value={person} onChange={(e) => setPerson(e.target.value)} autoFocus={!debt && !initialPerson} maxLength={100} />
          <datalist id="debt-names">
            {names.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </Field>
        <Field label={debt ? 'Số tiền gốc' : 'Số tiền'}>
          <MoneyInput value={amount} onChange={setAmount} big tone={type === 'RECEIVABLE' ? 'income' : 'expense'} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày phát sinh">
            <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Hạn thanh toán">
            <input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
        </div>
        <div className="rounded-xl border border-line p-3">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={record} onChange={(e) => setRecord(e.target.checked)} />
              <span>
                {type === 'RECEIVABLE' ? 'Ghi nhận tiền đã đưa cho vay (trừ số dư tài khoản)' : 'Ghi nhận tiền đã nhận khi vay (cộng số dư tài khoản)'}
                <span className="block text-[11px] text-muted">Bỏ chọn nếu khoản nợ phát sinh trước khi bạn bắt đầu theo dõi hoặc không qua tài khoản.</span>
              </span>
            </label>
            {record && (
              <select className="input mt-2" value={account ?? ''} onChange={(e) => setAccount(Number(e.target.value) || null)}>
                <option value="">Chọn tài khoản...</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        <Field label="Ghi chú">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
        </Field>
        <p className="flex gap-2 text-[11px] text-muted">
          <Info size={13} className="shrink-0" /> Dòng tiền công nợ làm thay đổi số dư nhưng không tính vào thu nhập hay chi tiêu, nên không bị tính trùng.
        </p>
      </div>
    </Modal>
  );
}

function PaymentForm({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const { data: accounts = [] } = useAccounts();
  const [amount, setAmount] = useState<number | null>(debt.remaining);
  const [date, setDate] = useState(todayVN());
  const [account, setAccount] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const save = useAction(() => api.post(`/debts/${debt.id}/payments`, { amount, payment_date: date, account_id: account, note: note || null }), { success: 'Đã ghi nhận thanh toán', onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title={debt.debt_type === 'RECEIVABLE' ? `Thu nợ từ ${debt.person_name}` : `Trả nợ cho ${debt.person_name}`}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Hủy
          </button>
          <button className="btn-primary" disabled={save.isPending || !amount} onClick={() => save.mutate()}>
            Xác nhận
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Số tiền" hint={`Còn lại ${vnd(debt.remaining)}. Có thể thanh toán một phần.`}>
          <MoneyInput value={amount} onChange={setAmount} autoFocus big tone={debt.debt_type === 'RECEIVABLE' ? 'income' : 'expense'} />
        </Field>
        <Field label="Ngày thanh toán">
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={debt.debt_type === 'RECEIVABLE' ? 'Nhận vào tài khoản' : 'Trả từ tài khoản'} hint="Chọn tài khoản để số dư được cập nhật. Bỏ trống nếu thanh toán không qua tài khoản đang theo dõi.">
          <select className="input" value={account ?? ''} onChange={(e) => setAccount(Number(e.target.value) || null)}>
            <option value="">Không qua tài khoản</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ghi chú">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
      </div>
    </Modal>
  );
}

function DebtDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const confirm = useConfirm();
  const q = useQuery({ queryKey: ['debt', id], queryFn: () => api.get<Debt & { payments: { id: number; amount: number; payment_date: string; account_name: string | null; note: string | null; transaction_id: number | null }[] }>(`/debts/${id}`) });
  const del = useAction((pid: number) => api.del(`/debts/${id}/payments/${pid}`), { success: 'Đã xóa lần thanh toán' });
  const d = q.data;
  return (
    <Modal open onClose={onClose} title={d ? (d.debt_type === 'RECEIVABLE' ? `${d.person_name} nợ mình` : `Mình nợ ${d.person_name}`) : 'Công nợ'}>
      {q.isLoading && <Loading />}
      {d && (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-latte/40 p-2">
              <div className="text-[11px] text-muted">Gốc</div>
              <Money value={d.principal_amount} className="text-sm font-semibold" />
            </div>
            <div className="rounded-xl bg-latte/40 p-2">
              <div className="text-[11px] text-muted">Đã thanh toán</div>
              <Money value={d.paid_amount} className="text-sm font-semibold" />
            </div>
            <div className="rounded-xl bg-latte/40 p-2">
              <div className="text-[11px] text-muted">Còn lại</div>
              <Money value={d.remaining} className="text-sm font-semibold" />
            </div>
          </div>
          {d.note && <p className="mt-3 text-sm text-muted">{d.note}</p>}
          <h4 className="section-title mb-2 mt-5 text-base">Lịch sử thanh toán</h4>
          {!d.payments.length && <p className="text-sm text-muted">Chưa có lần thanh toán nào.</p>}
          <ul className="divide-y divide-line">
            {d.payments.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5 text-sm">
                <div className="flex-1">
                  <div>{dmy(p.payment_date)}</div>
                  <div className="text-[12px] text-muted">
                    {p.account_name ?? 'Không qua tài khoản'}
                    {p.note ? ` · ${p.note}` : ''}
                  </div>
                </div>
                <Money value={p.amount} className="font-semibold" />
                <button
                  className="btn-ghost h-10 w-10 p-0 text-expense"
                  aria-label="Xóa"
                  onClick={async () => {
                    if (await confirm({ title: 'Xóa lần thanh toán?', message: 'Giao dịch dòng tiền liên kết cũng sẽ bị xóa, số dư được hoàn nguyên.', danger: true, confirmText: 'Xóa' })) del.mutate(p.id);
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}

/** Bật/tắt tính khoản nợ vào Tổng tài sản trên Tổng quan. */
function IncludeToggle({ debt }: { debt: Debt }) {
  const on = debt.include_in_total !== 0;
  const set = useAction((v: boolean) => api.post(`/debts/${debt.id}/include`, { include: v }), { success: on ? 'Đã bỏ khỏi Tổng tài sản' : 'Đã tính vào Tổng tài sản' });
  return (
    <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-latte/30 px-3 py-2 text-[13px]">
      <span>
        Tính vào Tổng tài sản
        <span className="block text-[11px] text-muted">{debt.debt_type === 'RECEIVABLE' ? 'Cộng số còn phải thu' : 'Trừ số còn phải trả'}</span>
      </span>
      <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--c-primary))]" checked={on} disabled={set.isPending} onChange={(e) => set.mutate(e.target.checked)} />
    </label>
  );
}
