import { useQuery } from '@tanstack/react-query';
import { DatabaseBackup, Download, FlaskConical, HardDriveDownload, KeyRound, Lock, Moon, Palette, RotateCcw, Upload } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSession } from '@/app/session';
import { THEMES } from '@/app/themes';
import { Card, Field, PageHeader, TabBar, Spinner, clsx, useConfirm, useToast } from '@/components/ui';
import { useAction } from '@/hooks/data';
import { api, download } from '@/lib/api';
import { CategoriesManager } from '@/features/categories/CategoriesManager';
import { ImportWizard } from './ImportWizard';
import { SyncCard } from '@/features/sync/Sync';
import { PhotoSettings } from '@/features/profile/Photos';

const TABS = [
  { id: 'general', label: 'Cá nhân & giao diện' },
  { id: 'security', label: 'Bảo mật' },
  { id: 'categories', label: 'Danh mục' },
  { id: 'import', label: 'Nhập dữ liệu' },
  { id: 'data', label: 'Xuất & sao lưu' },
];

export function SettingsPage() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'general';
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Cài đặt" />
      <TabBar tabs={TABS} value={tab} onChange={(id) => setSp({ tab: id }, { replace: true })} />
      {tab === 'general' && <General />}
      {tab === 'security' && <Security />}
      {tab === 'categories' && <CategoriesManager />}
      {tab === 'import' && <ImportWizard />}
      {tab === 'data' && <DataTab />}
    </div>
  );
}

function General() {
  const { status, settings, refresh } = useSession();
  const [name, setName] = useState(status?.profile?.display_name ?? '');
  const save = useAction((body: object) => api.put('/settings', body), { onSuccess: () => refresh() });
  return (
    <div className="space-y-5">
      <Card title="Thông tin cá nhân">
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Tên hiển thị" className="min-w-[220px] flex-1">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </Field>
          <button className="btn-primary" disabled={!name.trim()} onClick={() => save.mutate({ display_name: name })}>
            Lưu
          </button>
        </div>
        <p className="mt-2 text-[11px] text-muted">Đơn vị tiền: VND (đồng). Múi giờ: Asia/Ho_Chi_Minh. Định dạng ngày: dd/MM/yyyy.</p>
      </Card>
      <Card title="Ảnh cá nhân">
        <PhotoSettings />
      </Card>
      <Card title={<h2 className="section-title flex items-center gap-2"><Palette size={18} /> Màu sắc cá nhân hóa</h2>}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {THEMES.map((t) => (
            <button key={t.id} onClick={() => save.mutate({ theme: t.id })} className={clsx('flex items-center gap-3 rounded-2xl border p-3 text-left text-sm transition', (settings.theme ?? 'thao') === t.id ? 'border-ink shadow-card' : 'border-line hover:border-primary/40')}>
              <span className="h-9 w-9 rounded-full" style={{ background: t.color }} />
              {t.name}
            </button>
          ))}
        </div>
        <label className="mt-4 flex items-center gap-3 text-sm">
          <input type="checkbox" checked={settings.dark_mode === 'true'} onChange={(e) => save.mutate({ dark_mode: e.target.checked })} />
          <Moon size={16} /> Chế độ tối
        </label>
        <label className="mt-2 flex items-center gap-3 text-sm">
          <input type="checkbox" checked={settings.hide_amounts === 'true'} onChange={(e) => save.mutate({ hide_amounts: e.target.checked })} />
          Ẩn số tiền khi mở ứng dụng nơi công cộng (bấm biểu tượng con mắt để bật/tắt nhanh)
        </label>
      </Card>
      <DemoCard />
    </div>
  );
}

