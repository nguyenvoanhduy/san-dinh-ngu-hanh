import { Vector3 } from 'three';

export interface InteractableEntry {
  id: string;
  position: Vector3;
  radius: number;
  label: string;
  onInteract: () => void;
}

/** Danh sách vật thể có thể tương tác — Player chọn cái gần nhất trong bán kính */
export const interactables = new Map<string, InteractableEntry>();

let current: InteractableEntry | null = null;
export function setCurrentInteractable(e: InteractableEntry | null) {
  current = e;
}
/** Gọi khi người chơi nhấn E / nút "Tương tác" */
export function triggerInteract() {
  current?.onInteract();
}
