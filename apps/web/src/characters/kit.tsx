// Bộ công cụ dựng nhân vật MỀM: hình học bo tròn dùng chung (singleton), vật liệu cache, hàm toán hoạt ảnh.
// Mọi geometry ở đây tạo MỘT lần cho cả game — nhiều nhân vật dùng chung để nhẹ GPU.
import { forwardRef, type ReactNode } from 'react';
import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, DoubleSide, FrontSide, LatheGeometry, MeshBasicMaterial,
  MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
  type Group, type Material, type Side,
} from 'three';
import { GEO } from '../zones/shared';
import { detail } from '../quality';

export type V3 = [number, number, number];

// ───────────────────────── toán hoạt ảnh ─────────────────────────
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
/** hệ số làm mượt độc lập khung hình: x += (target - x) * damp(λ, dt) */
export const damp = (lambda: number, dt: number) => 1 - Math.exp(-lambda * dt);
/** góc ngắn nhất a→b */
export const angDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** bướu 0→1→0 trong [a, b] (dạng sin) */
export const bump = (x: number, a: number, b: number) => (x <= a || x >= b ? 0 : Math.sin(((x - a) / (b - a)) * Math.PI));
/** xung tuần hoàn: trả 0..1 trong `dur` giây đầu của mỗi chu kỳ `period` (lệch pha theo seed) */
export function pulse(t: number, period: number, dur: number, seed = 0): number {
  const l = (((t + seed) % period) + period) % period;
  return l < dur ? Math.sin((l / dur) * Math.PI) : 0;
}
/** chớp mắt tất định: 1 = mở, 0 = nhắm (thỉnh thoảng chớp đôi) */
export function blinkOpen(t: number, seed: number, period = 3.7): number {
  const p = period + (seed % 1.3);
  const l = (((t + seed * 7.13) % p) + p) % p;
  let c = l < 0.16 ? Math.sin((l / 0.16) * Math.PI) : 0;
  // chớp đôi mỗi chu kỳ thứ 3
  const cyc = Math.floor((t + seed * 7.13) / p);
  if (cyc % 3 === 0 && l > 0.24 && l < 0.4) c = Math.sin(((l - 0.24) / 0.16) * Math.PI);
  return 1 - c;
}

/** Lò xo 1D (dao động tắt dần) cho chuyển động thứ cấp: dây nón, vạt áo, râu, đuôi… */
export class Spring {
  x = 0;
  v = 0;
  constructor(public k = 90, public c = 9) {}
  step(target: number, dt: number) {
    const h = Math.min(dt, 1 / 30);
    this.v += ((target - this.x) * this.k - this.v * this.c) * h;
    this.x += this.v * h;
    return this.x;
  }
}

// ───────────────────────── vật liệu ─────────────────────────
export interface CMatOpts {
  rough?: number;
  metal?: number;
  emissive?: string;
  ei?: number;
  side?: Side;
  map?: CanvasTexture | null;
  opacity?: number;
}
const cmatCache = new Map<string, Material>();
/** Vật liệu nhân vật (smooth shading), cache theo khoá. KHÔNG sửa vật liệu trả về. */
export function cmat(color: string, o: CMatOpts = {}): MeshStandardMaterial {
  const key = `${color}|${o.rough ?? ''}|${o.metal ?? ''}|${o.emissive ?? ''}|${o.ei ?? ''}|${o.side ?? ''}|${o.map?.uuid ?? ''}|${o.opacity ?? ''}`;
  let m = cmatCache.get(key) as MeshStandardMaterial | undefined;
  if (!m) {
    m = new MeshStandardMaterial({
      color,
      roughness: o.rough ?? 0.75,
      metalness: o.metal ?? 0,
      emissive: new Color(o.emissive ?? '#000000'),
      emissiveIntensity: o.ei ?? 1,
      side: o.side ?? FrontSide,
      map: o.map ?? null,
      transparent: o.opacity !== undefined && o.opacity < 1,
      opacity: o.opacity ?? 1,
    });
    cmatCache.set(key, m);
  }
  return m;
}
/** Vật liệu không chiếu sáng (mắt, má hồng…) */
export function bmat(color: string, opacity = 1): MeshBasicMaterial {
  const key = `B|${color}|${opacity}`;
  let m = cmatCache.get(key) as MeshBasicMaterial | undefined;
  if (!m) {
    m = new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    cmatCache.set(key, m);
  }
  return m;
}
export const DS = DoubleSide;

