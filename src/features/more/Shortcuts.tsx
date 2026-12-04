import {
  Bot,
  CalendarDays,
  ChartPie,
  Database,
  FolderTree,
  HandCoins,
  ImagePlus,
  LayoutGrid,
  Lock,
  Palette,
  PiggyBank,
  Receipt,
  Repeat,
  Scale,
  UsersRound,
  Target,
  Upload,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { clsx } from '@/components/ui';

export interface Shortcut {
  to: string;
  label: string;
  icon: LucideIcon;
  /** màu nền ô icon (tông pastel) và màu icon */
  bg: string;
  fg: string;
}

const S = (to: string, label: string, icon: LucideIcon, bg: string, fg: string): Shortcut => ({ to, label, icon, bg, fg });

export const MAIN_SHORTCUTS: Shortcut[] = [
  S('/accounts', 'Tài khoản & ví', Wallet, '#D6F2E2', '#138A50'),
  S('/savings', 'Tiết kiệm', PiggyBank, '#FDDDE3', '#E0456A'),
  S('/budgets', 'Hạn mức chi', Target, '#FCEBC9', '#D9861A'),
  S('/transactions', 'Giao dịch', Receipt, '#D3F1EA', '#0F8A6E'),
  S('/debts', 'Cho vay / Đi vay', HandCoins, '#D5EEF4', '#1E8EA6'),
  S('/recurring', 'Định kỳ', Repeat, '#FBE7C6', '#C9820E'),
  S('/reports?tab=calendar', 'Lịch thu chi', CalendarDays, '#D8F0E2', '#16935A'),
  S('/more', 'Tất cả', LayoutGrid, '#E6E0FA', '#6E55D8'),
];

export const MORE_GROUPS: { title: string; items: Shortcut[] }[] = [
  {
    title: 'Quản lý tiền',
    items: [MAIN_SHORTCUTS[0], MAIN_SHORTCUTS[3], MAIN_SHORTCUTS[2], MAIN_SHORTCUTS[1], MAIN_SHORTCUTS[4], MAIN_SHORTCUTS[5]],
  },
  {
    title: 'Báo cáo & gợi ý',
    items: [
      S('/reports', 'Báo cáo', ChartPie, '#FCEBC9', '#D9861A'),
      S('/reports?tab=networth', 'Tài chính hiện tại', Scale, '#D5EEF4', '#1E8EA6'),
      S('/reports?tab=counterparty', 'Đối tượng thu/chi', UsersRound, '#E6E0FA', '#6E55D8'),
      MAIN_SHORTCUTS[6],
      S('/reports?tab=recap', 'Tổng kết tháng', CalendarDays, '#FDDDE3', '#E0456A'),
      S('/assistant', 'Trợ lý tài chính', Bot, '#D6F2E2', '#138A50'),
    ],
  },
  {
    title: 'Cá nhân hóa & dữ liệu',
    items: [
      S('/settings?tab=general', 'Ảnh & giao diện', Palette, '#FDDDE3', '#E0456A'),
      S('/settings?tab=categories', 'Hạng mục thu chi', FolderTree, '#E6E0FA', '#6E55D8'),
      S('/settings?tab=security', 'Bảo mật', Lock, '#E3E9E6', '#46594F'),
      S('/settings?tab=import', 'Nhập từ Excel', Upload, '#DCE8FB', '#3A6FD0'),
      S('/settings?tab=data', 'Sao lưu & đồng bộ', Database, '#D5EEF4', '#1E8EA6'),
      S('/settings?tab=general', 'Đổi ảnh bìa', ImagePlus, '#FBE7C6', '#C9820E'),
    ],
  },
];

export function ShortcutGrid({ items, className }: { items: Shortcut[]; className?: string }) {
  return (
    <div className={clsx('grid grid-cols-4 gap-x-2 gap-y-4', className)}>
      {items.map((s) => (
        <Link key={s.to + s.label} to={s.to} className="group flex flex-col items-center gap-1.5 text-center">
          <span className="sc-ico glossy flex h-12 w-12 items-center justify-center rounded-[18px] transition group-hover:-translate-y-0.5 group-active:scale-95 md:h-14 md:w-14" style={{ background: `linear-gradient(160deg, #fff 0%, ${s.bg} 55%, color-mix(in srgb, ${s.bg} 80%, ${s.fg}) 100%)`, color: s.fg, ['--glow' as string]: `color-mix(in srgb, ${s.fg} 45%, transparent)` }}>
            <s.icon size={24} strokeWidth={2.1} fill={s.fg} fillOpacity={0.16} />
          </span>
          <span className="text-[11.5px] font-medium leading-tight text-ink">{s.label}</span>
        </Link>
      ))}
    </div>
  );
}
