// Gộp mesh để giảm số lệnh vẽ (draw call) — mỗi mesh riêng = 1 lệnh vẽ (+1 nữa cho bóng đổ).
//
// - bakeMerged(root): gộp mọi mesh đang hiện dưới root thành vài mesh (mỗi chất liệu 1 mesh), trong hệ toạ độ của root.
// - <AutoMerge>: tự gộp phần TĨNH của cảnh: theo dõi vài giây, mesh nào không hề thay đổi vị trí/hiện-ẩn thì gộp.
//   Đặt userData.noMerge = true trên group nào chỉ chuyển động khi có sự kiện (vd ống xăm lắc khi tương tác).
// - <FarLOD>: con ở gần → bản đầy đủ có hoạt ảnh; ở xa → bản đã gộp, đứng yên (ít lệnh vẽ).
import { useEffect, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, Matrix4, Mesh, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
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

function shownInTree(o: Object3D, stop: Object3D): boolean {
  for (let p: Object3D | null = o; p && p !== stop; p = p.parent) {
    if (!p.visible) return false;
    if (p.userData?.noMerge) return false;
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
export function bakeMerged(root: Object3D, accept: (m: Mesh) => boolean = () => true, minGroup = 2, allowTransparent = false) {
  root.updateWorldMatrix(true, true);
  const inv = new Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, Bucket>();
  root.traverse((o) => {
    if (o === root || !eligible(o, allowTransparent) || !shownInTree(o, root) || !accept(o)) return;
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
export function FarLOD({ children, far = 16, bakeAfterMs = 600 }: { children: ReactNode; far?: number; bakeAfterMs?: number }) {
  const live = useRef<Group>(null);
  const baked = useRef<Group>(null);
  const ready = useRef(false);
  useEffect(() => {
    const l = live.current;
    const b = baked.current;
    if (!l || !b) return;
    let made: Mesh[] = [];
    const t = setTimeout(() => {
      const { meshes } = bakeMerged(l, () => true, 1, true);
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
    l.getWorldPosition(tmpV);
    const isFar = tmpV.distanceTo(camera.position) > far;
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
