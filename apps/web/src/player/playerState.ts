import { Vector3 } from 'three';

/**
 * Trạng thái nhân vật cục bộ — đối tượng mutable, đọc trong useFrame (không gây re-render).
 * Lớp mạng đọc từ đây để gửi vị trí lên server.
 */
export const playerState = {
  pos: new Vector3(0, 1, 30),
  /** góc quay quanh trục Y (radian) — hướng nhân vật nhìn */
  rotY: Math.PI,
  /** tốc độ ngang hiện tại (m/s) — để chạy animation đi bộ */
  speed: 0,
  /** vận tốc thẳng đứng (m/s) — cho hoạt ảnh nhảy/rơi */
  vy: 0,
  /** chân đang chạm đất (tia dò xuống) — cho hoạt ảnh tiếp đất */
  grounded: true,
  /** đang nhảy múa (emote "dance") */
  dancing: false,
  /** góc camera quanh nhân vật */
  camYaw: 0,
  camPitch: 0.35,
  camDist: 9,
  /** yêu cầu dịch chuyển tức thời (teleport) — Player sẽ xử lý */
  teleportTo: null as Vector3 | null,
};

/** Đầu vào điều khiển (bàn phím + joystick cảm ứng ghi vào đây) */
export const input = {
  forward: 0, // -1..1
  right: 0, // -1..1
  run: false,
  jump: false,
};
