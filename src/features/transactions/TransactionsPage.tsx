import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowDownUp, Copy, Download, Eye, Filter, Paperclip, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Badge, Card, Empty, ErrorBox, Loading, Money, PageHeader, Segmented, clsx, useConfirm } from '@/components/ui';
import { useAccounts, useAction, useCategories } from '@/hooks/data';
import { api, download, qs } from '@/lib/api';
import { dmy, relativeDay, TX_TYPE_LABEL } from '@/lib/format';
import type { Transaction, TxList } from '@/types';
import { TxAmount, TxIcon, txTitle } from './TxRow';
import { useTxForm } from './TxFormProvider';

const KEYS = ['type', 'from', 'to', 'account_id', 'category_id', 'q', 'sort', 'order', 'page', 'has_attachment'] as const;

export function TransactionsPage() {
  const [sp, setSp] = useSearchParams();
  const f = Object.fromEntries(KEYS.map((k) => [k, sp.get(k) ?? ''])) as Record<(typeof KEYS)[number], string>;
  const set = (patch: Partial<typeof f>) => {
    const next = { ...f, page: '', ...patch };
    const s = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) s.set(k, v);
    setSp(s, { replace: true });
  };
  const [search, setSearch] = useState(f.q);
  useEffect(() => {
    const t = setTimeout(() => search !== f.q && set({ q: search }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);
  const [showFilter, setShowFilter] = useState(!!(f.from || f.to || f.account_id || f.category_id));
  const [selected, setSelected] = useState<number[]>([]);
  const nav = useNavigate();
  const openTx = useTxForm();
  const confirm = useConfirm();
  const { data: accounts = [] } = useAccounts(true);
  const { data: categories = [] } = useCategories(true);
  const params = { ...f, page_size: 30 };
  const q = useQuery({ queryKey: ['transactions', params], queryFn: () => api.get<TxList>('/transactions' + qs(params)), placeholderData: keepPreviousData });
  const del = useAction((id: number) => api.del(`/transactions/${id}`), { success: 'Đã xóa giao dịch' });
  const bulk = useAction((ids: number[]) => api.post<{ deleted: number; skipped: unknown[] }>('/transactions/bulk-delete', { ids }), {
    success: (r) => `Đã xóa ${r.deleted} giao dịch${r.skipped.length ? `, bỏ qua ${r.skipped.length} giao dịch liên kết công nợ/tiết kiệm` : ''}`,
    onSuccess: () => setSelected([]),
  });

  const page = Number(f.page || 1);
  const totalPages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.page_size)) : 1;

  const remove = async (t: Transaction) => {
    if (await confirm({ title: 'Xóa giao dịch?', message: <>Xóa “{txTitle(t)}”? Số dư, báo cáo và ngân sách sẽ được tính lại.</>, confirmText: 'Xóa', danger: true })) del.mutate(t.id);
  };
  const removeSelected = async () => {
    if (await confirm({ title: `Xóa ${selected.length} giao dịch?`, message: 'Thao tác xóa hàng loạt. Số dư và báo cáo sẽ được tính lại.', confirmText: 'Xóa tất cả', danger: true, requireText: selected.length > 5 ? 'XOA' : undefined })) bulk.mutate(selected);
  };
  const sortBy = (col: string) => set({ sort: col, order: f.sort === col && f.order !== 'asc' ? 'asc' : 'desc' });
  const exportFile = (format: 'xlsx' | 'csv') => download('/transactions/export' + qs({ ...f, page: '', format }));

  // nhóm theo ngày cho giao diện điện thoại
  const groups: [string, Transaction[]][] = [];
  for (const t of q.data?.items ?? []) {
    const last = groups[groups.length - 1];
    if (last && last[0] === t.transaction_date) last[1].push(t);
    else groups.push([t.transaction_date, [t]]);
  }
  const editable = (t: Transaction) => !t.debt_id && !t.savings_goal_id;

  return (
    <div>
      <PageHeader
        title="Giao dịch"
        subtitle="Tất cả khoản thu, chi và chuyển tiền"
        actions={
          <>
            <button className="btn-outline btn-sm" onClick={() => exportFile('xlsx')}>
              <Download size={14} /> Excel
            </button>
            <button className="btn-outline btn-sm" onClick={() => exportFile('csv')}>
              <Download size={14} /> CSV
            </button>
            <button className="btn-primary btn-sm hidden md:inline-flex" onClick={() => openTx()}>
              <Plus size={14} /> Thêm giao dịch
            </button>
          </>
        }
      />

      <Card className="mb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={f.type || 'ALL'}
            onChange={(v) => set({ type: v === 'ALL' ? '' : v })}
            options={[
              { value: 'ALL', label: 'Tất cả' },
              { value: 'INCOME', label: 'Thu', tone: 'text-income' },
              { value: 'EXPENSE', label: 'Chi', tone: 'text-expense' },
              { value: 'TRANSFER', label: 'Chuyển' },
              { value: 'DEBT', label: 'Công nợ' },
            ]}
          />
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={16} />
            <input className="input h-10 pl-9" placeholder="Tìm nội dung, ghi chú, đối tượng..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button className={clsx('btn-outline h-10', showFilter && 'border-primary text-primary')} onClick={() => setShowFilter(!showFilter)}>
            <Filter size={16} /> Bộ lọc
          </button>
        </div>
        {showFilter && (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <input type="date" className="input h-10" value={f.from} onChange={(e) => set({ from: e.target.value })} aria-label="Từ ngày" />
            <input type="date" className="input h-10" value={f.to} onChange={(e) => set({ to: e.target.value })} aria-label="Đến ngày" />
            <select className="input h-10" value={f.account_id} onChange={(e) => set({ account_id: e.target.value })}>
              <option value="">Mọi tài khoản</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select className="input h-10" value={f.category_id} onChange={(e) => set({ category_id: e.target.value })}>
              <option value="">Mọi danh mục</option>
              {(['EXPENSE', 'INCOME'] as const).map((type) => (
                <optgroup key={type} label={type === 'EXPENSE' ? 'Chi' : 'Thu'}>
                  {categories
                    .filter((c) => c.type === type)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.parent_id ? '— ' : ''}
                        {c.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <div className="flex gap-2">
              <label className="chip h-10 flex-1 cursor-pointer justify-center">
                <input type="checkbox" checked={f.has_attachment === '1'} onChange={(e) => set({ has_attachment: e.target.checked ? '1' : '' })} /> Có ảnh
              </label>
              <button className="btn-ghost h-10 px-3" onClick={() => { setSearch(''); setSp(new URLSearchParams(), { replace: true }); }} title="Xóa bộ lọc">
                <X size={16} />
              </button>
            </div>
          </div>
        )}
        {q.data && (
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
            <span>{q.data.total.toLocaleString('vi-VN')} giao dịch</span>
            <span>
              Thu: <Money value={q.data.sums.income} type="income" />
            </span>
            <span>
              Chi: <Money value={q.data.sums.expense} type="expense" />
            </span>
            {!!q.data.sums.transfer && (
              <span>
                Chuyển: <Money value={q.data.sums.transfer} />
              </span>
            )}
          </div>
        )}
      </Card>

      {selected.length > 0 && (
        <div className="sticky top-16 z-10 mb-3 flex items-center justify-between rounded-xl bg-deep px-4 py-2 text-sm text-white">
          <span>Đã chọn {selected.length}</span>
          <div className="flex gap-2">
            <button className="btn-sm btn bg-white/15 text-white" onClick={() => setSelected([])}>
              Bỏ chọn
            </button>
            <button className="btn-sm btn-danger" onClick={removeSelected}>
              <Trash2 size={14} /> Xóa
            </button>
          </div>
        </div>
      )}

      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {q.data && !q.data.items.length && (
        <Card>
          <Empty title="Không có giao dịch phù hợp" text="Thử đổi bộ lọc hoặc thêm giao dịch mới." action={<button className="btn-primary" onClick={() => openTx()}>Thêm giao dịch</button>} />
        </Card>
      )}

      {q.data && q.data.items.length > 0 && (
        <>
          {/* Bảng trên máy tính */}
          <Card pad={false} className="hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="bg-latte/40 text-left text-xs text-coffee">
                <tr>
                  <th className="w-10 px-3 py-3">
                    <input type="checkbox" checked={selected.length === q.data.items.length} onChange={(e) => setSelected(e.target.checked ? q.data!.items.map((t) => t.id) : [])} aria-label="Chọn tất cả" />
                  </th>
                  <th className="cursor-pointer px-2 py-3" onClick={() => sortBy('date')}>
                    <span className="inline-flex items-center gap-1">Ngày <ArrowDownUp size={12} /></span>
                  </th>
                  <th className="cursor-pointer px-2 py-3" onClick={() => sortBy('title')}>Nội dung</th>
                  <th className="px-2 py-3">Danh mục</th>
                  <th className="px-2 py-3">Tài khoản</th>
                  <th className="px-2 py-3">Loại</th>
                  <th className="cursor-pointer px-2 py-3 text-right" onClick={() => sortBy('amount')}>
                    <span className="inline-flex items-center gap-1">Số tiền <ArrowDownUp size={12} /></span>
                  </th>
                  <th className="w-36 px-3 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {q.data.items.map((t) => (
                  <tr key={t.id} className="border-t border-line/70 hover:bg-latte/20">
                    <td className="px-3 py-2.5">
                      <input type="checkbox" checked={selected.includes(t.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, t.id] : selected.filter((x) => x !== t.id))} />
                    </td>
                    <td className="num whitespace-nowrap px-2 py-2.5 text-muted">
                      {dmy(t.transaction_date)}
                      {t.transaction_time && <div className="text-[11px]">{t.transaction_time}</div>}
                    </td>
                    <td className="px-2 py-2.5">
                      <button className="flex items-center gap-2 text-left hover:text-primary" onClick={() => nav(`/transactions/${t.id}`)}>
                        <TxIcon t={t} size={30} />
                        <span className="line-clamp-1">{txTitle(t)}</span>
                        {t.attachment_count > 0 && <Paperclip size={12} className="shrink-0 text-muted" />}
                        {t.is_demo ? <Badge tone="gold">DEMO</Badge> : null}
                      </button>
                    </td>
                    <td className="px-2 py-2.5 text-muted">{t.category_name ?? '—'}</td>
                    <td className="px-2 py-2.5 text-muted">
                      {t.account_name}
                      {t.transfer_to_account_name ? ` → ${t.transfer_to_account_name}` : ''}
                    </td>
                    <td className="px-2 py-2.5">
                      <Badge tone={t.transaction_type === 'INCOME' ? 'income' : t.transaction_type === 'EXPENSE' ? 'expense' : t.transaction_type === 'TRANSFER' ? 'primary' : 'gold'}>{TX_TYPE_LABEL[t.transaction_type]}</Badge>
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <TxAmount t={t} />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-0.5">
                        <button className="btn-ghost h-8 w-8 p-0" title="Xem chi tiết" onClick={() => nav(`/transactions/${t.id}`)}>
                          <Eye size={15} />
                        </button>
                        {editable(t) && (
                          <>
                            <button className="btn-ghost h-8 w-8 p-0" title="Sửa" onClick={() => openTx({ edit: t })}>
                              <Pencil size={15} />
                            </button>
                            <button className="btn-ghost h-8 w-8 p-0" title="Nhân bản" onClick={() => openTx({ copyFrom: t })}>
                              <Copy size={15} />
                            </button>
                          </>
                        )}
                        <button className="btn-ghost h-8 w-8 p-0 text-expense" title="Xóa" onClick={() => remove(t)}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Danh sách trên điện thoại */}
          <div className="space-y-3 md:hidden">
            {groups.map(([date, items]) => (
              <Card key={date} pad={false} className="p-2">
                <div className="px-2 pb-1 pt-1 text-xs font-semibold text-coffee">{relativeDay(date)}</div>
                {items.map((t) => (
                  <button key={t.id} onClick={() => nav(`/transactions/${t.id}`)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left active:bg-latte/40">
                    <TxIcon t={t} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 truncate text-sm font-medium">
                        {txTitle(t)} {t.attachment_count > 0 && <Paperclip size={12} className="text-muted" />}
                      </div>
                      <div className="truncate text-[12px] text-muted">
                        {t.transaction_type === 'TRANSFER' ? `${t.account_name} → ${t.transfer_to_account_name}` : `${t.category_name ?? 'Công nợ'} · ${t.account_name}`}
                      </div>
                    </div>
                    <TxAmount t={t} className="text-sm font-semibold" />
                  </button>
                ))}
              </Card>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-center gap-2">
            <button className="btn-outline btn-sm" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}>
              Trước
            </button>
            <span className="text-sm text-muted">
              Trang {page}/{totalPages}
            </span>
            <button className="btn-outline btn-sm" disabled={page >= totalPages} onClick={() => set({ page: String(page + 1) })}>
              Sau
            </button>
          </div>
        </>
      )}
    </div>
  );
}
