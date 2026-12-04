import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Eye, RefreshCw, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { Badge, Card, ErrorBox, Loading, Money, PageHeader, StatCard } from '@/components/ui';
import { useCloudState } from '@/features/sync/Sync';
import { readAdminView, type AdminTx } from '@/local/adminView';
import { adminListUsers, adminLoadUser, type AdminUser } from '@/local/cloud';
import * as engine from '@/local/engine';
import { ACCOUNT_TYPE_LABEL, TX_TYPE_LABEL, dmy, monthLabel, todayVN, vnd } from '@/lib/format';

const fmtTime = (iso: string) => (iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
const kb = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Trang Quản trị: admin xem danh sách người dùng và dữ liệu của từng người (chỉ xem). */
export function AdminPage() {
  const c = useCloudState();
  const [user, setUser] = useState<AdminUser | null>(null);
  const q = useQuery({ queryKey: ['admin-users', c.login], queryFn: adminListUsers, enabled: !!c.admin, retry: false });
  // Chỉ tài khoản admin mới thấy trang này; tài khoản khác thấy như trang không tồn tại.
  if (c.phase !== 'off' && c.admin === undefined) return <Loading />;
  if (!c.admin)
    return (
      <div className="flex flex-col items-center py-20 text-center">
        <h1 className="page-title">Không tìm thấy trang</h1>
        <Link to="/" className="btn-primary mt-4">
          Về Tổng quan
        </Link>
      </div>
    );
  if (user) return <UserView user={user} onBack={() => setUser(null)} />;
  const users = q.data ?? [];
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="Quản trị"
        subtitle={`Đăng nhập: ${c.login ?? ''}`}
        actions={
          <button className="btn-outline btn-sm" onClick={() => void q.refetch()} disabled={q.isFetching}>
            <RefreshCw size={14} className={q.isFetching ? 'animate-spin' : ''} /> Tải lại
          </button>
        }
      />
      {q.isLoading ? (
        <Loading label="Đang tải danh sách người dùng..." />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Số tài khoản" value={users.length} icon={<Users size={18} />} />
            <StatCard label="Tổng giao dịch" value={users.reduce((s, u) => s + (u.txCount ?? 0), 0).toLocaleString('vi-VN')} />
          </div>
          <Card title="Người dùng" pad={false}>
            {users.length === 0 ? (
              <p className="p-4 text-sm text-muted">Chưa có tài khoản nào đồng bộ dữ liệu.</p>
            ) : (
              <ul className="divide-y divide-line">
                {users.map((u) => (
                  <li key={u.uid}>
                    <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-latte/30" onClick={() => setUser(u)}>
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 font-semibold text-primary">{(u.name || u.login || '?').slice(0, 1).toUpperCase()}</div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">
                          {u.name || '(chưa có tên)'} {u.login === c.login && <Badge tone="primary">Bạn</Badge>}
                        </div>
                        <div className="truncate text-xs text-muted">
                          {u.login || 'chưa cập nhật tên đăng nhập'} · {u.device || '—'}
                        </div>
                        <div className="text-xs text-muted">
                          Đồng bộ lần cuối {fmtTime(u.updatedAt)} · {u.txCount ?? '?'} giao dịch · {kb(u.size)}
                        </div>
                      </div>
                      <Eye size={18} className="shrink-0 text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <p className="px-1 text-xs text-muted">Người dùng app bản cũ sẽ hiện tên và số giao dịch sau lần đồng bộ kế tiếp. Khóa hoặc xóa tài khoản làm trong Firebase Console → Authentication → Users.</p>
        </>
      )}
    </div>
  );
}

function UserView({ user, onBack }: { user: AdminUser; onBack: () => void }) {
  const q = useQuery({ queryKey: ['admin-user', user.uid, user.version], queryFn: () => adminLoadUser(user), retry: false, staleTime: Infinity });
  const db = useMemo(() => (q.data ? engine.openViewer(q.data) : null), [q.data]);
  useEffect(() => () => db?.raw.close(), [db]);
  const today = todayVN();
  const [month, setMonth] = useState(today.slice(0, 7));
  const view = useMemo(() => (db ? readAdminView(db, month, today) : null), [db, month, today]);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <button className="btn-ghost btn-sm -ml-2" onClick={onBack}>
        <ArrowLeft size={16} /> Danh sách người dùng
      </button>
      <PageHeader title={user.name || user.login || 'Người dùng'} subtitle={`${user.login} · đồng bộ ${fmtTime(user.updatedAt)} · chỉ xem`} />
      {q.isLoading ? (
        <Loading label="Đang tải dữ liệu người dùng..." />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : view ? (
        <>
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Tổng số dư" value={<Money value={view.totalAssets} />} />
            <StatCard label={`Thu ${monthLabel(month)}`} value={<Money value={view.income} type="income" colored />} />
            <StatCard label={`Chi ${monthLabel(month)}`} value={<Money value={view.expense} type="expense" colored />} />
          </div>
          <Card title="Tài khoản / ví" pad={false}>
            <ul className="divide-y divide-line">
              {view.accounts.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className={a.is_active ? '' : 'text-muted line-through'}>
                    {a.name} <span className="text-xs text-muted">· {ACCOUNT_TYPE_LABEL[a.account_type] ?? a.account_type}</span>
                  </span>
                  <Money value={Number(a.balance)} className="font-semibold" />
                </li>
              ))}
            </ul>
          </Card>
          <Card
            title={`Giao dịch ${monthLabel(month)} (${view.transactions.length})`}
            action={
              <input type="month" className="input h-9 w-auto py-1 text-sm" value={month} max={today.slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} />
            }
            pad={false}
          >
            {view.transactions.length === 0 ? (
              <p className="p-4 text-sm text-muted">
                Không có giao dịch trong tháng này.
                {view.months.length > 0 && <> Các tháng có dữ liệu: {view.months.slice(0, 6).map((m) => <button key={m} className="ml-1 underline" onClick={() => setMonth(m)}>{monthLabel(m)}</button>)}</>}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {view.transactions.map((t) => (
                  <TxRow key={t.id} t={t} />
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}

function TxRow({ t }: { t: AdminTx }) {
  const tone = t.transaction_type === 'INCOME' || t.transaction_type === 'DEBT_IN' ? 'income' : t.transaction_type === 'TRANSFER' ? 'neutral' : 'expense';
  const sign = tone === 'income' ? '+' : tone === 'expense' ? '−' : '';
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-2.5 text-sm">
      <div className="min-w-0">
        <div className="truncate font-medium">{t.title || t.category || TX_TYPE_LABEL[t.transaction_type] || t.transaction_type}</div>
        <div className="truncate text-xs text-muted">
          {dmy(t.transaction_date)}
          {t.transaction_time ? ` ${t.transaction_time}` : ''} · {t.category ?? TX_TYPE_LABEL[t.transaction_type] ?? ''} · {t.account_name}
          {t.to_account_name ? ` → ${t.to_account_name}` : ''}
          {t.counterparty ? ` · ${t.counterparty}` : ''}
        </div>
        {t.note && <div className="truncate text-xs text-muted">{t.note}</div>}
      </div>
      <span className={`num shrink-0 font-semibold ${tone === 'income' ? 'text-income' : tone === 'expense' ? 'text-expense' : 'text-ink'}`}>
        {sign}
        {vnd(t.amount)}
      </span>
    </li>
  );
}
