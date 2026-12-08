import { describe, it, expect } from 'vitest';
import {
  solarToLunar, tetDate, canChiOfYear, canChiOfDay, canChiOfMonth, napAmOf, napAmHanhByFormula, hoaGiapAt,
  getReading, cungMenh, chiRelation, compatibility, jdFromDate, dailyFortune, HANH,
} from '../src';

describe('Âm lịch', () => {
  it('Ngày Tết các năm', () => {
    expect(tetDate(1984)).toEqual({ day: 2, month: 2, year: 1984 });
    expect(tetDate(1990)).toEqual({ day: 27, month: 1, year: 1990 });
    expect(tetDate(2000)).toEqual({ day: 5, month: 2, year: 2000 });
    expect(tetDate(2024)).toEqual({ day: 10, month: 2, year: 2024 });
    expect(tetDate(2025)).toEqual({ day: 29, month: 1, year: 2025 });
    expect(tetDate(2026)).toEqual({ day: 17, month: 2, year: 2026 });
  });
  it('Tháng nhuận', () => {
    const l = solarToLunar(23, 5, 2020);
    expect([l.day, l.month, l.year, l.leap]).toEqual([1, 4, 2020, true]);
  });
  it('Sinh trước Tết thuộc năm âm trước', () => {
    expect(solarToLunar(20, 1, 1990).year).toBe(1989);
    expect(solarToLunar(16, 2, 2026).year).toBe(2025);
    expect(solarToLunar(17, 2, 2026).year).toBe(2026);
  });
});

describe('Can Chi & Nạp Âm', () => {
  it('Năm', () => {
    const cases: [number, string, string][] = [
      [1984, 'Giáp Tý', 'Hải Trung Kim'],
      [1989, 'Kỷ Tỵ', 'Đại Lâm Mộc'],
      [1990, 'Canh Ngọ', 'Lộ Bàng Thổ'],
      [1995, 'Ất Hợi', 'Sơn Đầu Hỏa'],
      [2000, 'Canh Thìn', 'Bạch Lạp Kim'],
      [2024, 'Giáp Thìn', 'Phú Đăng Hỏa'],
      [2025, 'Ất Tỵ', 'Phú Đăng Hỏa'],
      [2026, 'Bính Ngọ', 'Thiên Hà Thủy'],
    ];
    for (const [y, name, na] of cases) {
      const cc = canChiOfYear(y);
      expect(cc.name).toBe(name);
      expect(napAmOf(cc).name).toBe(na);
    }
  });
  it('Bảng nạp âm khớp công thức cho cả 60 năm', () => {
    for (let i = 0; i < 60; i++) {
      const cc = hoaGiapAt(i);
      expect(napAmOf(cc).hanh).toBe(napAmHanhByFormula(cc));
    }
  });
  it('Ngày & tháng', () => {
    expect(canChiOfDay(jdFromDate(1, 1, 2000)).name).toBe('Mậu Ngọ');
    expect(canChiOfMonth(1, 2026).name).toBe('Canh Dần');
  });
});

describe('Bát Trạch', () => {
  it('Cung mệnh', () => {
    expect(cungMenh(1990, 'nam').name).toBe('Khảm');
    expect(cungMenh(1990, 'nu').name).toBe('Cấn');
    expect(cungMenh(1984, 'nam').name).toBe('Đoài');
    expect(cungMenh(1984, 'nu').name).toBe('Cấn');
    expect(cungMenh(1995, 'nam').name).toBe('Khôn');
    expect(cungMenh(1995, 'nu').name).toBe('Khảm');
    expect(cungMenh(2000, 'nam').name).toBe('Ly');
    expect(cungMenh(2000, 'nu').name).toBe('Càn');
  });
});

describe('Hợp xung', () => {
  it('Quan hệ Địa Chi', () => {
    expect(chiRelation(0, 4)).toBe('tam-hop'); // Tý – Thìn
    expect(chiRelation(0, 1)).toBe('luc-hop'); // Tý – Sửu
    expect(chiRelation(0, 6)).toBe('luc-xung'); // Tý – Ngọ
    expect(chiRelation(0, 7)).toBe('luc-hai'); // Tý – Mùi
    expect(chiRelation(0, 3)).toBe('tu-hanh-xung'); // Tý – Mão
  });
  it('Điểm hợp tuổi nằm trong 0–10', () => {
    const a = getReading({ day: 1, month: 6, year: 1990, gender: 'nam' });
    const b = getReading({ day: 1, month: 6, year: 1992, gender: 'nu' });
    const r = compatibility(a, b);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(10);
  });
});

describe('Lá số', () => {
  it('Đọc đầy đủ', () => {
    const r = getReading({ day: 20, month: 1, year: 1990, hour: 8, gender: 'nam' }, new Date(2026, 11, 8));
    expect(r.year.name).toBe('Kỷ Tỵ');
    expect(r.bornBeforeTet).toBe(true);
    expect(r.napAm.name).toBe('Đại Lâm Mộc');
    expect(r.ageReal).toBe(36);
    expect(r.ageLunar).toBe(2026 - 1989 + 1);
    expect(r.hour?.chi.name).toBe('Thìn');
  });
  it('Quẻ vui ổn định trong ngày', () => {
    const d = new Date(2026, 11, 8);
    expect(dailyFortune('abc', 'kim', d)).toEqual(dailyFortune('abc', 'kim', d));
    expect(HANH.kim.numbers).toContain(dailyFortune('abc', 'kim', d).luckyNumber % 10 || 10);
  });
});
