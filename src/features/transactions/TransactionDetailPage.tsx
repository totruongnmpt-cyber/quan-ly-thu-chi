import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Copy, Info, Pencil, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Card, ErrorBox, Loading, useConfirm } from '@/components/ui';
import { useAction } from '@/hooks/data';
import { api } from '@/lib/api';
import { dmy, TX_TYPE_LABEL, weekday } from '@/lib/format';
import type { Transaction } from '@/types';
import { AttachmentGallery } from './Attachments';
import { TxAmount, TxIcon, txTitle } from './TxRow';
import { useTxForm } from './TxFormProvider';

export function TransactionDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const openTx = useTxForm();
  const confirm = useConfirm();
  const q = useQuery({ queryKey: ['transaction', id], queryFn: () => api.get<Transaction>(`/transactions/${id}`) });
  const del = useAction(() => api.del(`/transactions/${id}`), { success: 'Đã xóa giao dịch', onSuccess: () => nav('/transactions') });
  const t = q.data;
  const linked = t && (t.debt_id || t.savings_goal_id);
  const rows: [string, React.ReactNode][] = t
    ? [
        ['Ngày giao dịch', `${weekday(t.transaction_date)}, ${dmy(t.transaction_date)}${t.transaction_time ? ' lúc ' + t.transaction_time : ''}`],
        ['Loại', TX_TYPE_LABEL[t.transaction_type]],
        ['Danh mục', t.category_name ?? '—'],
        ['Tài khoản', t.transfer_to_account_name ? `${t.account_name} → ${t.transfer_to_account_name}` : t.account_name],
        ['Đối tượng', t.counterparty || '—'],
        ['Ghi chú', t.note || '—'],
        ['Tạo lúc', new Date(t.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })],
        ['Cập nhật', new Date(t.updated_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })],
      ]
    : [];
  return (
    <div className="mx-auto max-w-2xl">
      <button className="btn-ghost -ml-2 mb-3" onClick={() => nav(-1)}>
        <ArrowLeft size={16} /> Quay lại
      </button>
      {q.isLoading && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {t && (
        <Card>
          <div className="flex flex-col items-center gap-2 border-b border-line pb-5 text-center">
            <TxIcon t={t} size={56} />
            <h1 className="font-serif text-xl font-semibold">{txTitle(t)}</h1>
            <TxAmount t={t} className="text-3xl font-semibold" />
            {t.is_demo ? <Badge tone="gold">DEMO</Badge> : null}
          </div>
          <dl className="divide-y divide-line/70">
            {rows.map(([k, v]) => (
              <div key={k} className="flex gap-4 py-3 text-sm">
                <dt className="w-32 shrink-0 text-muted">{k}</dt>
                <dd className="flex-1 whitespace-pre-wrap break-words">{v}</dd>
              </div>
            ))}
          </dl>
          {!!t.attachments?.length && (
            <div className="border-t border-line pt-4">
              <div className="label">Ảnh chứng từ ({t.attachments.length})</div>
              <AttachmentGallery items={t.attachments} />
            </div>
          )}
          {linked && (
            <p className="mt-4 flex gap-2 rounded-xl bg-gold/15 p-3 text-xs text-coffee">
              <Info size={16} className="shrink-0" />
              Giao dịch này gắn với {t.debt_id ? <Link className="underline" to="/debts">khoản công nợ</Link> : <Link className="underline" to="/savings">mục tiêu tiết kiệm</Link>}. Hãy sửa tại màn hình đó để số liệu luôn khớp.
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            {!linked && (
              <>
                <button className="btn-outline" onClick={() => openTx({ copyFrom: t })}>
                  <Copy size={16} /> Nhân bản
                </button>
                <button className="btn-outline" onClick={() => openTx({ edit: t })}>
                  <Pencil size={16} /> Sửa
                </button>
              </>
            )}
            <button
              className="btn-danger"
              onClick={async () => {
                if (await confirm({ title: 'Xóa giao dịch?', message: 'Số dư, báo cáo và ngân sách sẽ được tính lại. Ảnh chứng từ đi kèm vẫn được giữ trong bản sao lưu.', confirmText: 'Xóa', danger: true })) del.mutate();
              }}
            >
              <Trash2 size={16} /> Xóa
            </button>
          </div>
        </Card>
      )}
    </div>
  );
}
