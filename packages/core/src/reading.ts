import { CHI, HANH, SINH, KHAC, type HanhKey } from './data';
import { solarToLunar, tetDate, type LunarDate } from './lunar';
import {
  canChiOfDay, canChiOfHour, canChiOfMonth, canChiOfYear, hanhKhacMinh, hanhSinhRa, napAmOf,
  napAmHanhByFormula, type CanChi, type NapAm,
} from './canchi';
import { tamHopOf, lucHopOf, lucXungOf, lucHaiOf, tuHanhXungOf } from './compat';
import { cungMenh, type Cung, type Gender } from './battrach';

export interface BirthInput {
  name?: string;
  day: number;
  month: number;
  year: number;
  /** 0–23, không bắt buộc */
  hour?: number;
  gender: Gender;
}

export interface Reading {
  input: BirthInput;
  lunar: LunarDate;
  /** true nếu sinh trước Tết → năm âm khác năm dương */
  bornBeforeTet: boolean;
  tet: { day: number; month: number; year: number };
  year: CanChi;
  month: CanChi;
  day: CanChi;
  hour?: CanChi;
  napAm: NapAm;
  menh: HanhKey;
  ageReal: number;
  ageLunar: number;
  /** Ngũ hành bổ trợ */
  menhSinhRa: HanhKey; // hành sinh cho mệnh (tốt)
  menhSinh: HanhKey; // mệnh sinh cho hành này
  menhKhac: HanhKey; // mệnh khắc hành này
  khacMenh: HanhKey; // hành khắc mệnh (kỵ)
  tamHop: number[];
  lucHop: number;
  lucXung: number;
  lucHai: number;
  tuHanhXung: number[];
  cung: Cung;
  /** Câu tóm tắt vui */
  summary: string;
}

export function validateBirth(input: BirthInput): string | null {
  const { day, month, year } = input;
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return 'Năm sinh cần trong khoảng 1900 – 2100';
  if (!Number.isInteger(month) || month < 1 || month > 12) return 'Tháng không hợp lệ';
  const dim = new Date(year, month, 0).getDate();
  if (!Number.isInteger(day) || day < 1 || day > dim) return 'Ngày không hợp lệ';
  if (input.hour !== undefined && (input.hour < 0 || input.hour > 23)) return 'Giờ không hợp lệ';
  return null;
}

export function getReading(input: BirthInput, now: Date = new Date()): Reading {
  const err = validateBirth(input);
  if (err) throw new Error(err);
  const lunar = solarToLunar(input.day, input.month, input.year);
  const year = canChiOfYear(lunar.year);
  const month = canChiOfMonth(lunar.month, lunar.year);
  const day = canChiOfDay(lunar.jd);
  const hour = input.hour !== undefined ? canChiOfHour(input.hour, day.can.index) : undefined;
  const napAm = napAmOf(year);
  if (napAm.hanh !== napAmHanhByFormula(year)) throw new Error('Nạp âm không khớp công thức — lỗi dữ liệu');

  const nowLunar = solarToLunar(now.getDate(), now.getMonth() + 1, now.getFullYear());
  let ageReal = now.getFullYear() - input.year;
  if (now.getMonth() + 1 < input.month || (now.getMonth() + 1 === input.month && now.getDate() < input.day)) ageReal--;
  const ageLunar = nowLunar.year - lunar.year + 1;

  const menh = napAm.hanh;
  const chi = year.chi.index;
  const cung = cungMenh(lunar.year, input.gender);
  const tet = tetDate(lunar.year);

  return {
    input, lunar, bornBeforeTet: lunar.year !== input.year, tet,
    year, month, day, hour, napAm, menh,
    ageReal, ageLunar,
    menhSinhRa: hanhSinhRa(menh), menhSinh: SINH[menh], menhKhac: KHAC[menh], khacMenh: hanhKhacMinh(menh),
    tamHop: tamHopOf(chi), lucHop: lucHopOf(chi), lucXung: lucXungOf(chi), lucHai: lucHaiOf(chi), tuHanhXung: tuHanhXungOf(chi),
    cung,
    summary: `${input.name ? input.name + ' — ' : ''}tuổi ${year.name} (${CHI[chi].emoji} ${CHI[chi].animal}), mệnh ${napAm.name} ${HANH[menh].symbol}`,
  };
}
