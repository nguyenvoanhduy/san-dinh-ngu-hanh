// Cảnh quan MỀM: đường đá cuội uốn lượn, cây đa / tre / cau tán tròn, ao sen hình tự nhiên + cầu vồng cong,
// đèn lồng tròn Hội An treo trên cột sắt uốn, tường rào bo tròn, hoa, cỏ.
// Mọi vật lặp lại đều dùng InstancedMesh; vật cản dùng một RigidBody "fixed" duy nhất.
import { useMemo, useRef } from 'react';
import { LOW } from '../quality';
import { useFrame } from '@react-three/fiber';
import { BallCollider, CuboidCollider, RigidBody } from '@react-three/rapier';
import {
  BufferGeometry, DoubleSide, SphereGeometry, Float32BufferAttribute, MeshStandardMaterial, Shape, ShapeGeometry, TubeGeometry,
  CatmullRomCurve3, Vector3, type Mesh,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LAYOUT, type Vec3 } from '../layout';
import { TextSprite } from '../ui3d/TextSprite';
import { GEO, Inst, mat, mulberry32, Part, type InstItem } from './shared';
import {
  cachedLathe, capsuleBar, jitterColor, merge, roundedSection, sampleSpline, sweep, TEARDROP,
} from './softGeo';
import {
  BAMBOO_TIP, bambooGeo, CAU_TIP, cauTrunkGeo, daTrunkGeo, frondGeo, grassTuftGeo, lowSphere, puffGeo, rockGeo,
} from './softNature';
import { HOOK, hookPostGeo, lanternBodyGeo, lanternMats, lanternTasselGeo, lanternTrimGeo } from './softLantern';

type P2 = [number, number];

const C = LAYOUT.nguHanh.center;
/** Điểm theo góc (độ, chiều kim đồng hồ từ Bắc) và bán kính quanh tâm Ngũ Hành */
const polar = (deg: number, r: number): P2 => {
  const a = (deg * Math.PI) / 180;
  return [C[0] + r * Math.sin(a), C[2] - r * Math.cos(a)];
};

const POND = LAYOUT.aoSen.pos;
/** Bán kính bờ ao theo góc: hình tự nhiên (hai đầu cầu ở θ=0 và π luôn cách tâm 5.2 m) */
const pondR = (t: number) => 5.2 + 0.7 * Math.sin(2 * t) + 0.55 * Math.sin(3 * t + 0.4) + 0.35 * Math.sin(5 * t + 1.3);

// ---------- Đường đi: spline uốn lượn ----------
const PLAZA_R = 5.4;

/** Chèn điểm giữa mỗi đoạn và lệch ngang xen kẽ → đường uốn lượn mềm (hai đầu đứng yên) */
function meander(ctrl: P2[], amp: number, seed: number): P2[] {
  const rand = mulberry32(seed);
  const out: P2[] = [ctrl[0]];
  let sgn = rand() < 0.5 ? 1 : -1;
  for (let i = 0; i < ctrl.length - 1; i++) {
    const [x0, z0] = ctrl[i];
    const [x1, z1] = ctrl[i + 1];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / 4.5));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const last = i === ctrl.length - 2 && k === n;
      if (last) {
        out.push([x1, z1]);
        break;
      }
      const off = k === n ? 0 : amp * sgn * (0.7 + rand() * 0.5);
      if (k < n) sgn = -sgn;
      out.push([x0 + dx * t - (dz / len) * off, z0 + dz * t + (dx / len) * off]);
    }
  }
  return out;
}

const ROUTE_CTRL: P2[][] = [
  // cổng → ngã ba trước vòng 12 con giáp (thẳng khi qua cổng, uốn nhẹ hai đầu)
  [[0, 36.5], [1.1, 33], [0.3, 29.5], [-0.5, 26.8], [0, 24], [0.2, 20.5], [0, 17], [-0.5, 13.5], [0, 10]],
  // rẽ trái / phải qua khe giữa Ngọ – Mùi, Ngọ – Tỵ vào sân Ngũ Hành
  [[0, 10], [-2.1, 8.6], [-3.9, 6.5], polar(205, PLAZA_R)],
  [[0, 10], [2.1, 8.6], [3.9, 6.5], polar(155, PLAZA_R)],
  // sang tường Hoa Giáp (Tây)
  meander([polar(255, PLAZA_R), polar(255, 15)], 0, 1).concat(meander([polar(255, 15), [-19, -3.4], [-26.5, -6]], 0.7, 3).slice(1)),
  // sang la bàn Bát Trạch (Đông)
  meander([polar(75, PLAZA_R), polar(75, 15)], 0, 1).concat(meander([polar(75, 15), [19, -11.5], [21, -9]], 0.7, 4).slice(1)),
  // miếu (Đông Nam) và ao sen (Tây Nam)
  [[0, 18.5], [3, 19.3], [6, 18.4], [9, 17.8], [12, 18.4], [14.6, 18.2]],
  [[0, 18.5], [-3.5, 17.8], [-7, 18.7], [-10.5, 18.2], [-13.6, 18]],
];
const ROUTES = ROUTE_CTRL.map((c, i) => sampleSpline(c, 0.9, i === 0 ? 0.5 : 0.5));
/** Vòng lát quanh đài Ngũ Hành: hình tròn thật */
const plazaRing: P2[] = Array.from({ length: 73 }, (_, i) => polar(i * 5, PLAZA_R));
/** Mọi đường dưới dạng đa tuyến dày (dùng cho tránh cây, đặt đèn) */
const PATHS: P2[][] = [...ROUTES.map((r) => r.pts), plazaRing];

