import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { TextSprite } from '../ui3d/TextSprite';
import { LOW } from '../quality';
import {
  M, SPH, Spring, angDiff, arcGeo, blinkOpen, bmat, capGeo, clamp, cmat, damp, DS, hatTexture, latheC, limbGeo, shade,
  smooth, taperTube, torusGeo, tubeC,
} from '../characters/kit';
import {
  C, EMOTE_DUR, blendInto, emoteKind, lerpPose, newPose, poseAir, poseDance, poseEmote, poseIdle, poseLoco,
} from '../characters/avatarPose';

/** Trạng thái chuyển động thẳng đứng để chạy hoạt ảnh nhảy/rơi/tiếp đất */
export interface AvatarMotion {
  /** vận tốc thẳng đứng (m/s) */
  vy: number;
  /** đang đứng trên mặt đất */
  grounded: boolean;
}

export interface AvatarProps {
  /** Màu áo — theo mệnh (HANH[menh].color) */
  color?: string;
  /** Tên hiển thị trên đầu */
  name?: string;
  /** Emoji con giáp cạnh tên, ví dụ 🐴 */
  badge?: string;
  /** Emoji emote đang thể hiện (bong bóng trên đầu) — cũng kích hoạt cử chỉ tương ứng */
  emote?: string | null;
  /** Đổi giá trị để phát lại cử chỉ khi cùng một emoji được gửi lại (vd. thời điểm emote) */
  emoteKey?: number;
  /** Tham chiếu tốc độ (m/s) để chạy animation đi bộ */
  speedRef?: MutableRefObject<number>;
  /** Tham chiếu trạng thái nhảy múa */
  dancingRef?: MutableRefObject<boolean>;
  /** Vận tốc thẳng đứng + chạm đất. Không truyền → tự suy ra từ độ cao của group cha. */
  motionRef?: MutableRefObject<AvatarMotion>;
  /** Màu nón lá */
  hatColor?: string;
}

// ───────────── kích thước rig (gốc ở bàn chân, mặt hướng +Z) ─────────────
const HIP_Y = 0.62;
/** bóng đổ cho chi phụ (tắt ở chất lượng thấp — nhiều avatar) */
const CAST = !LOW;
const SKIN = '#f7d0a8';
const HAIR = '#2b1d17';
const PANTS = '#2e2a35';
const SHOE = '#5b3a24';

