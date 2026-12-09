// Mái đình cong mềm: bề mặt lõm (võng) từ nóc xuống diềm mái, bốn góc vút cong lên, nóc là ống cong, đầu đao cuộn xoắn.
import { useMemo } from 'react';
import {
  BufferGeometry, CatmullRomCurve3, DoubleSide, Float32BufferAttribute, MeshStandardMaterial, TubeGeometry, Vector3,
} from 'three';
import { GEO, Part, mat } from './shared';
import { cachedLathe, roofTileTexture, taperTube } from './softGeo';
import { LOW, detail } from '../quality';

export interface RoofSpec {
  /** nửa dài (trục x) và nửa rộng (trục z) của diềm mái */
  a: number;
  b: number;
  /** nửa dài của đường nóc (0 = mái chóp) */
  rl: number;
  /** độ cao nóc so với diềm giữa */
  H: number;
  /** độ vút của bốn góc */
  lift?: number;
  /** độ loe ra ngoài của bốn góc */
  flare?: number;
  /** độ lõm của mái (>1 = võng nhiều) */
  q?: number;
}

/** Tạo bề mặt mái: lưới (vòng diềm × lớp từ nóc xuống) — diềm là hình chữ nhật có góc vút cong */
export function buildRoofGeometry({ a, b, rl, H, lift = 0.7, flare = 0.4, q = 1.7 }: RoofSpec, perEdge = detail(26, 12), layers = detail(14, 7)) {
  const corners: [number, number][] = [[a, b], [-a, b], [-a, -b], [a, -b]];
  const loop: { x: number; z: number; y: number; rx: number }[] = [];
  for (let e = 0; e < 4; e++) {
    const c0 = corners[e];
    const c1 = corners[(e + 1) % 4];
    for (let i = 0; i < perEdge; i++) {
      const u = i / perEdge;
      const s = (1 - Math.cos(Math.PI * u)) / 2; // gom điểm về hai góc
      const ux = c0[0] + (c1[0] - c0[0]) * s;
      const uz = c0[1] + (c1[1] - c0[1]) * s;
      const w = Math.pow((Math.abs(ux) / a) * (Math.abs(uz) / b), 5);
      loop.push({
        x: ux + Math.sign(ux) * flare * w,
        z: uz + Math.sign(uz) * flare * w,
        y: lift * w,
        rx: Math.max(-rl, Math.min(rl, ux)),
      });
    }
  }
  const L = loop.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let acc = 0;
  const cum: number[] = [0];
  for (let i = 1; i <= L; i++) {
    const p = loop[i % L];
    const q0 = loop[i - 1];
    acc += Math.hypot(p.x - q0.x, p.z - q0.z);
    cum.push(acc);
  }
  for (let i = 0; i < L; i++) {
    const p = loop[i];
    for (let k = 0; k <= layers; k++) {
      const t = k / layers;
      const x = p.rx + (p.x - p.rx) * t;
      const z = p.z * t;
      const y = H * Math.pow(1 - t, q) + p.y * t * t;
      pos.push(x, y, z);
      uv.push(cum[i] / 0.6, t * 5);
    }
  }
  const row = layers + 1;
  for (let i = 0; i < L; i++) {
    const n = (i + 1) % L;
    for (let k = 0; k < layers; k++) {
      const A = i * row + k;
      const B = n * row + k;
      idx.push(A, A + 1, B, B, A + 1, B + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();

  // đường viền diềm mái (để làm ống bo mép)
  const rim = loop.map((p) => new Vector3(p.x, p.y, p.z));
  return { geo: g, rim, cornerY: lift, flareXZ: flare };
}

const roofMats = new Map<string, MeshStandardMaterial>();
function roofMat(color: string) {
  let m = roofMats.get(color);
  if (!m) {
    m = new MeshStandardMaterial({ color, map: roofTileTexture(), roughness: 0.72, side: DoubleSide });
    roofMats.set(color, m);
  }
  return m;
}

/** Đầu đao: ống thon cuộn xoắn hướng ra ngoài và vút lên, cong lại ở ngọn (như đuôi rồng) */
const hornCache = new Map<number, BufferGeometry>();
function hornGeo(scale: number) {
  let g = hornCache.get(scale);
  if (!g) {
    const pts: [number, number][] = [
      [-0.35, -0.12], [0, 0.04], [0.32, 0.3], [0.62, 0.72], [0.78, 1.2], [0.66, 1.62], [0.4, 1.78], [0.24, 1.58], [0.36, 1.38],
    ];
    g = taperTube(pts.map(([o, y]) => [o * scale, y * scale, 0] as [number, number, number]), 0.2 * scale, 0.04 * scale, {
      segs: 44,
      radial: 10,
      radiusFn: (t) => scale * (0.05 + 0.17 * Math.pow(1 - t, 1.1)),
    });
    hornCache.set(scale, g);
  }
  return g;
}

/** Nóc mái: ống cong ở giữa, hai đầu cuộn vút lên (lưỡng long chầu nguyệt giản lược) */
const ridgeCache = new Map<string, BufferGeometry>();
function ridgeGeo(rl: number, H: number, s: number) {
  const key = `${rl}|${H}|${s}`;
  let g = ridgeCache.get(key);
  if (!g) {
    const side = (sg: number): [number, number, number][] => [
      [sg * (rl + 0.18 * s), H + 0.98 * s, 0],
      [sg * (rl + 0.46 * s), H + 1.18 * s, 0],
      [sg * (rl + 0.7 * s), H + 0.92 * s, 0],
      [sg * (rl + 0.58 * s), H + 0.5 * s, 0],
      [sg * (rl + 0.25 * s), H + 0.2 * s, 0],
      [sg * (rl * 0.55), H + 0.11 * s, 0],
    ];
    const left = side(-1);
    const right = side(1).reverse();
    const pts = [...left, [0, H + 0.1 * s, 0] as [number, number, number], ...right];
    g = taperTube(pts, 0.1, 0.1, {
      segs: 90,
      radial: 10,
      radiusFn: (t) => {
        const e = Math.min(t, 1 - t); // 0 ở hai đầu → thon dần ra mũi cuộn
        return s * (0.07 + 0.08 * Math.min(1, e * 5));
      },
    });
    ridgeCache.set(key, g);
  }
  return g;
}

const finialGeo = cachedLathe('gourd', () => {
  const p: [number, number][] = [[0, 0], [0.34, 0], [0.4, 0.08], [0.22, 0.22], [0.14, 0.32], [0.28, 0.5], [0.34, 0.7], [0.2, 0.9], [0.1, 1.0], [0.1, 1.1], [0.2, 1.22], [0.08, 1.45], [0, 1.6]];
  return p;
}, 24);

const haloGeo = new TubeGeometry(
  new CatmullRomCurve3(
    Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      // viền ngọn lửa: vòng tròn có mũi lượn quanh
      const r = 0.5 + 0.09 * Math.sin(a * 8);
      return new Vector3(Math.cos(a) * r, Math.sin(a) * r, 0);
    }),
    true,
  ),
  64, 0.035, 8, true,
);

export interface CurvedRoofProps extends RoofSpec {
  color?: string;
  trim?: string;
  /** hệ số kích cỡ cho nóc/đao (mặc định 1) */
  ornament?: number;
  /** mái chóp (rl = 0) dùng ngọn bầu; mái nóc dài dùng mặt trời + rồng chầu */
  sun?: boolean;
  /** mái chóp: có ngọn bầu hay không */
  finial?: boolean;
}

/** Mái đình cong. Gốc toạ độ: giữa diềm mái; trục x dọc nóc. */
export function CurvedRoof({ color = '#6b4a3a', trim = '#c9a227', ornament = 1, sun = true, finial = true, ...spec }: CurvedRoofProps) {
  const { a, b, rl, H, lift = 0.7, flare = 0.4 } = spec;
  const { geo, rim } = useMemo(() => buildRoofGeometry(spec), [a, b, rl, H, lift, flare, spec.q]); // eslint-disable-line react-hooks/exhaustive-deps
  const rimGeo = useMemo(() => new TubeGeometry(new CatmullRomCurve3(rim, true, 'centripetal'), rim.length * (LOW ? 1 : 2), 0.1 * ornament, detail(10, 5), true), [rim, ornament]);
  const hs = ornament * Math.min(1.1, 0.55 + a * 0.12);
  const corners: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const goldM = mat(trim, { metal: 0.25, rough: 0.45 });
  return (
    <group>
      <mesh geometry={geo} material={roofMat(color)} castShadow receiveShadow />
      <mesh geometry={rimGeo} material={mat('#4a2b17', { rough: 0.6 })} castShadow />
      {/* bốn đầu đao */}
      {corners.map(([sx, sz]) => {
        const w = 1;
        const cx = sx * (a + flare * w);
        const cz = sz * (b + flare * w);
        return (
          <mesh
            key={`${sx}${sz}`}
            geometry={hornGeo(hs)}
            material={goldM}
            position={[cx, lift, cz]}
            rotation={[0, Math.atan2(-sz, sx), 0]}
            castShadow
          />
        );
      })}
      {rl > 0.4 ? (
        <>
          <mesh geometry={ridgeGeo(rl, H, ornament)} material={goldM} castShadow />
          {sun && (
            <group position={[0, H + 0.12 * ornament, 0]} scale={ornament}>
              {/* mặt trời + vầng lửa ở giữa nóc */}
              <mesh geometry={GEO.sphere} material={mat('#ffd54f', { emissive: '#ff9a2a', ei: 0.7 })} position={[0, 0.5, 0]} scale={0.34} />
              <mesh geometry={haloGeo} material={mat('#c9a227', { metal: 0.3 })} position={[0, 0.5, 0]} scale={[1, 1, 1]} />
              <Part g="sphere" c={trim} p={[0, 0.06, 0]} s={[0.5, 0.2, 0.5]} />
            </group>
          )}
        </>
      ) : finial ? (
        <mesh geometry={finialGeo} material={goldM} position={[0, H - 0.05, 0]} scale={ornament * 0.85} castShadow />
      ) : null}
    </group>
  );
}
