import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff, Lock, ShieldCheck, UserRound } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Field, MoneyInput, clsx } from '@/components/ui';
import { api } from '@/lib/api';
import { todayVN } from '@/lib/format';
import { useSession } from './session';
import { CloudLoginForm } from '@/features/sync/Sync';
import { cloudConfigured, cloudSyncNow } from '@/local/cloud';
import type { AuthStatus } from './session';
import { APP_NAME, APP_TAGLINE, THEMES, nextQuote } from './themes';

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <img src="/icon.svg" alt="" className="mb-3 h-16 w-16 rounded-2xl shadow-card" />
          <h1 className="font-serif text-3xl font-semibold tracking-wide text-deep dark:text-ink">{APP_NAME}</h1>
          <p className="mt-1 text-sm italic text-coffee">{APP_TAGLINE}</p>
        </div>
        <div className="card p-6">{children}</div>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted">
          <ShieldCheck size={13} /> Dữ liệu lưu trên máy của bạn, chỉ gửi lên tài khoản riêng khi bạn đăng nhập.
        </p>
      </div>
    </div>
  );
}

function PasswordInput({ value, onChange, autoFocus, placeholder }: { value: string; onChange: (v: string) => void; autoFocus?: boolean; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input className="input pr-10" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus} placeholder={placeholder} autoComplete="current-password" />
      <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted" onClick={() => setShow(!show)} aria-label="Hiện/ẩn mật khẩu">
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

export function SetupScreen() {
  const { refresh } = useSession();
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [cash, setCash] = useState<number | null>(null);
  const [date, setDate] = useState(todayVN());
  const [theme, setTheme] = useState('thao');
  const [err, setErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: () => api.post('/auth/setup', { display_name: name, password: pw, cash_opening_balance: cash ?? 0, opening_date: date, theme }),
    onSuccess: () => {
      void cloudSyncNow(); // nếu đã đăng nhập tài khoản: đẩy dữ liệu vừa thiết lập lên
      return refresh();
    },
    onError: (e: Error) => setErr(e.message),
  });
  const [account, setAccount] = useState(false);
  const [accountNote, setAccountNote] = useState<string | null>(null);
  /** Đăng nhập tài khoản trên máy mới: nếu tài khoản đã có dữ liệu thì dùng luôn, thử mở khóa bằng cùng mật khẩu. */
  const afterCloud = async (_login: string, password: string) => {
    const st = await api.get<AuthStatus>('/auth/status');
    if (!st.initialized) {
      setAccount(false);
      setAccountNote('Đã đăng nhập. Tài khoản chưa có dữ liệu: hãy thiết lập bên dưới, dữ liệu sẽ tự lưu lên tài khoản.');
      return;
    }
    await api.post('/auth/login', { password }).catch(() => undefined);
    await refresh();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!name.trim()) return setErr('Vui lòng nhập tên của bạn');
    if (pw.length < 6) return setErr('Mật khẩu/PIN tối thiểu 6 ký tự');
    if (pw !== pw2) return setErr('Hai lần nhập mật khẩu chưa khớp');
    m.mutate();
  };
  if (account)
    return (
      <Shell>
        <div className="space-y-4">
          <div>
            <h2 className="font-serif text-xl text-deep dark:text-ink">Đăng nhập tài khoản</h2>
            <p className="text-sm text-muted">Lấy dữ liệu đang dùng trên máy khác về máy này.</p>
          </div>
          <CloudLoginForm compact onDone={(l, p) => void afterCloud(l, p)} />
          <button className="btn-ghost btn-sm w-full" onClick={() => setAccount(false)}>
            Quay lại thiết lập mới
          </button>
        </div>
      </Shell>
    );
  return (
    <Shell>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <h2 className="font-serif text-xl text-deep dark:text-ink">Quản gia tài chính 3112082301</h2>
          <p className="text-sm text-muted">Thiết lập một lần để bắt đầu ghi chép.</p>
        </div>
        {cloudConfigured() && !accountNote && (
          <button type="button" className="btn-outline w-full" onClick={() => setAccount(true)}>
            <UserRound size={16} /> Đã có tài khoản? Đăng nhập
          </button>
        )}
        {accountNote && <p className="rounded-xl bg-primary/5 p-3 text-[13px]">{accountNote}</p>}
        <Field label="Tên của bạn">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Ví dụ: Thảo" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Mật khẩu / PIN" hint="Tối thiểu 6 ký tự">
            <PasswordInput value={pw} onChange={setPw} />
          </Field>
          <Field label="Nhập lại">
            <PasswordInput value={pw2} onChange={setPw2} />
          </Field>
        </div>
        <Field label="Tiền mặt hiện có" hint="Số dư ban đầu của tài khoản Tiền mặt. Có thể để 0 và thêm tài khoản ngân hàng sau.">
          <MoneyInput value={cash} onChange={setCash} />
        </Field>
        <Field label="Ngày bắt đầu theo dõi">
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div>
          <span className="label">Màu chủ đạo</span>
          <div className="flex flex-wrap gap-2">
            {THEMES.map((t) => (
              <button key={t.id} type="button" onClick={() => setTheme(t.id)} className={clsx('flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs', theme === t.id ? 'border-ink' : 'border-line')}>
                <span className="h-4 w-4 rounded-full" style={{ background: t.color }} /> {t.name}
              </button>
            ))}
          </div>
        </div>
        {err && <p className="text-sm text-expense">{err}</p>}
        <button className="btn-primary h-12 w-full text-base" disabled={m.isPending}>
          {m.isPending ? 'Đang thiết lập...' : 'Bắt đầu'}
        </button>
      </form>
    </Shell>
  );
}

