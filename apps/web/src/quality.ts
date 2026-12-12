// Cài đặt đồ họa.
// - Chất lượng (cần tải lại trang vì hình khối dựng một lần lúc khởi động):
//     low    = Nhẹ  — siêu nhẹ cho điện thoại yếu / máy vẽ bằng CPU
//     medium = Vừa  — đầy đủ chi tiết, chất liệu, bầu trời; không bóng đổ
//     high   = Cao  — như Vừa + bóng đổ
//   Ưu tiên: ?q=low|medium|high trên URL → lựa chọn đã lưu → tự đoán theo thiết bị.
// - Độ nét (DPR): đổi được ngay khi đang chơi — 'auto' tự điều chỉnh theo FPS, hoặc cố định.
import { create } from 'zustand';

const KEY = 'xemmenh.quality.v1';
const DPR_KEY = 'xemmenh.dpr.v1';
export type Quality = 'low' | 'medium' | 'high';
const QUALITIES: Quality[] = ['low', 'medium', 'high'];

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

const isQuality = (v: unknown): v is Quality => QUALITIES.includes(v as Quality);

/** Mức tự chọn theo thiết bị (khi người chơi chưa chọn) */
export const AUTO_QUALITY: Quality = (() => {
  try {
    if (SOFTWARE_GL) return 'low';
    const touch = matchMedia('(pointer: coarse)').matches;
    const weakCpu = (navigator.hardwareConcurrency ?? 8) <= 4;
    return touch || weakCpu ? 'low' : 'high';
  } catch {
    return 'high';
  }
})();

function detect(): Quality {
  try {
    const q = new URLSearchParams(location.search).get('q');
    if (isQuality(q)) return q;
    const saved = localStorage.getItem(KEY);
    if (isQuality(saved)) return saved;
  } catch {
    /* bỏ qua */
  }
  return AUTO_QUALITY;
}

export const QUALITY: Quality = detect();
/** Chế độ siêu nhẹ (hình khối giản lược, chất liệu đơn giản, gộp cả khu ở xa…) */
export const LOW = QUALITY === 'low';
/** Có bóng đổ */
export const SHADOWS = QUALITY === 'high';

export const QUALITY_LABEL: Record<Quality, string> = { low: 'Nhẹ', medium: 'Vừa', high: 'Cao' };

/** Hệ số độ phân giải cho texture vẽ bằng canvas (chữ nổi, tường Hoa Giáp, la bàn) */
export const TEX_SCALE = LOW ? 1 : 2;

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

// ───────── Độ nét ─────────
export type DprMode = 'auto' | number;
export const DEVICE_DPR = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
/** Các mức độ nét cố định cho người chọn (lọc theo màn hình thật) */
const NATIVE = Math.min(Math.max(DEVICE_DPR, 1), 3);
/** "Siêu nét": vẽ cao hơn màn hình rồi thu nhỏ (khử răng cưa cực mịn) — rất nặng */
const SUPER = Math.min(Math.round(NATIVE * 1.5 * 4) / 4, 4);
export const DPR_CHOICES: { label: string; value: number }[] = [
  { label: 'Thấp', value: 1 },
  { label: 'Vừa', value: 1.5 },
  { label: 'Cao', value: 2 },
  { label: 'Gốc màn hình', value: Math.round(NATIVE * 100) / 100 },
  { label: 'Siêu nét', value: SUPER },
].filter((c, i, arr) => (c.value <= NATIVE + 0.01 || c.label === 'Siêu nét') && arr.findIndex((x) => x.value === c.value) === i);

function loadDprMode(): DprMode {
  try {
    const v = localStorage.getItem(DPR_KEY);
    if (!v || v === 'auto') return 'auto';
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 'auto';
  } catch {
    return 'auto';
  }
}

export const useGfx = create<{ dprMode: DprMode; setDprMode: (m: DprMode) => void }>((set) => ({
  dprMode: loadDprMode(),
  setDprMode: (dprMode) => {
    localStorage.setItem(DPR_KEY, String(dprMode));
    set({ dprMode });
  },
}));