function segDist(px: number, pz: number, a: P2, b: P2): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2));
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}
function nearPath(x: number, z: number, clear: number): boolean {
  for (const line of PATHS) for (let i = 0; i < line.length - 1; i++) if (segDist(x, z, line[i], line[i + 1]) < clear) return true;
  return false;
}
/** Hướng (đơn vị) từ (x,z) tới điểm gần nhất trên các đường đi, hoặc null nếu xa hơn maxD */
function dirToPath(x: number, z: number, maxD: number): P2 | null {
  let best = maxD;
  let out: P2 | null = null;
  for (const line of PATHS) {
    for (const [px, pz] of line) {
      const d = Math.hypot(px - x, pz - z);
      if (d < best) {
        best = d;
        out = [(px - x) / (d || 1), (pz - z) / (d || 1)];
      }
    }
  }
  return out;
}

// ---------- Vùng cấm đặt cây / hoa ----------
const CIRCLES: [number, number, number][] = [
  [C[0], C[2], 18.5], // Ngũ Hành + vòng 12 con giáp
  [LAYOUT.batTrach.pos[0], LAYOUT.batTrach.pos[2], 9], // la bàn
  [LAYOUT.mieuQue.pos[0], LAYOUT.mieuQue.pos[2], 8.5], // miếu
  [POND[0], POND[2], 9.5], // ao sen
  [0, 31, 6], // chỗ xuất phát
  ...Object.values(LAYOUT.gems).map((g) => [g[0], g[2], 4.5] as [number, number, number]),
];
const RECTS: [number, number, number, number][] = [
  [-34, -25, -19, 4], // tường Hoa Giáp
  [-16, 16, 19.5, 29], // cổng + tường cánh
  [-8, 8, 3, 21], // lối Thiên Can
];
function isFree(x: number, z: number, margin = 0): boolean {
  for (const [cx, cz, r] of CIRCLES) if (Math.hypot(x - cx, z - cz) < r + margin) return false;
  for (const [x0, x1, z0, z1] of RECTS) if (x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin) return false;
  return !nearPath(x, z, 2.2 + margin);
}

/** Lấy mẫu ngẫu nhiên có khoảng cách tối thiểu */
function scatter(n: number, rand: () => number, gen: () => P2, margin: number, minDist: number): P2[] {
  const out: P2[] = [];
  let guard = 0;
  while (out.length < n && guard++ < 4000) {
    const [x, z] = gen();
    if (!isFree(x, z, margin)) continue;
    if (out.some((q) => Math.hypot(q[0] - x, q[1] - z) < minDist)) continue;
    out.push([x, z]);
  }
  void rand;
  return out;
}

// ---------- Tường rào (thấp, bo tròn) ----------
const WALL_AT = 43;
const SEG = 4;
const SEG_COUNT = 21; // 84 / 4
const WALL_GAPS: Record<'N' | 'S' | 'E' | 'W', number[]> = { N: [10], S: [4, 10, 16], E: [5, 15], W: [10, 16] };

const wallBodyGeo = new RoundedBoxGeometry(SEG, 1.1, 0.45, 2, 0.17);
const wallCopeGeo = capsuleBar(0.2, SEG - 0.5);
const wallPostGeo = cachedLathe('wallpost', () => [
  [0, 0], [0.3, 0], [0.33, 0.05], [0.24, 0.2], [0.2, 0.4], [0.2, 1.4], [0.27, 1.55], [0.22, 1.7],
  [0.12, 1.85], [0, 1.95],
], 12);
const wallBallGeo = cachedLathe('wallball', () => [[0, 1.9], [0.08, 1.93], [0.1, 2.02], [0.05, 2.1], [0, 2.13]], 10);