function Security() {
  const { settings, refresh, lock } = useSession();
  const [oldPw, setOld] = useState('');
  const [newPw, setNew] = useState('');
  const [newPw2, setNew2] = useState('');
  const toast = useToast();
  const save = useAction((body: object) => api.put('/settings', body), { success: 'Đã lưu', onSuccess: () => refresh() });
  const change = useAction(() => api.post('/auth/change-password', { old_password: oldPw, new_password: newPw }), {
    success: 'Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.',
    onSuccess: () => {
      setOld('');
      setNew('');
      setNew2('');
    },
  });
  return (
    <div className="space-y-5">
      <Card title={<h2 className="section-title flex items-center gap-2"><Lock size={18} /> Tự động khóa</h2>}>
        <p className="mb-3 text-sm text-muted">Ứng dụng tự khóa khi không thao tác trong khoảng thời gian dưới đây. Cần nhập lại mật khẩu để mở.</p>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['1', '1 phút'],
            ['5', '5 phút'],
            ['15', '15 phút'],
            ['30', '30 phút'],
            ['60', '1 giờ'],
            ['0', 'Không tự khóa'],
          ].map(([v, l]) => (
            <button key={v} className={clsx('chip', (settings.auto_lock_minutes ?? '15') === v && 'chip-active')} onClick={() => save.mutate({ auto_lock_minutes: v })}>
              {l}
            </button>
          ))}
        </div>
        <button className="btn-outline btn-sm mt-4" onClick={lock}>
          <Lock size={14} /> Khóa ngay
        </button>
      </Card>
      <Card title={<h2 className="section-title flex items-center gap-2"><KeyRound size={18} /> Đổi mật khẩu / PIN</h2>}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Mật khẩu hiện tại">
            <input type="password" className="input" value={oldPw} onChange={(e) => setOld(e.target.value)} autoComplete="current-password" />
          </Field>
          <Field label="Mật khẩu mới" hint="Tối thiểu 6 ký tự">
            <input type="password" className="input" value={newPw} onChange={(e) => setNew(e.target.value)} autoComplete="new-password" />
          </Field>
          <Field label="Nhập lại mật khẩu mới">
            <input type="password" className="input" value={newPw2} onChange={(e) => setNew2(e.target.value)} autoComplete="new-password" />
          </Field>
        </div>
        <button className="btn-primary mt-3" disabled={!oldPw || newPw.length < 6 || change.isPending} onClick={() => (newPw !== newPw2 ? toast('Hai lần nhập mật khẩu mới chưa khớp', 'error') : change.mutate())}>
          Đổi mật khẩu
        </button>
      </Card>
      <Card title="Cách ứng dụng bảo vệ dữ liệu">
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li>Dữ liệu lưu trong file SQLite trên máy bạn; chỉ máy chủ cục bộ của ứng dụng đọc/ghi file này.</li>
          <li>Mật khẩu được băm bằng scrypt, không lưu dạng chữ thường. Phiên đăng nhập dùng cookie HttpOnly.</li>
          <li>Sai mật khẩu 5 lần sẽ bị chặn tạm thời, thời gian chặn tăng dần.</li>
          <li>Không lưu số thẻ, CVV, mật khẩu hay thông tin đăng nhập ngân hàng. Không gửi dữ liệu ra dịch vụ bên ngoài.</li>
          <li>Ảnh chứng từ chỉ xem được khi đã đăng nhập.</li>
        </ul>
      </Card>
    </div>
  );
}

function DemoCard() {
  const q = useQuery({ queryKey: ['settings'], queryFn: () => api.get<{ has_demo: boolean }>('/settings') });
  const confirm = useConfirm();
  const seed = useAction(() => api.post('/demo/seed'), { success: 'Đã tạo dữ liệu DEMO' });
  const clear = useAction(() => api.post<{ transactions: number; accounts: number }>('/demo/clear', { confirm: true }), { success: (r) => `Đã xóa ${r.accounts} tài khoản và ${r.transactions} giao dịch DEMO` });
  return (
    <Card title={<h2 className="section-title flex items-center gap-2"><FlaskConical size={18} /> Dữ liệu DEMO</h2>}>
      <p className="mb-3 text-sm text-muted">Tạo bộ dữ liệu mẫu để xem thử các tính năng. Mọi bản ghi có nhãn DEMO và có thể xóa toàn bộ bất cứ lúc nào. Dữ liệu thật của bạn không bị ảnh hưởng.</p>
      {q.data?.has_demo ? (
        <button
          className="btn-danger btn-sm"
          disabled={clear.isPending}
          onClick={async () => {
            if (await confirm({ title: 'Xóa toàn bộ dữ liệu DEMO?', message: 'Xóa mọi tài khoản DEMO và mọi giao dịch nằm trong các tài khoản đó (kể cả giao dịch bạn tự thêm vào tài khoản DEMO).', danger: true, confirmText: 'Xóa DEMO' })) clear.mutate();
          }}
        >
          Xóa toàn bộ DEMO
        </button>
      ) : (
        <button className="btn-outline btn-sm" disabled={seed.isPending} onClick={() => seed.mutate()}>
          {seed.isPending ? <Spinner /> : null} Tạo dữ liệu DEMO
        </button>
      )}
    </Card>
  );
}

