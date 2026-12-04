import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { api } from '@/lib/api';

export interface AuthStatus {
  initialized: boolean;
  authenticated: boolean;
  locked?: boolean;
  display_name?: string;
  profile?: { id: number; display_name: string };
  settings?: Record<string, string | null>;
  today?: string;
  hour?: number;
}

interface SessionCtx {
  status: AuthStatus | undefined;
  settings: Record<string, string | null>;
  refresh: () => Promise<unknown>;
  lock: () => Promise<void>;
}

const Ctx = createContext<SessionCtx>({ status: undefined, settings: {}, refresh: async () => undefined, lock: async () => undefined });
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['auth-status'], queryFn: () => api.get<AuthStatus>('/auth/status'), staleTime: Infinity, retry: 1 });
  const settings = useMemo(() => q.data?.settings ?? {}, [q.data]);

  // Áp dụng theme, dark mode, ẩn số tiền
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.theme = settings.theme ?? 'thao';
    el.dataset.dark = settings.dark_mode === 'true' ? 'true' : 'false';
    document.body.classList.toggle('hide-amounts', settings.hide_amounts === 'true');
    const meta = document.querySelector('meta[name="theme-color"]');
    const rgb = getComputedStyle(el).getPropertyValue('--c-primary').trim().split(/\s+/).map(Number);
    if (meta && rgb.length === 3) meta.setAttribute('content', `rgb(${rgb.join(',')})`);
  }, [settings.theme, settings.dark_mode, settings.hide_amounts]);

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ['auth-status'] }), [qc]);

  const lock = useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined);
    qc.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth-status' });
    qc.setQueryData<AuthStatus>(['auth-status'], (s) => (s ? { ...s, authenticated: false, locked: true, display_name: s.profile?.display_name ?? s.display_name } : s));
  }, [qc]);

  // Server báo hết phiên / tự khóa
  useEffect(() => {
    const onUnauth = () => {
      qc.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth-status' });
      qc.setQueryData<AuthStatus>(['auth-status'], (s) => (s ? { ...s, authenticated: false, locked: true, display_name: s.profile?.display_name ?? s.display_name } : s));
    };
    window.addEventListener('mmc:unauthorized', onUnauth);
    return () => window.removeEventListener('mmc:unauthorized', onUnauth);
  }, [qc]);

  // Tự khóa phía trình duyệt khi không thao tác quá N phút (server cũng kiểm tra độc lập)
  const authed = q.data?.authenticated;
  const lockMin = Number(settings.auto_lock_minutes ?? 15);
  useEffect(() => {
    if (!authed || !lockMin) return;
    let last = Date.now();
    const bump = () => (last = Date.now());
    const evs = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = setInterval(() => {
      if (Date.now() - last > lockMin * 60000) lock();
    }, 15000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(t);
    };
  }, [authed, lockMin, lock]);

  return <Ctx.Provider value={{ status: q.data, settings, refresh, lock }}>{children}</Ctx.Provider>;
}