function buildWall() {
  const body: InstItem[] = [];
  const cap: InstItem[] = [];
  const posts: InstItem[] = [];
  const colliders: { pos: Vec3; half: Vec3 }[] = [];
  (['N', 'S', 'E', 'W'] as const).forEach((side) => {
    const gaps = WALL_GAPS[side];
    const ns = side === 'N' || side === 'S';
    const fixed = side === 'N' || side === 'W' ? -WALL_AT : WALL_AT;
    const has = (i: number) => i >= 0 && i < SEG_COUNT && !gaps.includes(i);
    let runStart = -1;
    for (let i = 0; i <= SEG_COUNT; i++) {
      if (has(i)) {
        if (runStart < 0) runStart = i;
        const c = -42 + SEG * i + SEG / 2;
        const pos: Vec3 = ns ? [c, 0.55, fixed] : [fixed, 0.55, c];
        const ry = ns ? 0 : Math.PI / 2;
        body.push({ p: pos, r: [0, ry, 0] });
        cap.push({ p: [pos[0], 1.2, pos[2]], s: [1, 0.85, 1.5], r: [0, ry, 0] });
      } else if (runStart >= 0) {
        const len = SEG * (i - runStart);
        const c = -42 + SEG * runStart + len / 2;
        colliders.push(ns ? { pos: [c, 1, fixed], half: [len / 2, 1, 0.3] } : { pos: [fixed, 1, c], half: [0.3, 1, len / 2] });
        runStart = -1;
      }
    }
    for (let i = 0; i <= SEG_COUNT; i++) {
      if (!(has(i - 1) || has(i))) continue;
      const c = -42 + SEG * i;
      posts.push({ p: ns ? [c, 0, fixed] : [fixed, 0, c] });
    }
  });
  return { body, cap, posts, colliders };
}

function Wall() {
  const w = useMemo(buildWall, []);
  return (
    <>
      <Inst items={w.body} geo={wallBodyGeo} material={mat('#efe3c8')} castShadow receiveShadow />
      <Inst items={w.cap} geo={wallCopeGeo} material={mat('#9a6a45')} castShadow />
      <Inst items={w.posts} geo={wallPostGeo} material={mat('#b02a20')} />
      <Inst items={w.posts} geo={wallBallGeo} material={mat('#d4a62a', { metal: 0.3, rough: 0.4 })} />
      {w.colliders.map((c, i) => (
        <CuboidCollider key={i} args={c.half} position={c.pos} />
      ))}
    </>
  );
}

// ---------- Cầu vồng qua ao (vòm parabol) ----------
const BR_HALF = 5.9;
const BR_H = 1.1;
const BR_W = 1.9;
const archY = (x: number) => BR_H * (1 - (x / BR_HALF) * (x / BR_HALF));
const BR_STEPS = 14; // số đoạn collider/mẫu
const BR_X = Array.from({ length: BR_STEPS + 1 }, (_, i) => -BR_HALF + (2 * BR_HALF * i) / BR_STEPS);

function Bridge() {
  const { deck, rails, posts } = useMemo(() => {
    const xs = Array.from({ length: 41 }, (_, i) => -BR_HALF + (2 * BR_HALF * i) / 40);
    // mặt cầu: tiết diện bo tròn quét theo vòm; hạ xuống để mặt trên khớp archY
    const deckPath: Vec3[] = xs.map((x) => [x, archY(x), 0]);
    const prof = roundedSection(BR_W, 0.24, 0.09).map(([l, u]) => [l, u - 0.12] as [number, number]);
    const deck = sweep(deckPath, prof);
    // hai lan can cong (trên + dưới) + trụ tròn
    const railGeos: BufferGeometry[] = [];
    const postGeos: { x: number; z: number; y: number }[] = [];
    for (const sz of [-1, 1]) {
      const z = sz * (BR_W / 2 - 0.08);
      for (const [off, r] of [[0.86, 0.065], [0.42, 0.042]] as const) {
        const curve = new CatmullRomCurve3(xs.map((x) => new Vector3(x, archY(x) + off, z)), false, 'catmullrom', 0.5);
        railGeos.push(new TubeGeometry(curve, 60, r, 10, false));
      }
      for (let i = 0; i <= 8; i++) {
        const x = -BR_HALF + (2 * BR_HALF * i) / 8;
        postGeos.push({ x, z, y: archY(x) });
      }
    }
    return { deck, rails: merge(railGeos), posts: postGeos };
  }, []);
  return (
    <group position={[POND[0], 0, POND[2]]}>
      <mesh geometry={deck} material={mat('#a5714a', { rough: 0.8 })} castShadow receiveShadow />
      <mesh geometry={rails} material={mat('#b3261e', { rough: 0.55 })} castShadow />
      {posts.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]}>
          <mesh geometry={GEO.cyl} material={mat('#8f1d15')} position={[0, 0.5, 0]} scale={[0.13, 1.0, 0.13]} castShadow />
          <mesh geometry={GEO.sphere} material={mat('#d4a62a', { metal: 0.3, rough: 0.4 })} position={[0, 1.04, 0]} scale={0.2} />
        </group>
      ))}
    </group>
  );
}

