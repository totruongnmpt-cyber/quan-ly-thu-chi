import { useEffect, useState } from 'react';
import { Field, Modal, Money, MoneyInput, clsx } from '@/components/ui';
import { useAccounts, useAction } from '@/hooks/data';
import { api } from '@/lib/api';
import { todayVN, vnd } from '@/lib/format';

/** Điều chỉnh số dư: nhập số tiền thực tế đang có, app ghi phần chênh lệch thành một khoản thu hoặc chi. */
export function AdjustBalance({ accountId, onClose }: { accountId?: number; onClose: () => void }) {
  const { data: accounts = [] } = useAccounts();
  const [acc, setAcc] = useState<number | null>(accountId ?? null);
  const [actual, setActual] = useState<number | null>(null);
  const [date, setDate] = useState(todayVN());
  useEffect(() => {
    if (!acc && accounts.length) setAcc(accounts[0].id);
  }, [accounts, acc]);
  const a = accounts.find((x) => x.id === acc);
  const diff = a && actual !== null ? actual - a.balance : null;
  const save = useAction(() => api.post(`/accounts/${acc}/adjust`, { actual_balance: actual, date }), { success: 'Đã điều chỉnh số dư', onSuccess: onClose });
  return (
    <Modal
      open
      onClose={onClose}
      title="Điều chỉnh số dư"
      footer={
        <button className="btn-primary min-w-28" disabled={!a || actual === null || !diff || save.isPending} onClick={() => save.mutate(undefined)}>
          {save.isPending ? 'Đang lưu...' : 'Lưu'}
        </button>
      }
    >
      <div className="space-y-4">
        <Field label="Tài khoản">
          <div className="flex flex-wrap gap-1.5">
            {accounts.map((x) => (
              <button key={x.id} type="button" onClick={() => setAcc(x.id)} className={clsx('chip', acc === x.id && 'chip-active')}>
                <span className="h-2 w-2 rounded-full" style={{ background: x.color }} />
                {x.name}
              </button>
            ))}
          </div>
        </Field>
        {a && <p className="text-sm text-muted">Số dư trong app: <span className="font-semibold text-ink">{vnd(a.balance)}</span></p>}
        <Field label="Số dư thực tế đang có">
          <MoneyInput value={actual} onChange={setActual} autoFocus big />
        </Field>
        <Field label="Ngày điều chỉnh">
          <input type="date" className="input" value={date} max={todayVN()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {diff !== null && diff !== 0 && (
          <div className="rounded-2xl bg-latte/40 p-3 text-sm">
            Chênh lệch <Money value={diff} colored sign className="font-semibold" />. App sẽ ghi một khoản <b>{diff > 0 ? 'thu' : 'chi'}</b> {vnd(Math.abs(diff))} vào danh mục “Điều chỉnh số dư”.
          </div>
        )}
        {diff === 0 && <p className="text-sm text-income">Số dư đã khớp, không cần điều chỉnh.</p>}
      </div>
    </Modal>
  );
}
