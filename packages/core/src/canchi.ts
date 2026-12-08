import { CAN, CHI, NAP_AM, HANH, SINH, KHAC, type HanhKey, type Can, type Chi } from './data';

export interface CanChi {
  can: Can;
  chi: Chi;
  /** Tên đầy đủ, ví dụ "Bính Ngọ" */
  name: string;
  /** Vị trí trong Lục Thập Hoa Giáp (0 = Giáp Tý … 59 = Quý Hợi) */
  hoaGiap: number;
}

export function makeCanChi(canIdx: number, chiIdx: number): CanChi {
  const can = CAN[((canIdx % 10) + 10) % 10];
  const chi = CHI[((chiIdx % 12) + 12) % 12];
  if (can.index % 2 !== chi.index % 2) throw new Error(`Không tồn tại cặp ${can.name} ${chi.name}`);
  let hoaGiap = 0;
  while (hoaGiap % 10 !== can.index || hoaGiap % 12 !== chi.index) hoaGiap++;
  return { can, chi, name: `${can.name} ${chi.name}`, hoaGiap };
}

export function hoaGiapAt(i: number): CanChi {
  const n = ((i % 60) + 60) % 60;
  return makeCanChi(n % 10, n % 12);
}

/** Can Chi của năm (âm lịch) */
export function canChiOfYear(lunarYear: number): CanChi {
  return makeCanChi((lunarYear + 6) % 10, (lunarYear + 8) % 12);
}

/** Can Chi của tháng âm lịch */
export function canChiOfMonth(lunarMonth: number, lunarYear: number): CanChi {
  return makeCanChi((lunarYear * 12 + lunarMonth + 3) % 10, (lunarMonth + 1) % 12);
}

/** Can Chi của ngày theo số ngày Julius */
export function canChiOfDay(jd: number): CanChi {
  return makeCanChi((jd + 9) % 10, (jd + 1) % 12);
}

/** Chi của giờ (0–23h) */
export function chiOfHour(hour: number): number {
  return Math.floor(((hour + 1) % 24) / 2);
}

/** Can Chi của giờ, cần Can của ngày */
export function canChiOfHour(hour: number, dayCanIdx: number): CanChi {
  const chi = chiOfHour(hour);
  const canTy = (dayCanIdx % 5) * 2; // Giáp/Kỷ → Giáp Tý, Ất/Canh → Bính Tý...
  return makeCanChi(canTy + chi, chi);
}

export interface NapAm {
  name: string;
  meaning: string;
  hanh: HanhKey;
  /** cặp năm trong Hoa Giáp, vd "Bính Ngọ – Đinh Mùi" */
  pair: string;
}

export function napAmOf(cc: CanChi): NapAm {
  const idx = Math.floor(cc.hoaGiap / 2);
  const n = NAP_AM[idx];
  const a = hoaGiapAt(idx * 2);
  const b = hoaGiapAt(idx * 2 + 1);
  return { name: n.name, meaning: n.meaning, hanh: n.hanh, pair: `${a.name} – ${b.name}` };
}

/** Công thức nhẩm Can + Chi (dùng để kiểm tra chéo bảng Nạp Âm) */
export function napAmHanhByFormula(cc: CanChi): HanhKey {
  const canVal = Math.floor(cc.can.index / 2) + 1; // Giáp Ất 1 … Nhâm Quý 5
  const chiVal = [0, 0, 1, 1, 2, 2, 0, 0, 1, 1, 2, 2][cc.chi.index];
  let s = canVal + chiVal;
  if (s > 5) s -= 5;
  return (['kim', 'thuy', 'hoa', 'tho', 'moc'] as HanhKey[])[s - 1];
}

export type HanhRelation = 'binh-hoa' | 'a-sinh-b' | 'b-sinh-a' | 'a-khac-b' | 'b-khac-a';

export function hanhRelation(a: HanhKey, b: HanhKey): HanhRelation {
  if (a === b) return 'binh-hoa';
  if (SINH[a] === b) return 'a-sinh-b';
  if (SINH[b] === a) return 'b-sinh-a';
  if (KHAC[a] === b) return 'a-khac-b';
  return 'b-khac-a';
}

export function describeHanhRelation(a: HanhKey, b: HanhKey): string {
  const A = HANH[a].name;
  const B = HANH[b].name;
  switch (hanhRelation(a, b)) {
    case 'binh-hoa': return `${A} – ${B}: Bình hòa (cùng hành)`;
    case 'a-sinh-b': return `${A} sinh ${B}: Tương sinh`;
    case 'b-sinh-a': return `${B} sinh ${A}: Tương sinh`;
    case 'a-khac-b': return `${A} khắc ${B}: Tương khắc`;
    case 'b-khac-a': return `${B} khắc ${A}: Tương khắc`;
  }
}

/** Hành sinh ra hành này (mẹ) */
export function hanhSinhRa(h: HanhKey): HanhKey {
  return (Object.keys(SINH) as HanhKey[]).find((k) => SINH[k] === h)!;
}
/** Hành khắc hành này */
export function hanhKhacMinh(h: HanhKey): HanhKey {
  return (Object.keys(KHAC) as HanhKey[]).find((k) => KHAC[k] === h)!;
}