// ---------- Cây cối ----------
const stoneGeo = new SphereGeometry(0.5, 10, 6);
const grassMat = mat('#ffffff', { emissive: '#2c4f22', ei: 0.55, rough: 0.9 });
const DA_TRUNKS = [daTrunkGeo(11), daTrunkGeo(23), daTrunkGeo(37)];
const frondMat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, side: DoubleSide });
const FROND = frondGeo();

function Trees() {
  const data = useMemo(() => {
    const rand = mulberry32(2024);
    const wide = (): P2 => [(rand() - 0.5) * 80, (rand() - 0.5) * 80];
    const edge = (): P2 => {
      const side = Math.floor(rand() * 4);
      const along = (rand() - 0.5) * 78;
      const d = 33 + rand() * 8;
      return side === 0 ? [along, -d] : side === 1 ? [along, d] : side === 2 ? [-d, along] : [d, along];
    };

    // Cây đa: thân cong + tán là cụm cầu mềm
    const daPos = scatter(7, rand, wide, 3.5, 16);
    const trunks: InstItem[][] = [[], [], []];
    const canopy: InstItem[] = [];
    const greens = ['#3f8f3a', '#4aa043', '#357a35', '#58ad4a', '#2f7d32'];
    daPos.forEach(([x, z], ti) => {
      const sc = 0.95 + rand() * 0.25;
      trunks[ti % 3].push({ p: [x, 0, z], s: sc, r: [0, rand() * 6.28, 0] });
      const cy = 4.35 * sc;
      const put = (dx: number, dy: number, dz: number, s: number, c: string) =>
        canopy.push({ p: [x + dx * sc, cy + dy * sc, z + dz * sc], s: [s * sc, s * 0.78 * sc, s * sc], r: [0, rand() * 6, 0], c });
      put(0, 0.5, 0, 4.0, greens[0]);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + rand() * 0.5;
        const d = 1.7 + rand() * 0.8;
        put(Math.cos(a) * d, -0.2 + rand() * 0.8, Math.sin(a) * d, 2.5 + rand() * 1.0, jitterColor(greens[k % 5], rand, 0.07));
      }
      for (let k = 0; k < 3; k++) {
        const a = rand() * 6.28;
        put(Math.cos(a) * 0.9, 1.7 + rand() * 0.5, Math.sin(a) * 0.9, 2.0 + rand() * 0.8, jitterColor('#6bbf5a', rand, 0.07));
      }
    });

    // Tre: thân cong có mấu + cụm lá
    const trePos = scatter(8, rand, edge, 1.5, 7);
    const stalks: InstItem[] = [];
    const leaves: InstItem[] = [];
    const bamboo = ['#7aa83a', '#6a9a32', '#8bb844', '#74a03c'];
    for (const [x, z] of trePos) {
      const n = 6 + Math.floor(rand() * 3);
      for (let k = 0; k < n; k++) {
        const a = rand() * Math.PI * 2;
        const d = rand() * 0.8;
        const h = 6 + rand() * 2.5;
        const th = rand() * Math.PI * 2; // hướng cong
        const px = x + Math.cos(a) * d;
        const pz = z + Math.sin(a) * d;
        stalks.push({ p: [px, 0, pz], s: h, r: [0, th, 0], c: bamboo[k % 4] });
        // ngọn tre: đo theo hướng cong
        const tx = px + BAMBOO_TIP[0] * h * Math.cos(th);
        const tz = pz - BAMBOO_TIP[0] * h * Math.sin(th);
        const lc = jitterColor('#5f9a35', rand, 0.08);
        leaves.push({ p: [tx, h - 0.3, tz], s: [1.9, 0.9, 1.9], r: [0, rand() * 3, 0], c: lc });
        leaves.push({ p: [tx - 0.3 * Math.cos(th), h * 0.82, tz + 0.3 * Math.sin(th)], s: [1.4, 0.7, 1.4], r: [0, rand() * 3, 0], c: lc });
      }
    }

    // Cau: thân cong + tàu lá cong rũ
    const cauPos = scatter(16, rand, wide, 1.5, 5);
    const cauTrunk: InstItem[] = [];
    const fronds: InstItem[] = [];
    for (const [x, z] of cauPos) {
      const h = 4.2 + rand() * 1.8;
      const th = rand() * Math.PI * 2;
      cauTrunk.push({ p: [x, 0, z], s: h, r: [0, th, 0], c: '#cdb88f' });
      const tx = x + CAU_TIP[0] * h * Math.cos(th);
      const tz = z - CAU_TIP[0] * h * Math.sin(th);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + rand() * 0.3;
        const sc = 0.85 + rand() * 0.35;
        fronds.push({ p: [tx, h - 0.1, tz], s: sc, r: [0, -a, 0.15 + rand() * 0.4], c: k % 2 ? '#3b9b44' : '#2f8a3c' });
      }
    }

    const colliders: { pos: Vec3; half: Vec3 }[] = [
      ...daPos.map(([x, z]) => ({ pos: [x, 2, z] as Vec3, half: [0.6, 2, 0.6] as Vec3 })),
      ...trePos.map(([x, z]) => ({ pos: [x, 2, z] as Vec3, half: [0.9, 2, 0.9] as Vec3 })),
    ];
    return { trunks, canopy, stalks, leaves, cauTrunk, fronds, colliders };
  }, []);

  const bark = useMemo(() => mat('#6b4a2f', { rough: 0.9 }), []);
  return (
    <>
      {data.trunks.map((t, i) => (
        <Inst key={i} items={t} geo={DA_TRUNKS[i]} material={bark} castShadow />
      ))}
      <Inst items={data.canopy} geo={puffGeo} castShadow />
      <Inst items={data.stalks} geo={bambooGeo} castShadow />
      <Inst items={data.leaves} geo={puffGeo} />
      <Inst items={data.cauTrunk} geo={cauTrunkGeo} castShadow />
      <Inst items={data.fronds} geo={FROND} material={frondMat} castShadow />
      {data.colliders.map((c, i) => (
        <CuboidCollider key={i} args={c.half} position={c.pos} />
      ))}
    </>
  );
}

