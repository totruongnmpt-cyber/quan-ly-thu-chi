import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

/** Tiêu đề màn hình hiện tại, để thanh trên cùng (app bar) hiển thị giống ứng dụng điện thoại. */
const Ctx = createContext<{ entry: { path: string; title: string } | null; set: (e: { path: string; title: string }) => void }>({ entry: null, set: () => undefined });

export function PageTitleProvider({ children }: { children: ReactNode }) {
  const [entry, set] = useState<{ path: string; title: string } | null>(null);
  return <Ctx.Provider value={{ entry, set }}>{children}</Ctx.Provider>;
}

export function useSetPageTitle(title: string) {
  const { set } = useContext(Ctx);
  const { pathname } = useLocation();
  useEffect(() => set({ path: pathname, title }), [set, pathname, title]);
}

export function usePageTitle(): string | null {
  const { entry } = useContext(Ctx);
  const { pathname } = useLocation();
  return entry && entry.path === pathname ? entry.title : null;
}
