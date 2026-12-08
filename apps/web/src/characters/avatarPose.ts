// Hệ thống tư thế (pose) cho nhân vật chibi: mỗi pose là một mảng số (kênh khớp).
// Các lớp: idle ↔ đi ↔ chạy (theo tốc độ) → trên không → nhảy múa → emote; trộn bằng trọng số mượt.
// Không cấp phát bộ nhớ mỗi khung hình.
import { bump, clamp, lerp, smooth } from './kit';

/** Chỉ số kênh. L = bên +X (tay/chân trái của nhân vật), R = bên -X. */
export const C = {
  BODY_Y: 0, BODY_X: 1, BODY_RY: 2, BODY_RZ: 3, BODY_RX: 4,
  PELV_RY: 5, PELV_RZ: 6,
  SPINE_RX: 7, SPINE_RY: 8, SPINE_RZ: 9,
  HEAD_RX: 10, HEAD_RY: 11, HEAD_RZ: 12,
  SH_L_X: 13, SH_L_Y: 14, SH_L_Z: 15, EL_L_X: 16, EL_L_Z: 17,
  SH_R_X: 18, SH_R_Y: 19, SH_R_Z: 20, EL_R_X: 21, EL_R_Z: 22,
  TH_L_X: 23, TH_L_Z: 24, KN_L: 25, FT_L: 26,
  TH_R_X: 27, TH_R_Z: 28, KN_R: 29, FT_R: 30,
  EYE_OPEN: 31, EYE_SMILE: 32, MOUTH_OPEN: 33, MOUTH_SMILE: 34, BROW_Y: 35, BROW_RZ: 36,
  HAND_L: 37, HAND_R: 38,
} as const;
export const NCH = 39;
/** Kênh thuộc thân dưới (chân, hông) — emote phần trên vẫn cho chân bước khi đang đi */
const LOWER = [C.BODY_Y, C.BODY_X, C.BODY_RX, C.PELV_RY, C.PELV_RZ, C.TH_L_X, C.TH_L_Z, C.KN_L, C.FT_L, C.TH_R_X, C.TH_R_Z, C.KN_R, C.FT_R];
export const IS_LOWER = new Uint8Array(NCH);
for (const i of LOWER) IS_LOWER[i] = 1;

export type Pose = Float32Array;
export const newPose = () => new Float32Array(NCH);

/** Pose trung tính (khuôn mặt mặc định) */
export function neutral(o: Pose) {
  o.fill(0);
  o[C.EYE_OPEN] = 1;
  o[C.MOUTH_SMILE] = 1;
  o[C.SH_L_Z] = 0.12;
  o[C.SH_R_Z] = -0.12;
  o[C.EL_L_X] = -0.15;
  o[C.EL_R_X] = -0.15;
  o[C.HAND_L] = 1;
  o[C.HAND_R] = 1;
}

export function lerpPose(out: Pose, a: Pose, b: Pose, w: number) {
  for (let i = 0; i < NCH; i++) out[i] = a[i] + (b[i] - a[i]) * w;
}
/** trộn b vào out; kênh thân dưới dùng trọng số wLow */
export function blendInto(out: Pose, b: Pose, w: number, wLow: number) {
  for (let i = 0; i < NCH; i++) {
    const k = IS_LOWER[i] ? wLow : w;
    out[i] += (b[i] - out[i]) * k;
  }
}

