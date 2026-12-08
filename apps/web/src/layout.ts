// Bản đồ thế giới — tọa độ (x, y, z) tính bằng mét. Trục -Z là hướng BẮC, +X là hướng ĐÔNG.
// Mọi khu vực dùng chung file này để không chồng lấn nhau.

export type Vec3 = [number, number, number];

export const WORLD_SIZE = 90; // sân hình vuông 90 x 90
export const SPAWN: Vec3 = [0, 1, 30];

export const LAYOUT = {
  /** Cổng tam quan + Thầy Đồ (nhập ngày sinh) */
  gate: { pos: [0, 0, 24] as Vec3 },
  thayDo: { pos: [-3.5, 0, 20] as Vec3 },
  /** Lối Thiên Can: 10 cột đèn lồng dọc đường đi từ z = 17 tới z = 6, x = ±4 */
  canLane: { startZ: 17, endZ: 6, x: 4 },
  /** Tâm sân Ngũ Hành (đài Thổ ở giữa) */
  nguHanh: { center: [0, 0, -8] as Vec3, radius: 8 },
  /** Vòng 12 con giáp bao quanh tâm Ngũ Hành */
  chiRing: { center: [0, 0, -8] as Vec3, radius: 15 },
  /** Bức tường Lục Thập Hoa Giáp (phía Tây, mặt quay về hướng Đông) */
  hoaGiapWall: { pos: [-30, 0, -8] as Vec3 },
  /** La bàn Bát Trạch (phía Đông) */
  batTrach: { pos: [28, 0, -8] as Vec3 },
  /** Miếu xin quẻ vui (Đông Nam) */
  mieuQue: { pos: [18, 0, 18] as Vec3 },
  /** Ao sen + cầu (Tây Nam) — chỗ chơi, gặp gỡ */
  aoSen: { pos: [-20, 0, 18] as Vec3 },
  /** 5 viên ngọc ngũ hành giấu khắp bản đồ (minigame) */
  gems: {
    kim: [-38, 0.8, -36] as Vec3,
    moc: [38, 0.8, -30] as Vec3,
    thuy: [0, 0.8, -40] as Vec3,
    hoa: [36, 0.8, 36] as Vec3,
    tho: [-36, 0.8, 34] as Vec3,
  },
};
