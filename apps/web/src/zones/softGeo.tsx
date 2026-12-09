// Công cụ hình học MỀM dùng cho môi trường: ống thon (taper tube), quét tiết diện (sweep), lathe có cache,
// capsule dạng thanh, texture ngói... Mọi thứ đều smooth-shading, dùng lại geometry/material.
import {
  BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, RepeatWrapping,
  SRGBColorSpace, Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lathe, GEO } from './shared';
import type { Vec3 } from '../layout';
import { detail } from '../quality';

export { lathe };

/** Ống cong đi qua các điểm, bán kính thay đổi dọc đường (r0 → r1, có thể truyền hàm). Đầu cuối bán kính 0 sẽ thành mũi nhọn tròn. */
export function taperTube(
  points: Vec3[],
  r0: number,
  r1: number,
  opts: { segs?: number; radial?: number; radiusFn?: (t: number) => number; tension?: number } = {},
): BufferGeometry {
  const segs = opts.segs ?? 40;
  const radial = opts.radial ?? 10;
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'catmullrom', opts.tension ?? 0.5);
  const frames = curve.computeFrenetFrames(segs, false);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const P = new Vector3();
  const N = new Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, P);
    const r = opts.radiusFn ? opts.radiusFn(t) : r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      N.set(0, 0, 0).addScaledVector(frames.normals[i], c).addScaledVector(frames.binormals[i], s).normalize();
      pos.push(P.x + N.x * r, P.y + N.y * r, P.z + N.z * r);
      nor.push(N.x, N.y, N.z);
      uv.push(j / radial, t);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Hợp nhất nhiều geometry (cùng thuộc tính, đều có index) thành một draw call */
export function merge(geos: BufferGeometry[]): BufferGeometry {
  const list = geos.map((g) => {
    const c = g.clone();
    c.deleteAttribute('uv');
    if (!c.getAttribute('normal')) c.computeVertexNormals();
    return c;
  });
  return mergeGeometries(list, false) ?? new BufferGeometry();
}

/** Làm mượt normal sau khi biến dạng (hàn đường nối rồi tính lại) */
export function smoothed(g: BufferGeometry): BufferGeometry {
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  return m;
}

/**
 * Quét một tiết diện 2D [ngang, lên] dọc một đường đi 3D. Khung: ngang = Y × tiếp tuyến, lên = tiếp tuyến × ngang.
 * Dùng cho mặt cầu, bờ ao, dải đường... Tiết diện khép kín nếu closed.
 */
export function sweep(path: Vec3[], profile: [number, number][], closed = true): BufferGeometry {
  const n = path.length;
  const m = profile.length;
  const pos: number[] = [];
  const idx: number[] = [];
  const T = new Vector3();
  const L = new Vector3();
  const U = new Vector3();
  const Y = new Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(n - 1, i + 1)];
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    L.crossVectors(Y, T).normalize();
    U.crossVectors(T, L).normalize();
    for (let j = 0; j < m; j++) {
      const [lat, up] = profile[j];
      pos.push(path[i][0] + L.x * lat + U.x * up, path[i][1] + L.y * lat + U.y * up, path[i][2] + L.z * lat + U.z * up);
    }
  }
  const mm = closed ? m : m - 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < mm; j++) {
      const a = i * m + j;
      const b = i * m + ((j + 1) % m);
      const c = (i + 1) * m + j;
      const d = (i + 1) * m + ((j + 1) % m);
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Hình chữ nhật bo góc làm tiết diện [ngang, lên] (tâm ở giữa) */
export function roundedSection(w: number, h: number, r: number, arc = 4): [number, number][] {
  const out: [number, number][] = [];
  const corners: [number, number, number][] = [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
    [w / 2 - r, -h / 2 + r, Math.PI * 1.5],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let k = 0; k <= arc; k++) {
      const a = a0 + (k / arc) * (Math.PI / 2);
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  }
  return out;
}

const capCache = new Map<string, BufferGeometry>();
/** Thanh tròn đầu bo (capsule) nằm dọc trục X, dài `len` (không tính hai bán cầu), bán kính r */
export function capsuleBar(r: number, len: number): BufferGeometry {
  const key = `${r}|${len}`;
  let g = capCache.get(key);
  if (!g) {
    g = new CapsuleGeometry(r, len, detail(6, 3), detail(16));
    g.rotateZ(Math.PI / 2);
    capCache.set(key, g);
  }
  return g;
}

const latheCache = new Map<string, BufferGeometry>();
/** Lathe có cache theo khoá — dùng cho bệ, cột, bình... */
export function cachedLathe(key: string, make: () => [number, number][], seg = 20): BufferGeometry {
  let g = latheCache.get(key);
  if (!g) {
    g = lathe(make(), seg);
    latheCache.set(key, g);
  }
  return g;
}

/** Bệ tròn có gờ uốn (ogee): đáy loe, eo thắt, mặt trên bo. rb = bán kính đáy, rt = bán kính mặt trên, h = cao */
export function pedestalGeo(rb: number, rt: number, h: number): BufferGeometry {
  return cachedLathe(`ped|${rb}|${rt}|${h}`, () => {
    const pts: [number, number][] = [[0, 0]];
    const N = 14;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      // eo thắt (s-curve) giữa đáy và mặt trên + bo tròn hai mép
      const s = t * t * (3 - 2 * t);
      let r = rb + (rt - rb) * s;
      r += Math.sin(t * Math.PI) * (rb - rt) * -0.0 + Math.sin(t * Math.PI * 2) * 0.03 * rb;
      pts.push([r, t * h]);
    }
    // mép bo tròn trên cùng
    pts.push([rt * 0.9, h + h * 0.04], [rt * 0.5, h + h * 0.05], [0, h + h * 0.05]);
    return pts;
  });
}

