import { ArrowLeftRight, HandCoins, Paperclip } from 'lucide-react';
import { IconBubble } from '@/components/Icon';
import { Badge, Money } from '@/components/ui';
import { txSign } from '@/lib/format';
import type { Transaction } from '@/types';

export function txTitle(t: Transaction) {
  if (t.title) return t.title;
  if (t.transaction_type === 'TRANSFER') return `Chuyển ${t.account_name} → ${t.transfer_to_account_name}`;
  return t.category_name ?? '(Không tiêu đề)';
}

export function TxIcon({ t, size = 38 }: { t: Transaction; size?: number }) {
  if (t.transaction_type === 'TRANSFER')
    return (
      <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" style={{ width: size, height: size }}>
        <ArrowLeftRight size={size / 2} />
      </span>
    );
  if (t.transaction_type === 'DEBT_IN' || t.transaction_type === 'DEBT_OUT')
    return (
      <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-gold/20 text-coffee" style={{ width: size, height: size }}>
        <HandCoins size={size / 2} />
      </span>
    );
  return <IconBubble name={t.category_icon} color={t.category_color} size={size} />;
}

export function TxAmount({ t, className }: { t: Transaction; className?: string }) {
  const s = txSign(t.transaction_type);
  return <Money value={s === 0 ? t.amount : s * t.amount} sign={s !== 0} type={s > 0 ? 'income' : s < 0 ? 'expense' : 'neutral'} className={className ?? 'font-semibold'} />;
}

export function TxRow({ t, onClick }: { t: Transaction; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-latte/40">
      <TxIcon t={t} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium">{txTitle(t)}</span>
          {t.attachment_count > 0 && <Paperclip size={12} className="shrink-0 text-muted" />}
          {t.is_demo ? <Badge tone="gold">DEMO</Badge> : null}
        </div>
        <div className="truncate text-[12px] text-muted">
          {t.transaction_type === 'TRANSFER' ? `${t.account_name} → ${t.transfer_to_account_name}` : `${t.category_name ?? 'Công nợ'} · ${t.account_name}`}
          {t.transaction_time ? ` · ${t.transaction_time}` : ''}
        </div>
      </div>
      <TxAmount t={t} className="text-sm font-semibold" />
    </button>
  );
}
