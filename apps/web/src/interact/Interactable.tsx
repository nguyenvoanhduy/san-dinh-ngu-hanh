import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { interactables } from './registry';
import type { Vec3 } from '../layout';

interface Props {
  id: string;
  /** Vị trí trong hệ tọa độ thế giới */
  position: Vec3;
  /** Bán kính kích hoạt (mét), mặc định 2.5 */
  radius?: number;
  /** Nhãn hiện ra: "Nhấn E: <label>" */
  label: string;
  onInteract: () => void;
}

/**
 * Đăng ký một điểm tương tác. Không vẽ gì — đặt cạnh mesh của bạn.
 * Ví dụ: <Interactable id="can-giap" position={[4,0,17]} label="Xem Can Giáp" onInteract={() => openPanel(...)} />
 */
export function Interactable({ id, position, radius = 2.5, label, onInteract }: Props) {
  const cb = useRef(onInteract);
  cb.current = onInteract;
  const [x, y, z] = position;
  useEffect(() => {
    interactables.set(id, { id, position: new Vector3(x, y, z), radius, label, onInteract: () => cb.current() });
    return () => {
      interactables.delete(id);
    };
  }, [id, x, y, z, radius, label]);
  return null;
}
