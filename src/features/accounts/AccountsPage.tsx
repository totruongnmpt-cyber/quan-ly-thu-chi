import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download, Pencil, Plus, ShieldAlert, Trash2, Scale } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { IconBubble } from '@/components/Icon';
import { ColorPicker, IconPicker } from '@/components/Pickers';
import { Badge, Card, Empty, ErrorBox, Field, Loading, Modal, Money, MoneyInput, PageHeader, TabBar, useConfirm } from '@/components/ui';
import { useAccounts, useAction } from '@/hooks/data';
import { api, download, qs } from '@/lib/api';
import { ACCOUNT_TYPE_LABEL, dmy, todayVN } from '@/lib/format';
import { TxRow } from '@/features/transactions/TxRow';
import { AdjustBalance } from './AdjustBalance';
import { AccountReport, type AccountFlow } from './AccountReport';
import { useTxForm } from '@/features/transactions/TxFormProvider';
import type { Account, TxList } from '@/types';

const DEFAULT_ICON: Record<string, string> = { CASH: 'wallet', BANK: 'landmark', EWALLET: 'smartphone', SAVINGS: 'piggy-bank', OTHER: 'credit-card' };

export function AccountForm({ account, onClose }: { account?: Account; onClose: () => void }) {
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<Account['account_type']>(account?.account_type ?? 'BANK');
  const [opening, setOpening] = useState<number | null>(account?.opening_balance ?? 0);
  const [date, setDate] = useState(account?.opening_date ?? todayVN());
  const [icon, setIcon] = useState(account?.icon ?? 'landmark');
  const [color, setColor] = useState(account?.color ?? '#245B45');
  const [note, setNote] = useState(account?.note ?? '');
  const [active, setActive] = useState(account ? !!account.is_active : true);
  const save = useAction(
    () => {
      const body = { name, account_type: type, opening_balance: opening ?? 0, opening_date: date, icon, color, note: note || null, is_active: active };
      return account ? api.put(`/accounts/${account.id}`, body) : api.post('/accounts', body);
    },
    { success: account ? 'Đã cập nhật tài khoản' : 'Đã thêm tài khoản', onSuccess: onClose },
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={account ? 'Sửa tài khoản' : 'Thêm tài khoản / ví'}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Hủy
          </button>
          <button className="btn-primary" disabled={save.isPending || !name.trim()} onClick={() => save.mutate()}>
            Lưu
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Tên tài khoản">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Ví dụ: Techcombank, Ví MoMo" maxLength={80} />
        </Field>
        <Field label="Loại">
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(ACCOUNT_TYPE_LABEL).map(([k, v]) => (
              <button
                key={k}
                type="button"
                className={`chip ${type === k ? 'chip-active' : ''}`}
                onClick={() => {
                  setType(k as Account['account_type']);
                  if (!account) setIcon(DEFAULT_ICON[k]);
                }}
              >
                {v}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Số dư ban đầu" hint="Số dư tại ngày bắt đầu theo dõi">
            <MoneyInput value={opening} onChange={setOpening} allowNegative />
          </Field>
          <Field label="Ngày bắt đầu theo dõi">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Màu">
          <ColorPicker value={color} onChange={setColor} />
        </Field>
        <Field label="Biểu tượng">
          <IconPicker value={icon} onChange={setIcon} color={color} />
        </Field>
        <Field label="Ghi chú" hint="Không ghi số thẻ đầy đủ, CVV hay mật khẩu ngân hàng.">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
        {account && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Đang sử dụng (bỏ chọn để ngừng sử dụng, vẫn giữ lịch sử)
          </label>
        )}
      </div>
    </Modal>
  );
}

export function AccountsPage() {
  const { data, isLoading, error } = useAccounts(true);
  const [form, setForm] = useState<{ account?: Account } | null>(null);
  const [adjust, setAdjust] = useState(false);
  const active = data?.filter((a) => a.is_active) ?? [];
  const inactive = data?.filter((a) => !a.is_active) ?? [];
  const total = active.reduce((s, a) => s + a.balance, 0);
  const flows = useQuery({ queryKey: ['report-accounts', 'this_month'], queryFn: () => api.get<{ items: AccountFlow[] }>('/reports/accounts') });
  const flowOf = (id: number) => flows.data?.items.find((f) => f.account_id === id);
  return (
    <div>
      <PageHeader
        title="Tài khoản & Ví"
        subtitle="Tiền mặt, ngân hàng, ví điện tử, tiết kiệm"
        actions={
          <>
            <button className="btn-outline btn-sm" onClick={() => download('/export/accounts?format=xlsx')}>
              <Download size={14} /> Excel
            </button>
            <button className="btn-outline btn-sm" onClick={() => setAdjust(true)}>
              <Scale size={14} /> Điều chỉnh số dư
            </button>
            <button className="btn-primary btn-sm" onClick={() => setForm({})}>
              <Plus size={14} /> Thêm tài khoản
            </button>
          </>
        }
      />
      {adjust && <AdjustBalance onClose={() => setAdjust(false)} />}
      <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 bg-latte/40">
        <div>
          <div className="text-xs text-coffee">Tổng tài sản tiền ({active.length} tài khoản đang dùng)</div>
          <Money value={total} className="text-2xl font-semibold" />
        </div>
        <p className="max-w-md text-[11px] text-muted">Số dư = Số dư ban đầu + Thu + Tiền chuyển vào − Chi − Tiền chuyển ra (± dòng tiền công nợ). Tính trực tiếp từ giao dịch, không nhập tay.</p>
      </Card>
      {isLoading && <Loading />}
      {error && <ErrorBox error={error} />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {active.map((a) => (
          <AccountCard key={a.id} a={a} flow={flowOf(a.id)} onEdit={() => setForm({ account: a })} />
        ))}
      </div>
      {inactive.length > 0 && (
        <>
          <h2 className="section-title mb-3 mt-8">Ngừng sử dụng</h2>
          <div className="grid gap-4 opacity-70 sm:grid-cols-2 xl:grid-cols-3">
            {inactive.map((a) => (
              <AccountCard key={a.id} a={a} flow={flowOf(a.id)} onEdit={() => setForm({ account: a })} />
            ))}
          </div>
        </>
      )}
      {data && !data.length && <Empty title="Chưa có tài khoản" />}
      <p className="mt-6 flex items-center gap-2 text-[11px] text-muted">
        <ShieldAlert size={13} /> Ứng dụng không lưu số thẻ đầy đủ, CVV, mật khẩu hay thông tin đăng nhập ngân hàng.
      </p>
      {form && <AccountForm account={form.account} onClose={() => setForm(null)} />}
    </div>
  );
}

function AccountCard({ a, flow, onEdit }: { a: Account; flow?: AccountFlow; onEdit: () => void }) {
  const nav = useNavigate();
  return (
    <Card className="relative cursor-pointer overflow-hidden transition hover:-translate-y-0.5 hover:shadow-pop" onClick={() => nav(`/accounts/${a.id}`)}>
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: a.color }} />
      <div className="flex items-start gap-3">
        <IconBubble name={a.icon} color={a.color} size={44} />
        <div className="min-w-0 flex-1">
          <Link to={`/accounts/${a.id}`} className="block truncate font-semibold hover:text-primary">
            {a.name}
          </Link>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
            {ACCOUNT_TYPE_LABEL[a.account_type]} {a.is_demo ? <Badge tone="gold">DEMO</Badge> : null}
          </div>
        </div>
        <button
          className="btn-ghost h-8 w-8 p-0"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          aria-label="Sửa"
        >
          <Pencil size={15} />
        </button>
      </div>
      <Money value={a.balance} className="mt-4 block text-2xl font-semibold" colored={a.balance < 0} />
      <div className="mt-1 text-[11px] text-muted">
        Ban đầu <Money value={a.opening_balance} /> từ {dmy(a.opening_date)} · {a.tx_count} giao dịch
      </div>
      {flow && (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl bg-latte/40 p-2.5 text-xs">
          <div>
            <div className="text-muted">Thu tháng này</div>
            <Money value={flow.income} type="income" className="font-semibold" />
          </div>
          <div>
            <div className="text-muted">Chi tháng này</div>
            <Money value={flow.expense} type="expense" className="font-semibold" />
          </div>
        </div>
      )}
      <div className="mt-2 text-right text-[11px] font-medium text-primary">Xem báo cáo chi tiết ›</div>
    </Card>
  );
}