// ---------- Hoa, đá, cỏ ----------
function Flowers() {
  const { heads, stems, rocks, tufts, leaves } = useMemo(() => {
    const rand = mulberry32(99);
    const palette = ['#ff6f91', '#ffd54f', '#ffffff', '#ba68c8', '#ff8a65', '#4fc3f7'];
    const heads: InstItem[] = [];
    const stems: InstItem[] = [];
    const leaves: InstItem[] = [];
    const add = (x: number, z: number, c: string) => {
      const h = 0.2 + rand() * 0.15;
      heads.push({ p: [x, h + 0.04, z], s: [0.22 + rand() * 0.08, 0.16 + rand() * 0.05, 0.22 + rand() * 0.08], c });
      stems.push({ p: [x, h / 2, z], s: [0.035, h, 0.035] });
      leaves.push({ p: [x + 0.05, h * 0.35, z], s: [0.14, 0.05, 0.08], r: [0, rand() * 6, 0.4] });
    };
    // luống cúc vạn thọ trước cổng
    for (let i = 0; i < 7; i++) {
      for (const sx of [-1, 1]) add(sx * (8 + i * 0.85), 26.3 + (rand() - 0.5) * 0.4, '#ffb300');
    }
    // các đám hoa rải rác
    for (let p = 0; p < 30; p++) {
      const cx = (rand() - 0.5) * 80;
      const cz = (rand() - 0.5) * 80;
      if (!isFree(cx, cz, 0.8)) continue;
      const c = palette[Math.floor(rand() * palette.length)];
      for (let k = 0; k < 4 + Math.floor(rand() * 3); k++) {
        add(cx + (rand() - 0.5) * 1.4, cz + (rand() - 0.5) * 1.4, rand() < 0.75 ? c : palette[Math.floor(rand() * palette.length)]);
      }
    }
    const rocks: InstItem[] = [];
    for (let i = 0; i < 16; i++) {
      const x = (rand() - 0.5) * 82;
      const z = (rand() - 0.5) * 82;
      if (!isFree(x, z, 0.6)) continue;
      const s = 0.5 + rand() * 0.8;
      rocks.push({ p: [x, s * 0.22, z], s: [s, s * 0.62, s * 0.85], r: [0, rand() * 3, 0], c: rand() < 0.5 ? '#8f9490' : '#a3a89f' });
    }
    // cỏ: tránh đường đi, ao, cổng
    const tufts: InstItem[] = [];
    let guard = 0;
    while (tufts.length < 320 && guard++ < 4000) {
      const x = (rand() - 0.5) * 84;
      const z = (rand() - 0.5) * 84;
      if (nearPath(x, z, 1.8)) continue;
      if (Math.hypot(x - POND[0], z - POND[2]) < 8) continue;
      if (Math.hypot(x - C[0], z - C[2]) < 3.5) continue;
      if (x > -16 && x < 16 && z > 19.5 && z < 29) continue;
      if (x > -34 && x < -25 && z > -19 && z < 4) continue;
      const s = 0.55 + rand() * 0.8;
      tufts.push({ p: [x, 0, z], s: [s, s * (0.8 + rand() * 0.5), s], r: [0, rand() * 6.28, 0], c: jitterColor('#5f9b4a', rand, 0.12) });
    }
    return { heads, stems, rocks, tufts, leaves };
  }, []);
  return (
    <>
      <Inst items={heads} geo={lowSphere} />
      <Inst items={stems} geo={GEO.cyl} material={mat('#4f8f3f')} />
      <Inst items={leaves} geo={lowSphere} material={mat('#4f8f3f')} />
      <Inst items={rocks} geo={rockGeo} receiveShadow castShadow />
      {!LOW && <Inst items={tufts} geo={grassTuftGeo} material={grassMat} />}
    </>
  );
}