// hình học dùng chung cho mọi avatar (tạo 1 lần)
const G_THIGH = limbGeo(0.088, 0.074, 0.25);
const G_SHIN = limbGeo(0.074, 0.082, 0.22);
const G_UARM = limbGeo(0.07, 0.06, 0.19);
const G_FARM = limbGeo(0.06, 0.072, 0.16);
const G_TORSO = latheC('av-torso', [
  [0, -0.06], [0.19, -0.06], [0.205, 0.02], [0.2, 0.12], [0.207, 0.22], [0.2, 0.3], [0.182, 0.365], [0.15, 0.41], [0.1, 0.445], [0.05, 0.46], [0, 0.465],
]);
const G_HEM = latheC('av-hem', [[0.262, -0.15], [0.252, -0.1], [0.236, -0.05], [0.219, 0.0], [0.206, 0.05], [0.2, 0.09]]);
const G_HEM_EDGE = torusGeo(0.262, 0.014);
const G_COLLAR = torusGeo(0.095, 0.03);
const G_HAIR = capGeo(0.36, 1.5);
const G_TUFT = taperTube('av-tuft', [[0, 0, 0], [0.04, 0.06, 0.04], [0.1, 0.07, 0.07], [0.13, 0.02, 0.06]], 0.035, 0.006, 14, 8);
const G_EYE_ARC = arcGeo(0.042, 0.012);
const G_MOUTH_ARC = arcGeo(0.045, 0.011);
const G_BROW = limbGeo(0.013, 0.011, 0.06, 8);
const G_HAT_RING = torusGeo(0.25, 0.014);
// nón lá: profile kín (mặt trong → vành → mặt ngoài), hơi lõm, đỉnh tròn
const HAT_R = 0.66;
const HAT_H = 0.38;
const G_HAT = (() => {
  const prof: [number, number][] = [];
  const N = 14;
  const outer = (s: number): [number, number] => [HAT_R * s, HAT_H * Math.pow(1 - s, 1.12)];
  // mặt trong (từ đỉnh xuống vành) — lệch xuống 0.022
  for (let i = 1; i <= N; i++) {
    const s = i / N;
    const [r, y] = outer(s);
    prof.push([Math.max(0, r - 0.01), y - 0.022]);
  }
  prof.unshift([0, HAT_H - 0.03]);
  // mép vành tròn
  prof.push([HAT_R + 0.008, -0.004]);
  prof.push([HAT_R + 0.012, 0.008]);
  // mặt ngoài (vành lên đỉnh)
  for (let i = N; i >= 1; i--) {
    const s = i / N;
    prof.push(outer(s));
  }
  // đỉnh bo tròn
  prof.push([0.018, HAT_H + 0.002]);
  prof.push([0, HAT_H + 0.006]);
  return latheC('av-hat', prof, 32);
})();
// quai nón: vòng qua má xuống cằm (toạ độ trong khung nón)
const G_STRAP = tubeC(
  'av-strap',
  [[0.3, 0.05, 0.0], [0.335, -0.05, 0.01], [0.355, -0.2, 0.07], [0.295, -0.31, 0.14], [0.18, -0.4, 0.18], [0.07, -0.45, 0.18], [0, -0.46, 0.175],
    [-0.07, -0.45, 0.18], [-0.18, -0.4, 0.18], [-0.295, -0.31, 0.14], [-0.355, -0.2, 0.07], [-0.335, -0.05, 0.01], [-0.3, 0.05, 0.0]],
  0.0065, 48, 6,
);