/** Giữ bàn chân "bám đất" khi hông dịch ngang/nghiêng: bù góc đùi */
function plantFeet(o: Pose) {
  const comp = -o[C.BODY_X] / 0.55 - o[C.PELV_RZ] - o[C.BODY_RZ];
  o[C.TH_L_Z] += comp;
  o[C.TH_R_Z] += comp;
}
/** bàn chân giữ phẳng theo đùi + gối */
function flatFoot(o: Pose, k = 1) {
  o[C.FT_L] += -(o[C.TH_L_X] + o[C.KN_L]) * k;
  o[C.FT_R] += -(o[C.TH_R_X] + o[C.KN_R]) * k;
}
/** khuỵu gối đều hai chân (hạ hông, bàn chân vẫn trên đất) */
function crouch(o: Pose, a: number) {
  o[C.TH_L_X] -= a * 0.55;
  o[C.TH_R_X] -= a * 0.55;
  o[C.KN_L] += a * 1.1;
  o[C.KN_R] += a * 1.1;
  o[C.FT_L] -= a * 0.55;
  o[C.FT_R] -= a * 0.55;
  o[C.BODY_Y] -= a * 0.1;
  o[C.SPINE_RX] += a * 0.2;
}

// ───────────────────────── idle ─────────────────────────
export function poseIdle(o: Pose, t: number) {
  neutral(o);
  const w = Math.sin(t * 0.55); // dồn trọng tâm chậm
  const br = Math.sin(t * 2.1); // thở
  o[C.BODY_X] = 0.022 * w;
  o[C.BODY_Y] = -0.006 + 0.004 * br;
  o[C.PELV_RZ] = 0.045 * w;
  o[C.SPINE_RZ] = -0.06 * w;
  o[C.SPINE_RX] = 0.01 * br;
  o[C.HEAD_RZ] = 0.035 * w;
  o[C.HEAD_RX] = -0.02 - 0.015 * br;
  // gối chân không chịu lực hơi chùng
  o[C.KN_L] = 0.06 + 0.1 * Math.max(0, -w);
  o[C.KN_R] = 0.06 + 0.1 * Math.max(0, w);
  o[C.TH_L_X] = -0.03 * Math.max(0, -w);
  o[C.TH_R_X] = -0.03 * Math.max(0, w);
  // tay buông thả, đung đưa theo nhịp thở
  o[C.SH_L_Z] = 0.13 + 0.025 * br;
  o[C.SH_R_Z] = -0.13 - 0.025 * br;
  o[C.SH_L_X] = 0.03 * Math.sin(t * 0.55 + 1);
  o[C.SH_R_X] = -0.03 * Math.sin(t * 0.55 + 1);
  o[C.EL_L_X] = -0.18 - 0.03 * br;
  o[C.EL_R_X] = -0.18 - 0.03 * br;
  plantFeet(o);
  flatFoot(o);
}

