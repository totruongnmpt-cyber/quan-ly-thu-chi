import { AlertTriangle, CheckCircle2, Download, Upload } from 'lucide-react';
import { useState } from 'react';
import { Badge, Card, Field, Money, Spinner, useToast } from '@/components/ui';
import { useAccounts, useAction } from '@/hooks/data';
import { api, download } from '@/lib/api';
import { dmy, TX_TYPE_LABEL } from '@/lib/format';

interface Parsed {
  headers: string[];
  rows: string[][];
  mapping: Record<string, number>;
  total: number;
}
interface RowResult {
  row: number;
  ok: boolean;
  errors: string[];
  duplicate: boolean;
  data?: { transaction_type: string; transaction_date: string; amount: number; account_name: string; category_name: string | null; title: string };
}

const FIELDS = [
  { key: 'date', label: 'Ngày *' },
  { key: 'amount', label: 'Số tiền *' },
  { key: 'type', label: 'Loại (Thu/Chi/Chuyển tiền)' },
  { key: 'title', label: 'Nội dung' },
  { key: 'category', label: 'Danh mục' },
  { key: 'account', label: 'Tài khoản' },
  { key: 'to_account', label: 'Tài khoản nhận' },
  { key: 'counterparty', label: 'Đối tượng' },
  { key: 'note', label: 'Ghi chú' },
];

