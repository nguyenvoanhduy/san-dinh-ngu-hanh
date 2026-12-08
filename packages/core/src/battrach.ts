import type { HanhKey } from './data';

export type Gender = 'nam' | 'nu';

export interface Cung {
  number: number;
  name: string;
  hanh: HanhKey;
  direction: string;
  group: 'Đông tứ mệnh' | 'Tây tứ mệnh';
  /** 4 hướng tốt */
  good: { sinhKhi: string; thienY: string; dienNien: string; phucVi: string };
}

const CUNG: Record<number, Cung> = {
  1: { number: 1, name: 'Khảm', hanh: 'thuy', direction: 'Bắc', group: 'Đông tứ mệnh', good: { sinhKhi: 'Đông Nam', thienY: 'Đông', dienNien: 'Nam', phucVi: 'Bắc' } },
  2: { number: 2, name: 'Khôn', hanh: 'tho', direction: 'Tây Nam', group: 'Tây tứ mệnh', good: { sinhKhi: 'Đông Bắc', thienY: 'Tây', dienNien: 'Tây Bắc', phucVi: 'Tây Nam' } },
  3: { number: 3, name: 'Chấn', hanh: 'moc', direction: 'Đông', group: 'Đông tứ mệnh', good: { sinhKhi: 'Nam', thienY: 'Bắc', dienNien: 'Đông Nam', phucVi: 'Đông' } },
  4: { number: 4, name: 'Tốn', hanh: 'moc', direction: 'Đông Nam', group: 'Đông tứ mệnh', good: { sinhKhi: 'Bắc', thienY: 'Nam', dienNien: 'Đông', phucVi: 'Đông Nam' } },
  6: { number: 6, name: 'Càn', hanh: 'kim', direction: 'Tây Bắc', group: 'Tây tứ mệnh', good: { sinhKhi: 'Tây', thienY: 'Đông Bắc', dienNien: 'Tây Nam', phucVi: 'Tây Bắc' } },
  7: { number: 7, name: 'Đoài', hanh: 'kim', direction: 'Tây', group: 'Tây tứ mệnh', good: { sinhKhi: 'Tây Bắc', thienY: 'Tây Nam', dienNien: 'Đông Bắc', phucVi: 'Tây' } },
  8: { number: 8, name: 'Cấn', hanh: 'tho', direction: 'Đông Bắc', group: 'Tây tứ mệnh', good: { sinhKhi: 'Tây Nam', thienY: 'Tây Bắc', dienNien: 'Tây', phucVi: 'Đông Bắc' } },
  9: { number: 9, name: 'Ly', hanh: 'hoa', direction: 'Nam', group: 'Đông tứ mệnh', good: { sinhKhi: 'Đông', thienY: 'Đông Nam', dienNien: 'Bắc', phucVi: 'Nam' } },
};

/** Cung mệnh Bát Trạch theo năm sinh âm lịch và giới tính */
export function cungMenh(lunarYear: number, gender: Gender): Cung {
  const r = ((lunarYear % 9) + 9) % 9;
  let n = gender === 'nam' ? (11 - r) % 9 : (r + 4) % 9;
  if (n === 0) n = 9;
  if (n === 5) n = gender === 'nam' ? 2 : 8;
  return CUNG[n];
}