// ───────────────────────── đi / chạy ─────────────────────────
/** phase: góc chu kỳ bước (rad); runK: 0 đi → 1 chạy */
export function poseLoco(o: Pose, phase: number, runK: number, t: number) {
  neutral(o);
  const sw = Math.sin(phase);
  const cw = Math.cos(phase);
  const A = lerp(0.6, 0.95, runK);
  o[C.TH_L_X] = -A * sw;
  o[C.TH_R_X] = A * sw;
  // gối gập trong pha vung chân (đùi đang tiến)
  const kb0 = lerp(0.12, 0.35, runK);
  const kb = lerp(1.0, 1.75, runK);
  const swingL = Math.max(0, cw);
  const swingR = Math.max(0, -cw);
  o[C.KN_L] = kb0 + kb * swingL * swingL * (1 + 0.3 * runK) * 0.85;
  o[C.KN_R] = kb0 + kb * swingR * swingR * (1 + 0.3 * runK) * 0.85;
  flatFoot(o, 0.85);
  // gót chạm (mũi hếch) / đẩy mũi khi rời đất
  o[C.FT_L] += -0.22 * Math.max(0, sw) + 0.45 * Math.max(0, -sw) * (1 - swingL);
  o[C.FT_R] += -0.22 * Math.max(0, -sw) + 0.45 * Math.max(0, sw) * (1 - swingR);
  // hông nhún 2 lần mỗi chu kỳ (cao nhất lúc hai chân lướt qua nhau)
  const bobA = lerp(0.03, 0.06, runK);
  o[C.BODY_Y] = bobA * Math.cos(2 * phase) - bobA - 0.03 * runK;
  o[C.BODY_RZ] = 0.035 * sw * (1 - runK * 0.5);
  o[C.PELV_RY] = -0.16 * sw * A;
  o[C.PELV_RZ] = 0.05 * Math.cos(2 * phase + 0.6) * (1 - runK);
  // thân xoắn ngược + đổ người về trước tăng theo tốc độ
  o[C.SPINE_RY] = 0.3 * sw * A;
  o[C.SPINE_RX] = lerp(0.07, 0.3, runK) + 0.02 * Math.cos(2 * phase);
  o[C.HEAD_RX] = -lerp(0.06, 0.24, runK);
  o[C.HEAD_RY] = -(o[C.SPINE_RY] + o[C.PELV_RY]) * 0.8;
  o[C.HEAD_RZ] = -o[C.BODY_RZ] * 0.7;
  // tay vung ngược chân, khuỷu gập (chạy gập nhiều)
  const AA = lerp(0.6, 1.0, runK);
  o[C.SH_L_X] = AA * sw;
  o[C.SH_R_X] = -AA * sw;
  o[C.SH_L_Z] = 0.14 + 0.12 * runK;
  o[C.SH_R_Z] = -0.14 - 0.12 * runK;
  const eb = lerp(0.35, 1.45, runK);
  o[C.EL_L_X] = -(eb + 0.4 * Math.max(0, -sw));
  o[C.EL_R_X] = -(eb + 0.4 * Math.max(0, sw));
  o[C.MOUTH_OPEN] = 0.35 * runK;
  o[C.EYE_OPEN] = 1 - 0.1 * runK;
  o[C.BROW_Y] = -0.01 * runK;
  void t;
}

// ───────────────────────── trên không ─────────────────────────
/** rise 1 = đang bay lên, 0 = đang rơi */
export function poseAir(o: Pose, rise: number, t: number) {
  neutral(o);
  const fall = 1 - rise;
  const wob = Math.sin(t * 15) * 0.12 * fall;
  // chân co lại khi bay lên, duỗi chờ tiếp đất khi rơi
  o[C.TH_L_X] = lerp(-0.4, -0.95, rise);
  o[C.KN_L] = lerp(0.45, 1.45, rise);
  o[C.TH_R_X] = lerp(0.12, -0.25, rise);
  o[C.KN_R] = lerp(0.3, 0.75, rise);
  flatFoot(o, 0.6);
  o[C.FT_L] += 0.25;
  o[C.FT_R] += 0.3;
  o[C.BODY_Y] = 0.02;
  // tay dang lên / vẫy giữ thăng bằng khi rơi
  o[C.SH_L_Z] = lerp(1.65, 1.05, rise) + wob;
  o[C.SH_R_Z] = -lerp(1.65, 1.05, rise) + wob;
  o[C.SH_L_X] = lerp(-0.15, -0.5, rise);
  o[C.SH_R_X] = lerp(-0.15, -0.5, rise);
  o[C.EL_L_X] = -lerp(0.25, 0.7, rise);
  o[C.EL_R_X] = -lerp(0.25, 0.7, rise);
  o[C.EL_L_Z] = 0.3 * fall;
  o[C.EL_R_Z] = -0.3 * fall;
  o[C.SPINE_RX] = lerp(-0.08, 0.1, rise);
  o[C.HEAD_RX] = lerp(0.12, -0.12, rise);
  o[C.MOUTH_OPEN] = lerp(0.75, 0.35, rise);
  o[C.MOUTH_SMILE] = lerp(0.2, 0.8, rise);
  o[C.EYE_OPEN] = lerp(1.25, 1, rise);
  o[C.BROW_Y] = 0.02 * fall;
}