// ---------- Đèn lồng ven đường (cột sắt uốn + đèn Hội An) ----------
function Lanterns() {
  const lamps = useMemo(() => {
    const raw: { p: P2; focus?: P2 }[] = [];
    for (const sx of [-1, 1]) raw.push({ p: [sx * 2.4, 30.5] }, { p: [sx * 2.4, 34.5] });
    raw.push({ p: [2.4, 21.5] });
    // quanh sân Ngũ Hành
    for (let k = 0; k < 8; k++) raw.push({ p: polar(22.5 + 45 * k, PLAZA_R + 1.3), focus: [C[0], C[2]] });
    // dọc các đường nhánh, xen kẽ hai bên theo chiều dài cung
    const along = (line: P2[], every: number, off: number) => {
      let next = every / 2;
      let trav = 0;
      let side = 1;
      for (let i = 0; i < line.length - 1; i++) {
        const [x0, z0] = line[i];
        const [x1, z1] = line[i + 1];
        const len = Math.hypot(x1 - x0, z1 - z0);
        if (len < 1e-6) continue;
        const ux = (x1 - x0) / len;
        const uz = (z1 - z0) / len;
        while (trav + len >= next) {
          const d = next - trav;
          const px = x0 + ux * d - uz * off * side;
          const pz = z0 + uz * d + ux * off * side;
          raw.push({ p: [px, pz], focus: [px + uz * side, pz - ux * side] });
          side = -side;
          next += every;
        }
        trav += len;
      }
    };
    along(PATHS[3].slice(1), 7, 1.9);
    along(PATHS[4].slice(1), 7, 1.9);
    along(PATHS[5], 6, 1.9);
    along(PATHS[6], 6, 1.9);
    raw.push(
      { p: [POND[0] + 6.9, POND[2] - 1.9], focus: [POND[0], POND[2]] },
      { p: [POND[0] + 6.9, POND[2] + 1.9], focus: [POND[0], POND[2]] },
      { p: [POND[0] - 6.9, POND[2] - 1.9], focus: [POND[0], POND[2]] },
      { p: [POND[0] - 6.9, POND[2] + 1.9], focus: [POND[0], POND[2]] },
    );
    return raw.map(({ p: [x, z], focus }) => {
      let dir = dirToPath(x, z, 5);
      if (!dir && focus) {
        const d = Math.hypot(focus[0] - x, focus[1] - z) || 1;
        dir = [(focus[0] - x) / d, (focus[1] - z) / d];
      }
      if (!dir) dir = [0, 1];
      return { x, z, dx: dir[0], dz: dir[1] };
    });
  }, []);
  const poles = useMemo<InstItem[]>(
    () => lamps.map((l) => ({ p: [l.x, 0, l.z], r: [0, Math.atan2(-l.dz, l.dx), 0] })),
    [lamps],
  );
  const bodies = useMemo<InstItem[]>(
    () =>
      lamps.map((l) => ({
        p: [l.x + l.dx * HOOK.x, HOOK.y - 0.54, l.z + l.dz * HOOK.x],
        s: [0.64, 0.7, 0.64],
        r: [0, 0, 0],
      })),
    [lamps],
  );
  return (
    <>
      <Inst items={poles} geo={hookPostGeo} material={lanternMats.iron} castShadow />
      <Inst items={bodies} geo={lanternBodyGeo} material={lanternMats.glow} />
      <Inst items={bodies} geo={lanternTrimGeo} material={lanternMats.trim} />
      <Inst items={bodies} geo={lanternTasselGeo} material={lanternMats.tassel} />
    </>
  );
}