export function LoginScreen({ locked, name }: { locked?: boolean; name?: string }) {
  const { refresh } = useSession();
  const [other, setOther] = useState(false);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: () => api.post('/auth/login', { password: pw }),
    onSuccess: () => {
      nextQuote(); // mỗi lần đăng nhập một câu danh ngôn mới
      return refresh();
    },
    onError: (e: Error) => {
      setErr(e.message);
      setPw('');
    },
  });
  /** Vào tài khoản khác từ màn hình khóa: dữ liệu đang khóa được cất riêng, không mở ra và không đưa sang tài khoản kia. */
  const afterOther = async (_login: string, password: string) => {
    const st = await api.get<AuthStatus>('/auth/status');
    if (st.initialized) await api.post('/auth/login', { password }).catch(() => undefined);
    await refresh();
  };
  if (other)
    return (
      <Shell>
        <div className="space-y-4">
          <div>
            <h2 className="font-serif text-xl text-deep dark:text-ink">Đăng nhập tài khoản khác</h2>
            <p className="text-sm text-muted">Dữ liệu đang có trên máy này được cất riêng (kèm bản sao lưu). Đăng nhập lại tài khoản cũ là có lại.</p>
          </div>
          <CloudLoginForm compact separate onDone={(l, p) => void afterOther(l, p)} />
          <button className="btn-ghost btn-sm w-full" onClick={() => setOther(false)}>
            Quay lại mở khóa
          </button>
        </div>
      </Shell>
    );
  return (
    <Shell>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setErr(null);
          m.mutate();
        }}
        className="space-y-4"
      >
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-primary/10 p-2.5 text-primary">
            <Lock size={20} />
          </span>
          <div>
            <h2 className="font-serif text-xl text-deep dark:text-ink">{name ? `Chào ${name}!` : 'Đăng nhập'}</h2>
            <p className="text-sm text-muted">{locked ? 'Ứng dụng đã tự khóa để bảo vệ dữ liệu.' : 'Nhập mật khẩu để mở ví của bạn.'}</p>
          </div>
        </div>
        <Field label="Mật khẩu / PIN">
          <PasswordInput value={pw} onChange={setPw} autoFocus />
        </Field>
        {err && <p className="text-sm text-expense">{err}</p>}
        <button className="btn-primary h-12 w-full text-base" disabled={m.isPending || !pw}>
          {m.isPending ? 'Đang mở...' : 'Mở khóa'}
        </button>
        {cloudConfigured() && (
          <button type="button" className="btn-ghost btn-sm w-full" onClick={() => setOther(true)}>
            <UserRound size={16} /> Đăng nhập tài khoản khác
          </button>
        )}
      </form>
    </Shell>
  );
}