// ───────────────────────── emote ─────────────────────────
export const EMOTE_DUR = 2.6;
export function emoteKind(e: string | null | undefined): number {
  if (!e) return -1;
  if (e.startsWith('👋')) return 0;
  if (e.startsWith('😂') || e.startsWith('🤣') || e.startsWith('😆')) return 1;
  if (e.startsWith('❤') || e.startsWith('💖') || e.startsWith('💕') || e.startsWith('🥰')) return 2;
  if (e.startsWith('🎉') || e.startsWith('🥳')) return 3;
  if (e.startsWith('🙏')) return 4;
  if (e.startsWith('😮') || e.startsWith('😱') || e.startsWith('😲')) return 5;
  if (e.startsWith('💃') || e.startsWith('🕺')) return 6;
  return 7;
}
/** Hai bàn tay chắp trước ngực */
function handsTogether(o: Pose, up: number) {
  o[C.SH_L_X] = -0.55 - 0.25 * up;
  o[C.SH_R_X] = -0.55 - 0.25 * up;
  o[C.SH_L_Z] = 0.28;
  o[C.SH_R_Z] = -0.28;
  o[C.SH_L_Y] = -0.75;
  o[C.SH_R_Y] = 0.75;
  o[C.EL_L_X] = -1.55 - 0.3 * up;
  o[C.EL_R_X] = -1.55 - 0.3 * up;
}