// ---------- Ao sen ----------
function Pond() {
  const ripples = useRef<(Mesh | null)[]>([]);
  const { pads, buds, rocks, rockColliders, ripplePos, waterGeo, bankGeo } = useMemo(() => {
    const rand = mulberry32(5);
    const outline = (extra: number) => {
      const sh = new Shape();
      const N = 72;
      for (let i = 0; i < N; i++) {
        const t = (i / N) * Math.PI * 2;
        const r = pondR(t) + extra;
        const x = Math.cos(t) * r;
        const y = -Math.sin(t) * r; // sau khi xoay -90° quanh X: z = -y
        if (i === 0) sh.moveTo(x, y);
        else sh.lineTo(x, y);
      }
      sh.closePath();
      return new ShapeGeometry(sh, 3);
    };
    const waterGeo = outline(0.1);
    const bankGeo = outline(0.9);
    const pads: InstItem[] = [];
    const buds: InstItem[] = [];
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * (pondR(a) - 1.2);
      const x = POND[0] + Math.cos(a) * d;
      const z = POND[2] + Math.sin(a) * d;
      const s = 0.7 + rand() * 0.6;
      pads.push({ p: [x, 0.055, z], s: [s, 0.03, s], c: rand() < 0.5 ? '#3f9a45' : '#2f8a3c' });
      if (i % 3 === 0) buds.push({ p: [x + 0.15, 0.06, z], s: [0.3, 0.5, 0.3], c: rand() < 0.5 ? '#ff7eb6' : '#ffc1dd' });
    }
    // đá bờ ao tròn nhẵn theo đường viền, chừa hai lối cho cầu (góc 0° và 180°)
    const rocks: InstItem[] = [];
    const rockColliders: Vec3[] = [];
    for (let k = 0; k < 30; k++) {
      const a = (k / 30) * Math.PI * 2;
      if (Math.abs(Math.sin(a)) < 0.17 && Math.abs(Math.cos(a)) > 0.9) continue;
      const s = 0.95 + rand() * 0.45;
      const r = pondR(a) + 0.35;
      const x = POND[0] + Math.cos(a) * r;
      const z = POND[2] + Math.sin(a) * r;
      rocks.push({ p: [x, 0.22, z], s: [s, s * 0.7, s * 0.9], r: [0, rand() * 3, 0], c: rand() < 0.5 ? '#8f9490' : '#a3a89f' });
      rockColliders.push([x, 0.5, z]);
    }
    const ripplePos: P2[] = [[-2, -1.5], [1.5, 2], [2.5, -2.2]];
    return { pads, buds, rocks, rockColliders, ripplePos, waterGeo, bankGeo };
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ripples.current.forEach((m, i) => {
      if (!m) return;
      const ph = (t * 0.28 + i / 3) % 1;
      m.scale.setScalar(0.3 + ph * 1.6);
      (m.material as { opacity: number }).opacity = (1 - ph) * 0.45;
    });
  });

  return (
    <>
      <mesh geometry={bankGeo} material={mat('#c2b182', { rough: 0.95 })} rotation={[-Math.PI / 2, 0, 0]} position={[POND[0], 0.02, POND[2]]} receiveShadow />
      <mesh geometry={waterGeo} rotation={[-Math.PI / 2, 0, 0]} position={[POND[0], 0.04, POND[2]]} receiveShadow>
        <meshStandardMaterial color="#3d9fc4" roughness={0.15} metalness={0.1} transparent opacity={0.9} />
      </mesh>
      {ripplePos.map(([dx, dz], i) => (
        <mesh key={i} ref={(m) => { ripples.current[i] = m; }} rotation={[-Math.PI / 2, 0, 0]} position={[POND[0] + dx, 0.07, POND[2] + dz]}>
          <ringGeometry args={[0.9, 1, 28]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.3} depthWrite={false} />
        </mesh>
      ))}
      <Inst items={pads} geo={GEO.cyl} />
      <Inst items={buds} geo={TEARDROP} />
      <Inst items={rocks} geo={rockGeo} castShadow receiveShadow />
      <Bridge />
      {rockColliders.map((p, i) => (
        <BallCollider key={i} args={[0.55]} position={p} />
      ))}
      {/* collider cầu: dốc vòm chia nhiều đoạn + lan can */}
      {BR_X.slice(0, -1).flatMap((x0, i) => {
        const x1 = BR_X[i + 1];
        const y0 = archY(x0);
        const y1 = archY(x1);
        const len = Math.hypot(x1 - x0, y1 - y0);
        const ang = Math.atan2(y1 - y0, x1 - x0);
        const cx = POND[0] + (x0 + x1) / 2;
        const cy = (y0 + y1) / 2;
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);
        const at = (oy: number, oz: number): Vec3 => [cx - oy * sn, cy + oy * cs, POND[2] + oz];
        return [
          <CuboidCollider key={`d${i}`} args={[len / 2 + 0.02, 0.09, 0.9]} position={at(-0.09, 0)} rotation={[0, 0, ang]} />,
          <CuboidCollider key={`r1${i}`} args={[len / 2, 0.55, 0.06]} position={at(0.5, 0.88)} rotation={[0, 0, ang]} />,
          <CuboidCollider key={`r2${i}`} args={[len / 2, 0.55, 0.06]} position={at(0.5, -0.88)} rotation={[0, 0, ang]} />,
        ];
      })}
      <group position={[POND[0] + 4.6, 0, POND[2] + 7.4]} rotation={[0, -0.4, 0]}>
        <Part g="cyl" c="#6b4a2f" p={[-0.8, 0.7, 0]} s={[0.12, 1.4, 0.12]} />
        <Part g="cyl" c="#6b4a2f" p={[0.8, 0.7, 0]} s={[0.12, 1.4, 0.12]} />
        <Part g="rbox" c="#e8d3a5" p={[0, 1.3, 0]} s={[2.2, 0.9, 0.1]} />
        <TextSprite text={'🪷 Ao Sen\nCấm câu cá — cá đang họp!'} height={0.15} color="#5a2b12" position={[0, 1.3, 0.1]} billboard={false} />
      </group>
    </>
  );
}

