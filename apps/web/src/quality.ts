// Chất lượng đồ họa: "nhẹ" cho điện thoại / máy yếu, "cao" cho máy bàn.
// Ưu tiên: ?q=low|high trên URL → lựa chọn đã lưu → tự đoán theo thiết bị.
const KEY = 'xemmenh.quality.v1';
export type Quality = 'low' | 'high';

function detect(): Quality {
  try {
    const q = new URLSearchParams(location.search).get('q');
    if (q === 'low' || q === 'high') return q;
    const saved = localStorage.getItem(KEY);
    if (saved === 'low' || saved === 'high') return saved;
    const touch = matchMedia('(pointer: coarse)').matches;
    const weakCpu = (navigator.hardwareConcurrency ?? 8) <= 4;
    return touch || weakCpu ? 'low' : 'high';
  } catch {
    return 'high';
  }
}

export const QUALITY: Quality = detect();
export const LOW = QUALITY === 'low';

/** Đổi chất lượng rồi tải lại trang (hình học được dựng một lần lúc khởi động) */
export function setQuality(q: Quality) {
  localStorage.setItem(KEY, q);
  const url = new URL(location.href);
  url.searchParams.delete('q');
  location.replace(url.toString());
}
