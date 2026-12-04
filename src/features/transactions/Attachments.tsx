import { Camera, FileText, ImagePlus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Spinner, useToast } from '@/components/ui';
import { compressImage } from '@/lib/image';
import { androidBridge, api, fetchFile, saveBlob } from '@/lib/api';
import type { Attachment } from '@/types';

const urlCache = new Map<number, Promise<string>>();
/** Ảnh lưu trong bộ nhớ máy -> object URL để hiển thị. */
export function useAttachmentUrl(id: number | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!id) return;
    let alive = true;
    if (!urlCache.has(id)) urlCache.set(id, fetchFile(`/attachments/${id}`).then((f) => URL.createObjectURL(f.blob)));
    urlCache.get(id)!.then(
      (u) => alive && setUrl(u),
      () => urlCache.delete(id),
    );
    return () => {
      alive = false;
    };
  }, [id]);
  return url;
}

function AttImg({ a, className }: { a: Attachment; className?: string }) {
  const url = useAttachmentUrl(a.id);
  return url ? <img src={url} alt={a.file_name} className={className} /> : <span className={className + ' block animate-pulse bg-latte/60'} />;
}

async function openFile(a: Attachment, download = false) {
  const f = await fetchFile(`/attachments/${a.id}`);
  if (download || androidBridge()) return saveBlob(f.blob, a.file_name);
  const u = URL.createObjectURL(f.blob);
  window.open(u, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}

export function AttachmentPicker({ value, onChange }: { value: Attachment[]; onChange: (v: Attachment[]) => void }) {
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    if (value.length + files.length > 10) return toast('Tối đa 10 ảnh/tệp cho mỗi giao dịch', 'error');
    setBusy(true);
    try {
      const fd = new FormData();
      for (const f of Array.from(files)) fd.append('files', await compressImage(f));
      const data = await api.upload<Attachment[]>('/attachments', fd);
      onChange([...value, ...data]);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
      if (camRef.current) camRef.current.value = '';
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div>
      <span className="label">Ảnh chứng từ / biên lai chuyển khoản</span>
      <div className="flex flex-wrap gap-2">
        {value.map((a) => (
          <div key={a.id} className="group relative h-20 w-20 overflow-hidden rounded-xl border border-line bg-latte/40">
            {a.mime_type.startsWith('image/') && !a.mime_type.includes('hei') ? (
              <AttImg a={a} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-1 text-center text-[10px] text-coffee">
                <FileText size={20} />
                <span className="line-clamp-2 break-all">{a.file_name}</span>
              </div>
            )}
            <button type="button" onClick={() => onChange(value.filter((x) => x.id !== a.id))} className="absolute right-1 top-1 rounded-full bg-deep/70 p-0.5 text-white" aria-label="Bỏ ảnh">
              <X size={14} />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => camRef.current?.click()} className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-primary/40 text-[11px] text-primary hover:bg-primary/5">
          <Camera size={20} /> Chụp ảnh
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-primary/40 text-[11px] text-primary hover:bg-primary/5">
          {busy ? <Spinner /> : <ImagePlus size={20} />} Chọn ảnh
        </button>
      </div>
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => upload(e.target.files)} />
      <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
    </div>
  );
}

export function AttachmentGallery({ items }: { items: Attachment[] }) {
  const [view, setView] = useState<Attachment | null>(null);
  if (!items.length) return null;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {items.map((a) =>
          a.mime_type.startsWith('image/') && !a.mime_type.includes('hei') ? (
            <button key={a.id} type="button" onClick={() => setView(a)} className="h-24 w-24 overflow-hidden rounded-xl border border-line">
              <AttImg a={a} className="h-full w-full object-cover" />
            </button>
          ) : (
            <button key={a.id} type="button" onClick={() => openFile(a)} className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-xl border border-line p-1 text-center text-[10px] text-coffee">
              <FileText size={22} />
              <span className="line-clamp-2 break-all">{a.file_name}</span>
            </button>
          ),
        )}
      </div>
      {view && (
        <div className="animate-fade fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4" onClick={() => setView(null)}>
          <AttImg a={view} className="max-h-full max-w-full rounded-lg object-contain" />
          <div className="absolute right-4 top-4 flex gap-2">
            <button type="button" onClick={(e) => (e.stopPropagation(), openFile(view, true))} className="btn-sm btn bg-white/90 text-ink">
              Tải về
            </button>
            <button className="btn-sm btn bg-white/90 text-ink" onClick={() => setView(null)}>
              Đóng
            </button>
          </div>
        </div>
      )}
    </>
  );
}