export function ImportWizard() {
  const { data: accounts = [] } = useAccounts();
  const toast = useToast();
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [mapping, setMapping] = useState<Record<string, number | undefined>>({});
  const [defaultAcc, setDefaultAcc] = useState<number | null>(null);
  const [results, setResults] = useState<RowResult[] | null>(null);
  const [skipDup, setSkipDup] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ imported: number; skipped_duplicates: number; errors: RowResult[]; batch_id: string } | null>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setResults(null);
    setDone(null);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const data = await api.upload<any>('/import/parse', fd);
      setParsed(data);
      setMapping(data.mapping);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const req = () => ({ rows: parsed!.rows, mapping, default_account_id: defaultAcc ?? accounts[0]?.id });
  const validate = async () => {
    setBusy(true);
    try {
      setResults(await api.post<RowResult[]>('/import/validate', req()));
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const commit = useAction(() => api.post<{ imported: number; skipped_duplicates: number; errors: RowResult[]; batch_id: string; rejected: boolean }>('/import/commit', { ...req(), mode: 'valid_only', skip_duplicates: skipDup }), {
    success: (r) => `Đã nhập ${r.imported} giao dịch`,
    onSuccess: (r) => {
      setDone(r);
      setResults(null);
      setParsed(null);
    },
  });
  const undo = useAction(() => api.post<{ removed: number }>('/import/undo', { batch_id: done!.batch_id }), { success: (r) => `Đã hoàn tác ${r.removed} giao dịch`, onSuccess: () => setDone(null) });

  const okCount = results?.filter((r) => r.ok && !(skipDup && r.duplicate)).length ?? 0;
  const errCount = results?.filter((r) => !r.ok).length ?? 0;
  const dupCount = results?.filter((r) => r.ok && r.duplicate).length ?? 0;
  const total = results?.filter((r) => r.ok && !(skipDup && r.duplicate)).reduce((s, r) => s + (r.data?.amount ?? 0), 0) ?? 0;

  return (
    <Card title="Nhập giao dịch từ CSV / Excel">
      <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-muted">
        <li>Tải file mẫu, điền dữ liệu (ngày dạng dd/MM/yyyy, số tiền là số nguyên đồng).</li>
        <li>Chọn file, kiểm tra ánh xạ cột, bấm “Kiểm tra dữ liệu”.</li>
        <li>Xem trước, sau đó xác nhận nhập. Có thể hoàn tác cả lần nhập.</li>
      </ol>
      <div className="mb-4 flex flex-wrap gap-2">
        <button className="btn-outline btn-sm" onClick={() => download('/import/template?format=xlsx')}>
          <Download size={14} /> Mẫu Excel
        </button>
        <button className="btn-outline btn-sm" onClick={() => download('/import/template?format=csv')}>
          <Download size={14} /> Mẫu CSV
        </button>
        <label className="btn-primary btn-sm cursor-pointer">
          {busy ? <Spinner className="text-white" /> : <Upload size={14} />} Chọn file
          <input type="file" accept=".csv,.xlsx" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>

      {done && (
        <div className="mb-4 rounded-xl bg-income/10 p-3 text-sm">
          <div className="flex items-center gap-2 font-semibold text-income">
            <CheckCircle2 size={16} /> Đã nhập {done.imported} giao dịch
          </div>
          <div className="mt-1 text-muted">
            Bỏ qua {done.skipped_duplicates} dòng trùng, {done.errors.length} dòng lỗi.
          </div>
          <button className="btn-outline btn-sm mt-2" onClick={() => undo.mutate()}>
            Hoàn tác lần nhập này
          </button>
        </div>
      )}

      {parsed && (
        <div className="space-y-4">
          <p className="text-sm">
            File có <b>{parsed.total}</b> dòng dữ liệu. Ánh xạ cột:
          </p>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {FIELDS.map((f) => (
              <Field key={f.key} label={f.label}>
                <select className="input h-9 text-sm" value={mapping[f.key] ?? ''} onChange={(e) => { setMapping({ ...mapping, [f.key]: e.target.value === '' ? undefined : Number(e.target.value) }); setResults(null); }}>
                  <option value="">(không dùng)</option>
                  {parsed.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
            <Field label="Tài khoản mặc định (khi dòng không ghi)">
              <select className="input h-9 text-sm" value={defaultAcc ?? accounts[0]?.id ?? ''} onChange={(e) => setDefaultAcc(Number(e.target.value))}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <button className="btn-primary" onClick={validate} disabled={busy || mapping.date === undefined || mapping.amount === undefined}>
            Kiểm tra dữ liệu
          </button>
        </div>
      )}

      {results && (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge tone="income">{okCount} dòng sẽ nhập</Badge>
            <Badge tone="expense">{errCount} dòng lỗi</Badge>
            <Badge tone="warning">{dupCount} dòng có thể trùng</Badge>
            <span className="text-muted">
              Tổng tiền sẽ nhập: <Money value={total} className="font-semibold text-ink" />
            </span>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={skipDup} onChange={(e) => setSkipDup(e.target.checked)} /> Bỏ qua các dòng có khả năng trùng với dữ liệu đã có
          </label>
          <div className="max-h-80 overflow-auto rounded-xl border border-line">
            <table className="w-full min-w-[640px] text-xs">
              <thead className="sticky top-0 bg-latte text-left">
                <tr>
                  <th className="p-2">Dòng</th>
                  <th className="p-2">Ngày</th>
                  <th className="p-2">Loại</th>
                  <th className="p-2">Nội dung</th>
                  <th className="p-2">Danh mục</th>
                  <th className="p-2">Tài khoản</th>
                  <th className="p-2 text-right">Số tiền</th>
                  <th className="p-2">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {results.map((r) => (
                  <tr key={r.row} className={!r.ok ? 'bg-expense/5' : r.duplicate ? 'bg-warning/10' : ''}>
                    <td className="p-2">{r.row}</td>
                    {r.data ? (
                      <>
                        <td className="p-2">{dmy(r.data.transaction_date)}</td>
                        <td className="p-2">{TX_TYPE_LABEL[r.data.transaction_type]}</td>
                        <td className="p-2">{r.data.title}</td>
                        <td className="p-2">{r.data.category_name ?? '—'}</td>
                        <td className="p-2">{r.data.account_name}</td>
                        <td className="p-2 text-right">
                          <Money value={r.data.amount} />
                        </td>
                        <td className="p-2">{r.duplicate ? 'Có thể trùng' : 'Hợp lệ'}</td>
                      </>
                    ) : (
                      <td className="p-2 text-expense" colSpan={7}>
                        <AlertTriangle size={12} className="mr-1 inline" />
                        {r.errors.join('; ')}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted">Các dòng hợp lệ được ghi trong một lần (transaction): hoặc ghi đủ, hoặc không ghi gì. Dòng lỗi được bỏ qua và liệt kê ở trên.</p>
          <button className="btn-primary" disabled={!okCount || commit.isPending} onClick={() => commit.mutate()}>
            Nhập {okCount} giao dịch
          </button>
        </div>
      )}
    </Card>
  );
}
