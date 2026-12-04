import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bell,
  Bot,
  ChartPie,
  ChevronDown,
  Eye,
  Scale,
  LayoutGrid,
  EyeOff,
  HandCoins,
  LayoutDashboard,
  Lock,
  Minus,
  PiggyBank,
  Plus,
  Receipt,
  Repeat,
  Settings,
  Target,
  Wallet,
  Heart,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { clsx } from '@/components/ui';
import { useAction } from '@/hooks/data';
import { api } from '@/lib/api';
import { dmy } from '@/lib/format';
import { useTxForm } from '@/features/transactions/TxFormProvider';
import { SyncButton } from '@/features/sync/Sync';
import { AdjustBalance } from '@/features/accounts/AdjustBalance';
import { IosInstallHint } from '@/features/sync/IosInstallHint';
import { FallingDecor } from '@/features/dashboard/FallingDecor';
import { BackgroundDecor } from './BackgroundDecor';
import { useSession } from './session';
import { PageTitleProvider, usePageTitle } from './pageTitle';
import { APP_NAME, APP_SHORT, APP_TAGLINE } from './themes';
import { Avatar } from '@/features/profile/Photos';

const NAV = [
  { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/transactions', label: 'Giao dịch', icon: Receipt },
  { to: '/accounts', label: 'Tài khoản & Ví', icon: Wallet },
  { to: '/budgets', label: 'Ngân sách', icon: Target },
  { to: '/savings', label: 'Mục tiêu tiết kiệm', icon: PiggyBank },
  { to: '/debts', label: 'Công nợ', icon: HandCoins },
  { to: '/recurring', label: 'Giao dịch định kỳ', icon: Repeat },
  { to: '/reports', label: 'Báo cáo tài chính', icon: ChartPie },
  { to: '/assistant', label: 'Trợ lý tài chính', icon: Bot },
  { to: '/settings', label: 'Cài đặt', icon: Settings },
];

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  const openTx = useTxForm();
  const loc = useLocation();
  const [txOpen, setTxOpen] = useState(loc.pathname.startsWith('/transactions'));
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.map((n) =>
        n.to === '/transactions' ? (
          <div key={n.to}>
            <div className="flex items-center">
              <NavLink to={n.to} onClick={onNavigate} className={({ isActive }) => clsx('flex flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition', isActive ? 'bg-white/15 font-semibold text-white' : 'text-white/75 hover:bg-white/10 hover:text-white')}>
                <n.icon size={18} strokeWidth={1.8} /> {n.label}
              </NavLink>
              <button className="rounded-lg p-2 text-white/60 hover:text-white" onClick={() => setTxOpen(!txOpen)} aria-label="Mở rộng">
                <ChevronDown size={16} className={clsx('transition', txOpen && 'rotate-180')} />
              </button>
            </div>
            {txOpen && (
              <div className="ml-9 flex flex-col gap-0.5 border-l border-white/15 py-1 pl-2">
                <NavLink to="/transactions" end onClick={onNavigate} className="rounded-lg px-2 py-1.5 text-[13px] text-white/70 hover:text-white">
                  Tất cả giao dịch
                </NavLink>
                <button onClick={() => (openTx({ type: 'INCOME' }), onNavigate?.())} className="rounded-lg px-2 py-1.5 text-left text-[13px] text-white/70 hover:text-white">
                  Thêm khoản thu
                </button>
                <button onClick={() => (openTx({ type: 'EXPENSE' }), onNavigate?.())} className="rounded-lg px-2 py-1.5 text-left text-[13px] text-white/70 hover:text-white">
                  Thêm khoản chi
                </button>
                <button onClick={() => (openTx({ type: 'TRANSFER' }), onNavigate?.())} className="rounded-lg px-2 py-1.5 text-left text-[13px] text-white/70 hover:text-white">
                  Chuyển tiền
                </button>
                <NavLink to="/debts?new=RECEIVABLE" onClick={onNavigate} className="rounded-lg px-2 py-1.5 text-[13px] text-white/70 hover:text-white">
                  Cho vay / Đi vay
                </NavLink>
              </div>
            )}
          </div>
        ) : (
          <NavLink key={n.to} to={n.to} end={n.end} onClick={onNavigate} className={({ isActive }) => clsx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition', isActive ? 'bg-white/15 font-semibold text-white' : 'text-white/75 hover:bg-white/10 hover:text-white')}>
            <n.icon size={18} strokeWidth={1.8} /> {n.label}
          </NavLink>
        ),
      )}
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-3 px-2">
      <Avatar size={46} />
      <div className="min-w-0">
        <div className="font-serif text-[17px] font-semibold leading-tight text-white">{APP_NAME}</div>
        <div className="text-[10px] italic text-gold/90">{APP_TAGLINE}</div>
      </div>
    </div>
  );
}