/** te: thời gian từ lúc bắt đầu emote (s) */
export function poseEmote(o: Pose, kind: number, te: number, t: number) {
  poseIdle(o, t);
  switch (kind) {
    case 0: {
      // 👋 vẫy tay phải, nghiêng đầu cười
      const up = smooth(0, 0.3, te);
      o[C.SH_R_Z] = lerp(-0.13, -2.45, up);
      o[C.SH_R_X] = -0.25 * up;
      o[C.EL_R_Z] = -(0.25 + 0.5 * (0.5 + 0.5 * Math.sin(te * 12))) * up;
      o[C.EL_R_X] = -0.25 * up;
      o[C.HAND_R] = 1.15;
      o[C.SPINE_RZ] = 0.08 * up;
      o[C.HEAD_RZ] = -0.14 * up;
      o[C.HEAD_RX] = -0.06;
      o[C.SH_L_Z] = 0.22;
      o[C.MOUTH_OPEN] = 0.5 * up;
      o[C.EYE_SMILE] = 0.6 * up;
      o[C.BODY_Y] += 0.012 * Math.sin(te * 12);
      break;
    }
    case 1: {
      // 😂 cười ngặt nghẽo: ôm bụng, ngửa đầu, nhún liên tục
      const k = smooth(0, 0.2, te);
      const b = Math.abs(Math.sin(te * 13));
      o[C.BODY_Y] += 0.035 * b * k - 0.03 * k;
      o[C.SPINE_RX] = (-0.22 + 0.08 * Math.sin(te * 13)) * k;
      o[C.HEAD_RX] = (-0.38 + 0.06 * Math.sin(te * 13 + 0.6)) * k;
      o[C.HEAD_RZ] = 0.12 * Math.sin(te * 3) * k;
      o[C.SH_L_X] = -0.35 * k;
      o[C.SH_R_X] = -0.35 * k;
      o[C.SH_L_Z] = 0.32;
      o[C.SH_R_Z] = -0.32;
      o[C.SH_L_Y] = -0.6 * k;
      o[C.SH_R_Y] = 0.6 * k;
      o[C.EL_L_X] = -1.35 * k - 0.15;
      o[C.EL_R_X] = -1.35 * k - 0.15;
      o[C.EYE_SMILE] = k;
      o[C.MOUTH_OPEN] = (0.75 + 0.25 * b) * k;
      o[C.BROW_Y] = 0.015 * k;
      crouch(o, 0.12 * k);
      break;
    }
    case 2: {
      // ❤️ hai tay tạo trái tim trước ngực, đung đưa
      const k = smooth(0, 0.35, te);
      handsTogether(o, 1);
      o[C.SH_L_Z] = 0.45;
      o[C.SH_R_Z] = -0.45;
      o[C.EL_L_Z] = 0.5;
      o[C.EL_R_Z] = -0.5;
      for (const i of [C.SH_L_X, C.SH_R_X, C.SH_L_Y, C.SH_R_Y, C.SH_L_Z, C.SH_R_Z, C.EL_L_X, C.EL_R_X, C.EL_L_Z, C.EL_R_Z]) {
        o[i] *= k;
      }
      o[C.SH_L_Z] += 0.13 * (1 - k);
      o[C.SH_R_Z] -= 0.13 * (1 - k);
      const sway = Math.sin(te * 3.2);
      o[C.BODY_RZ] = 0.07 * sway * k;
      o[C.HEAD_RZ] = (0.18 + 0.06 * sway) * k;
      o[C.EYE_SMILE] = k;
      o[C.MOUTH_OPEN] = 0.25 * k;
      o[C.BODY_Y] += 0.015 * Math.abs(Math.sin(te * 6.4)) * k;
      break;
    }
    case 3: {
      // 🎉 nhảy cổ vũ hai tay giơ cao (2 cú nhảy)
      const k = smooth(0, 0.18, te);
      const hopT = te - 0.2;
      const hop = hopT > 0 && hopT < 1.7 ? Math.max(0, Math.sin(hopT * Math.PI * 1.75)) : 0;
      o[C.BODY_Y] += 0.38 * hop * hop - 0.04 * k * (1 - hop);
      o[C.SH_L_Z] = lerp(0.13, 2.75 + 0.15 * Math.sin(te * 16), k);
      o[C.SH_R_Z] = -lerp(0.13, 2.75 + 0.15 * Math.sin(te * 16 + 1), k);
      o[C.SH_L_X] = -0.15 * k;
      o[C.SH_R_X] = -0.15 * k;
      o[C.EL_L_Z] = 0.25 * k;
      o[C.EL_R_Z] = -0.25 * k;
      o[C.HAND_L] = o[C.HAND_R] = 1.15;
      o[C.TH_L_X] = -0.5 * hop;
      o[C.TH_R_X] = -0.5 * hop;
      o[C.KN_L] += 1.0 * hop;
      o[C.KN_R] += 1.0 * hop;
      o[C.FT_L] += 0.3 * hop;
      o[C.FT_R] += 0.3 * hop;
      o[C.HEAD_RX] = -0.2 * k;
      o[C.EYE_SMILE] = k;
      o[C.MOUTH_OPEN] = 0.85 * k;
      crouch(o, 0.25 * (1 - hop) * k * smooth(0, 0.2, te));
      break;
    }
    case 4: {
      // 🙏 chắp tay rồi cúi chào
      const j = smooth(0, 0.4, te);
      const bow = smooth(0.45, 0.95, te) * (1 - smooth(1.75, 2.3, te));
      handsTogether(o, 0.6);
      for (const i of [C.SH_L_X, C.SH_R_X, C.SH_L_Y, C.SH_R_Y, C.EL_L_X, C.EL_R_X]) o[i] *= j;
      o[C.SH_L_Z] = lerp(0.13, 0.28, j);
      o[C.SH_R_Z] = -lerp(0.13, 0.28, j);
      o[C.SPINE_RX] = 0.62 * bow;
      o[C.HEAD_RX] = 0.25 * bow;
      o[C.BODY_Y] -= 0.02 * bow;
      o[C.EYE_SMILE] = Math.max(j * 0.4, bow);
      o[C.MOUTH_SMILE] = 1;
      break;
    }
    case 5: {
      // 😮 giật mình: bật lùi, ngả người, dang tay, mắt tròn miệng tròn
      const k = smooth(0, 0.12, te);
      const jolt = bump(te, 0, 0.35);
      o[C.BODY_Y] += 0.1 * jolt;
      o[C.SPINE_RX] = -0.22 * k;
      o[C.HEAD_RX] = -0.16 * k;
      o[C.SH_L_Z] = lerp(0.13, 0.95, k);
      o[C.SH_R_Z] = -lerp(0.13, 0.95, k);
      o[C.SH_L_X] = -0.55 * k;
      o[C.SH_R_X] = -0.55 * k;
      o[C.EL_L_X] = -0.75 * k;
      o[C.EL_R_X] = -0.75 * k;
      o[C.HAND_L] = o[C.HAND_R] = 1.2;
      o[C.EYE_OPEN] = 1 + 0.4 * k;
      o[C.BROW_Y] = 0.035 * k;
      o[C.MOUTH_OPEN] = k;
      o[C.MOUTH_SMILE] = 1 - k;
      o[C.BODY_RZ] = 0.03 * Math.sin(te * 22) * (1 - smooth(0.3, 0.9, te));
      crouch(o, 0.12 * k);
      break;
    }
    default: {
      // emote khác: gật gù vui vẻ
      const k = smooth(0, 0.2, te);
      o[C.BODY_Y] += 0.03 * Math.abs(Math.sin(te * 7)) * k;
      o[C.HEAD_RX] = 0.15 * Math.sin(te * 7) * k;
      o[C.EYE_SMILE] = k;
      o[C.MOUTH_OPEN] = 0.4 * k;
      o[C.SH_L_Z] = 0.5 * k + 0.13;
      o[C.SH_R_Z] = -0.5 * k - 0.13;
    }
  }
}

