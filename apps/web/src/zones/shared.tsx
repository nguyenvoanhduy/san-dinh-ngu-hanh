// Tiện ích dùng chung cho các khu vực: hình học/vật liệu dùng lại, instancing, dải vạch trên sàn...
import { useLayoutEffect, useRef } from 'react';
import {
  CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, InstancedMesh, LatheGeometry,
  MeshStandardMaterial, Object3D, SphereGeometry, TorusGeometry, Vector2, CatmullRomCurve3, Vector3, TubeGeometry,
  type BufferGeometry, type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Vec3 } from '../layout';
import { LOW, detail } from '../quality';

/**
 * Hình học MỀM dùng chung (số mặt vừa đủ mượt, đã cân cho hiệu năng) (kích thước đơn vị — scale khi dùng).
 * Phong cách: bo tròn, đường cong mượt, smooth shading (KHÔNG flatShading).
 * Các key cũ (cone4, cyl6, cyl8, ico, ico1, dodeca) được giữ để tương thích nhưng nay đều mượt;
 * code mới nên dùng sphere / cyl / cone / rbox / capsule / lathe().
 */
export const GEO = {
  /** hộp bo góc (bán kính bo ~0.12 của cạnh đơn vị) */
  box: new RoundedBoxGeometry(1, 1, 1, LOW ? 1 : 2, 0.12),
  rbox: new RoundedBoxGeometry(1, 1, 1, LOW ? 2 : 3, 0.22),
  sphere: new SphereGeometry(0.5, detail(20), detail(14)),
  cone: new ConeGeometry(0.5, 1, detail(20)),
  cone4: new ConeGeometry(0.5, 1, detail(20)),
  cyl: new CylinderGeometry(0.5, 0.5, 1, detail(20)),
  cyl6: new CylinderGeometry(0.5, 0.5, 1, detail(20)),
  cyl8: new CylinderGeometry(0.5, 0.5, 1, detail(20)),
  ico: new IcosahedronGeometry(0.5, LOW ? 2 : 3),
  ico1: new IcosahedronGeometry(0.5, LOW ? 2 : 3),
  dodeca: new IcosahedronGeometry(0.5, LOW ? 2 : 3),
  torus: new TorusGeometry(0.5, 0.08, detail(10), detail(36)),
  /** capsule cao 1 (gồm 2 bán cầu), bán kính 0.5 → scale để có tay chân, thân mềm */
  capsule: new CapsuleGeometry(0.5, 0.0001, detail(8, 4), detail(18)),
  capsuleLong: new CapsuleGeometry(0.25, 0.5, detail(8, 4), detail(18)),
};

/** Tạo LatheGeometry từ profile [bán kính, chiều cao] (xoay quanh trục Y) — cho đèn lồng, bình, cột, nón... */
export function lathe(profile: [number, number][], segments = 24): LatheGeometry {
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), detail(segments));
}

/** Ống cong mượt đi qua các điểm (Catmull-Rom) — cho thân cây cong, lan can, đường viền... */
export function tube(points: Vec3[], radius = 0.1, segments = 48, radial = 12, closed = false): TubeGeometry {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed, 'catmullrom', 0.5);
  return new TubeGeometry(curve, segments, radius, radial, closed);
}
export type GeoKey = keyof typeof GEO;

export interface MatOpts {
  emissive?: string;
  ei?: number;
  metal?: number;
  rough?: number;
  opacity?: number;
}

const matCache = new Map<string, MeshStandardMaterial>();
/** Vật liệu smooth-shading được cache theo màu + tuỳ chọn (không sửa trực tiếp vật liệu trả về!) */
export function mat(color: string, o: MatOpts = {}): MeshStandardMaterial {
  const key = `${color}|${o.emissive ?? ''}|${o.ei ?? ''}|${o.metal ?? ''}|${o.rough ?? ''}|${o.opacity ?? ''}`;
  let m = matCache.get(key);
  if (!m) {
    m = new MeshStandardMaterial({
      color,
      roughness: o.rough ?? 0.85,
      metalness: o.metal ?? 0,
      emissive: o.emissive ?? '#000000',
      emissiveIntensity: o.ei ?? 1,
      transparent: o.opacity !== undefined && o.opacity < 1,
      opacity: o.opacity ?? 1,
    });
    matCache.set(key, m);
  }
  return m;
}

interface PartProps {
  g: GeoKey;
  c: string;
  p?: Vec3;
  s?: Vec3 | number;
  r?: Vec3;
  cast?: boolean;
  o?: MatOpts;
}
/** Một khối hình học nhỏ: dùng để ghép nhân vật / đồ vật bằng primitive */
export function Part({ g, c, p, s, r, cast, o }: PartProps) {
  const scale: Vec3 | undefined = typeof s === 'number' ? [s, s, s] : s;
  return <mesh geometry={GEO[g]} material={mat(c, o)} position={p} scale={scale} rotation={r} castShadow={cast} />;
}

export interface InstItem {
  p: Vec3;
  s?: number | Vec3;
  r?: Vec3;
  c?: string;
}

interface InstProps {
  items: InstItem[];
  geo: BufferGeometry;
  material?: Material;
  castShadow?: boolean;
  receiveShadow?: boolean;
}
/** InstancedMesh tĩnh: ma trận + màu từng instance đặt một lần */
export function Inst({ items, geo, material, castShadow, receiveShadow }: InstProps) {
  const ref = useRef<InstancedMesh>(null);
  const mt = material ?? mat('#ffffff');
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    const col = new Color();
    items.forEach((it, i) => {
      o.position.set(it.p[0], it.p[1], it.p[2]);
      o.rotation.set(it.r?.[0] ?? 0, it.r?.[1] ?? 0, it.r?.[2] ?? 0);
      const s = it.s ?? 1;
      if (typeof s === 'number') o.scale.setScalar(s);
      else o.scale.set(s[0], s[1], s[2]);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (it.c) m.setColorAt(i, col.set(it.c));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    // biên bao quanh mọi instance → được cắt khi nằm ngoài khung hình / vùng bóng đổ
    m.computeBoundingSphere();
    m.computeBoundingBox();
  }, [items]);
  if (items.length === 0) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[geo, mt, items.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  );
}

/** Dải phẳng trên sàn nối hai điểm (x,z) */
export function GroundStrip({
  a, b, w = 0.15, y = 0.08, color, opacity = 1,
}: { a: [number, number]; b: [number, number]; w?: number; y?: number; color: string; opacity?: number }) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  return (
    <mesh position={[(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2]} rotation={[0, Math.atan2(dx, dz), 0]} scale={[w, 0.02, len]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color={color} transparent={opacity < 1} opacity={opacity} toneMapped={false} />
    </mesh>
  );
}

/** Số ngẫu nhiên có seed (để cảnh luôn giống nhau mỗi lần tải) */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Chọn màu chữ (tối/sáng) cho nền hex */
export function textOn(hex: string): string {
  const c = new Color(hex);
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return l > 0.55 ? '#2b1d12' : '#ffffff';
}

/** Màu pha trộn đơn giản giữa hai màu hex (t: 0..1) */
export function mix(a: string, b: string, t: number): string {
  return '#' + new Color(a).lerp(new Color(b), t).getHexString();
}

