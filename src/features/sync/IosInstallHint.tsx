import { Share, SquarePlus, X } from 'lucide-react';
import { useState } from 'react';

const KEY = 'mmc_ios_hint_closed';

function shouldShow() {
  try {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    return ios && !standalone && localStorage.getItem(KEY) !== '1';
  } catch {
    return false;
  }
}

/** Trên iPhone/iPad (Safari) khi chưa cài: nhắc cách thêm app ra màn hình chính, chỉ 2 bước. */
export function IosInstallHint() {
  const [show, setShow] = useState(shouldShow);
  if (!show) return null;
  return (
    <div className="mb-4 flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-3 text-sm">
      <SquarePlus size={20} className="mt-0.5 shrink-0 text-primary" />
      <div className="flex-1">
        <b>Cài app lên iPhone:</b> bấm nút Chia sẻ <Share size={14} className="inline -translate-y-0.5" /> ở thanh dưới Safari, rồi chọn <b>Thêm vào MH chính</b>. Sau đó mở app từ biểu tượng trên màn hình, dùng được cả khi không có mạng.
      </div>
      <button
        className="p-1 text-muted"
        aria-label="Đóng"
        onClick={() => {
          try {
            localStorage.setItem(KEY, '1');
          } catch {
            /* bỏ qua */
          }
          setShow(false);
        }}
      >
        <X size={16} />
      </button>
    </div>
  );
}