// ───────────────────────── nhảy múa ─────────────────────────
const MOVE_LEN = 2.4; // giây mỗi động tác
const N_MOVES = 4;
const tmpA = new Float32Array(NCH);
const tmpB = new Float32Array(NCH);

function danceMove(o: Pose, m: number, tm: number, t: number) {
  poseIdle(o, t);
  const beat = tm * Math.PI * 2 * (1 / 0.6); // ~100 bpm
  const b = Math.sin(beat);
  const bb = Math.abs(Math.sin(beat * 0.5));
  switch (m) {
    case 0: {
      // bước sang ngang + vung tay qua lại
      const side = Math.sin(beat * 0.5);
      o[C.BODY_X] = 0.14 * side;
      o[C.BODY_Y] = -0.05 + 0.04 * Math.abs(Math.cos(beat * 0.5));
      o[C.PELV_RZ] = 0.1 * side;
      o[C.SPINE_RZ] = -0.16 * side;
      o[C.TH_L_Z] = 0.18 * Math.max(0, side);
      o[C.TH_R_Z] = -0.18 * Math.max(0, -side);
      o[C.KN_L] = 0.25 + 0.3 * Math.max(0, -side);
      o[C.KN_R] = 0.25 + 0.3 * Math.max(0, side);
      o[C.TH_L_X] = -0.15;
      o[C.TH_R_X] = -0.15;
      o[C.SH_L_Z] = 0.9 + 0.8 * side;
      o[C.SH_R_Z] = -0.9 + 0.8 * side;
      o[C.EL_L_Z] = 0.4;
      o[C.EL_R_Z] = -0.4;
      o[C.SH_L_X] = -0.3;
      o[C.SH_R_X] = -0.3;
      o[C.HEAD_RZ] = 0.15 * side;
      o[C.EYE_SMILE] = 0.7;
      o[C.MOUTH_OPEN] = 0.45;
      break;
    }
    case 1: {
      // hai tay giơ cao lượn sóng, hông lắc
      const s2 = Math.sin(beat * 0.5);
      o[C.BODY_Y] = -0.04 + 0.035 * bb;
      o[C.PELV_RZ] = 0.14 * s2;
      o[C.PELV_RY] = 0.15 * s2;
      o[C.SPINE_RZ] = -0.2 * s2;
      o[C.SH_L_Z] = 2.55 + 0.25 * Math.sin(beat);
      o[C.SH_R_Z] = -2.55 + 0.25 * Math.sin(beat);
      o[C.EL_L_Z] = 0.5 * Math.sin(beat + 0.8);
      o[C.EL_R_Z] = 0.5 * Math.sin(beat + 0.8);
      o[C.EL_L_X] = -0.2;
      o[C.EL_R_X] = -0.2;
      o[C.HAND_L] = o[C.HAND_R] = 1.12;
      o[C.HEAD_RZ] = -0.12 * s2;
      o[C.HEAD_RX] = -0.12;
      o[C.KN_L] = 0.2 + 0.2 * Math.max(0, s2);
      o[C.KN_R] = 0.2 + 0.2 * Math.max(0, -s2);
      o[C.EYE_SMILE] = 1;
      o[C.MOUTH_OPEN] = 0.6;
      break;
    }
    case 2: {
      // xoay một vòng, tay dang, một chân co
      const k = smooth(0.15, 1.9, tm);
      const sp = k >= 1 ? 0 : k * Math.PI * 2;
      o[C.BODY_RY] = sp;
      const air = bump(tm, 0.15, 1.9);
      o[C.BODY_Y] = 0.06 * air;
      o[C.SH_L_Z] = 1.45;
      o[C.SH_R_Z] = -1.45;
      o[C.EL_L_Z] = 0.3;
      o[C.EL_R_Z] = -0.3;
      o[C.TH_L_X] = -0.75 * air;
      o[C.KN_L] = 1.4 * air;
      o[C.FT_L] = 0.4 * air;
      o[C.SPINE_RZ] = -0.1 * air;
      o[C.HEAD_RX] = -0.15 * air;
      o[C.EYE_SMILE] = air;
      o[C.MOUTH_OPEN] = 0.7 * air;
      break;
    }
    default: {
      // "disco": tay chỉ trời ↔ chỉ đất, đầu gật theo nhịp
      const s = Math.sin(beat * 0.5);
      const up = 0.5 + 0.5 * s;
      o[C.SH_R_Z] = lerp(0.6, -2.8, up);
      o[C.SH_R_X] = -0.3;
      o[C.SH_R_Y] = lerp(0.8, 0, up);
      o[C.EL_R_X] = -0.05;
      o[C.SH_L_Z] = 0.5;
      o[C.SH_L_X] = -0.2;
      o[C.EL_L_X] = -1.6;
      o[C.SH_L_Y] = -0.5;
      o[C.BODY_X] = -0.06 * s;
      o[C.PELV_RZ] = 0.12 * s;
      o[C.SPINE_RZ] = -0.15 * s;
      o[C.HEAD_RX] = 0.12 * b;
      o[C.HEAD_RZ] = 0.1 * s;
      o[C.BODY_Y] = -0.04 + 0.03 * Math.abs(b);
      o[C.KN_L] = 0.25 + 0.15 * Math.abs(b);
      o[C.KN_R] = 0.25 + 0.15 * Math.abs(b);
      o[C.TH_L_X] = -0.12;
      o[C.TH_R_X] = -0.12;
      o[C.EYE_SMILE] = 0.5;
      o[C.MOUTH_OPEN] = 0.5;
    }
  }
  plantFeet(o);
  flatFoot(o);
}

/** Vòng nhảy 4 động tác, chuyển tiếp mượt 0.35 s giữa các động tác */
export function poseDance(o: Pose, td: number, t: number) {
  const total = MOVE_LEN * N_MOVES;
  const tt = ((td % total) + total) % total;
  const m = Math.floor(tt / MOVE_LEN);
  const tm = tt - m * MOVE_LEN;
  danceMove(tmpA, m, tm, t);
  const fade = smooth(MOVE_LEN - 0.35, MOVE_LEN, tm);
  if (fade > 0) {
    danceMove(tmpB, (m + 1) % N_MOVES, tm - MOVE_LEN, t);
    lerpPose(o, tmpA, tmpB, fade);
  } else o.set(tmpA);
}

export { clamp };