/** pha màu: t>0 sáng hơn (về trắng), t<0 tối hơn (về đen) */
const shadeCache = new Map<string, string>();
export function shade(hex: string, t: number): string {
  const k = hex + t;
  let r = shadeCache.get(k);
  if (!r) {
    r = '#' + new Color(hex).lerp(new Color(t > 0 ? '#ffffff' : '#000000'), Math.abs(t)).getHexString();
    shadeCache.set(k, r);
  }
  return r;
}

// ───────────────────────── hình học ─────────────────────────
const geoCache = new Map<string, BufferGeometry>();
function cached<T extends BufferGeometry>(key: string, make: () => T): T {
  let g = geoCache.get(key) as T | undefined;
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

/** Lathe từ profile [r, y] (y tăng dần từ đáy lên đỉnh → pháp tuyến hướng ra ngoài) */
export function latheC(key: string, profile: [number, number][], seg = 20): LatheGeometry {
  return cached('lathe:' + key, () => new LatheGeometry(profile.map(([r, y]) => new Vector2(Math.max(r, 0), y)), detail(seg)));
}

/**
 * Chi thuôn (capsule hai đầu tròn, bán kính khác nhau). Gốc (khớp) ở tâm đầu trên, chi kéo dài xuống -Y.
 * Dùng cho bắp tay, cẳng tay, đùi, cẳng chân, cổ, đuôi…
 */
export function limbGeo(rTop: number, rBot: number, len: number, seg = 18): LatheGeometry {
  const key = `limb:${rTop}:${rBot}:${len}:${seg}`;
  return cached(key, () => {
    const pts: Vector2[] = [];
    const n = 6;
    // bán cầu dưới (từ đáy đi lên)
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + (i / n) * (Math.PI / 2);
      pts.push(new Vector2(Math.cos(a) * rBot, -len + Math.sin(a) * rBot));
    }
    // bán cầu trên
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * (Math.PI / 2);
      pts.push(new Vector2(Math.cos(a) * rTop, Math.sin(a) * rTop));
    }
    pts[0].x = 0;
    pts[pts.length - 1].x = 0;
    return new LatheGeometry(pts, detail(seg));
  });
}

/** Ống cong Catmull-Rom (cache theo key) — dây nón, sừng, râu, đuôi, chân bàn cong… */
export function tubeC(key: string, points: V3[], radius: number, seg = 24, radial = 8, closed = false): TubeGeometry {
  return cached('tube:' + key, () => {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed, 'catmullrom', 0.5);
    return new TubeGeometry(curve, detail(seg), radius, detail(radial, 4), closed);
  });
}

/** Ống thuôn nhọn dần (sừng, lông đuôi, râu rồng): bán kính giảm từ r0 → r1 dọc đường cong */
export function taperTube(key: string, points: V3[], r0: number, r1: number, seg = 24, radial = 10): BufferGeometry {
  seg = detail(seg);
  radial = detail(radial, 4);
  return cached('taper:' + key, () => {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'catmullrom', 0.5);
    const g = new TubeGeometry(curve, seg, 1, radial, false);
    // co bán kính từng vòng: dịch đỉnh về tâm đường cong
    const pos = g.attributes.position;
    const center = new Vector3();
    const v = new Vector3();
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      curve.getPointAt(u, center);
      const r = lerp(r0, r1, u);
      for (let j = 0; j <= radial; j++) {
        const idx = i * (radial + 1) + j;
        v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(r).add(center);
        pos.setXYZ(idx, v.x, v.y, v.z);
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  });
}