function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col gap-6 overflow-y-auto bg-deep px-4 py-6 lg:flex">
      <Brand />
      <NavItems />
      <div className="mt-auto rounded-2xl bg-white/10 p-4 text-[12px] leading-relaxed text-white/80">
        <span className="font-serif text-sm text-gold">Lời nhắn nhỏ</span>
        <p className="mt-1">Ghi lại ngay sau khi chi tiêu, chỉ mất 5 giây mà cuối tháng nhẹ cả đầu.</p>
      </div>
    </aside>
  );
}

interface Notif {
  id: number;
  title: string;
  message: string;
  notification_type: string;
  link: string | null;
  is_read: number;
  created_at: string;
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => api.get<{ items: Notif[]; unread: number }>('/notifications'), refetchInterval: 5 * 60000 });
  const read = useAction((id?: number) => api.post('/notifications/read', { id }));
  return (
    <div className="relative">
      <button className="btn-ghost relative h-10 w-10 rounded-full p-0" onClick={() => setOpen(!open)} aria-label="Thông báo">
        <Bell size={19} />
        {!!q.data?.unread && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-expense px-1 text-[10px] font-bold text-white">{q.data.unread}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="animate-fade absolute right-0 z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="font-serif text-base font-semibold">Thông báo</span>
              {!!q.data?.unread && (
                <button className="text-xs text-primary" onClick={() => read.mutate(undefined)}>
                  Đánh dấu đã đọc
                </button>
              )}
            </div>
            <div className="max-h-[60vh] overflow-y-auto">
              {!q.data?.items.length && <p className="p-6 text-center text-sm text-muted">Chưa có thông báo nào.</p>}
              {q.data?.items.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    if (!n.is_read) read.mutate(n.id);
                    setOpen(false);
                    if (n.link) nav(n.link);
                  }}
                  className={clsx('block w-full border-b border-line/60 px-4 py-3 text-left hover:bg-latte/30', !n.is_read && 'bg-rose/10')}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {!n.is_read && <span className="h-2 w-2 rounded-full bg-expense" />}
                    {n.title}
                  </div>
                  <p className="mt-0.5 text-[13px] text-muted">{n.message}</p>
                  <p className="mt-1 text-[11px] text-muted/80">{dmy(n.created_at.slice(0, 10))}</p>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const TAB_ROOTS = ['/', '/accounts', '/reports', '/more'];
const FALLBACK_TITLE: Record<string, string> = { '/more': 'Tiện ích' };

function Header() {
  const { status, settings, lock } = useSession();
  const hide = settings.hide_amounts === 'true';
  const toggleHide = useAction(() => api.put('/settings', { hide_amounts: !hide }), {});
  const { refresh } = useSession();
  const loc = useLocation();
  const nav = useNavigate();
  const title = usePageTitle() ?? FALLBACK_TITLE[loc.pathname] ?? (loc.pathname.startsWith('/transactions/') ? 'Chi tiết giao dịch' : '');
  const isHome = loc.pathname === '/';
  const isRoot = TAB_ROOTS.includes(loc.pathname);
  const back = () => (window.history.state?.idx > 0 ? nav(-1) : nav('/more'));
  return (
    <header className="safe-top sticky top-0 z-20 border-b border-line/70 bg-cream/90 backdrop-blur-md">
      <div className="flex h-14 items-center gap-1 px-2 md:px-4 lg:h-16 lg:px-6">
        {/* Điện thoại: thanh tiêu đề kiểu ứng dụng */}
        <div className="flex min-w-0 flex-1 items-center gap-2 lg:hidden">
          {isHome ? (
            <Link to="/more" className="flex min-w-0 items-center gap-2 pl-2">
              <Avatar size={34} ring={false} />
              <span className="relative truncate pb-0.5 text-[17px] font-bold text-deep dark:text-ink">
                {APP_SHORT}
                <span className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-gradient-to-r from-primary to-primary/0" />
              </span>
              <Heart size={16} className="shrink-0 text-primary" strokeWidth={2.4} />
            </Link>
          ) : (
            <>
              {!isRoot && (
                <button className="btn-ghost h-10 w-10 shrink-0 rounded-full p-0" onClick={back} aria-label="Quay lại">
                  <ArrowLeft size={21} />
                </button>
              )}
              <h1 className={clsx('truncate text-[17px] font-semibold text-deep dark:text-ink', isRoot && 'pl-2')}>{title}</h1>
            </>
          )}
        </div>
        {/* Máy tính */}
        <div className="hidden min-w-0 flex-1 items-center gap-2 text-sm text-muted lg:flex">
          Xin chào, <span className="font-semibold text-ink">{status?.profile?.display_name}</span>
        </div>
        <div className="flex items-center">
          <div id="appbar-actions" className="contents" />
          <button className="btn-ghost h-10 w-10 rounded-full p-0" title={hide ? 'Hiện số tiền' : 'Ẩn số tiền'} aria-label={hide ? 'Hiện số tiền' : 'Ẩn số tiền'} onClick={() => toggleHide.mutateAsync().then(() => refresh())}>
            {hide ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
          <SyncButton />
          <Notifications />
          <button className="btn-ghost h-10 w-10 rounded-full p-0" title="Khóa ứng dụng" aria-label="Khóa ứng dụng" onClick={lock}>
            <Lock size={19} />
          </button>
        </div>
      </div>
    </header>
  );
}

function BottomNav() {
  const [fab, setFab] = useState(false);
  const openTx = useTxForm();
  const item = (to: string, label: string, Icon: typeof LayoutDashboard, end = false) => (
    <NavLink to={to} end={end} className={({ isActive }) => clsx('group flex flex-1 flex-col items-center gap-0.5 pb-1 pt-2 text-[11px] font-medium', isActive ? 'text-deep dark:text-ink' : 'text-muted')}>
      {({ isActive }) => (
        <>
          <span className={clsx('flex h-8 w-14 items-center justify-center rounded-full transition-colors', isActive ? 'text-primary' : 'group-active:bg-latte/60')}>
            <Icon size={22} strokeWidth={isActive ? 2.3 : 1.8} />
          </span>
          <span className={clsx(isActive && 'font-semibold text-primary')}>{label}</span>
          <span className={clsx('h-[3px] w-8 rounded-full', isActive ? 'bg-primary' : 'bg-transparent')} />
        </>
      )}
    </NavLink>
  );
  const nav = useNavigate();
  const [adjust, setAdjust] = useState(false);
  const quick = (label: string, Icon: typeof Plus, tone: string, type: 'INCOME' | 'EXPENSE' | 'TRANSFER' | (() => void)) => (
    <button
      onClick={() => {
        setFab(false);
        if (typeof type === 'function') type();
        else openTx({ type });
      }}
      className="flex items-center gap-3 rounded-full bg-surface py-2 pl-2 pr-5 text-sm font-medium shadow-pop"
    >
      <span className={clsx('rounded-full p-2 text-white', tone)}>
        <Icon size={18} />
      </span>
      {label}
    </button>
  );
  return (
    <>
      {fab && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setFab(false)}>
          <div className="animate-fade absolute inset-0 bg-deep/30" />
          <div className="animate-sheet absolute bottom-24 left-1/2 flex -translate-x-1/2 flex-col items-stretch gap-2">
            {quick('Khoản chi', Minus, 'bg-expense', 'EXPENSE')}
            {quick('Khoản thu', Plus, 'bg-income', 'INCOME')}
            {quick('Chuyển tiền', ArrowLeftRight, 'bg-primary', 'TRANSFER')}
            {quick('Cho vay', HandCoins, 'bg-[#3A7570]', () => nav('/debts?new=RECEIVABLE'))}
            {quick('Đi vay', HandCoins, 'bg-coffee', () => nav('/debts?new=PAYABLE'))}
            {quick('Điều chỉnh số dư', Scale, 'bg-gold', () => setAdjust(true))}
          </div>
        </div>
      )}
      {adjust && <AdjustBalance onClose={() => setAdjust(false)} />}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-surface/95 shadow-[0_-4px_20px_rgb(0_0_0/0.04)] backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-lg items-end">
          {item('/', 'Tổng quan', LayoutDashboard, true)}
          {item('/accounts', 'Tài khoản', Wallet)}
          <div className="flex flex-1 flex-col items-center gap-1 pb-1.5 text-[11px] font-medium text-muted">
            <button onClick={() => setFab(!fab)} className={clsx('-mt-6 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-gradient-to-b from-primary to-deep text-white shadow-[0_8px_20px_-4px_rgb(var(--c-primary)/0.55),inset_0_2px_0_rgb(255_255_255/0.25)] ring-[5px] ring-surface transition active:scale-95', fab && 'rotate-45')} aria-label="Ghi chép nhanh">
              <Plus size={28} />
            </button>
            Ghi chép
          </div>
          {item('/reports', 'Báo cáo', ChartPie)}
          {item('/more', 'Khác', LayoutGrid)}
        </div>
      </nav>
    </>
  );
}

export function Layout({ children }: { children?: ReactNode }) {
  const loc = useLocation();
  const { settings } = useSession();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  return (
    <PageTitleProvider>
      <div className="min-h-dvh">
        <BackgroundDecor theme={settings.theme} />
        <FallingDecor theme={settings.theme} />
        <Sidebar />
        <div className="lg:pl-64">
          <Header />
          <main key={loc.pathname} className="animate-page mx-auto max-w-7xl px-4 pb-28 pt-4 md:px-6 lg:pb-10 lg:pt-6">
            <IosInstallHint />
            {children ?? <Outlet />}
          </main>
        </div>
        <BottomNav />
      </div>
    </PageTitleProvider>
  );
}
