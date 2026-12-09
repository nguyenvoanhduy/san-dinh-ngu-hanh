// Đèn lồng tròn kiểu Hội An: thân lụa phình tròn có gân dọc, nắp vàng, tua rua; cột sắt uốn có móc cong.
import { DoubleSide, TorusGeometry, type BufferGeometry, type Material } from 'three';
import { mat } from './shared';
import { cachedLathe, merge, smoothed, taperTube } from './softGeo';
import { detail } from '../quality';

/** Thân lụa phình (cao 1, rộng 1, tâm ở gốc toạ độ) với gân dọc nhẹ — đã làm mượt normal */
export const lanternBodyGeo: BufferGeometry = (() => {
  const prof: [number, number][] = [];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    prof.push([0.13 + 0.37 * Math.pow(Math.sin(Math.PI * t), 0.72), -0.5 + t]);
  }
  const g = cachedLathe('lantern-body', () => prof, 32).clone();
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const th = Math.atan2(z, x);
    const k = 1 + 0.04 * Math.cos(th * 8);
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  return smoothed(g);
})();

/** Nắp trên + nắp dưới (vàng) */
export const lanternTrimGeo: BufferGeometry = merge([
  cachedLathe('lantern-cap-top', () => [[0.14, 0.43], [0.27, 0.49], [0.25, 0.56], [0.11, 0.6], [0.06, 0.65], [0.09, 0.71], [0.0, 0.76]], 24).clone(),
  cachedLathe('lantern-cap-bot', () => [[0.15, -0.44], [0.24, -0.5], [0.15, -0.57], [0, -0.58]], 24).clone(),
  new TorusGeometry(0.075, 0.018, detail(8, 4), detail(16)).rotateX(Math.PI / 2).translate(0, 0.745, 0),
]);

/** Tua rua (đỏ) */
export const lanternTasselGeo: BufferGeometry = cachedLathe('lantern-tassel', () => [
  [0, -0.57], [0.035, -0.6], [0.05, -0.7], [0.1, -0.82], [0.11, -0.94], [0.07, -1.04], [0.0, -1.08],
], 14);

export const lanternMats = {
  trim: mat('#d4a62a', { metal: 0.3, rough: 0.4 }),
  tassel: mat('#c62828', { rough: 0.7 }),
  iron: mat('#3a2a22', { rough: 0.55, metal: 0.2 }),
  glow: mat('#ffcf6b', { emissive: '#ff9a2a', ei: 1.5 }),
};
// thân lụa nhìn thấy cả mặt trong
lanternMats.glow.side = DoubleSide;

/** Móc cong của cột đèn: cao 2.8, vươn ngang HOOK_X theo +x rồi cuộn xuống */
export const HOOK = { x: 0.7, y: 2.78 };

export const hookPostGeo: BufferGeometry = (() => {
  const post = taperTube(
    [[0, 0.1, 0], [0.01, 1.0, 0], [0, 2.0, 0], [0.03, 2.55, 0], [0.2, 2.98, 0], [0.5, 3.08, 0], [0.7, 2.95, 0], [HOOK.x, HOOK.y, 0]],
    0.07, 0.03, { segs: 26, radial: 7, radiusFn: (t) => 0.075 - 0.04 * t },
  );
  // cuộn trang trí ở lưng chừng cột (xoắn nhỏ)
  const scroll = taperTube(
    [[0.02, 1.2, 0], [0.3, 1.35, 0], [0.45, 1.65, 0], [0.32, 1.9, 0], [0.18, 1.78, 0], [0.24, 1.62, 0]],
    0.035, 0.015, { segs: 14, radial: 5 },
  );
  const foot = cachedLathe('post-foot', () => [[0, 0], [0.3, 0], [0.32, 0.06], [0.22, 0.12], [0.13, 0.22], [0.1, 0.32], [0.14, 0.38], [0, 0.4]], 14).clone();
  return merge([post, scroll, foot]);
})();

interface LanternProps {
  /** Vật liệu thân (mặc định phát sáng ấm) */
  bodyMat?: Material;
  scale?: number | [number, number, number];
  position?: [number, number, number];
  cast?: boolean;
}

/** Một đèn lồng hoàn chỉnh (thân + nắp + tua). Tâm = tâm thân đèn. */
export function HoiAnLantern({ bodyMat, scale = 1, position, cast }: LanternProps) {
  const s: [number, number, number] = typeof scale === 'number' ? [scale, scale, scale] : scale;
  return (
    <group position={position} scale={s}>
      <mesh geometry={lanternBodyGeo} material={bodyMat ?? lanternMats.glow} castShadow={cast} />
      <mesh geometry={lanternTrimGeo} material={lanternMats.trim} />
      <mesh geometry={lanternTasselGeo} material={lanternMats.tassel} />
    </group>
  );
}