export function AccountDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const openTx = useTxForm();
  const confirm = useConfirm();
  const [edit, setEdit] = useState(false);
  const [page, setPage] = useState(1);
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') ?? 'report') as 'report' | 'history';
  const acc = useQuery({ queryKey: ['account', id], queryFn: () => api.get<Account>(`/accounts/${id}`) });
  const txs = useQuery({ queryKey: ['transactions', 'account', id, page], queryFn: () => api.get<TxList>('/transactions' + qs({ account_id: id, page, page_size: 30 })) });
  const del = useAction(() => api.del(`/accounts/${id}`), { success: 'Đã xóa tài khoản', onSuccess: () => nav('/accounts') });
  const a = acc.data;
  return (
    <div className="mx-auto max-w-3xl">
      <button className="btn-ghost -ml-2 mb-3" onClick={() => nav('/accounts')}>
        <ArrowLeft size={16} /> Tài khoản
      </button>
      {acc.error && <ErrorBox error={acc.error} />}
      {a && (
        <Card className="mb-5">
          <div className="flex flex-wrap items-center gap-4">
            <IconBubble name={a.icon} color={a.color} size={56} />
            <div className="flex-1">
              <h1 className="page-title">{a.name}</h1>
              <div className="text-sm text-muted">
                {ACCOUNT_TYPE_LABEL[a.account_type]} · theo dõi từ {dmy(a.opening_date)} {!a.is_active && <Badge>Ngừng sử dụng</Badge>}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-muted">Số dư hiện tại</div>
              <Money value={a.balance} className="text-2xl font-semibold" />
            </div>
          </div>
          {a.note && <p className="mt-3 text-sm text-muted">{a.note}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-primary btn-sm" onClick={() => openTx({ accountId: a.id })}>
              <Plus size={14} /> Giao dịch
            </button>
            <button className="btn-outline btn-sm" onClick={() => setEdit(true)}>
              <Pencil size={14} /> Sửa
            </button>
            <button className="btn-outline btn-sm" onClick={() => download('/transactions/export' + qs({ account_id: a.id, format: 'xlsx' }))}>
              <Download size={14} /> Xuất lịch sử
            </button>
            <button
              className="btn-ghost btn-sm text-expense"
              onClick={async () => {
                if (await confirm({ title: 'Xóa tài khoản?', message: 'Chỉ xóa được tài khoản chưa có giao dịch. Nếu đã có giao dịch, hãy chuyển sang “Ngừng sử dụng”.', confirmText: 'Xóa', danger: true })) del.mutate();
              }}
            >
              <Trash2 size={14} /> Xóa
            </button>
          </div>
        </Card>
      )}
      <TabBar
        tabs={[
          { id: 'report', label: 'Báo cáo thu chi' },
          { id: 'history', label: 'Lịch sử giao dịch' },
        ]}
        value={tab}
        onChange={(t) => setSp({ tab: t }, { replace: true })}
      />
      {tab === 'report' && a && <AccountReport accountId={a.id} />}
      {tab === 'history' && (
      <Card title="Lịch sử giao dịch">
        {txs.isLoading && <Loading />}
        {txs.data && !txs.data.items.length && <p className="text-sm text-muted">Chưa có giao dịch.</p>}
        <div className="-mx-2">
          {txs.data?.items.map((t) => (
            <TxRow key={t.id} t={t} onClick={() => nav(`/transactions/${t.id}`)} />
          ))}
        </div>
        {txs.data && txs.data.total > 30 && (
          <div className="mt-3 flex justify-center gap-2">
            <button className="btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Trước
            </button>
            <button className="btn-outline btn-sm" disabled={page * 30 >= txs.data.total} onClick={() => setPage(page + 1)}>
              Sau
            </button>
          </div>
        )}
      </Card>
      )}
      {edit && a && <AccountForm account={a} onClose={() => setEdit(false)} />}
    </div>
  );
}
