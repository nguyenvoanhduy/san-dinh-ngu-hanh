// Chất lượng đồ họa: "nhẹ" cho điện thoại / máy yếu / trình duyệt vẽ bằng CPU, "cao" cho máy có card đồ họa.
// Ưu tiên: ?q=low|high trên URL → lựa chọn đã lưu → tự đoán theo thiết bị.
const KEY = 'xemmenh.quality.v1';
export type Quality = 'low' | 'high';

/** Tên card đồ họa trình duyệt đang dùng + có phải đang vẽ bằng CPU (không tăng tốc phần cứng) không */
function probeGpu(): { renderer: string; software: boolean } {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return { renderer: 'không có WebGL', software: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const software = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(renderer);
    return { renderer, software };
  } catch {
    return { renderer: 'không rõ', software: false };
  }
}

export const GPU = typeof document !== 'undefined' ? probeGpu() : { renderer: '', software: false };
/** Trình duyệt đang vẽ 3D bằng CPU → rất chậm, cần bật tăng tốc phần cứng */
export const SOFTWARE_GL = GPU.software;

function detect(): Quality {
  try {
    const q = new URLSearchParams(location.search).get('q');
    if (q === 'low' || q === 'high') return q;
    if (SOFTWARE_GL) return 'low';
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

/** Số phân đoạn hình khối: chế độ nhẹ dùng ~55% (vẫn bo tròn, ít mặt hơn) */
export function detail(n: number, min = 6): number {
  return LOW ? Math.max(min, Math.round(n * 0.55)) : n;
}

/** Đổi chất lượng rồi tải lại trang (hình học được dựng một lần lúc khởi động) */
export function setQuality(q: Quality) {
  localStorage.setItem(KEY, q);
  const url = new URL(location.href);
  url.searchParams.delete('q');
  location.replace(url.toString());
}
