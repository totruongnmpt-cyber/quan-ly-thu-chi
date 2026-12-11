import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Cloud, CloudOff, CloudUpload, Copy, Download, KeyRound, LogOut, Mail, RefreshCw, ShieldCheck, UserRound } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Card, Field, Modal, Spinner, clsx, useConfirm, useToast } from '@/components/ui';
import { cancelDeviceLogin, connectDrive, connectDriveAndroid, disconnectDrive, getSyncState, isAndroidApp, openDeviceUrl, resolveConflict, subscribeSync, syncNow, type SyncState } from '@/local/drive';
import { dmy } from '@/lib/format';
import { download } from '@/lib/api';
import { changeCloudPassword, cloudConfigured, getRecoveryInfo, refreshRecoveryInfo, setRecoveryEmail, type RecoveryInfo, lastLogin, cloudSyncNow, getCloudState, resolveCloudConflict, sendPasswordReset, signInCloud, signOutCloud, subscribeCloud, type CloudState } from '@/local/cloud';

export function useSyncState(): SyncState {
  return useSyncExternalStore(subscribeSync, getSyncState);
}
export function useCloudState(): CloudState {
  return useSyncExternalStore(subscribeCloud, getCloudState);
}

const timeVN = (iso: string | null) => {
  if (!iso) return 'chưa có';
  const d = new Date(iso);
  return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })} ${dmy(d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }))}`;
};

/** Khi dữ liệu được thay bằng bản từ Drive: làm mới mọi màn hình. */
export function SyncBridge() {
  const qc = useQueryClient();
  useEffect(() => {
    const on = () => qc.invalidateQueries();
    window.addEventListener('mmc:data-replaced', on);
    window.addEventListener('mmc:backups-changed', on);
    return () => {
      window.removeEventListener('mmc:data-replaced', on);
      window.removeEventListener('mmc:backups-changed', on);
    };
  }, [qc]);
  return <ConflictDialog />;
}

export function SyncButton() {
  const d = useSyncState();
  const c = useCloudState();
  const cloud = c.phase !== 'off';
  const s = cloud ? c : d;
  if (s.phase === 'off') return null;
  const where = cloud ? `tài khoản ${c.login ?? ''}`.trim() : 'Google Drive';
  const icon =
    s.phase === 'syncing' ? <RefreshCw size={18} className="animate-spin" /> : s.phase === 'offline' ? <CloudOff size={19} /> : s.phase === 'idle' ? <Cloud size={19} /> : s.phase === 'need-tap' ? <CloudUpload size={19} /> : <AlertTriangle size={19} />;
  const title = s.message ?? (s.phase === 'idle' ? `Đã đồng bộ ${where} lúc ${timeVN(s.lastSync)}` : `Đồng bộ ${where}`);
  return (
    <button
      className={clsx('btn-ghost relative h-10 w-10 rounded-full p-0', (s.phase === 'error' || s.phase === 'conflict') && 'text-expense', s.phase === 'need-tap' && 'text-warning')}
      title={title}
      aria-label={cloud ? 'Đồng bộ tài khoản' : 'Đồng bộ Google Drive'}
      onClick={() => void (cloud ? cloudSyncNow() : syncNow(true))}
    >
      {icon}
      {(s.phase === 'need-tap' || s.phase === 'error' || s.phase === 'conflict') && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-expense" />}
    </button>
  );
}

function ConflictDialog() {
  const d = useSyncState();
  const c = useCloudState();
  const [busy, setBusy] = useState(false);
  const cloud = c.phase === 'conflict';
  if (cloud) return <CloudConflictDialog s={c} />;
  const s = d;
  if (s.phase !== 'conflict') return null;
  const pick = async (k: 'local' | 'remote') => {
    setBusy(true);
    await resolveConflict(k);
    setBusy(false);
  };
  return (
    <Modal open onClose={() => undefined} title="Chọn dữ liệu để giữ">
      <div className="space-y-3 text-sm">
        <p>Máy này và Google Drive đều có thay đổi mới (có thể do bạn sửa trên 2 máy khi đang offline). Hãy chọn bản muốn dùng tiếp.</p>
        <p className="rounded-xl bg-latte/50 p-3 text-[13px]">Bản không được chọn <b>không bị mất</b>: nó được lưu thành một bản sao lưu (trong Cài đặt → Dữ liệu, hoặc trên Drive) để bạn mở lại khi cần.</p>
        {s.conflict && <p className="text-xs text-muted">Bản trên Drive cập nhật lúc {timeVN(s.conflict.remoteTime)}.</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          <button className="btn-primary" disabled={busy} onClick={() => pick('local')}>
            {busy ? <Spinner /> : null} Giữ bản trên máy này
          </button>
          <button className="btn-outline" disabled={busy} onClick={() => pick('remote')}>
            Dùng bản trên Google Drive
          </button>
        </div>
        {s.message && s.message !== 'Dữ liệu trên máy này và trên Google Drive đều có thay đổi mới' && <p className="text-xs text-expense">{s.message}</p>}
      </div>
    </Modal>
  );
}

function DriveCard() {
  const s = useSyncState();
  const toast = useToast();
  const confirm = useConfirm();
  const [clientId, setClientId] = useState(s.clientId ?? new URLSearchParams(location.search).get('gcid') ?? '');
  const phoneLink = s.clientId ? `${location.origin}/settings?tab=data&gcid=${encodeURIComponent(s.clientId)}` : '';
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState('');
  const apk = isAndroidApp();
  const on = s.phase !== 'off';
  const connect = async () => {
    setBusy(true);
    try {
      if (apk) await connectDriveAndroid(clientId, secret);
      else await connectDrive(clientId);
      toast('Đã kết nối Google Drive');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title={<h2 className="section-title flex items-center gap-2"><Cloud size={18} /> Đồng bộ Google Drive</h2>}>
      {on ? (
        <div className="space-y-3 text-sm">
          <p>
            Trạng thái: <b>{s.phase === 'idle' ? 'đã kết nối' : s.message ?? s.phase}</b>
            <br />
            <span className="text-muted">Lần đồng bộ gần nhất: {timeVN(s.lastSync)}</span>
          </p>
          <p className="text-[12px] text-muted">Dữ liệu và ảnh được cất trong thư mục ẩn của ứng dụng trên Google Drive của bạn. App tự đồng bộ khi mở, sau mỗi lần ghi và khi có mạng trở lại. Nếu biểu tượng đám mây ở góc trên có chấm đỏ, bấm vào đó để đăng nhập lại Google.</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary btn-sm" disabled={s.phase === 'syncing'} onClick={() => void syncNow(true)}>
              <RefreshCw size={14} /> Đồng bộ ngay
            </button>
            {!apk && <button
              className="btn-outline btn-sm"
              onClick={() =>
                navigator.clipboard?.writeText(phoneLink).then(
                  () => toast('Đã chép link. Gửi link này sang điện thoại (Zalo, email...) rồi mở bằng trình duyệt.'),
                  () => toast(phoneLink),
                )
              }
            >
              <Copy size={14} /> Chép link cài cho máy khác
            </button>}
            <button
              className="btn-ghost btn-sm text-expense"
              onClick={async () => {
                if (await confirm({ title: 'Ngắt đồng bộ Google Drive?', message: 'Dữ liệu trên máy này và trên Drive vẫn giữ nguyên. Máy này sẽ không tự đồng bộ nữa.', confirmText: 'Ngắt kết nối' })) await disconnectDrive();
              }}
            >
              Ngắt kết nối
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 text-sm">
          <p>Dùng chung dữ liệu giữa máy tính và điện thoại qua Google Drive của chính bạn. Miễn phí, không qua máy chủ nào khác.</p>
          <p className="text-[12px] text-muted">
            {apk
              ? 'Bản Android dùng mã Client loại "TVs and Limited Input devices" (tạo trong cùng dự án Google Cloud với bản web). Xem hướng dẫn kèm theo.'
              : 'Cần một mã Client ID tạo một lần trên Google Cloud Console (xem hướng dẫn kèm theo). Mỗi máy dán cùng một mã.'}
          </p>
          <Field label={apk ? 'Client ID (loại TV)' : 'Google OAuth Client ID'}>
            <input className="input" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="xxxxxxxx.apps.googleusercontent.com" autoComplete="off" spellCheck={false} />
          </Field>
          {apk && (
            <Field label="Client secret (loại TV)">
              <input className="input" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="GOCSPX-..." autoComplete="off" spellCheck={false} />
            </Field>
          )}
          {s.device ? (
            <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 text-center">
              <p className="text-[13px]">Mở trang dưới đây (trên điện thoại này hoặc máy khác), đăng nhập Gmail và nhập mã:</p>
              <p className="my-3 font-mono text-3xl font-bold tracking-widest text-deep">{s.device.code}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button className="btn-primary btn-sm" onClick={() => openDeviceUrl(s.device!.url)}>
                  Mở {s.device.url.replace(/^https?:\/\//, '')}
                </button>
                <button className="btn-ghost btn-sm" onClick={cancelDeviceLogin}>
                  Hủy
                </button>
              </div>
              <p className="mt-2 text-[11px] text-muted">App tự nhận khi anh/chị bấm Cho phép trên trang Google. Mã có hiệu lực khoảng 30 phút.</p>
            </div>
          ) : (
            <button className="btn-primary btn-sm" disabled={busy || !clientId.trim() || (apk && !secret.trim())} onClick={connect}>
              {busy ? <Spinner /> : <Cloud size={14} />} Kết nối Google Drive
            </button>
          )}
        </div>
      )}
    </Card>
  );
}

function CloudConflictDialog({ s }: { s: CloudState }) {
  const [busy, setBusy] = useState(false);
  const pick = async (k: 'local' | 'remote') => {
    setBusy(true);
    await resolveCloudConflict(k);
    setBusy(false);
  };
  return (
    <Modal open onClose={() => undefined} title="Chọn dữ liệu để giữ">
      <div className="space-y-3 text-sm">
        <p>Máy này và tài khoản <b>{s.login}</b> đều đang có dữ liệu (hoặc cùng có thay đổi mới khi offline). App không tự ghi đè, bạn chọn bản muốn dùng tiếp.</p>
        <p className="rounded-xl bg-latte/50 p-3 text-[13px]">
          Bản không được chọn <b>không bị mất</b>: nó được cất vào <b>Cài đặt → Xuất &amp; sao lưu → Sao lưu trên máy</b>, có thể tải về hoặc khôi phục bất cứ lúc nào.
        </p>
        {s.conflict && (
          <p className="text-xs text-muted">
            Bản trên tài khoản: cập nhật lúc {timeVN(s.conflict.remoteTime)}
            {s.conflict.remoteDevice ? ` từ ${s.conflict.remoteDevice}` : ''}.
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <button className="btn-primary" disabled={busy} onClick={() => pick('local')}>
            {busy ? <Spinner /> : null} Giữ bản trên máy này
          </button>
          <button className="btn-outline" disabled={busy} onClick={() => pick('remote')}>
            Dùng bản trên tài khoản
          </button>
        </div>
        {s.message && !s.message.startsWith('Dữ liệu trên máy này') && <p className={clsx('text-xs', busy ? 'text-muted' : 'text-expense')}>{s.message}</p>}
      </div>
    </Modal>
  );
}

/** Form đăng nhập / tạo tài khoản. Dùng ở Cài đặt và ở màn hình thiết lập lần đầu. */
export function CloudLoginForm({ onDone, compact, separate }: { onDone?: (login: string, password: string) => void; compact?: boolean; separate?: boolean }) {
  const toast = useToast();
  const [mode, setMode] = useState<'login' | 'create'>('login');
  const [login, setLogin] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const prev = lastLogin();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (mode === 'create' && pw !== pw2) return setErr('Hai lần nhập mật khẩu chưa khớp');
    setBusy(true);
    try {
      const st = await signInCloud(login, pw, mode === 'create', separate);
      if (st.phase === 'error' || st.phase === 'need-tap') setErr(st.message ?? 'Đồng bộ lỗi');
      else toast(st.phase === 'conflict' ? 'Đã đăng nhập. Hãy chọn bản dữ liệu để giữ.' : 'Đã đăng nhập và đồng bộ');
      onDone?.(login, pw);
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
      setPw('');
      setPw2('');
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3 text-sm">
      <div className="flex gap-1 rounded-full bg-latte/40 p-1 text-xs">
        {(['login', 'create'] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)} className={clsx('flex-1 rounded-full py-1.5', mode === m ? 'bg-surface font-semibold shadow-sm' : 'text-muted')}>
            {m === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
          </button>
        ))}
      </div>
      <Field label="Tên đăng nhập hoặc email" hint={mode === 'create' ? 'Chữ không dấu, số, dấu chấm. Sau khi tạo, vào Cài đặt > Tài khoản đồng bộ gắn email khôi phục để lấy lại mật khẩu khi quên.' : undefined}>
        <input className="input" value={login} onChange={(e) => setLogin(e.target.value)} placeholder="ví dụ: thao" autoComplete="username" autoCapitalize="none" spellCheck={false} />
      </Field>
      <Field label="Mật khẩu tài khoản" hint={mode === 'create' ? 'Tối thiểu 8 ký tự' : undefined}>
        <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'create' ? 'new-password' : 'current-password'} />
      </Field>
      {mode === 'create' && (
        <Field label="Nhập lại mật khẩu">
          <input className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
        </Field>
      )}
      {!compact && (
        <p className="flex gap-2 rounded-xl bg-primary/5 p-3 text-[12px]">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-primary" />
          <span>
            Trước khi nối tài khoản, app tự tạo bản sao lưu dữ liệu đang có trên máy này. Không có dữ liệu nào bị xóa: nếu tài khoản đã có dữ liệu khác, app sẽ hỏi bạn giữ bản nào, bản còn lại vẫn được cất lại.
          </span>
        </p>
      )}
      {prev && login.trim() && login.trim().toLowerCase() !== prev && (
        <p className="rounded-xl bg-gold/10 p-3 text-[12px]">
          Máy này đang giữ dữ liệu của tài khoản <b>{prev}</b>. Khi vào tài khoản khác, dữ liệu đó được cất riêng trên máy (kèm một bản sao lưu), không bị trộn hay đưa sang tài khoản mới. Đăng nhập lại <b>{prev}</b> là có lại.
        </p>
      )}
      {err && <p className="text-expense">{err}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary btn-sm" disabled={busy || !login.trim() || !pw}>
          {busy ? <Spinner /> : <UserRound size={14} />} {mode === 'login' ? 'Đăng nhập và đồng bộ' : 'Tạo tài khoản và đồng bộ'}
        </button>
        {mode === 'login' && (
          <button
            type="button"
            className="btn-ghost btn-sm"
            disabled={busy}
            onClick={() => {
              setErr(null);
              setInfo(null);
              if (!login.trim()) return setErr('Nhập tên đăng nhập (hoặc email) trước, rồi bấm "Quên mật khẩu?"');
              setBusy(true);
              sendPasswordReset(login)
                .then(
                  (to) => setInfo(`Đã gửi thư đặt lại mật khẩu tới ${to}. Mở thư (xem cả mục Thư rác), bấm link để đặt mật khẩu mới, rồi quay lại đây đăng nhập bằng tên đăng nhập và mật khẩu mới.`),
                  (e2: Error) => setErr(e2.message),
                )
                .finally(() => setBusy(false));
            }}
          >
            Quên mật khẩu?
          </button>
        )}
      </div>
      {info && <p className="rounded-xl bg-income/10 p-3 text-[12px]">{info}</p>}
    </form>
  );
}

/** Email khôi phục: để tự lấy lại mật khẩu khi quên (Firebase gửi link đặt lại mật khẩu về email này). */
function RecoveryEmail() {
  const toast = useToast();
  const [info, setInfo] = useState<RecoveryInfo>(getRecoveryInfo());
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void refreshRecoveryInfo().then(setInfo);
  }, []);
  if (!info.canSet)
    return info.email ? <p className="text-[12px] text-muted">Quên mật khẩu: thư đặt lại mật khẩu gửi về {info.email}.</p> : null;
  return (
    <div className="space-y-2 rounded-xl bg-latte/30 p-3" data-testid="recovery-email">
      <p className="flex items-center gap-2 font-semibold">
        <Mail size={14} /> Email khôi phục
      </p>
      {info.email ? (
        <p>
          Đã gắn: <b>{info.email}</b>. Khi quên mật khẩu, bấm "Quên mật khẩu?" ở màn hình đăng nhập, thư đặt lại mật khẩu sẽ gửi về email này.
        </p>
      ) : (
        <p className="text-gold">Chưa gắn email. Nếu quên mật khẩu sẽ không tự lấy lại được.</p>
      )}
      {info.pending && info.pending !== info.email && (
        <p className="text-[12px]">
          Đã gửi thư xác nhận tới <b>{info.pending}</b>. Mở thư (xem cả Thư rác) và bấm link để hoàn tất. Sau khi xác nhận, máy này và máy khác có thể phải đăng nhập lại bằng tên đăng nhập như cũ.
          <button className="ml-1 underline" onClick={() => void refreshRecoveryInfo().then(setInfo)}>
            Tôi đã bấm link
          </button>
        </p>
      )}
      {editing ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await setRecoveryEmail(email);
              setInfo(getRecoveryInfo());
              setEditing(false);
              setEmail('');
              toast('Đã gửi thư xác nhận. Mở email và bấm link để hoàn tất.');
            } catch (e2) {
              toast((e2 as Error).message, 'error');
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="Email thật của bạn">
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ten@gmail.com" autoComplete="email" autoCapitalize="none" spellCheck={false} />
          </Field>
          <button className="btn-primary btn-sm mb-1" disabled={busy || !email.includes('@')}>
            {busy ? <Spinner /> : null} Gửi thư xác nhận
          </button>
          <button type="button" className="btn-ghost btn-sm mb-1" onClick={() => setEditing(false)}>
            Hủy
          </button>
        </form>
      ) : (
        <button className="btn-outline btn-sm" onClick={() => setEditing(true)}>
          <Mail size={14} /> {info.email || info.pending ? 'Đổi email khôi phục' : 'Gắn email khôi phục'}
        </button>
      )}
      <p className="text-[11px] text-muted">Vẫn đăng nhập bằng tên đăng nhập như cũ. Dữ liệu không thay đổi.</p>
    </div>
  );
}

function CloudCard() {
  const s = useCloudState();
  const toast = useToast();
  const confirm = useConfirm();
  const [changing, setChanging] = useState(false);
  const [npw, setNpw] = useState('');
  const title = (
    <h2 className="section-title flex items-center gap-2">
      <UserRound size={18} /> Tài khoản đồng bộ
    </h2>
  );
  if (!cloudConfigured())
    return (
      <Card title={title}>
        <p className="text-sm text-muted">Bản cài này chưa được cấu hình máy chủ tài khoản (Firebase). Vẫn dùng được Google Drive hoặc sao lưu bằng file như trước.</p>
      </Card>
    );
  return (
    <Card title={title}>
      {s.phase === 'off' ? (
        <div className="space-y-3">
          <p className="text-sm">Đăng nhập cùng một tài khoản trên máy tính và điện thoại để dùng chung dữ liệu. Tự đồng bộ khi mở app, sau mỗi lần ghi và khi có mạng trở lại.</p>
          <button className="btn-outline btn-sm" onClick={() => download('/backup-full')}>
            <Download size={14} /> Tải bản sao lưu về máy trước (khuyên dùng)
          </button>
          <CloudLoginForm />
        </div>
      ) : (
        <div className="space-y-3 text-sm">
          <p>
            Đang dùng tài khoản <b>{s.login}</b>
            <br />
            Trạng thái: <b>{s.phase === 'idle' ? 'đã đồng bộ' : s.message ?? s.phase}</b>
            <br />
            <span className="text-muted">Lần đồng bộ gần nhất: {timeVN(s.lastSync)}</span>
          </p>
          {s.phase === 'need-tap' && <CloudLoginForm compact />}
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary btn-sm" disabled={s.phase === 'syncing'} onClick={() => void cloudSyncNow()}>
              <RefreshCw size={14} /> Đồng bộ ngay
            </button>
            <button className="btn-outline btn-sm" onClick={() => setChanging(!changing)}>
              <KeyRound size={14} /> Đổi mật khẩu tài khoản
            </button>
            {s.admin && (
              <Link to="/admin" className="btn-outline btn-sm">
                <ShieldCheck size={14} /> Quản trị (admin)
              </Link>
            )}
            <button
              className="btn-outline btn-sm"
              onClick={async () => {
                if (await confirm({ title: 'Đổi sang tài khoản khác?', message: 'Máy này sẽ đăng xuất khỏi tài khoản hiện tại. Sau đó nhập tên đăng nhập khác ở ô bên dưới. Dữ liệu của tài khoản hiện tại được cất riêng trên máy và vẫn còn trên máy chủ.', confirmText: 'Đổi tài khoản' })) await signOutCloud();
              }}
            >
              <UserRound size={14} /> Đổi tài khoản
            </button>
            <button
              className="btn-ghost btn-sm text-expense"
              onClick={async () => {
                if (await confirm({ title: 'Đăng xuất tài khoản?', message: 'Dữ liệu trên máy này và trên tài khoản vẫn giữ nguyên. Máy này sẽ không tự đồng bộ nữa cho tới khi đăng nhập lại.', confirmText: 'Đăng xuất' })) await signOutCloud();
              }}
            >
              <LogOut size={14} /> Đăng xuất
            </button>
          </div>
          <RecoveryEmail />
          {changing && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await changeCloudPassword(npw);
                  toast('Đã đổi mật khẩu. Máy khác cần đăng nhập lại bằng mật khẩu mới.');
                  setChanging(false);
                } catch (e2) {
                  toast((e2 as Error).message, 'error');
                } finally {
                  setNpw('');
                }
              }}
            >
              <Field label="Mật khẩu mới (tối thiểu 8 ký tự)">
                <input className="input" type="password" value={npw} onChange={(e) => setNpw(e.target.value)} autoComplete="new-password" />
              </Field>
              <button className="btn-primary btn-sm mb-1" disabled={npw.length < 8}>
                Lưu
              </button>
            </form>
          )}
        </div>
      )}
    </Card>
  );
}

export function SyncCard() {
  const c = useCloudState();
  return (
    <>
      <CloudCard />
      {c.phase === 'off' ? (
        <DriveCard />
      ) : (
        <p className="px-1 text-[12px] text-muted">
          <Cloud size={12} className="mr-1 inline" />
          Đang đồng bộ qua tài khoản nên đồng bộ Google Drive đã tắt. Bản cũ trên Google Drive vẫn được giữ nguyên.
        </p>
      )}
    </>
  );
}
