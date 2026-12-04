import { defineConfig, devices } from '@playwright/test';

// Chạy: npm run build && npm run test:e2e
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:3101',
    trace: 'off',
    // Tùy chọn: dùng Chromium có sẵn trên máy bằng biến PW_CHROMIUM_PATH
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // Ứng dụng chạy hoàn toàn trong trình duyệt; mỗi test có bộ nhớ trình duyệt riêng nên dữ liệu luôn sạch.
    command: 'vite preview --host 127.0.0.1 --port 3101 --strictPort',
    url: 'http://127.0.0.1:3101/',
    reuseExistingServer: false,
  },
});
