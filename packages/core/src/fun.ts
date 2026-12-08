// Yếu tố vui: quẻ hằng ngày, câu chào NPC. Chỉ mang tính giải trí.
import { HANH, CHI, type HanhKey } from './data';
import { solarToLunar } from './lunar';
import { canChiOfDay } from './canchi';

const QUE = [
  { level: 'Đại Cát', emoji: '🌟', text: 'Hôm nay vận khí rực rỡ! Mua vé số thì... cứ mua, trúng hay không tính sau.' },
  { level: 'Đại Cát', emoji: '🎉', text: 'Quý nhân phù trợ. Ai rủ đi ăn thì đồng ý ngay, có người bao!' },
  { level: 'Cát', emoji: '🍀', text: 'Công việc suôn sẻ, sếp tự nhiên dễ tính lạ thường.' },
  { level: 'Cát', emoji: '☀️', text: 'Ra đường gặp đèn xanh liên tục. Tận hưởng đi!' },
  { level: 'Cát', emoji: '🧧', text: 'Có lộc nhỏ: có thể là tiền, có thể là... một cái bánh bao.' },
  { level: 'Bình', emoji: '🍵', text: 'Ngày bình yên. Pha ấm trà, nghe nhạc, đời vậy là đẹp.' },
  { level: 'Bình', emoji: '📚', text: 'Học được điều mới hôm nay sẽ có ích về sau. Kể cả cách gấp áo.' },
  { level: 'Bình', emoji: '🚶', text: 'Đi bộ nhiều một chút, vận khí (và vòng eo) đều tốt lên.' },
  { level: 'Tiểu Hung', emoji: '🌧️', text: 'Nhớ mang áo mưa. Không mưa thì thôi, mưa thì bạn là người thắng.' },
  { level: 'Tiểu Hung', emoji: '🔋', text: 'Pin điện thoại dễ cạn bất ngờ. Sạc dự phòng là quý nhân hôm nay.' },
  { level: 'Tiểu Hung', emoji: '🙊', text: 'Dễ lỡ lời. Trước khi gửi tin nhắn, đọc lại 2 lần nha.' },
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface DailyFortune {
  level: string;
  emoji: string;
  text: string;
  luckyNumber: number;
  luckyColor: string;
  dayCanChi: string;
  /** Hành của ngày so với mệnh */
  dayNote: string;
}

/** Quẻ vui trong ngày — ổn định theo (seed người chơi + ngày) */
export function dailyFortune(seed: string, menh: HanhKey, date: Date = new Date()): DailyFortune {
  const d = date.getDate(), m = date.getMonth() + 1, y = date.getFullYear();
  const h = hash(`${seed}|${y}-${m}-${d}`);
  const q = QUE[h % QUE.length];
  const lunar = solarToLunar(d, m, y);
  const dcc = canChiOfDay(lunar.jd);
  const dayHanh = dcc.can.hanh;
  const hm = HANH[menh];
  const dayNote =
    dayHanh === menh ? `Ngày ${dcc.name} cùng hành ${HANH[dayHanh].name} — năng lượng đồng điệu.`
      : `Ngày ${dcc.name} (Can hành ${HANH[dayHanh].name}).`;
  return {
    ...q,
    luckyNumber: hm.numbers[h % hm.numbers.length] + 10 * ((h >>> 4) % 9),
    luckyColor: hm.luckyColors[(h >>> 8) % hm.luckyColors.length],
    dayCanChi: dcc.name,
    dayNote,
  };
}

export const NPC_LINES = {
  thayDo: [
    'Chào con! Ta là Thầy Đồ Tám Chữ. Đưa ngày sinh đây, ta xem cho — miễn phí, không cần like share.',
    'Hôm nay trời đẹp, xem tuổi là hợp nhất. Vào đây vào đây!',
    'Con có biết năm Bính Ngọ là ngựa lửa phi nước đại không? Ta thì biết. Hehe.',
  ],
  ongDo: [
    'Mỗi quẻ chỉ để vui thôi nhé — tương lai nằm trong tay con, không nằm trong ống xăm.',
  ],
};

export function chiGreeting(chiIdx: number): string {
  return CHI[chiIdx].joke;
}
