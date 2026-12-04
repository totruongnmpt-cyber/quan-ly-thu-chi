import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, CopyPlus, Download, History, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconBubble } from '@/components/Icon';
import { Badge, Card, Empty, ErrorBox, Field, Loading, Modal, Money, MoneyInput, PageHeader, Progress, levelTone, useConfirm } from '@/components/ui';
import { useAction, useCategories } from '@/hooks/data';
import { api, download, qs } from '@/lib/api';
import { addMonthsYM, monthLabel, pct, todayVN, vnd } from '@/lib/format';
import type { Budget } from '@/types';

interface BudgetSummary {
  items: Budget[];
  limit: number;
  spent: number;
  remaining: number;
  pct: number | null;
  level: string;
}

const LEVEL_LABEL: Record<string, [string, 'income' | 'gold' | 'warning' | 'expense']> = {
  OK: ['Ổn định', 'income'],
  WARNING: ['Đã dùng 80%', 'gold'],
  DANGER: ['Trên 90%', 'warning'],
  OVER: ['Vượt hạn mức', 'expense'],
};

export function BudgetsPage() {
  const [month, setMonth] = useState(todayVN().slice(0, 7));
  const [form, setForm] = useState<{ budget?: Budget } | null>(null);
  const [hist, setHist] = useState<Budget | null>(null);
  const nav = useNavigate();
  const confirm = useConfirm();
  const q = useQuery({ queryKey: ['budgets', month], queryFn: () => api.get<BudgetSummary>(`/budgets?month=${month}`) });
  const copy = useAction(() => api.post<{ copied: number; skipped: number }>('/budgets/copy-previous', { month }), { success: (r) => `Đã sao chép ${r.copied} ngân sách${r.skipped ? `, bỏ qua ${r.skipped} đã có` : ''}` });
  const del = useAction((id: number) => api.del(`/budgets/${id}`), { success: 'Đã xóa ngân sách' });
  const d = q.data;
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const from = `${month}-01`;
  const to = `${month}-${lastDay}`;

  return (
    <div>
      <PageHeader
        title="Ngân sách"
        subtitle="Đặt hạn mức chi theo danh mục và theo dõi theo tháng"
        actions={
          <>
            <button className="btn-outline btn-sm" onClick={() => download(`/budgets/export?month=${month}&format=xlsx`)}>
              <Download size={14} /> Excel
            </button>
            <button className="btn-outline btn-sm" onClick={() => copy.mutate()} disabled={copy.isPending}>
              <CopyPlus size={14} /> Sao chép tháng trước
            </button>
            <button className="btn-primary btn-sm" onClick={() => setForm({})}>
              <Plus size={14} /> Thêm ngân sách
            </button>
          </>
        }
      />
      <div className="mb-4 flex items-center gap-2">
        <button className="btn-outline h-9 w-9 p-0" onClick={() => setMonth(addMonthsYM(month, -1))} aria-label="Tháng trước">
          <ChevronLeft size={16} />
        </button>
        <span className="min-w-36 text-center font-serif text-lg font-semibold">{monthLabel(month)}</span>
        <button className="btn-outline h-9 w-9 p-0" onClick={() => setMonth(addMonthsYM(month, 1))} aria-label="Tháng sau">
          <ChevronRight size={16} />
        </button>
      </div>
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {d && (
        <>
          <Card className="mb-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <div className="text-xs text-coffee">Tổng hạn mức (kế hoạch)</div>
                <Money value={d.limit} className="text-xl font-semibold" />
              </div>
              <div>
                <div className="text-xs text-coffee">Đã chi (thực tế)</div>
                <Money value={d.spent} type="expense" className="text-xl font-semibold" />
              </div>
              <div>
                <div className="text-xs text-coffee">Còn lại</div>
                <Money value={d.remaining} colored={d.remaining < 0} className="text-xl font-semibold" />
              </div>
            </div>
            <Progress className="mt-4" value={d.pct ?? 0} tone={levelTone(d.level)} height={10} />
            <p className="mt-2 text-[11px] text-muted">Còn lại = Hạn mức − Chi đã ghi nhận (gồm cả danh mục con). Cảnh báo ở mức 80%, 90% và 100%.</p>
          </Card>
          {!d.items.length ? (
            <Card>
              <Empty icon={<Target size={36} />} title="Chưa có ngân sách tháng này" text="Tạo ngân sách cho vài nhóm chi chính, hoặc sao chép từ tháng trước." action={<button className="btn-primary" onClick={() => setForm({})}>Tạo ngân sách</button>} />
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {d.items.map((b) => (
                <Card key={b.id}>
                  <div className="flex items-start gap-3">
                    <IconBubble name={b.category_icon} color={b.category_color} size={40} />
                    <div className="min-w-0 flex-1">
                      <button className="font-semibold hover:text-primary" onClick={() => nav('/transactions' + qs({ type: 'EXPENSE', category_id: b.category_id, from, to }))}>
                        {b.category_name}
                      </button>
                      <div className="mt-0.5">
                        <Badge tone={LEVEL_LABEL[b.level][1]}>{LEVEL_LABEL[b.level][0]}</Badge>
                      </div>
                    </div>
                    <div className="flex">
                      <button className="btn-ghost h-8 w-8 p-0" title="Lịch sử thay đổi" onClick={() => setHist(b)}>
                        <History size={15} />
                      </button>
                      <button className="btn-ghost h-8 w-8 p-0" title="Sửa hạn mức" onClick={() => setForm({ budget: b })}>
                        <Pencil size={15} />
                      </button>
                      <button
                        className="btn-ghost h-8 w-8 p-0 text-expense"
                        title="Xóa"
                        onClick={async () => {
                          if (await confirm({ title: 'Xóa ngân sách?', message: `Xóa ngân sách ${b.category_name} ${monthLabel(month)}? Giao dịch không bị ảnh hưởng.`, danger: true, confirmText: 'Xóa' })) del.mutate(b.id);
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 flex items-end justify-between text-sm">
                    <span>
                      <Money value={b.spent} className="font-semibold" /> <span className="text-muted">/ {vnd(b.amount_limit)}</span>
                    </span>
                    <span className="font-semibold">{pct(b.pct)}</span>
                  </div>
                  <Progress className="mt-2" value={b.pct ?? (b.spent > 0 ? 100 : 0)} tone={levelTone(b.level)} />
                  <div className="mt-2 text-xs text-muted">
                    {b.remaining >= 0 ? (
                      <>
                        Còn lại <Money value={b.remaining} className="font-medium text-ink" />
                      </>
                    ) : (
                      <>
                        Vượt <Money value={-b.remaining} className="font-medium text-expense" />
                      </>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
      {form && <BudgetForm month={month} budget={form.budget} existing={d?.items.map((b) => b.category_id) ?? []} onClose={() => setForm(null)} />}
      {hist && <BudgetHistory budget={hist} onClose={() => setHist(null)} />}
    </div>
  );
}

function BudgetForm({ month, budget, existing, onClose }: { month: string; budget?: Budget; existing: number[]; onClose: () => void }) {
  const { data: cats = [] } = useCategories();
  const [cat, setCat] = useState<number | null>(budget?.category_id ?? null);
  const [limit, setLimit] = useState<number | null>(budget?.amount_limit ?? null);
  const [note, setNote] = useState(budget?.note ?? '');
  const save = useAction(
    () => (budget ? api.put(`/budgets/${budget.id}`, { amount_limit: limit ?? 0, note: note || null }) : api.post('/budgets', { category_id: cat, month, amount_limit: limit ?? 0, note: note || null })),
    { success: 'Đã lưu ngân sách', onSuccess: onClose },
  );
  const options = cats.filter((c) => c.type === 'EXPENSE' && (!existing.includes(c.id) || c.id === budget?.category_id));
  return (
    <Modal
      open
      onClose={onClose}
      title={budget ? `Sửa ngân sách ${budget.category_name}` : `Ngân sách ${monthLabel(month)}`}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Hủy
          </button>
          <button className="btn-primary" disabled={save.isPending || limit === null || (!budget && !cat)} onClick={() => save.mutate()}>
            Lưu
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {!budget && (
          <Field label="Danh mục chi" hint="Ngân sách danh mục cha bao gồm cả các danh mục con.">
            <select className="input" value={cat ?? ''} onChange={(e) => setCat(Number(e.target.value) || null)}>
              <option value="">Chọn danh mục...</option>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.parent_id ? '— ' : ''}
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Hạn mức trong tháng">
          <MoneyInput value={limit} onChange={setLimit} autoFocus big />
        </Field>
        <Field label="Ghi chú">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
      </div>
    </Modal>
  );
}

function BudgetHistory({ budget, onClose }: { budget: Budget; onClose: () => void }) {
  const q = useQuery({ queryKey: ['budget-history', budget.id], queryFn: () => api.get<{ id: number; old_limit: number | null; new_limit: number; changed_at: string }[]>(`/budgets/${budget.id}/history`) });
  return (
    <Modal open onClose={onClose} title={`Lịch sử hạn mức: ${budget.category_name}`}>
      {q.isLoading && <Loading />}
      <ul className="space-y-2">
        {q.data?.map((h) => (
          <li key={h.id} className="flex items-center justify-between rounded-xl bg-latte/30 px-3 py-2 text-sm">
            <span className="text-muted">{new Date(h.changed_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>
            <span>
              {h.old_limit === null ? 'Tạo mới' : vnd(h.old_limit)} → <b>{vnd(h.new_limit)}</b>
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