export function Avatar({
  color = '#c0392b', name, badge, emote, emoteKey, speedRef, dancingRef, motionRef, hatColor = '#ecd58f',
}: AvatarProps) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const pelvis = useRef<Group>(null);
  const spine = useRef<Group>(null);
  const chest = useRef<Group>(null);
  const hem = useRef<Group>(null);
  const neck = useRef<Group>(null);
  const hat = useRef<Group>(null);
  const strap = useRef<Group>(null);
  const shL = useRef<Group>(null);
  const shR = useRef<Group>(null);
  const elL = useRef<Group>(null);
  const elR = useRef<Group>(null);
  const hdL = useRef<Mesh>(null);
  const hdR = useRef<Mesh>(null);
  const thL = useRef<Group>(null);
  const thR = useRef<Group>(null);
  const knL = useRef<Group>(null);
  const knR = useRef<Group>(null);
  const ftL = useRef<Group>(null);
  const ftR = useRef<Group>(null);
  const eyeL = useRef<Group>(null);
  const eyeR = useRef<Group>(null);
  const arcL = useRef<Mesh>(null);
  const arcR = useRef<Mesh>(null);
  const browL = useRef<Mesh>(null);
  const browR = useRef<Mesh>(null);
  const mSmile = useRef<Mesh>(null);
  const mOpen = useRef<Mesh>(null);

  const emoteRef = useRef({ emote, emoteKey });
  emoteRef.current.emote = emote;
  emoteRef.current.emoteKey = emoteKey;

  // trạng thái hoạt ảnh riêng mỗi avatar (không React state)
  const S = useMemo(
    () => ({
      seed: Math.random() * 100,
      t: Math.random() * 100,
      out: newPose(),
      lay: newPose(),
      speed: 0,
      phase: 0,
      airW: 0,
      offT: 0,
      wasAir: false,
      lastVy: 0,
      landT: 9,
      impact: 0,
      takeT: 9,
      danceW: 0,
      td: 0,
      emoKind: -1,
      emoT: 99,
      lastEmote: null as string | null | undefined,
      lastKey: undefined as number | undefined,
      prevRot: NaN,
      turn: 0,
      prevY: NaN,
      dvy: 0,
      prevBodyY: 0,
      lookNext: 2 + Math.random() * 3,
      lookYaw: 0,
      lookPitch: 0,
      lookYawS: 0,
      lookPitchS: 0,
      prevSpin: 0,
      hatX: new Spring(70, 7),
      hatZ: new Spring(70, 7),
      hemX: new Spring(55, 6),
      hemZ: new Spring(55, 6),
      strapX: new Spring(40, 4),
      flare: 0,
    }),
    [],
  );

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    if (dt <= 0 || !root.current) return;
    S.t += dt;
    const t = S.t;
    const o = S.out;

    // ── đầu vào ──
    const spd = speedRef?.current ?? 0;
    S.speed += (spd - S.speed) * damp(spd > S.speed ? 9 : 6, dt);
    const speed = S.speed;
    const parent = root.current.parent;
    // vận tốc thẳng đứng / chạm đất
    let vy = 0;
    let grounded = true;
    if (motionRef) {
      vy = motionRef.current.vy;
      grounded = motionRef.current.grounded;
    } else if (parent) {
      const y = parent.position.y;
      if (!Number.isNaN(S.prevY)) S.dvy += ((y - S.prevY) / dt - S.dvy) * damp(12, dt);
      S.prevY = y;
      vy = S.dvy;
      grounded = Math.abs(vy) < 0.9;
    }
    // tốc độ xoay (để nghiêng người khi rẽ)
    if (parent) {
      const ry = parent.rotation.y;
      const w = Number.isNaN(S.prevRot) ? 0 : clamp(angDiff(S.prevRot, ry) / dt, -12, 12);
      S.prevRot = ry;
      S.turn += (w - S.turn) * damp(8, dt);
    }

    // ── trạng thái trên không / tiếp đất ──
    S.offT = grounded ? 0 : S.offT + dt;
    const air = !grounded && (S.offT > 0.1 || vy > 1.5);
    if (air) {
      if (!S.wasAir && vy > 1.5) S.takeT = 0;
      S.lastVy = vy;
    } else if (S.wasAir) {
      S.impact = clamp((-S.lastVy - 0.5) / 9, 0.15, 1);
      S.landT = 0;
    }
    S.wasAir = air;
    S.airW += ((air ? 1 : 0) - S.airW) * damp(air ? 12 : 22, dt);
    S.landT += dt;
    S.takeT += dt;

    // ── emote ──
    const er = emoteRef.current;
    if (er.emote !== S.lastEmote || er.emoteKey !== S.lastKey) {
      if (er.emote) {
        S.emoKind = emoteKind(er.emote);
        S.emoT = 0;
      }
      S.lastEmote = er.emote;
      S.lastKey = er.emoteKey;
    }
    S.emoT += dt;
    const emoting = S.emoKind >= 0 && S.emoT < EMOTE_DUR;
    const emoW = emoting ? smooth(0, 0.18, S.emoT) * (1 - smooth(EMOTE_DUR - 0.45, EMOTE_DUR, S.emoT)) : 0;
    const emoDance = emoting && S.emoKind === 6;

    // ── nhảy múa ──
    const dancing = (dancingRef?.current ?? false) || emoDance;
    S.danceW += ((dancing ? 1 : 0) - S.danceW) * damp(dancing ? 5 : 7, dt);
    if (S.danceW > 0.002) S.td += dt;
    else S.td = 0;

    // ── locomotion ──
    const moveW = smooth(0.05, 0.9, speed);
    const runK = smooth(4.8, 7.6, speed);
    S.phase += dt * Math.PI * 2 * (0.95 + speed * 0.27);
    poseIdle(o, t);
    if (moveW > 0.001) {
      poseLoco(S.lay, S.phase, runK, t);
      lerpPose(o, o, S.lay, moveW);
    }
    if (S.airW > 0.001) {
      poseAir(S.lay, smooth(-2.5, 2.5, vy), t);
      lerpPose(o, o, S.lay, S.airW);
    }
    if (S.danceW > 0.001) {
      poseDance(S.lay, S.td, t);
      const w = S.danceW * (1 - moveW) * (1 - S.airW);
      blendInto(o, S.lay, w, w);
    }
    if (emoW > 0.001 && !emoDance) {
      poseEmote(S.lay, S.emoKind, S.emoT, t);
      blendInto(o, S.lay, emoW * (1 - S.airW * 0.6), emoW * (1 - moveW * 0.92) * (1 - S.airW));
    }

    // ── lớp cộng thêm ──
    // tiếp đất: khuỵu gối + nén-giãn
    const land = S.impact * Math.exp(-S.landT * 7.5);
    if (land > 0.002) {
      const a = land * 1.15;
      o[C.TH_L_X] -= a * 0.55;
      o[C.TH_R_X] -= a * 0.55;
      o[C.KN_L] += a * 1.1;
      o[C.KN_R] += a * 1.1;
      o[C.FT_L] -= a * 0.55;
      o[C.FT_R] -= a * 0.55;
      o[C.BODY_Y] -= a * 0.1;
      o[C.SPINE_RX] += a * 0.25;
      o[C.HEAD_RX] -= a * 0.1;
      o[C.SH_L_Z] += a * 0.5;
      o[C.SH_R_Z] -= a * 0.5;
      o[C.EYE_OPEN] *= 1 - 0.5 * Math.min(1, a);
    }
    const squash =
      S.impact * 0.3 * Math.exp(-S.landT * 9) * Math.cos(S.landT * 17) - 0.14 * Math.exp(-S.takeT * 9) * (S.takeT < 1 ? 1 : 0);
    // nghiêng người vào khúc cua
    const lean = clamp(-S.turn * 0.07 * clamp(speed / 4.2, 0, 1.3), -0.32, 0.32);
    // nhìn quanh khi đứng yên
    const calm = (1 - moveW) * (1 - emoW) * (1 - S.danceW) * (1 - S.airW);
    S.lookNext -= dt;
    if (S.lookNext <= 0) {
      const r = Math.random();
      if (r < 0.45) {
        S.lookYaw = 0;
        S.lookPitch = 0;
      } else {
        S.lookYaw = (Math.random() * 2 - 1) * 0.75;
        S.lookPitch = (Math.random() * 2 - 1) * 0.18;
      }
      S.lookNext = 1.8 + Math.random() * 3.5;
    }
    S.lookYawS += (S.lookYaw * calm - S.lookYawS) * damp(4, dt);
    S.lookPitchS += (S.lookPitch * calm - S.lookPitchS) * damp(4, dt);
    const blink = blinkOpen(t, S.seed);

    // ── áp lên xương ──
    const bY = o[C.BODY_Y];
    const bodyVy = (bY - S.prevBodyY) / dt;
    S.prevBodyY = bY;
    body.current!.position.set(o[C.BODY_X], bY, 0);
    body.current!.rotation.set(o[C.BODY_RX], o[C.BODY_RY], o[C.BODY_RZ] + lean);
    const spinRate = angDiff(S.prevSpin, o[C.BODY_RY]) / dt;
    S.prevSpin = o[C.BODY_RY];
    root.current.scale.set(1 + squash * 0.55, 1 - squash, 1 + squash * 0.55);
    pelvis.current!.rotation.set(0, o[C.PELV_RY], o[C.PELV_RZ]);
    spine.current!.rotation.set(o[C.SPINE_RX], o[C.SPINE_RY], o[C.SPINE_RZ] + lean * 0.4);
    const br = Math.sin(t * 2.1) * (1 - moveW * 0.6);
    chest.current!.scale.set(1 + 0.018 * br, 1 + 0.012 * br, 1 + 0.03 * br);
    neck.current!.rotation.set(o[C.HEAD_RX] + S.lookPitchS, o[C.HEAD_RY] + S.lookYawS - S.turn * 0.05, o[C.HEAD_RZ]);
    shL.current!.rotation.set(o[C.SH_L_X], o[C.SH_L_Y], o[C.SH_L_Z]);
    shR.current!.rotation.set(o[C.SH_R_X], o[C.SH_R_Y], o[C.SH_R_Z]);
    elL.current!.rotation.set(o[C.EL_L_X], 0, o[C.EL_L_Z]);
    elR.current!.rotation.set(o[C.EL_R_X], 0, o[C.EL_R_Z]);
    hdL.current!.scale.setScalar(0.13 * o[C.HAND_L]);
    hdR.current!.scale.setScalar(0.13 * o[C.HAND_R]);
    thL.current!.rotation.set(o[C.TH_L_X], 0, o[C.TH_L_Z]);
    thR.current!.rotation.set(o[C.TH_R_X], 0, o[C.TH_R_Z]);
    knL.current!.rotation.x = o[C.KN_L];
    knR.current!.rotation.x = o[C.KN_R];
    ftL.current!.rotation.x = o[C.FT_L];
    ftR.current!.rotation.x = o[C.FT_R];

    // ── khuôn mặt ──
    const smile = clamp(o[C.EYE_SMILE], 0, 1);
    const open = Math.max(0, o[C.EYE_OPEN]);
    const ey = Math.max(0.06, open * blink * (1 - smile));
    const wide = 1 + Math.max(0, open - 1) * 0.6;
    eyeL.current!.scale.set(wide, ey * wide, 1);
    eyeR.current!.scale.set(wide, ey * wide, 1);
    arcL.current!.visible = arcR.current!.visible = smile > 0.05;
    arcL.current!.scale.setScalar(Math.max(0.001, smile));
    arcR.current!.scale.setScalar(Math.max(0.001, smile));
    const by = 0.355 + o[C.BROW_Y];
    browL.current!.position.y = by;
    browR.current!.position.y = by;
    browL.current!.rotation.z = Math.PI / 2 - 0.12 + o[C.BROW_RZ] - o[C.BROW_Y] * 4;
    browR.current!.rotation.z = -Math.PI / 2 + 0.12 - o[C.BROW_RZ] + o[C.BROW_Y] * 4;
    const mo = clamp(o[C.MOUTH_OPEN], 0, 1);
    const ms = clamp(o[C.MOUTH_SMILE], 0, 1);
    mSmile.current!.visible = ms * (1 - mo) > 0.05;
    mSmile.current!.scale.setScalar(Math.max(0.001, ms * (1 - mo * 0.8)));
    mOpen.current!.visible = mo > 0.03;
    mOpen.current!.scale.set(0.05 + 0.035 * ms, 0.012 + 0.07 * mo, 0.04);

    // ── chuyển động thứ cấp (lò xo) ──
    const sp01 = clamp(speed / 8, 0, 1);
    const hx = S.hatX.step(-0.06 - 0.06 * sp01 - bodyVy * 0.12 + o[C.SPINE_RX] * -0.15, dt);
    const hz = S.hatZ.step(S.turn * 0.025 * sp01 * 2 - o[C.HEAD_RZ] * 0.3 + Math.sin(t * 1.3) * 0.01, dt);
    hat.current!.rotation.set(hx, 0, hz);
    strap.current!.rotation.x = S.strapX.step(0.06 * sp01 - bodyVy * 0.25 + S.airW * 0.1, dt) + 0.12 * Math.max(0, -hx - 0.1);
    const hmx = S.hemX.step(0.18 * sp01 - bodyVy * 0.25 - o[C.SPINE_RX] * 0.45 + S.airW * (vy > 0 ? 0.05 : -0.12), dt);
    const hmz = S.hemZ.step(-lean * 0.6 - o[C.BODY_RZ] * 0.5, dt);
    hem.current!.rotation.set(hmx, 0, hmz);
    S.flare += (clamp(Math.abs(spinRate) * 0.04 + S.airW * (vy < 0 ? 0.12 : 0), 0, 0.3) - S.flare) * damp(6, dt);
    hem.current!.scale.set(1 + S.flare, 1 - S.flare * 0.4, 1 + S.flare);
  });

  // vật liệu theo màu (cache toàn cục)
  const mats = useMemo(() => {
    const ao = cmat(color, { rough: 0.7 });
    return {
      ao,
      aoDS: cmat(color, { rough: 0.7, side: DS }),
      aoDark: cmat(shade(color, -0.22), { rough: 0.7 }),
      aoLight: cmat(shade(color, 0.55), { rough: 0.5 }),
      hat: cmat(hatColor, { rough: 0.8, side: DS, map: hatTexture() }),
      strap: cmat(shade(color, 0.35), { rough: 0.45 }),
      hatRing: cmat(shade(hatColor, -0.3), { rough: 0.8 }),
    };
  }, [color, hatColor]);
  const skin = cmat(SKIN, { rough: 0.6, emissive: SKIN, ei: 0.22 });
  const hair = cmat(HAIR, { rough: 0.55 });
  const pants = cmat(PANTS, { rough: 0.8 });
  const shoe = cmat(SHOE, { rough: 0.6 });
  const eyeM = bmat('#1b1310');
  const white = bmat('#ffffff');
  const cheek = bmat('#ff8f9c', 0.7);
  const mouthM = bmat('#8a2b2b');
  const lipM = bmat('#5a2a22');

  const leg = (side: 1 | -1, th: typeof thL, kn: typeof knL, ft: typeof ftL) => (
    <group ref={th} position={[side * 0.1, -0.01, 0]}>
      <mesh geometry={G_THIGH} material={pants} castShadow={CAST} />
      <group ref={kn} position={[0, -0.25, 0]}>
        <mesh geometry={G_SHIN} material={pants} castShadow={CAST} />
        <group ref={ft} position={[0, -0.255, 0]}>
          <mesh geometry={SPH} material={shoe} position={[0, -0.03, 0.04]} scale={[0.14, 0.1, 0.23]} castShadow={CAST} />
        </group>
      </group>
    </group>
  );
  const arm = (side: 1 | -1, sh: typeof shL, el: typeof elL, hd: typeof hdL) => (
    <group ref={sh} position={[side * 0.205, 0.36, 0]}>
      <mesh geometry={G_UARM} material={mats.ao} castShadow={CAST} />
      <group ref={el} position={[0, -0.19, 0]}>
        <mesh geometry={G_FARM} material={mats.ao} />
        <mesh ref={hd} geometry={SPH} material={skin} position={[0, -0.225, 0]} scale={0.13} />
      </group>
    </group>
  );

  return (
    <group>
      <group ref={root}>
        <group ref={body}>
          <group ref={pelvis} position={[0, HIP_Y, 0]}>
            {leg(1, thL, knL, ftL)}
            {leg(-1, thR, knR, ftR)}
            <group ref={spine}>
              <group ref={chest} scale={[1, 1, 0.82]}>
                <mesh geometry={G_TORSO} material={mats.ao} castShadow />
              </group>
              {/* vạt áo (lắc lư trễ) */}
              <group ref={hem} position={[0, 0.06, 0]}>
                <group scale={[1, 1, 0.84]} position={[0, -0.06, 0]}>
                  <mesh geometry={G_HEM} material={mats.aoDS} castShadow={CAST} />
                  <mesh geometry={G_HEM_EDGE} material={mats.aoDark} position={[0, -0.15, 0]} rotation={[Math.PI / 2, 0, 0]} />
                </group>
              </group>
              {/* hàng cúc áo bà ba + cổ áo */}
              <M geo={SPH} m={mats.aoLight} p={[0, 0.27, 0.168]} s={0.035} />
              <M geo={SPH} m={mats.aoLight} p={[0, 0.14, 0.17]} s={0.035} />
              <M geo={G_COLLAR} m={mats.aoDark} p={[0, 0.44, 0]} r={[Math.PI / 2, 0, 0]} s={[1, 0.85, 1]} />
              {arm(1, shL, elL, hdL)}
              {arm(-1, shR, elR, hdR)}
              {/* đầu */}
              <group ref={neck} position={[0, 0.44, 0]}>
                <M geo={SPH} m={skin} p={[0, 0.04, 0]} s={0.15} />
                <M geo={SPH} m={skin} p={[0, 0.3, 0]} s={[0.69, 0.66, 0.66]} cast />
                {/* tóc + chỏm tóc + búi nhỏ */}
                <M geo={G_HAIR} m={hair} p={[0, 0.3, -0.005]} r={[-0.48, 0, 0]} s={[0.985, 0.95, 0.955]} />
                <M geo={G_TUFT} m={hair} p={[0.02, 0.5, 0.26]} r={[0.2, 0.3, 0.25]} />
                <M geo={SPH} m={hair} p={[0, 0.26, -0.33]} s={[0.16, 0.15, 0.13]} />
                {/* tai */}
                <M geo={SPH} m={skin} p={[0.335, 0.28, 0]} s={[0.07, 0.11, 0.08]} />
                <M geo={SPH} m={skin} p={[-0.335, 0.28, 0]} s={[0.07, 0.11, 0.08]} />
                {/* mắt (chớp) + mắt cười ^^ */}
                <group ref={eyeL} position={[0.118, 0.27, 0.296]} rotation={[0, 0.36, 0]}>
                  <mesh geometry={SPH} material={eyeM} scale={[0.07, 0.1, 0.04]} />
                  <mesh geometry={SPH} material={white} position={[0.012, 0.022, 0.016]} scale={0.026} />
                </group>
                <group ref={eyeR} position={[-0.118, 0.27, 0.296]} rotation={[0, -0.36, 0]}>
                  <mesh geometry={SPH} material={eyeM} scale={[0.07, 0.1, 0.04]} />
                  <mesh geometry={SPH} material={white} position={[0.012, 0.022, 0.016]} scale={0.026} />
                </group>
                <mesh ref={arcL} geometry={G_EYE_ARC} material={eyeM} position={[0.118, 0.255, 0.303]} rotation={[0, 0.36, 0]} visible={false} />
                <mesh ref={arcR} geometry={G_EYE_ARC} material={eyeM} position={[-0.118, 0.255, 0.303]} rotation={[0, -0.36, 0]} visible={false} />
                {/* lông mày */}
                <mesh ref={browL} geometry={G_BROW} material={hair} position={[0.085, 0.355, 0.29]} rotation={[0, 0.4, Math.PI / 2]} />
                <mesh ref={browR} geometry={G_BROW} material={hair} position={[-0.085, 0.355, 0.29]} rotation={[0, -0.4, -Math.PI / 2]} />
                {/* má hồng */}
                <M geo={SPH} m={cheek} p={[0.2, 0.2, 0.25]} s={[0.1, 0.06, 0.04]} r={[0, 0.6, 0]} />
                <M geo={SPH} m={cheek} p={[-0.2, 0.2, 0.25]} s={[0.1, 0.06, 0.04]} r={[0, -0.6, 0]} />
                {/* miệng: cười ‿ / há tròn */}
                <mesh ref={mSmile} geometry={G_MOUTH_ARC} material={lipM} position={[0, 0.2, 0.312]} rotation={[0.25, 0, Math.PI]} />
                <mesh ref={mOpen} geometry={SPH} material={mouthM} position={[0, 0.17, 0.3]} rotation={[0.3, 0, 0]} visible={false} />
                {/* nón lá + quai */}
                <group ref={hat} position={[0, 0.45, -0.01]}>
                  <mesh geometry={G_HAT} material={mats.hat} castShadow />
                  <mesh geometry={G_HAT_RING} material={mats.hatRing} position={[0, 0.07, 0]} rotation={[Math.PI / 2, 0, 0]} />
                  <group ref={strap}>
                    <mesh geometry={G_STRAP} material={mats.strap} />
                  </group>
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
      {(name || badge) && (
        <TextSprite text={`${badge ?? ''} ${name ?? ''}`.trim()} height={0.26} position={[0, 2.45, 0]} background="rgba(0,0,0,0.45)" />
      )}
      {emote && <TextSprite text={emote} height={0.62} position={[0, 3.1, 0]} />}
    </group>
  );
}
