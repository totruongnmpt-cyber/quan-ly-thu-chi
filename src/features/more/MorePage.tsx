import { Settings } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSession } from '@/app/session';
import { APP_NAME } from '@/app/themes';
import { Card } from '@/components/ui';
import { Avatar } from '@/features/profile/Photos';
import { MORE_GROUPS, ShortcutGrid } from './Shortcuts';

/** Trang "Khác": mọi tiện ích dạng lưới icon, dễ bấm trên điện thoại. */
export function MorePage() {
  const { status } = useSession();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/settings?tab=general" className="card flex items-center gap-3 p-4">
        <Avatar size={56} />
        <div className="min-w-0 flex-1">
          <div className="font-serif text-lg font-semibold">{status?.profile?.display_name}</div>
          <div className="text-xs text-muted">{APP_NAME} · đổi ảnh, màu sắc, tên hiển thị</div>
        </div>
        <Settings size={20} className="text-muted" />
      </Link>
      {MORE_GROUPS.map((g) => (
        <Card key={g.title} title={g.title}>
          <ShortcutGrid items={g.items} />
        </Card>
      ))}
    </div>
  );
}
