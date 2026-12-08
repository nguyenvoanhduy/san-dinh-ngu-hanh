import { CHI, CAN, HANH } from './data';
import { describeHanhRelation, hanhRelation, type CanChi, type NapAm } from './canchi';

export type ChiRelationKind = 'tam-hop' | 'luc-hop' | 'luc-xung' | 'luc-hai' | 'tu-hanh-xung' | 'trung' | 'binh-thuong';

export const TAM_HOP_GROUPS = [
  { chi: [8, 0, 4], name: 'Thân – Tý – Thìn', cuc: 'Thủy cục' },
  { chi: [5, 9, 1], name: 'Tỵ – Dậu – Sửu', cuc: 'Kim cục' },
  { chi: [2, 6, 10], name: 'Dần – Ngọ – Tuất', cuc: 'Hỏa cục' },
  { chi: [11, 3, 7], name: 'Hợi – Mão – Mùi', cuc: 'Mộc cục' },
];

export const TU_HANH_XUNG_GROUPS = [
  { chi: [0, 6, 3, 9], name: 'Tý – Ngọ – Mão – Dậu' },
  { chi: [2, 8, 5, 11], name: 'Dần – Thân – Tỵ – Hợi' },
  { chi: [4, 10, 1, 7], name: 'Thìn – Tuất – Sửu – Mùi' },
];

export function tamHopOf(chi: number): number[] {
  return TAM_HOP_GROUPS.find((g) => g.chi.includes(chi))!.chi.filter((c) => c !== chi);
}
export function lucHopOf(chi: number): number {
  return (13 - chi) % 12;
}
export function lucXungOf(chi: number): number {
  return (chi + 6) % 12;
}
export function lucHaiOf(chi: number): number {
  return (19 - chi) % 12;
}
export function tuHanhXungOf(chi: number): number[] {
  return TU_HANH_XUNG_GROUPS.find((g) => g.chi.includes(chi))!.chi.filter((c) => c !== chi);
}

export function chiRelation(a: number, b: number): ChiRelationKind {
  if (a === b) return 'trung';
  if (a % 4 === b % 4) return 'tam-hop';
  if ((a + b) % 12 === 1) return 'luc-hop';
  if ((a + 6) % 12 === b) return 'luc-xung';
  if ((a + b) % 12 === 7) return 'luc-hai';
  if (a % 3 === b % 3) return 'tu-hanh-xung';
  return 'binh-thuong';
}

const CHI_REL_TEXT: Record<ChiRelationKind, { text: string; score: number }> = {
  'tam-hop': { text: 'Tam hợp — rất hợp nhau, cùng chí hướng', score: 2 },
  'luc-hop': { text: 'Lục hợp — hợp nhau, hỗ trợ tốt', score: 2 },
  trung: { text: 'Cùng tuổi — hiểu nhau, nhưng dễ "đụng hàng" cá tính', score: 0.5 },
  'binh-thuong': { text: 'Bình thường — không hợp, không xung', score: 0 },
  'luc-hai': { text: 'Lục hại — dễ hiểu lầm, cần nhường nhịn', score: -1 },
  'tu-hanh-xung': { text: 'Tứ hành xung — dễ bất đồng quan điểm', score: -1 },
  'luc-xung': { text: 'Lục xung — xung khắc mạnh, cần kiên nhẫn', score: -2 },
};

export function canRelation(a: number, b: number): { text: string; score: number } {
  if (Math.abs(a - b) === 5) return { text: `${CAN[a].name} – ${CAN[b].name}: Thiên Can hợp`, score: 1 };
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  if (hi - lo === 6 && lo <= 3) return { text: `${CAN[a].name} – ${CAN[b].name}: Thiên Can xung`, score: -1 };
  return { text: `${CAN[a].name} – ${CAN[b].name}: Bình hòa`, score: 0 };
}

/** Tối thiểu cần năm Can Chi + Nạp Âm (Reading thỏa mãn) */
export interface CompatInput { year: CanChi; napAm: NapAm }

export interface CompatResult {
  /** 0 – 10 */
  score: number;
  verdict: string;
  emoji: string;
  menh: string;
  chi: string;
  can: string;
  funny: string;
}

const FUNNY_HIGH = [
  'Trời sinh một cặp! Đi đâu cũng nên rủ nhau theo.',
  'Hợp tới mức trà sữa cũng gọi chung một ly.',
  'Combo này mà lập team thì deadline chỉ là chuyện nhỏ.',
];
const FUNNY_MID = [
  'Hợp vừa đủ — thỉnh thoảng cãi nhau xem ăn gì trưa nay.',
  'Ổn áp! Chỉ cần đừng tranh remote TV là được.',
  'Như cà phê sữa đá: lúc đắng lúc ngọt nhưng vẫn ngon.',
];
const FUNNY_LOW = [
  'Hơi "khắc khẩu" — nhưng yêu nhau lắm, cắn nhau đau.',
  'Gặp nhau là có drama, mà thiếu nhau lại buồn.',
  'Cần thêm một người thứ ba làm trọng tài. Và một nồi lẩu.',
];

export function compatibility(a: CompatInput, b: CompatInput): CompatResult {
  const rel = hanhRelation(a.napAm.hanh, b.napAm.hanh);
  const menhScore = rel === 'binh-hoa' ? 1 : rel === 'a-sinh-b' || rel === 'b-sinh-a' ? 2 : -2;
  const cr = chiRelation(a.year.chi.index, b.year.chi.index);
  const chiInfo = CHI_REL_TEXT[cr];
  const canInfo = canRelation(a.year.can.index, b.year.can.index);
  const raw = menhScore + chiInfo.score + canInfo.score; // -5 … +5
  const score = Math.round(Math.max(0, Math.min(10, raw + 5)) * 10) / 10;
  const pick = (arr: string[]) => arr[(a.year.hoaGiap * 7 + b.year.hoaGiap * 13) % arr.length];
  let verdict: string, emoji: string, funny: string;
  if (score >= 7.5) { verdict = 'Rất hợp'; emoji = '💞'; funny = pick(FUNNY_HIGH); }
  else if (score >= 5) { verdict = 'Khá hợp'; emoji = '🤝'; funny = pick(FUNNY_MID); }
  else { verdict = 'Cần nhường nhịn'; emoji = '⚡'; funny = pick(FUNNY_LOW); }
  return {
    score,
    verdict,
    emoji,
    menh: `Mệnh ${HANH[a.napAm.hanh].name} & ${HANH[b.napAm.hanh].name} — ${describeHanhRelation(a.napAm.hanh, b.napAm.hanh)}`,
    chi: `${CHI[a.year.chi.index].name} & ${CHI[b.year.chi.index].name} — ${chiInfo.text}`,
    can: canInfo.text,
    funny,
  };
}