function DataTab() {
  const confirm = useConfirm();
  const toast = useToast();
  const { refresh } = useSession();
  const backups = useQuery({ queryKey: ['backups'], queryFn: () => api.get<{ name: string; size: number; created_at: string }[]>('/backup') });
  const create = useAction(() => api.post<{ name: string }>('/backup'), { success: (r) => `Đã tạo ${r.name}` });
  const restoreLocal = useAction((name: string) => api.post<{ safety_backup: string }>('/backup/restore-local', { name, confirm: 'KHOI PHUC' }), {
    success: (r) => `Khôi phục thành công. Dữ liệu trước đó đã lưu ở ${r.safety_backup}`,
    onSuccess: () => refresh(),
  });
  const [uploading, setUploading] = useState(false);
  const restoreFile = async (f: File | undefined) => {
    if (!f) return;
    if (!(await confirm({ title: 'Khôi phục từ file?', message: `Toàn bộ dữ liệu hiện tại sẽ bị thay bằng dữ liệu trong “${f.name}”. Ứng dụng tự sao lưu dữ liệu hiện tại trước khi ghi đè.`, danger: true, confirmText: 'Khôi phục', requireText: 'KHOI PHUC' }))) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('confirm', 'KHOI PHUC');
      fd.append('file', f);
      const data = await api.upload<{ safety_backup: string }>('/backup/restore', fd);
      toast(`Khôi phục thành công. Dữ liệu cũ đã lưu ở ${data.safety_backup}`);
      await refresh();
      location.reload();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setUploading(false);
    }
  };
  const kb = (n: number) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(0) + ' KB');
  return (
    <div className="space-y-5">
      <SyncCard />
      <Card title={<h2 className="section-title flex items-center gap-2"><Download size={18} /> Xuất dữ liệu</h2>}>
        <div className="flex flex-wrap gap-2">
          <button className="btn-outline btn-sm" onClick={() => download('/export/all.xlsx')}>
            Toàn bộ (Excel nhiều sheet)
          </button>
          <button className="btn-outline btn-sm" onClick={() => download('/transactions/export?format=xlsx')}>
            Giao dịch (Excel)
          </button>
          <button className="btn-outline btn-sm" onClick={() => download('/transactions/export?format=csv')}>
            Giao dịch (CSV)
          </button>
          <button className="btn-outline btn-sm" onClick={() => download('/export/accounts?format=xlsx')}>
            Tài khoản
          </button>
          <button className="btn-outline btn-sm" onClick={() => download('/export/categories?format=xlsx')}>
            Danh mục
          </button>
          <button className="btn-outline btn-sm" onClick={() => download('/debts/export?format=xlsx')}>
            Công nợ
          </button>
          <button className="btn-outline btn-sm" onClick={() => download('/export/all.json')}>
            Dữ liệu cá nhân (JSON)
          </button>
        </div>
        <p className="mt-2 text-[11px] text-muted">Số tiền xuất dạng số nguyên đồng, ngày dạng dd/MM/yyyy, tên cột tiếng Việt. Ngân sách và báo cáo theo kỳ có nút xuất ở màn hình tương ứng.</p>
      </Card>
      <Card
        title={<h2 className="section-title flex items-center gap-2"><DatabaseBackup size={18} /> Sao lưu & khôi phục</h2>}
        action={
          <button className="btn-primary btn-sm" disabled={create.isPending} onClick={() => create.mutate()}>
            <HardDriveDownload size={14} /> Sao lưu ngay
          </button>
        }
      >
        <p className="mb-3 text-sm text-muted">Ứng dụng tự chụp lại dữ liệu mỗi ngày ngay trên máy này (giữ 7 bản tự động, 10 bản thủ công). Khi bấm "Tải về", file .zip gồm dữ liệu và toàn bộ ảnh chứng từ. Trước khi nối tài khoản hoặc khi thay bằng bản từ tài khoản, app cũng tự chụp một bản (giữ riêng 10 bản). Nên tải về lưu ở nơi khác định kỳ.</p>
        <button className="btn-outline btn-sm mb-3" onClick={() => download('/backup-full')}>
          <Download size={14} /> Tải bản sao lưu đầy đủ (dữ liệu + ảnh)
        </button>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {backups.data?.map((b) => (
            <li key={b.name} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">
                {b.name}
                {backupKind(b.name) && <span className="ml-2 rounded-full bg-latte/60 px-2 py-0.5 text-[10px] text-coffee">{backupKind(b.name)}</span>}
              </span>
              <span className="text-xs text-muted">{kb(b.size)}</span>
              <button className="btn-ghost btn-sm" onClick={() => download(`/backup/${encodeURIComponent(b.name)}`)}>
                <Download size={14} /> Tải về
              </button>
              <button
                className="btn-ghost btn-sm text-expense"
                onClick={async () => {
                  if (await confirm({ title: 'Khôi phục bản sao lưu?', message: `Dữ liệu hiện tại sẽ bị thay bằng “${b.name}”. Ứng dụng tự sao lưu dữ liệu hiện tại trước khi ghi đè.`, danger: true, confirmText: 'Khôi phục', requireText: 'KHOI PHUC' })) restoreLocal.mutate(b.name);
                }}
              >
                <RotateCcw size={14} /> Khôi phục
              </button>
            </li>
          ))}
          {!backups.data?.length && <li className="px-3 py-4 text-center text-sm text-muted">Chưa có bản sao lưu.</li>}
        </ul>
        <label className="btn-outline btn-sm mt-3 cursor-pointer">
          {uploading ? <Spinner /> : <Upload size={14} />} Khôi phục từ file (.zip / .db)
          <input type="file" accept=".zip,.db" className="hidden" onChange={(e) => { restoreFile(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </Card>
    </div>
  );
}

function backupKind(name: string) {
  const m = name.match(/-(auto|manual|before-restore|before-sync|before-account|cloud-copy)\.zip$/);
  const map: Record<string, string> = {
    auto: 'Tự động hằng ngày',
    manual: 'Tạo tay',
    'before-restore': 'Trước khi khôi phục',
    'before-sync': 'Trước khi đồng bộ',
    'before-account': 'Trước khi nối tài khoản',
    'cloud-copy': 'Bản trên tài khoản (đã thay)',
  };
  return m ? map[m[1]] : null;
}
