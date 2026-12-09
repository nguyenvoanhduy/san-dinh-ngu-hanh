// Hình học thiên nhiên mềm: búp tán lá (hơi lồi lõm), đá cuội, thân đa cong + rễ phụ, tre cong có mấu, cau với tàu lá cong, cỏ.
import { BufferGeometry, Float32BufferAttribute, SphereGeometry } from 'three';
import { mulberry32 } from './shared';
import { merge, smoothed, taperTube } from './softGeo';
import { detail } from '../quality';

/** Hình cầu hơi lồi lõm — dùng cho tán lá, đá, bụi cây (đã làm mượt normal) */
function lumpy(seed: number, amp: number, wseg = 16, hseg = 12): BufferGeometry {
  const rnd = mulberry32(seed);
  const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
  const g = new SphereGeometry(0.5, detail(wseg), detail(hseg, 4));
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = Math.sin(x * 6 + ph[0]) * Math.sin(y * 5 + ph[1]) + Math.sin(z * 7 + ph[2]) * Math.sin(x * 4 + ph[3]) * 0.8;
    const k = 1 + amp * n;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return smoothed(g);
}
export const puffGeo = lumpy(7, 0.1);
/** Cầu thấp poly (192 tam giác) cho vật nhỏ lặp nhiều: đá lát, hạt, nụ */
export const lowSphere = new SphereGeometry(0.5, detail(12), detail(8, 4));
export const rockGeo = lumpy(21, 0.2, 14, 10);

/** Một bụi cỏ: nhiều lá cong, đáy y=0, cao ~1 */
export const grassTuftGeo: BufferGeometry = (() => {
  const rnd = mulberry32(5);
  const blades: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rnd();
    const h = 0.2 + rnd() * 0.22;
    const lean = 0.06 + rnd() * 0.1;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const ox = c * 0.06;
    const oz = s * 0.06;
    blades.push(
      taperTube(
        [[ox, 0, oz], [ox + c * lean * 0.3, h * 0.5, oz + s * lean * 0.3], [ox + c * lean, h, oz + s * lean]],
        0.07, 0.006, { segs: 3, radial: 4, radiusFn: (t) => 0.07 * (1 - t) + 0.006 },
      ),
    );
  }
  return merge(blades);
})();

/** Thân đa cong (gốc loe, rễ bạnh, cành vươn ra, rễ phụ thả xuống). Gốc ở y=0. */
export function daTrunkGeo(seed: number): BufferGeometry {
  const rnd = mulberry32(seed);
  const parts: BufferGeometry[] = [];
  const lean = 0.25 + rnd() * 0.2;
  const dir = rnd() * Math.PI * 2;
  const lx = Math.cos(dir) * lean;
  const lz = Math.sin(dir) * lean;
  parts.push(
    taperTube([[0, -0.15, 0], [lx * 0.3, 0.9, lz * 0.3], [-lx * 0.2, 1.9, -lz * 0.2], [lx * 0.5, 2.9, lz * 0.5]], 0.5, 0.35, {
      segs: 28, radial: 12, radiusFn: (t) => 0.38 + 0.5 * Math.exp(-t * 6.5),
    }),
  );
  // rễ bạnh
  const nb = 5;
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + rnd() * 0.6;
    const c = Math.cos(a);
    const s = Math.sin(a);
    parts.push(taperTube([[c * 0.15, 1.0, s * 0.15], [c * 0.6, 0.38, s * 0.6], [c * 1.25, 0.0, s * 1.25]], 0.2, 0.05, { segs: 10, radial: 7, radiusFn: (t) => 0.2 - 0.15 * t }));
  }
  // cành + rễ phụ
  const nc = 4;
  for (let i = 0; i < nc; i++) {
    const a = (i / nc) * Math.PI * 2 + rnd();
    const c = Math.cos(a);
    const s = Math.sin(a);
    const reach = 1.5 + rnd() * 0.9;
    const top: [number, number, number] = [lx * 0.5 + c * reach, 3.5 + rnd() * 0.6, lz * 0.5 + s * reach];
    parts.push(taperTube([[lx * 0.5, 2.7, lz * 0.5], [lx * 0.5 + c * reach * 0.45, 3.0, lz * 0.5 + s * reach * 0.45], top], 0.2, 0.08, { segs: 12, radial: 8, radiusFn: (t) => 0.22 - 0.13 * t }));
    // rễ phụ thả từ cành
    const nr = 2 + Math.floor(rnd() * 2);
    for (let k = 0; k < nr; k++) {
      const u = 0.55 + 0.4 * rnd();
      const sx = lx * 0.5 + c * reach * u + (rnd() - 0.5) * 0.3;
      const sz = lz * 0.5 + s * reach * u + (rnd() - 0.5) * 0.3;
      const sy = 2.9 + 0.6 * u;
      const ex = sx + (rnd() - 0.5) * 0.5;
      const ez = sz + (rnd() - 0.5) * 0.5;
      parts.push(
        taperTube([[sx, sy, sz], [sx + (ex - sx) * 0.2 + 0.08, sy * 0.6, sz + (ez - sz) * 0.2], [ex, 0.03, ez]], 0.04, 0.02, {
          segs: 10, radial: 5, radiusFn: (t) => 0.026 + 0.012 * (1 - t),
        }),
      );
    }
  }
  return merge(parts);
}

/** Thân tre đơn vị (cao 1, cong vòng nhẹ, có mấu). Scale đều theo chiều cao thực. */
export const bambooGeo: BufferGeometry = taperTube(
  [[0, 0, 0], [0.005, 0.3, 0], [0.03, 0.62, 0], [0.085, 0.88, 0], [0.17, 1.0, 0]],
  0.02, 0.012, {
    segs: 30, radial: 6,
    radiusFn: (t) => {
      const f = (t * 5) % 1;
      const d = Math.min(f, 1 - f);
      return 0.02 * (1 - 0.35 * t) * (1 + 0.38 * Math.exp(-Math.pow(d * 18, 2)));
    },
  },
);
/** Đỉnh của thân tre đơn vị (để đặt tán lá) */
export const BAMBOO_TIP: [number, number] = [0.17, 1.0];

/** Thân cau đơn vị: cao 1, cong nhẹ, nhiều vòng ngấn */
export const cauTrunkGeo: BufferGeometry = taperTube(
  [[0, 0, 0], [0.01, 0.35, 0], [0.04, 0.7, 0], [0.1, 1.0, 0]],
  0.05, 0.035, {
    segs: 28, radial: 7,
    radiusFn: (t) => {
      const f = (t * 14) % 1;
      const d = Math.min(f, 1 - f);
      return (0.058 - 0.022 * t + 0.012 * Math.exp(-t * 14)) * (1 + 0.12 * Math.exp(-Math.pow(d * 14, 2)));
    },
  },
);
export const CAU_TIP: [number, number] = [0.1, 1.0];

/** Tàu lá cong rũ (dải có nếp gấp giữa): gốc ở gốc toạ độ, vươn theo +x */
export function frondGeo(len = 2.1, wMax = 0.3, segs = 12): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = len * t;
    const y = len * (0.55 * t - 0.62 * t * t);
    const w = wMax * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.8) + 0.004;
    const fold = 0.35 * w;
    pos.push(x, y - fold, -w, x, y + 0.012, 0, x, y - fold, w);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 3;
    const b = a + 3;
    idx.push(a, a + 1, b, b, a + 1, b + 1, a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