/** Cung tròn (nửa xuyến) — mắt cười ^^, miệng cười, lông mày cong */
export function arcGeo(r: number, tube: number, arc = Math.PI): TorusGeometry {
  return cached(`arc:${r}:${tube}:${arc}`, () => new TorusGeometry(r, tube, detail(8, 4), detail(20), arc));
}
export function torusGeo(r: number, tube: number, arc = Math.PI * 2): TorusGeometry {
  return cached(`torus:${r}:${tube}:${arc}`, () => new TorusGeometry(r, tube, detail(12), detail(36), arc));
}
/** Chỏm cầu (tóc, mũ) — thetaLength đo từ đỉnh */
export function capGeo(r: number, theta: number): SphereGeometry {
  return cached(`cap:${r}:${theta}`, () => new SphereGeometry(r, detail(20), detail(10), 0, Math.PI * 2, 0, theta));
}
/** Cầu bán kính 0.5, mượt (từ shared) */
export const SPH = GEO.sphere;
export const SPH_LO = cached('sphLo', () => new SphereGeometry(0.5, detail(14), detail(10)));

// ───────────────────────── texture nón lá ─────────────────────────
let hatTex: CanvasTexture | null = null;
/** Vân vòng tròn đồng tâm của nón lá (theo trục v của Lathe) + gân lá mảnh */
export function hatTexture(): CanvasTexture {
  if (hatTex) return hatTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 256);
  // gân lá dọc (theo u) rất nhạt
  for (let x = 0; x < 64; x += 4) {
    g.fillStyle = x % 8 === 0 ? 'rgba(120,95,40,0.10)' : 'rgba(255,255,255,0.10)';
    g.fillRect(x, 0, 2, 256);
  }
  // vòng nan tre (theo v)
  for (let y = 6; y < 256; y += 16) {
    g.fillStyle = 'rgba(140,105,40,0.35)';
    g.fillRect(0, y, 64, 2);
    g.fillStyle = 'rgba(255,250,230,0.35)';
    g.fillRect(0, y + 2, 64, 1);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(6, 1);
  hatTex = t;
  return t;
}

// ───────────────────────── JSX gọn ─────────────────────────
type GeoLike = BufferGeometry | keyof typeof GEO;
interface MProps {
  geo: GeoLike;
  c?: string;
  m?: Material;
  p?: V3;
  s?: V3 | number;
  r?: V3;
  cast?: boolean;
  o?: CMatOpts;
  visible?: boolean;
}
/** Một mesh tĩnh: <M geo="sphere" c="#fff" p={[..]} s={..} /> */
export const M = forwardRef<import('three').Mesh, MProps>(function M({ geo, c = '#ffffff', m, p, s, r, cast, o, visible }, ref) {
  const g = typeof geo === 'string' ? GEO[geo] : geo;
  const scale: V3 | undefined = typeof s === 'number' ? [s, s, s] : s;
  return <mesh ref={ref} geometry={g} material={m ?? cmat(c, o)} position={p} scale={scale} rotation={r} castShadow={cast} visible={visible} />;
});

/** Nhóm có ref theo tên: <G n="head" b={bind} p={..}>…</G> */
export function G({ n, b, p, r, s, children }: { n?: string; b?: Binder; p?: V3; r?: V3; s?: V3 | number; children?: ReactNode }) {
  const scale: V3 | undefined = typeof s === 'number' ? [s, s, s] : s;
  return (
    <group ref={n && b ? b(n) : undefined} position={p} rotation={r} scale={scale}>
      {children}
    </group>
  );
}

export type Binder = (name: string) => (g: Group | null) => void;
/** Tạo bộ ref theo tên (ổn định giữa các lần render) */
export function makeRig(): { refs: Record<string, Group | undefined>; bind: Binder } {
  const refs: Record<string, Group | undefined> = {};
  const fns = new Map<string, (g: Group | null) => void>();
  const bind: Binder = (name) => {
    let f = fns.get(name);
    if (!f) {
      f = (g) => {
        refs[name] = g ?? undefined;
      };
      fns.set(name, f);
    }
    return f;
  };
  return { refs, bind };
}
