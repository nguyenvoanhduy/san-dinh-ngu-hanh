// Gộp mesh để giảm số lệnh vẽ (draw call) — mỗi mesh riêng = 1 lệnh vẽ (+1 nữa cho bóng đổ).
//
// - bakeMerged(root): gộp mọi mesh đang hiện dưới root thành vài mesh (mỗi chất liệu 1 mesh), trong hệ toạ độ của root.
// - <AutoMerge>: tự gộp phần TĨNH của cảnh: theo dõi vài giây, mesh nào không hề thay đổi vị trí/hiện-ẩn thì gộp.
//   Đặt userData.noMerge = true trên group nào chỉ chuyển động khi có sự kiện (vd ống xăm lắc khi tương tác).
// - <FarLOD>: con ở gần → bản đầy đủ có hoạt ảnh; ở xa → bản đã gộp, đứng yên (ít lệnh vẽ).
import { useEffect, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferGeometry, Color, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3,
  type Material, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function eligible(o: Object3D, allowTransparent = false): o is Mesh {
  const m = o as Mesh;
  if (!m.isMesh || (m as unknown as { isInstancedMesh?: boolean }).isInstancedMesh) return false;
  if ((m as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh) return false;
  if (Array.isArray(m.material) || !m.geometry?.attributes?.position) return false;
  if (m.morphTargetInfluences && m.morphTargetInfluences.length) return false;
  const mat = m.material as Material;
  // vật trong suốt (hào quang, nước…) giữ riêng để thứ tự vẽ không đổi
  if (mat.transparent && !allowTransparent) return false;
  return true;
}

function shownInTree(o: Object3D, stop: Object3D, respectNoMerge = true): boolean {
  for (let p: Object3D | null = o; p && p !== stop; p = p.parent) {
    if (!p.visible) return false;
    if (respectNoMerge && p.userData?.noMerge) return false;
  }
  return true;
}

function attrKey(g: BufferGeometry): string {
  const names = Object.keys(g.attributes).sort();
  return names.map((n) => `${n}${g.attributes[n].itemSize}`).join(',') + (g.index ? '|i' : '|n');
}

interface Bucket {
  mat: Material;
  cast: boolean;
  recv: boolean;
  geos: BufferGeometry[];
  meshes: Mesh[];
}

/**
 * Gộp các mesh (đã lọc bởi `accept`) dưới root → trả về các mesh mới (toạ độ cục bộ của root) và danh sách mesh gốc đã gộp.
 * Không thêm/ẩn gì — người gọi tự quyết.
 */
export function bakeMerged(
  root: Object3D,
  accept: (m: Mesh) => boolean = () => true,
  minGroup = 2,
  allowTransparent = false,
  respectNoMerge = true,
) {
  root.updateWorldMatrix(true, true);
  const inv = new Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, Bucket>();
  root.traverse((o) => {
    if (o === root || !eligible(o, allowTransparent) || !shownInTree(o, root, respectNoMerge) || !accept(o)) return;
    const key = `${(o.material as Material).uuid}|${o.castShadow}|${o.receiveShadow}|${attrKey(o.geometry)}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { mat: o.material as Material, cast: o.castShadow, recv: o.receiveShadow, geos: [], meshes: [] }));
    const local = new Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const g = o.geometry.clone();
    g.applyMatrix4(local);
    b.geos.push(g);
    b.meshes.push(o);
  });
  const out: Mesh[] = [];
  const used: Mesh[] = [];
  for (const b of buckets.values()) {
    if (b.meshes.length < minGroup) {
      b.geos.forEach((g) => g.dispose());
      continue;
    }
    const merged = mergeGeometries(b.geos, false);
    b.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new Mesh(merged, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.recv;
    mesh.userData.merged = true;
    out.push(mesh);
    used.push(...b.meshes);
  }
  return { meshes: out, used };
}

// ───────── Gộp "theo màu đỉnh": dành cho bản đứng yên ở xa ─────────
// Mỗi màu là một vật liệu riêng → gộp theo vật liệu vẫn ra hàng chục mesh. Ở đây màu vật liệu được ghi vào
// từng đỉnh (vertex color) nên mọi vật cùng "loại" vật liệu (cùng độ phát sáng, độ trong, mặt…) gộp được làm một.

const colorMats = new Map<string, Material>();

interface ColorLike {
  type: string;
  color?: Color;
  emissive?: Color;
  emissiveIntensity?: number;
  transparent: boolean;
  opacity: number;
  side: number;
  toneMapped: boolean;
  depthWrite: boolean;
  vertexColors: boolean;
  map?: unknown;
  roughness?: number;
  metalness?: number;
  isMeshBasicMaterial?: boolean;
}

function colorMatKey(m: ColorLike): string {
  const em = m.emissive && (m.emissiveIntensity ?? 0) > 0 ? `${m.emissive.getHexString()}:${(m.emissiveIntensity ?? 1).toFixed(2)}` : '-';
  return [m.isMeshBasicMaterial ? 'basic' : 'lit', em, m.transparent ? m.opacity.toFixed(2) : '1', m.side, m.toneMapped, m.depthWrite].join('|');
}

function sharedColorMat(m: ColorLike): Material {
  const key = colorMatKey(m);
  let out = colorMats.get(key);
  if (!out) {
    const common = { vertexColors: true, transparent: m.transparent, opacity: m.opacity, side: m.side as never, toneMapped: m.toneMapped, depthWrite: m.depthWrite };
    out = m.isMeshBasicMaterial
      ? new MeshBasicMaterial(common)
      : new MeshStandardMaterial({
          ...common,
          roughness: 0.85,
          emissive: m.emissive && (m.emissiveIntensity ?? 0) > 0 ? m.emissive.clone() : new Color(0),
          emissiveIntensity: m.emissiveIntensity ?? 1,
        });
    colorMats.set(key, out);
  }
  return out;
}

/** Hình học chuẩn hoá cho gộp theo màu: không index, chỉ position + normal + color */
function colorizedGeometry(src: BufferGeometry, local: Matrix4, m: ColorLike): BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  g.applyMatrix4(local);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const c = m.color ?? new Color(1, 1, 1);
  const vc = m.vertexColors ? g.attributes.color : undefined;
  for (let i = 0; i < n; i++) {
    const f = vc ? [vc.getX(i), vc.getY(i), vc.getZ(i)] : [1, 1, 1];
    col[i * 3] = c.r * f[0];
    col[i * 3 + 1] = c.g * f[1];
    col[i * 3 + 2] = c.b * f[2];
  }
  const out = new BufferGeometry();
  out.setAttribute('position', g.attributes.position);
  out.setAttribute('normal', g.attributes.normal);
  out.setAttribute('color', new Float32BufferAttribute(col, 3));
  return out;
}

/**
 * Gộp mọi mesh đang hiện dưới root thành rất ít mesh: vật liệu không có texture → gộp theo màu đỉnh;
 * vật liệu có texture → gộp theo vật liệu như bakeMerged. Dùng cho bản đứng yên (không còn hoạt ảnh vật liệu).
 */
export function bakeColorMerged(root: Object3D) {
  root.updateWorldMatrix(true, true);
  const inv = new Matrix4().copy(root.matrixWorld).invert();
  const colorBuckets = new Map<string, { mat: Material; cast: boolean; recv: boolean; geos: BufferGeometry[] }>();
  const texMeshes: Mesh[] = [];
  root.traverse((o) => {
    if (o === root || !eligible(o, true) || !shownInTree(o, root, false)) return;
    const m = o.material as unknown as ColorLike;
    const local = new Matrix4().multiplyMatrices(inv, o.matrixWorld);
    if (m.map || !('color' in m)) {
      texMeshes.push(o);
      return;
    }
    const key = `${colorMatKey(m)}|${o.castShadow}|${o.receiveShadow}`;
    let b = colorBuckets.get(key);
    if (!b) colorBuckets.set(key, (b = { mat: sharedColorMat(m), cast: o.castShadow, recv: o.receiveShadow, geos: [] }));
    b.geos.push(colorizedGeometry(o.geometry, local, m));
  });
  const out: Mesh[] = [];
  for (const b of colorBuckets.values()) {
    const merged = mergeGeometries(b.geos, false);
    b.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new Mesh(merged, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.recv;
    mesh.userData.merged = true;
    out.push(mesh);
  }
  // phần có texture: gộp theo vật liệu
  if (texMeshes.length) {
    const set = new Set(texMeshes);
    const { meshes } = bakeMerged(root, (mm) => set.has(mm), 1, true, false);
    out.push(...meshes);
  }
  return out;
}

/**
 * Tự gộp phần tĩnh của các con. `watchMs`: thời gian theo dõi chuyển động trước khi gộp.
 * Đổi `version` (vd khi lá số thay đổi) → bỏ gộp, theo dõi lại, gộp lại.
 */
export function AutoMerge({ children, version = 0, watchMs = 2500 }: { children: ReactNode; version?: unknown; watchMs?: number }) {
  const ref = useRef<Group>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let alive = true;
    let added: Mesh[] = [];
    let hidden: Mesh[] = [];
    const first = new Map<Mesh, Matrix4>();
    const moved = new Set<Mesh>();
    const sample = () => {
      root.updateWorldMatrix(true, true);
      root.traverse((o) => {
        if (!eligible(o)) return;
        const prev = first.get(o);
        if (!prev) first.set(o, o.matrixWorld.clone());
        else if (!prev.equals(o.matrixWorld)) moved.add(o);
      });
    };
    // lấy mẫu nhiều lần trong khoảng theo dõi để bắt được cả chuyển động chậm/chu kỳ
    const timers: ReturnType<typeof setTimeout>[] = [];
    const STEPS = 8;
    for (let i = 0; i <= STEPS; i++) timers.push(setTimeout(() => alive && sample(), 400 + (watchMs * i) / STEPS));
    timers.push(
      setTimeout(() => {
        if (!alive) return;
        const { meshes, used } = bakeMerged(root, (m) => first.has(m) && !moved.has(m));
        meshes.forEach((m) => root.add(m));
        used.forEach((m) => (m.visible = false));
        added = meshes;
        hidden = used;
      }, 400 + watchMs + 50),
    );
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      added.forEach((m) => {
        root.remove(m);
        m.geometry.dispose();
      });
      hidden.forEach((m) => (m.visible = true));
    };
  }, [version, watchMs]);
  return <group ref={ref}>{children}</group>;
}

const tmpV = new Vector3();

/**
 * Gần: hiện con (đầy đủ, có hoạt ảnh). Xa hơn `far` mét tính từ camera: hiện bản gộp đứng yên.
 * Bản gộp được chụp một lần sau `bakeAfterMs`.
 */
export function FarLOD({
  children,
  far = 16,
  bakeAfterMs = 600,
  center,
}: {
  children: ReactNode;
  /** khoảng cách (m) từ camera; 0 = luôn dùng bản gộp */
  far?: number;
  bakeAfterMs?: number;
  /** điểm (toạ độ thế giới) để đo khoảng cách; mặc định = gốc của nhóm */
  center?: [number, number, number];
}) {
  const live = useRef<Group>(null);
  const baked = useRef<Group>(null);
  const ready = useRef(false);
  useEffect(() => {
    const l = live.current;
    const b = baked.current;
    if (!l || !b) return;
    let made: Mesh[] = [];
    const t = setTimeout(() => {
      const meshes = bakeColorMerged(l);
      // bản gộp đặt trong cùng hệ toạ độ với `live`
      meshes.forEach((m) => b.add(m));
      made = meshes;
      ready.current = true;
    }, bakeAfterMs);
    return () => {
      clearTimeout(t);
      made.forEach((m) => {
        b.remove(m);
        m.geometry.dispose();
      });
      ready.current = false;
    };
  }, [bakeAfterMs]);
  useFrame(({ camera }) => {
    const l = live.current;
    const b = baked.current;
    if (!l || !b) return;
    if (!ready.current) {
      l.visible = true;
      b.visible = false;
      return;
    }
    if (center) tmpV.set(center[0], center[1], center[2]);
    else l.getWorldPosition(tmpV);
    const isFar = far <= 0 || tmpV.distanceTo(camera.position) > far;
    l.visible = !isFar;
    b.visible = isFar;
  });
  return (
    <>
      <group ref={live} userData={{ noMerge: true }}>
        {children}
      </group>
      <group ref={baked} visible={false} userData={{ noMerge: true }} />
    </>
  );
}
