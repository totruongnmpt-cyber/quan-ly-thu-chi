import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './app/App';
import { SessionProvider } from './app/session';
import { ConfirmProvider, ToastProvider } from './components/ui';
import './styles/index.css';
import { housekeeping } from './local/router';
import { acquireSingleTab, ready } from './local/engine';
import { initSync } from './local/drive';
import { initCloud } from './local/cloud';
import { nextQuote } from './app/themes';
import { SyncBridge } from './features/sync/Sync';

const qc = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, refetchOnWindowFocus: true, retry: (n, e) => (e as { status?: number }).status !== 401 && n < 1 },
  },
});

const root = createRoot(document.getElementById('root')!);

function Fatal({ text }: { text: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6 text-center">
      <div className="card max-w-sm p-6">
        <p className="font-serif text-xl text-deep">Quản lý thu chi</p>
        <p className="mt-3 text-sm">{text}</p>
        <button className="btn-primary mt-4" onClick={() => location.reload()}>
          Thử lại
        </button>
      </div>
    </div>
  );
}

async function boot() {
  nextQuote(); // mỗi lần mở app một câu danh ngôn mới
  if (!(await acquireSingleTab())) {
    root.render(<Fatal text="Ứng dụng đang mở ở một tab hoặc cửa sổ khác. Hãy dùng tab đó, hoặc đóng nó rồi bấm Thử lại." />);
    return;
  }
  try {
    await ready();
  } catch (e) {
    root.render(<Fatal text={'Không mở được dữ liệu trên máy: ' + (e as Error).message + '. Nếu đang dùng chế độ ẩn danh, hãy mở trình duyệt bình thường.'} />);
    return;
  }
  root.render(
    <StrictMode>
      <QueryClientProvider client={qc}>
        <BrowserRouter>
          <ToastProvider>
            <ConfirmProvider>
              <SessionProvider>
                <App />
                <SyncBridge />
              </SessionProvider>
            </ConfirmProvider>
          </ToastProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </StrictMode>,
  );
  void initSync().then(() => initCloud());
  setTimeout(() => void housekeeping(), 3000);
  // Bản APK đã chứa sẵn toàn bộ file trong máy, không cần service worker
  if (import.meta.env.PROD && 'serviceWorker' in navigator && !navigator.userAgent.includes('MMCAndroid')) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
}

void boot();