// ---------- Đường: dải cát mềm viền mờ + đá cuội bầu dục ----------
function ribbonGeo(pts: P2[], tan: P2[], width: number): BufferGeometry {
  const offs = [-width / 2, -width / 2 + 0.5, width / 2 - 0.5, width / 2];
  const alpha = [0, 0.95, 0.95, 0];
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const base = { r: 0.8, g: 0.72, b: 0.54 };
  pts.forEach(([x, z], i) => {
    const [tx, tz] = tan[i];
    const nx = -tz;
    const nz = tx;
    offs.forEach((o, j) => {
      pos.push(x + nx * o, 0.012, z + nz * o);
      col.push(base.r, base.g, base.b, alpha[j]);
    });
  });
  for (let i = 0; i < pts.length - 1; i++) {
    for (let j = 0; j < 3; j++) {
      const a = i * 4 + j;
      const b = a + 4;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  g.setAttribute('normal', new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

const stoneTones = ['#b9b2a3', '#a9a293', '#c6c0b2', '#9f998b', '#bdb5a2'];
function Paths() {
  const { stones, ribbons } = useMemo(() => {
    const rand = mulberry32(31);
    const stones: InstItem[] = [];
    const ribbonParts: BufferGeometry[] = [];
    for (const r of ROUTES) {
      ribbonParts.push(ribbonGeo(r.pts, r.tan, 3.0));
      for (let i = 0; i < r.pts.length; i++) {
        const [x, z] = r.pts[i];
        const [tx, tz] = r.tan[i];
        const th = Math.atan2(-tz, tx);
        for (const side of [-1, 1]) {
          if (rand() < 0.12) continue;
          const lat = side * (0.52 + rand() * 0.2);
          const lon = (rand() - 0.5) * 0.25;
          const len = 0.7 + rand() * 0.28;
          const wid = 0.68 + rand() * 0.26;
          stones.push({
            p: [x - tz * lat + tx * lon, 0.012, z + tx * lat + tz * lon],
            s: [len, 0.14, wid],
            r: [0, th + (rand() - 0.5) * 0.5, 0],
            c: stoneTones[Math.floor(rand() * stoneTones.length)],
          });
        }
        if (rand() < 0.35) {
          const lat = (rand() < 0.5 ? -1 : 1) * (1.15 + rand() * 0.3);
          const sz = 0.18 + rand() * 0.14;
          stones.push({ p: [x - tz * lat, 0.01, z + tx * lat], s: [sz, sz * 0.5, sz], c: stoneTones[Math.floor(rand() * 5)] });
        }
      }
    }
    // vòng lát tròn quanh đài Ngũ Hành: hai hàng đá bầu dục theo đường tròn thật
    for (const [rad, wd] of [[PLAZA_R - 0.62, 0.92], [PLAZA_R + 0.62, 0.92]] as [number, number][]) {
      const n = Math.round((2 * Math.PI * rad) / 1.0);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + (rad > PLAZA_R ? 0.07 : 0);
        const [x, z] = [C[0] + Math.sin(a) * rad, C[2] - Math.cos(a) * rad];
        stones.push({
          p: [x, 0.012, z],
          s: [(2 * Math.PI * rad) / n - 0.13, 0.14, wd * (0.9 + rand() * 0.15)],
          r: [0, -a + (rand() - 0.5) * 0.12, 0],
          c: stoneTones[Math.floor(rand() * stoneTones.length)],
        });
      }
    }
    // dải cát tròn dưới vòng đá
    const ringPts: P2[] = [];
    const ringTan: P2[] = [];
    const M = 96;
    for (let i = 0; i <= M; i++) {
      const a = (i / M) * Math.PI * 2;
      ringPts.push([C[0] + Math.sin(a) * PLAZA_R, C[2] - Math.cos(a) * PLAZA_R]);
      ringTan.push([Math.cos(a), Math.sin(a)]);
    }
    ribbonParts.push(ribbonGeo(ringPts, ringTan, 2.5));
    const ribbons = merge(ribbonParts);
    return { stones, ribbons };
  }, []);
  const ribbonMat = useMemo(
    () => new MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    [],
  );
  return (
    <>
      <mesh geometry={ribbons} material={ribbonMat} receiveShadow renderOrder={1} />
      <Inst items={stones} geo={stoneGeo} receiveShadow />
    </>
  );
}

export function Scenery() {
  return (
    <group>
      <Paths />
      <Lanterns />
      <Flowers />
      <RigidBody type="fixed" colliders={false}>
        <Trees />
        <Pond />
        <Wall />
      </RigidBody>
    </group>
  );
}
