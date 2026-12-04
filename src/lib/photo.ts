/**
 * Nén ảnh ngay trên máy trước khi lưu: ảnh đại diện cắt vuông 320 px, ảnh bìa tối đa 1400 px.
 * Ảnh chỉ nằm trong dữ liệu của app (và bản đồng bộ Drive của chính người dùng), không gửi đi đâu khác.
 */
async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* rơi xuống cách dùng thẻ img */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function compressPhoto(file: Blob, kind: 'avatar' | 'cover'): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Hãy chọn một file ảnh');
  const bmp = await loadBitmap(file);
  const w = bmp.width;
  const h = bmp.height;
  let sx = 0;
  let sy = 0;
  let sw = w;
  let sh = h;
  let tw: number;
  let th: number;
  if (kind === 'avatar') {
    const side = Math.min(w, h);
    sx = (w - side) / 2;
    sy = Math.max(0, (h - side) / 3); // lệch lên trên một chút để giữ khuôn mặt
    sw = sh = side;
    tw = th = Math.min(320, side);
  } else {
    const scale = Math.min(1, 1400 / Math.max(w, h));
    tw = Math.round(w * scale);
    th = Math.round(h * scale);
  }
  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, sx, sy, sw, sh, 0, 0, tw, th);
  if ('close' in bmp) bmp.close();
  let q = kind === 'avatar' ? 0.86 : 0.8;
  let out = canvas.toDataURL('image/jpeg', q);
  while (out.length > 650_000 && q > 0.4) {
    q -= 0.1;
    out = canvas.toDataURL('image/jpeg', q);
  }
  return out;
}
