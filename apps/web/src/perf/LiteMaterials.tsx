// Chế độ siêu nhẹ: đổi MeshStandardMaterial (PBR, tính toán nặng mỗi điểm ảnh) → MeshLambertMaterial (rẻ hơn nhiều).
// Bản Lambert là "bóng" của bản gốc: dùng chung đối tượng màu và đọc/ghi thẳng các thuộc tính của bản gốc,
// nên mọi hoạt ảnh đang đổi màu / độ sáng / độ trong của vật liệu gốc vẫn hiện đúng.
import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MeshLambertMaterial, type Material, type MeshStandardMaterial, type Object3D } from 'three';

const LINKED = [
  'emissiveIntensity', 'opacity', 'transparent', 'visible', 'map', 'emissiveMap', 'alphaMap', 'alphaTest',
  'depthWrite', 'depthTest', 'side', 'vertexColors', 'toneMapped', 'fog', 'blending', 'colorWrite',
  'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'wireframe',
] as const;

const lite = new WeakMap<MeshStandardMaterial, { m: MeshLambertMaterial; version: number }>();

function liteOf(src: MeshStandardMaterial): MeshLambertMaterial {
  const hit = lite.get(src);
  if (hit) {
    // vật liệu gốc vừa được yêu cầu biên dịch lại (đổi map, transparent…) → bản nhẹ cũng vậy
    if (hit.version !== src.version) {
      hit.version = src.version;
      hit.m.needsUpdate = true;
    }
    return hit.m;
  }
  const m = new MeshLambertMaterial();
  m.name = `${src.name}(lite)`;
  m.color = src.color;
  m.emissive = src.emissive;
  const s = src as unknown as Record<string, unknown>;
  for (const k of LINKED) {
    Object.defineProperty(m, k, {
      get: () => s[k],
      set: (v) => {
        s[k] = v;
      },
      configurable: true,
    });
  }
  lite.set(src, { m, version: src.version });
  return m;
}

function swap(o: Object3D) {
  const mesh = o as Object3D & { isMesh?: boolean; material?: Material | Material[] };
  if (!mesh.isMesh || !mesh.material) return;
  if (Array.isArray(mesh.material)) {
    mesh.material = mesh.material.map((mt) => ((mt as MeshStandardMaterial).isMeshStandardMaterial ? liteOf(mt as MeshStandardMaterial) : mt));
  } else if ((mesh.material as MeshStandardMaterial).isMeshStandardMaterial) {
    mesh.material = liteOf(mesh.material as MeshStandardMaterial);
  }
}

/** Gắn trong Canvas khi chế độ nhẹ: quét cảnh định kỳ (vật mới tạo / React đặt lại vật liệu sẽ được đổi ở lượt sau) */
export function LiteMaterials() {
  const scene = useThree((s) => s.scene);
  const n = useRef(0);
  useFrame(() => {
    if (n.current++ % 20 !== 0) return;
    scene.traverse(swap);
  });
  return null;
}
