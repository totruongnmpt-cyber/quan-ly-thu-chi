import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Info, Minus, Pause, Pencil, PiggyBank, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { IconBubble } from '@/components/Icon';
import { ColorPicker, IconPicker } from '@/components/Pickers';
import { Badge, Card, Empty, ErrorBox, Field, Loading, Modal, Money, MoneyInput, PageHeader, Progress, Segmented, useConfirm } from '@/components/ui';
import { useAccounts, useAction } from '@/hooks/data';
import { api } from '@/lib/api';
import { dmy, pct, todayVN, vnd } from '@/lib/format';
import type { Goal } from '@/types';

const STATUS: Record<string, [string, 'income' | 'gold' | 'primary']> = {
  ACTIVE: ['Đang thực hiện', 'primary'],
  PAUSED: ['Tạm dừng', 'gold'],
  COMPLETED: ['Hoàn thành', 'income'],
};

export function SavingsPage() {
  const q = useQuery({ queryKey: ['savings'], queryFn: () => api.get<Goal[]>('/savings') });
  const [form, setForm] = useState<{ goal?: Goal } | null>(null);
  const [contrib, setContrib] = useState<{ goal: Goal; kind: 'DEPOSIT' | 'WITHDRAW' } | null>(null);
  const [detail, setDetail] = useState<Goal | null>(null);
  const goals = q.data ?? [];
  const totalSaved = goals.reduce((s, g) => s + g.current_amount, 0);
  const totalTarget = goals.filter((g) => g.status !== 'COMPLETED').reduce((s, g) => s + g.target_amount, 0);
  return (
    <div>
      <PageHeader
        title="Mục tiêu tiết kiệm"
        subtitle="Từng khoản nhỏ cũng tạo nên mục tiêu lớn"
        actions={
          <button className="btn-primary btn-sm" onClick={() => setForm({})}>
            <Plus size={14} /> Tạo mục tiêu
          </button>
        }
      />
      <Card className="mb-5 flex flex-wrap items-center justify-between gap-4 bg-latte/40">
        <div>
          <div className="text-xs text-coffee">Đã tích lũy cho các mục tiêu</div>
          <Money value={totalSaved} className="text-2xl font-semibold" />
          {totalTarget > 0 && <div className="text-xs text-muted">Mục tiêu đang theo đuổi: {vnd(totalTarget)}</div>}
        </div>
        <p className="flex max-w-lg gap-2 text-[11px] text-muted">
          <Info size={14} className="shrink-0" />
          Góp vào mục tiêu là phân bổ nội bộ, không phải khoản chi, không làm giảm tổng tài sản. Nếu mục tiêu gắn với một tài khoản tiết kiệm và bạn chọn tài khoản nguồn khác, hệ thống tạo một giao dịch chuyển tiền giữa hai tài khoản.
        </p>
      </Card>
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {q.data && !goals.length && (
        <Card>
          <Empty icon={<PiggyBank size={40} />} title="Chưa có mục tiêu nào" text="Một chuyến du lịch, quỹ dự phòng hay món quà cho bản thân?" action={<button className="btn-primary" onClick={() => setForm({})}>Tạo mục tiêu đầu tiên</button>} />
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {goals.map((g) => (
          <Card key={g.id} className={g.status === 'PAUSED' ? 'opacity-75' : ''}>
            <div className="flex items-start gap-3">
              <IconBubble name={g.icon} color={g.color} size={46} />
              <div className="min-w-0 flex-1">
                <button className="block truncate text-left font-semibold hover:text-primary" onClick={() => setDetail(g)}>
                  {g.name}
                </button>
                <Badge tone={STATUS[g.status][1]}>{STATUS[g.status][0]}</Badge>
              </div>
              <button className="btn-outline h-10 px-3" onClick={() => setForm({ goal: g })} aria-label="Sửa">
                <Pencil size={16} /> Sửa
              </button>
            </div>
            <div className="mt-4 flex items-end justify-between">
              <Money value={g.current_amount} className="text-xl font-semibold" />
              <span className="text-sm font-semibold text-coffee">{pct(g.progress)}</span>
            </div>
            <Progress className="mt-2" value={g.progress} tone="bg-gold" height={10} />
            <div className="mt-2 space-y-0.5 text-[12px] text-muted">
              <div>Mục tiêu {vnd(g.target_amount)} · còn {vnd(g.remaining)}</div>
              {g.target_date && (
                <div>
                  Hạn {dmy(g.target_date)}
                  {g.days_left !== null && g.status === 'ACTIVE' ? (g.days_left >= 0 ? ` · còn ${g.days_left} ngày` : ' · đã qua hạn') : ''}
                </div>
              )}
              {g.monthly_needed && g.status === 'ACTIVE' && <div>Cần góp khoảng {vnd(g.monthly_needed)}/tháng để kịp hạn</div>}
              {g.account_name && <div>Tài khoản liên kết: {g.account_name}</div>}
            </div>
            <div className="mt-4 flex gap-2">
              <button className="btn-primary h-11 flex-1" disabled={g.status === 'COMPLETED'} onClick={() => setContrib({ goal: g, kind: 'DEPOSIT' })}>
                <Plus size={14} /> Góp thêm
              </button>
              <button className="btn-outline h-11 flex-1" disabled={!g.current_amount} onClick={() => setContrib({ goal: g, kind: 'WITHDRAW' })}>
                <Minus size={14} /> Rút
              </button>
            </div>
            <GoalInclude goal={g} />
          </Card>
        ))}
      </div>
      {form && <GoalForm goal={form.goal} onClose={() => setForm(null)} />}
      {contrib && <ContributionForm {...contrib} onClose={() => setContrib(null)} />}
      {detail && <GoalDetail id={detail.id} onClose={() => setDetail(null)} />}
    </div>
  );
}

function GoalForm({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const { data: accounts = [] } = useAccounts();
  const confirm = useConfirm();
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState<number | null>(goal?.target_amount ?? null);
  const [start, setStart] = useState(goal?.start_date ?? todayVN());
  const [due, setDue] = useState(goal?.target_date ?? '');
  const [icon, setIcon] = useState(goal?.icon ?? 'piggy-bank');
  const [color, setColor] = useState(goal?.color ?? '#C9A96E');
  const [account, setAccount] = useState<number | null>(goal?.account_id ?? null);
  const [note, setNote] = useState(goal?.note ?? '');
  const body = (status = goal?.status ?? 'ACTIVE') => ({ name, target_amount: target, start_date: start, target_date: due || null, icon, color, account_id: account, note: note || null, status });
  const save = useAction(() => (goal ? api.put(`/savings/${goal.id}`, body()) : api.post('/savings', body())), { success: 'Đã lưu mục tiêu', onSuccess: onClose });
  const setStatus = useAction((status: string) => api.post(`/savings/${goal!.id}/status`, { status }), { success: 'Đã cập nhật trạng thái', onSuccess: onClose });
  const del = useAction(() => api.del(`/savings/${goal!.id}`), { success: 'Đã xóa mục tiêu', onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title={goal ? 'Sửa mục tiêu' : 'Mục tiêu mới'}
      footer={
        <>
          {goal && (
            <div className="mr-auto flex gap-1">
              {goal.status === 'ACTIVE' ? (
                <button className="btn-outline h-11 px-3" onClick={() => setStatus.mutate('PAUSED')} title="Tạm dừng">
                  <Pause size={16} /> Dừng
                </button>
              ) : (
                <button className="btn-outline h-11 px-3" onClick={() => setStatus.mutate('ACTIVE')} title="Tiếp tục">
                  <Play size={16} /> Tiếp
                </button>
              )}
              {goal.status !== 'COMPLETED' && (
                <button className="btn-outline h-11 px-3" onClick={() => setStatus.mutate('COMPLETED')} title="Đánh dấu hoàn thành">
                  <CheckCircle2 size={16} />
                </button>
              )}
              <button
                className="btn-outline h-11 px-3 text-expense"
                title="Xóa"
                onClick={async () => {
                  if (await confirm({ title: 'Xóa mục tiêu?', message: 'Lịch sử đóng góp sẽ bị xóa; các giao dịch chuyển tiền liên kết (nếu có) cũng bị xóa để số dư hoàn nguyên.', danger: true, confirmText: 'Xóa' })) del.mutate();
                }}
              >
                <Trash2 size={16} /> Xóa
              </button>
            </div>
          )}
          <button className="btn-ghost" onClick={onClose}>
            Hủy
          </button>
          <button className="btn-primary" disabled={save.isPending || !name.trim() || !target} onClick={() => save.mutate()}>
            Lưu
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Tên mục tiêu">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Ví dụ: Du lịch Đà Lạt" maxLength={100} />
        </Field>
        <Field label="Số tiền mục tiêu">
          <MoneyInput value={target} onChange={setTarget} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày bắt đầu">
            <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Ngày mục tiêu">
            <input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
        </div>
        <Field label="Tài khoản tiết kiệm liên kết (tùy chọn)" hint="Nếu chọn, mỗi lần góp từ tài khoản khác sẽ tạo giao dịch chuyển tiền vào tài khoản này.">
          <select className="input" value={account ?? ''} onChange={(e) => setAccount(Number(e.target.value) || null)}>
            <option value="">Không liên kết (chỉ phân bổ)</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Màu">
          <ColorPicker value={color} onChange={setColor} />
        </Field>
        <Field label="Biểu tượng">
          <IconPicker value={icon} onChange={setIcon} color={color} />
        </Field>
        <Field label="Ghi chú">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
        </Field>
      </div>
    </Modal>
  );
}

function ContributionForm({ goal, kind: initialKind, onClose }: { goal: Goal; kind: 'DEPOSIT' | 'WITHDRAW'; onClose: () => void }) {
  const { data: accounts = [] } = useAccounts();
  const [kind, setKind] = useState(initialKind);
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(todayVN());
  const [from, setFrom] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const save = useAction(() => api.post(`/savings/${goal.id}/contributions`, { kind, amount, contribution_date: date, from_account_id: from, note: note || null }), { success: kind === 'DEPOSIT' ? 'Đã góp vào mục tiêu' : 'Đã rút khỏi mục tiêu', onSuccess: onClose });
  const willTransfer = goal.account_id && from && from !== goal.account_id;
  return (
    <Modal
      open
      onClose={onClose}
      title={goal.name}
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
        <Segmented className="w-full" value={kind} onChange={setKind} options={[{ value: 'DEPOSIT', label: 'Góp thêm' }, { value: 'WITHDRAW', label: 'Rút ra' }]} />
        <Field label="Số tiền" hint={kind === 'WITHDRAW' ? `Có thể rút tối đa ${vnd(goal.current_amount)}` : `Còn thiếu ${vnd(goal.remaining)}`}>
          <MoneyInput value={amount} onChange={setAmount} autoFocus big />
        </Field>
        <Field label="Ngày">
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={kind === 'DEPOSIT' ? 'Tiền lấy từ tài khoản (tùy chọn)' : 'Rút về tài khoản (tùy chọn)'}>
          <select className="input" value={from ?? ''} onChange={(e) => setFrom(Number(e.target.value) || null)}>
            <option value="">Chỉ phân bổ, không chuyển tiền</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <p className="rounded-xl bg-latte/40 p-3 text-xs text-coffee">
          {willTransfer
            ? `Sẽ tạo giao dịch CHUYỂN TIỀN ${kind === 'DEPOSIT' ? `từ tài khoản đã chọn sang ${goal.account_name}` : `từ ${goal.account_name} về tài khoản đã chọn`}. Không tính là thu/chi, tổng tài sản không đổi.`
            : 'Chỉ ghi nhận phân bổ cho mục tiêu, số dư tài khoản và tổng tài sản không thay đổi.'}
        </p>
        <Field label="Ghi chú">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
      </div>
    </Modal>
  );
}

function GoalDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const confirm = useConfirm();
  const q = useQuery({ queryKey: ['saving', id], queryFn: () => api.get<Goal & { contributions: { id: number; kind: string; amount: number; contribution_date: string; account_name: string | null; transaction_id: number | null; note: string | null }[] }>(`/savings/${id}`) });
  const del = useAction((cid: number) => api.del(`/savings/${id}/contributions/${cid}`), { success: 'Đã xóa lần đóng góp' });
  const g = q.data;
  return (
    <Modal open onClose={onClose} title={g?.name ?? 'Mục tiêu'}>
      {q.isLoading && <Loading />}
      {g && (
        <>
          <div className="mb-4 flex items-center justify-between">
            <Money value={g.current_amount} className="text-2xl font-semibold" />
            <span className="text-sm text-muted">/ {vnd(g.target_amount)} ({pct(g.progress)})</span>
          </div>
          <Progress value={g.progress} tone="bg-gold" height={10} />
          <h4 className="section-title mb-2 mt-5 text-base">Lịch sử đóng góp</h4>
          {!g.contributions.length && <p className="text-sm text-muted">Chưa có lần đóng góp nào.</p>}
          <ul className="divide-y divide-line">
            {g.contributions.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2.5 text-sm">
                <div className="flex-1">
                  <div>
                    {dmy(c.contribution_date)} · {c.kind === 'DEPOSIT' ? 'Góp' : 'Rút'}
                    {c.transaction_id ? <Badge tone="primary" className="ml-1">Chuyển tiền</Badge> : <Badge className="ml-1">Phân bổ</Badge>}
                  </div>
                  <div className="text-[12px] text-muted">
                    {c.account_name ?? '—'}
                    {c.note ? ` · ${c.note}` : ''}
                  </div>
                </div>
                <Money value={c.kind === 'DEPOSIT' ? c.amount : -c.amount} sign colored className="font-semibold" />
                <button
                  className="btn-ghost h-8 w-8 p-0 text-expense"
                  onClick={async () => {
                    if (await confirm({ title: 'Xóa lần đóng góp?', message: 'Giao dịch chuyển tiền liên kết (nếu có) cũng sẽ bị xóa.', danger: true, confirmText: 'Xóa' })) del.mutate(c.id);
                  }}
                  aria-label="Xóa"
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

/** Bật/tắt tính số đã tích lũy vào Tổng tài sản (chỉ mục tiêu không liên kết tài khoản, tránh tính trùng). */
function GoalInclude({ goal }: { goal: Goal }) {
  const on = goal.include_in_total === 1;
  const set = useAction((v: boolean) => api.post(`/savings/${goal.id}/include`, { include: v }), { success: on ? 'Đã bỏ khỏi Tổng tài sản' : 'Đã tính vào Tổng tài sản' });
  if (goal.account_id)
    return <p className="mt-3 rounded-xl bg-latte/30 px-3 py-2 text-[12px] text-muted">Tiền của mục tiêu nằm trong tài khoản {goal.account_name}, đã được tính vào Tổng tài sản.</p>;
  return (
    <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-latte/30 px-3 py-2 text-[13px]">
      <span>
        Tính vào Tổng tài sản
        <span className="block text-[11px] text-muted">Chỉ bật nếu tiền này để riêng, không nằm trong tài khoản nào của app</span>
      </span>
      <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--c-primary))]" checked={on} disabled={set.isPending} onChange={(e) => set.mutate(e.target.checked)} />
    </label>
  );
}
