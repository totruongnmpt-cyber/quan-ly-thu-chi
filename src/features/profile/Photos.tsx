import { Camera, ImagePlus, Trash2, UserRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { useSession } from '@/app/session';
import { Spinner, clsx, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { compressPhoto } from '@/lib/photo';

type Kind = 'avatar' | 'cover';
const KEY: Record<Kind, 'avatar_photo' | 'cover_photo'> = { avatar: 'avatar_photo', cover: 'cover_photo' };

/** Hook chọn ảnh: mở hộp chọn file, nén, lưu vào cài đặt. */
export function usePhotoPicker(kind: Kind) {
  const { refresh } = useSession();
  const toast = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const save = async (value: string | null) => {
    setBusy(true);
    try {
      await api.put('/settings', { [KEY[kind]]: value });
      await refresh();
      toast(value ? 'Đã cập nhật ảnh' : 'Đã gỡ ảnh');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const input = (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      className="hidden"
      onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        setBusy(true);
        try {
          await save(await compressPhoto(f, kind));
        } catch (err) {
          toast((err as Error).message, 'error');
          setBusy(false);
        }
      }}
    />
  );
  return { open: () => ref.current?.click(), remove: () => save(null), busy, input };
}

export function Avatar({ size = 40, className, ring = true }: { size?: number; className?: string; ring?: boolean }) {
  const { settings, status } = useSession();
  const src = settings.avatar_photo;
  const name = status?.profile?.display_name ?? '';
  const style = { width: size, height: size };
  if (src) return <img src={src} alt="Ảnh đại diện" style={style} className={clsx('shrink-0 rounded-full object-cover', ring && 'ring-2 ring-white/80 shadow-card', className)} />;
  return (
    <span style={style} className={clsx('flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose to-gold font-serif font-semibold text-white', ring && 'ring-2 ring-white/80', className)}>
      {name ? name.trim().charAt(0).toUpperCase() : <UserRound size={size * 0.5} />}
    </span>
  );
}

/** Thẻ trong Cài đặt: chọn ảnh đại diện và ảnh bìa. */
export function PhotoSettings() {
  const { settings } = useSession();
  const av = usePhotoPicker('avatar');
  const cv = usePhotoPicker('cover');
  return (
    <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
      <div className="flex flex-col items-center gap-2">
        <Avatar size={96} />
        <div className="flex gap-1">
          <button className="btn-outline btn-sm" onClick={av.open} disabled={av.busy}>
            {av.busy ? <Spinner /> : <Camera size={14} />} Ảnh đại diện
          </button>
          {settings.avatar_photo && (
            <button className="btn-ghost btn-sm" onClick={av.remove} aria-label="Gỡ ảnh đại diện" disabled={av.busy}>
              <Trash2 size={14} />
            </button>
          )}
        </div>
        {av.input}
      </div>
      <div className="min-w-0">
        <div className="relative h-32 overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-deep">
          {settings.cover_photo && <img src={settings.cover_photo} alt="Ảnh bìa" className="h-full w-full object-cover" />}
          {!settings.cover_photo && <p className="absolute inset-0 flex items-center justify-center text-sm text-white/80">Chưa có ảnh bìa</p>}
        </div>
        <div className="mt-2 flex gap-1">
          <button className="btn-outline btn-sm" onClick={cv.open} disabled={cv.busy}>
            {cv.busy ? <Spinner /> : <ImagePlus size={14} />} Ảnh bìa trang Tổng quan
          </button>
          {settings.cover_photo && (
            <button className="btn-ghost btn-sm" onClick={cv.remove} aria-label="Gỡ ảnh bìa" disabled={cv.busy}>
              <Trash2 size={14} />
            </button>
          )}
        </div>
        {cv.input}
      </div>
      <p className="text-[11px] text-muted sm:col-span-2">Ảnh được thu nhỏ và lưu ngay trên máy. Nếu bật đồng bộ Google Drive, ảnh đi cùng dữ liệu sang máy khác. Ảnh không được đưa lên Netlify.</p>
    </div>
  );
}