/** Cổ bình / cột tròn thon (entasis): đáy rb, đỉnh rt, phình giữa `bulge` */
export function columnGeo(rb: number, rt: number, h: number, bulge = 0.08): BufferGeometry {
  return cachedLathe(`col|${rb}|${rt}|${h}|${bulge}`, () => {
    const pts: [number, number][] = [];
    const N = 12;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      pts.push([rb + (rt - rb) * t + Math.sin(t * Math.PI) * bulge, t * h]);
    }
    return pts;
  }, 28);
}

/** Viên thuốc (pill) nằm ngang theo trục Z, dài 1, rộng 1, dày 1 (scale để dùng) */
export const PILL = (() => {
  const g = new CapsuleGeometry(0.5, 0.0001, detail(6, 3), detail(14));
  g.rotateX(Math.PI / 2);
  // capsule dài (0.0001 + 1) theo Z → scale z = chiều dài thực
  return g;
})();

/** Giọt nước / búp / ngọn lửa mượt, cao 1 (đáy y=0, đỉnh y=1), rộng tối đa 1 */
export const TEARDROP = cachedLathe('tear', () => {
  const pts: [number, number][] = [[0, 0]];
  const N = 16;
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    pts.push([0.5 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 1.1) * (1 - t * 0.15), t]);
  }
  pts[pts.length - 1] = [0, 1];
  return pts;
}, 20);

/** Điểm đặt `n` mẫu đều theo chiều dài trên một đường Catmull-Rom 2D (x,z) */
export function sampleSpline(ctrl: [number, number][], step: number, tension = 0.5): { pts: [number, number][]; tan: [number, number][]; len: number } {
  const curve = new CatmullRomCurve3(ctrl.map(([x, z]) => new Vector3(x, 0, z)), false, 'catmullrom', tension);
  const len = curve.getLength();
  const n = Math.max(2, Math.round(len / step));
  const pts: [number, number][] = [];
  const tan: [number, number][] = [];
  const T = new Vector3();
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = curve.getPointAt(u);
    curve.getTangentAt(u, T);
    pts.push([p.x, p.z]);
    tan.push([T.x, T.z]);
  }
  return { pts, tan, len };
}

// ---------- texture ngói âm dương (dùng chung cho mọi mái) ----------
let tileTex: CanvasTexture | null = null;
export function roofTileTexture(): CanvasTexture {
  if (tileTex) return tileTex;
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, S, S);
  // các gờ ngói ống chạy từ nóc xuống mái (dọc theo v): sọc sáng/tối mềm
  const grad = c.createLinearGradient(0, 0, S, 0);
  grad.addColorStop(0, '#9a9a9a');
  grad.addColorStop(0.18, '#e6e6e6');
  grad.addColorStop(0.5, '#ffffff');
  grad.addColorStop(0.82, '#e6e6e6');
  grad.addColorStop(1, '#9a9a9a');
  c.fillStyle = grad;
  c.fillRect(0, 0, S, S);
  // vảy ngói cong ở chân mỗi hàng
  c.fillStyle = 'rgba(70,50,40,0.22)';
  for (let r = 0; r < 4; r++) {
    c.beginPath();
    c.ellipse(S / 2, r * (S / 4) + S / 4, S * 0.42, 7, 0, 0, Math.PI);
    c.fill();
  }
  const t = new CanvasTexture(cv);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  tileTex = t;
  return t;
}

export function jitterColor(base: string, rand: () => number, amount = 0.06): string {
  const c = new Color(base);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h + (rand() - 0.5) * amount * 0.5, hsl.s, Math.min(1, Math.max(0, hsl.l + (rand() - 0.5) * amount * 2)));
  return '#' + c.getHexString();
}

export { GEO };
