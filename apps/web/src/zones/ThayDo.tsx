// Thầy Đồ — NPC ở cổng (mô hình mềm + hoạt ảnh + lời thoại + collider). Vị trí: LAYOUT.thayDo.
// Rig: thân (nhún cười) → lưng (cúi viết) → vai/khuỷu (IK 2 xương: tay phải viết thư pháp, tay trái vuốt râu)
//      → đầu (nhìn người chơi khi lại gần, gật đầu khi đổi lời) → râu 2 đoạn đung đưa trễ.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier';
import { CanvasTexture, SRGBColorSpace, type Group, type Mesh } from 'three';
import { CHI, HANH, type Reading } from '@xemmenh/core';
import { LAYOUT } from '../layout';
import { TextSprite } from '../ui3d/TextSprite';
import { playerState } from '../player/playerState';
import {
  M, SPH, Spring, angDiff, arcGeo, blinkOpen, bmat, bump, clamp, cmat, damp, latheC, lerp, limbGeo, pulse, smooth, taperTube,
  torusGeo, tubeC, type V3,
} from '../characters/kit';

const GENERIC_LINES = [
  'Lại đây con ơi!\nThầy xem tuổi cho — miễn phí!',
  'Thầy xem tuổi từ hồi\nchưa có Wi-Fi đó nha!',
  'Nhập ngày sinh đi,\nThầy bấm độn nhanh hơn Google!',
  'Hôm nay mà không biết mệnh\nthì uổng cả buổi sáng!',
  'Cho Thầy xin ngày sinh,\ncòn tiền công thì… gật đầu là đủ.',
  'Nhấn E để nhờ Thầy\nxem tuổi nhé! 📜',
];

function personalLines(r: Reading): string[] {
  const chi = CHI[r.year.chi.index];
  const h = HANH[r.menh];
  return [
    `Ồ, tuổi ${r.year.name} ${chi.emoji}!\nThầy nhìn là biết ngay nha.`,
    `Mệnh ${h.name} ${h.symbol}…\nhợp lắm, hợp lắm!`,
    `Con ${chi.animal} mà đi lạc\nthì cứ hỏi Thầy nha!`,
    `Mệnh ${h.name} hợp màu ${h.luckyColors[0].toLowerCase()}\nmặc đúng màu là lên hương!`,
    'Đi một vòng sân đình đi con,\nmỗi chỗ một bài học!',
  ];
}

const ROBE = '#27428a';
const ROBE_DK = '#1d3270';
const GOLD = '#d4af37';
const SKIN = '#f0c9a0';
const WHITE_HAIR = '#f4f1ea';
const TURBAN = '#1c1c2e';
const WOOD = '#7a4b2a';
const WOOD_DK = '#5a3620';

// ───────────── hình học (tạo 1 lần) ─────────────
const G_SKIRT = latheC('td-skirt', [
  [0, 0.0], [0.45, 0.0], [0.46, 0.04], [0.43, 0.2], [0.38, 0.42], [0.32, 0.65], [0.285, 0.82], [0.27, 0.9], [0, 0.9],
]);
const G_TORSO = latheC('td-torso', [
  [0, -0.06], [0.27, -0.06], [0.285, 0.08], [0.3, 0.22], [0.29, 0.34], [0.26, 0.43], [0.2, 0.5], [0.12, 0.545], [0, 0.56],
]);
const G_COLLAR = latheC('td-collar', [[0.075, 0.0], [0.092, 0.0], [0.09, 0.07], [0.078, 0.075], [0.07, 0.07]]);
const G_HEM_TRIM = torusGeo(0.455, 0.022);
const G_PLACKET = tubeC('td-placket', [[0.02, 0.53, 0.115], [0.1, 0.47, 0.2], [0.2, 0.36, 0.215], [0.255, 0.2, 0.215], [0.27, 0.0, 0.21]], 0.016, 28, 6);
const G_UARM = limbGeo(0.085, 0.078, 0.29);
// cẳng tay ống rộng (tay áo loe) — gốc ở khuỷu, kéo xuống -Y
const G_FARM = latheC('td-farm', [[0, -0.27], [0.115, -0.27], [0.12, -0.25], [0.1, -0.15], [0.085, -0.05], [0.078, 0.0], [0.06, 0.05], [0, 0.07]]);
const G_CUFF = torusGeo(0.11, 0.018);
// khăn đóng: các nếp quấn gợn sóng + chóp phẳng
const G_TURBAN = (() => {
  const pts: [number, number][] = [[0, 0.0], [0.27, 0.0]];
  for (let i = 0; i <= 18; i++) {
    const y = 0.01 + (i / 18) * 0.2;
    pts.push([0.285 + 0.014 * Math.sin((i / 18) * Math.PI * 5) - i * 0.0012, y]);
  }
  pts.push([0.26, 0.225], [0.2, 0.24], [0.1, 0.245], [0, 0.245]);
  return latheC('td-turban', pts, 36);
})();
const G_BEARD_A = latheC('td-beard-a', [[0, -0.24], [0.06, -0.23], [0.1, -0.16], [0.13, -0.06], [0.13, 0.02], [0.1, 0.06], [0, 0.07]]);
const G_BEARD_B = latheC('td-beard-b', [[0, -0.26], [0.025, -0.24], [0.05, -0.16], [0.075, -0.06], [0.08, 0.02], [0, 0.04]]);
const G_MUST = taperTube('td-must', [[0, 0, 0], [0.06, -0.01, 0.0], [0.12, -0.05, -0.02], [0.16, -0.12, -0.04]], 0.024, 0.006, 16, 8);
const G_BROW = taperTube('td-brow', [[0, 0, 0], [0.05, 0.012, 0], [0.1, 0.0, -0.01], [0.14, -0.04, -0.03]], 0.022, 0.008, 14, 8);
const G_EYE_ARC = arcGeo(0.03, 0.009);
const G_BRUSH = limbGeo(0.016, 0.014, 0.26, 10);
const G_BRUSH_TIP = latheC('td-brush-tip', [[0, -0.09], [0.012, -0.07], [0.026, -0.03], [0.024, 0.0], [0, 0.01]]);
const legPts: V3[] = [[0, 0.62, 0], [0.035, 0.5, 0.02], [0.02, 0.32, 0.0], [-0.02, 0.15, -0.01], [0.03, 0.03, 0.02]];
const G_TABLE_LEG = taperTube('td-table-leg', legPts, 0.045, 0.03, 20, 10);
const G_SCROLL = latheC('td-scroll', [[0, -0.2], [0.04, -0.2], [0.045, -0.19], [0.045, 0.19], [0.04, 0.2], [0, 0.2]]);
const G_ROD = limbGeo(0.016, 0.016, 0.46, 8);

// bàn: đặt gần Thầy (khoảng cách tâm bàn theo hướng nhìn)
const TABLE_D = 0.84;
const TABLE_Y = 0.66;
const PAPER_Y = TABLE_Y + 0.045;
// cánh tay (m)
const UA = 0.29;
const FA = 0.3;
const BRUSH_L = 0.34; // từ tâm bàn tay tới đầu bút
const SPINE_Y = 0.86;
const SH_Y = 0.42;
const SH_X = 0.29;

let paperTex: CanvasTexture | null = null;
function calligraphyTexture(): CanvasTexture {
  if (paperTex) return paperTex;
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 224;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fbf3df';
  g.fillRect(0, 0, 320, 224);
  g.strokeStyle = 'rgba(160,120,60,0.25)';
  g.lineWidth = 6;
  g.strokeRect(8, 8, 304, 208);
  g.fillStyle = '#1a1410';
  g.font = 'italic 700 96px "Palatino Linotype", "Book Antiqua", Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('Phúc', 150, 112);
  g.fillStyle = '#c62828';
  g.fillRect(262, 150, 30, 30);
  g.fillStyle = '#fbf3df';
  g.font = '700 18px serif';
  g.fillText('印', 277, 166);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  paperTex = t;
  return t;
}

/** IK 2 xương trong khung vai (cánh tay mặc định chỉ xuống -Y). Ghi vào out: [yaw, pitch, elbow] */
function ik2(tx: number, ty: number, tz: number, a: number, b: number, out: Float32Array) {
  const h = Math.hypot(tx, tz);
  const d = clamp(Math.hypot(h, ty), 0.05, a + b - 0.002);
  const yaw = Math.atan2(tx, tz);
  const thetaT = Math.atan2(h, -ty);
  const alpha = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const interior = Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  out[0] = yaw;
  out[1] = -(thetaT - alpha);
  out[2] = -(Math.PI - interior);
}

/** Đổi điểm (khung thân) → khung vai (thân → lưng xoay quanh X → trừ vị trí vai) */
function toShoulder(px: number, py: number, pz: number, lean: number, side: number, out: Float32Array) {
  const y = py - SPINE_Y;
  const c = Math.cos(lean);
  const s = Math.sin(lean);
  // Rx(-lean)
  const ly = y * c + pz * s;
  const lz = -y * s + pz * c;
  out[0] = px - side * SH_X;
  out[1] = ly - SH_Y;
  out[2] = lz;
}

// các nét chữ (toạ độ giấy: u ngang, v sâu) — tay phải viết vùng bên phải nhân vật (-X)
const STROKES: [number, number, number, number][] = [
  [-0.05, -0.06, -0.2, -0.05],
  [-0.12, 0.02, -0.12, -0.12],
  [-0.18, 0.04, -0.06, 0.06],
  [-0.08, -0.09, -0.02, 0.05],
  [-0.22, -0.1, -0.16, 0.04],
  [-0.03, 0.0, -0.2, 0.08],
];
const STROKE_T = 0.55;
const LIFT_T = 0.4;

const tA = new Float32Array(3);
const tB = new Float32Array(3);

export function ThayDo({ reading }: { reading: Reading | null }) {
  const [x, , z] = LAYOUT.thayDo.pos;
  const rotY = 0.45; // hướng nhìn về phía cổng
  const body = useRef<Group>(null);
  const spine = useRef<Group>(null);
  const head = useRef<Group>(null);
  const shR = useRef<Group>(null);
  const elR = useRef<Group>(null);
  const wrR = useRef<Group>(null);
  const shL = useRef<Group>(null);
  const elL = useRef<Group>(null);
  const beardA = useRef<Group>(null);
  const beardB = useRef<Group>(null);
  const eyes = useRef<Group>(null);
  const mouth = useRef<Mesh>(null);
  const brows = useRef<Group>(null);
  const [lineIdx, setLineIdx] = useState(0);

  const lines = useMemo(() => (reading ? [...personalLines(reading), ...GENERIC_LINES.slice(0, 2)] : GENERIC_LINES), [reading]);
  useEffect(() => {
    setLineIdx(0);
    const id = setInterval(() => setLineIdx((i) => i + 1), 5000);
    return () => clearInterval(id);
  }, [lines]);

  const S = useMemo(
    () => ({
      t: 0,
      lastLine: -1,
      nodT: 9,
      lookYaw: 0,
      lookPitch: 0.3,
      writeW: 1,
      beardW: 0,
      ba: new Spring(40, 4),
      bb: new Spring(30, 3),
      chuckleNext: 6,
      chuckleT: 9,
      prevBodyY: 0,
    }),
    [],
  );
  const lineRef = useRef(lineIdx);
  lineRef.current = lineIdx;

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    S.t += dt;
    const t = S.t;
    if (!body.current || !spine.current || !head.current) return;

    // đổi lời thoại → gật đầu + "nói"
    if (lineRef.current !== S.lastLine) {
      S.lastLine = lineRef.current;
      S.nodT = 0;
    }
    S.nodT += dt;
    // cười khà khà định kỳ
    S.chuckleNext -= dt;
    if (S.chuckleNext <= 0) {
      S.chuckleT = 0;
      S.chuckleNext = 7 + Math.random() * 6;
    }
    S.chuckleT += dt;
    const chuckle = S.chuckleT < 1.3 ? Math.sin((S.chuckleT / 1.3) * Math.PI) : 0;

    // người chơi ở gần?
    const px = playerState.pos.x - x;
    const pz = playerState.pos.z - z;
    const dist = Math.hypot(px, pz);
    const near = dist < 8 ? 1 : 0;
    const yawTo = angDiff(rotY, Math.atan2(px, pz));
    const facing = Math.abs(yawTo) < 1.9 ? near : 0;

    // vuốt râu: mỗi ~11 s, kéo dài 2.6 s
    const beardPhase = (t + 3) % 11;
    const stroking = beardPhase < 2.6;
    S.beardW += ((stroking ? 1 : 0) - S.beardW) * damp(5, dt);
    // viết chậm lại / ngừng khi khách tới sát
    const writeTarget = dist < 3.2 ? 0.25 : 1;
    S.writeW += (writeTarget - S.writeW) * damp(2.5, dt);

    // ── lưng: cúi viết, nhún khi cười ──
    const lean = lerp(0.08, 0.24, S.writeW) - 0.06 * facing;
    const breath = Math.sin(t * 1.7);
    spine.current.rotation.set(lean + 0.01 * breath - 0.06 * chuckle, 0.08 * Math.sin(t * 0.4) + yawTo * 0.15 * facing, 0.02 * Math.sin(t * 0.7));
    const bY = 0.006 * breath + 0.03 * chuckle * Math.abs(Math.sin(S.chuckleT * 14));
    body.current.position.y = bY;
    const bodyVy = (bY - S.prevBodyY) / dt;
    S.prevBodyY = bY;

    // ── đầu: nhìn khách hoặc nhìn giấy; gật khi đổi lời ──
    const tgtYaw = facing ? clamp(yawTo * 0.85 - yawTo * 0.15, -1.05, 1.05) : -0.12 + 0.1 * Math.sin(t * 0.5);
    const tgtPitch = facing ? -0.05 : 0.38 * S.writeW + 0.05;
    S.lookYaw += (tgtYaw - S.lookYaw) * damp(4, dt);
    S.lookPitch += (tgtPitch - S.lookPitch) * damp(3.5, dt);
    const nod = S.nodT < 1.1 ? Math.sin(S.nodT * Math.PI * 2 * 1.8) * 0.16 * (1 - S.nodT / 1.1) : 0;
    head.current.rotation.set(S.lookPitch + nod - 0.18 * chuckle, S.lookYaw, 0.05 * Math.sin(t * 0.9) + 0.06 * chuckle);

    // ── tay phải: viết thư pháp theo các nét ──
    const cyc = STROKE_T + LIFT_T;
    const wt = t * lerp(0.4, 1, S.writeW);
    const si = Math.floor(wt / cyc) % STROKES.length;
    const st = wt % cyc;
    const [u0, v0, u1, v1] = STROKES[si];
    const [nu0, nv0] = STROKES[(si + 1) % STROKES.length];
    let pu: number;
    let pv: number;
    let lift: number;
    if (st < STROKE_T) {
      const k = smooth(0, STROKE_T, st);
      pu = lerp(u0, u1, k) + Math.sin(k * Math.PI) * 0.012;
      pv = lerp(v0, v1, k);
      lift = 0.006 + 0.01 * (1 - Math.sin(k * Math.PI)); // ấn bút mạnh giữa nét
    } else {
      const k = smooth(STROKE_T, cyc, st);
      pu = lerp(u1, nu0, k);
      pv = lerp(v1, nv0, k);
      lift = 0.02 + 0.07 * Math.sin(k * Math.PI);
    }
    // ngừng viết → nhấc bút lên cao, cầm thảnh thơi
    lift = lerp(0.14, lift, S.writeW);
    // giấy đặt ở bàn: tâm (−0.1, PAPER_Y, TABLE_D − 0.12)
    const bx = -0.1 + pu;
    const bz = TABLE_D - 0.12 + pv;
    toShoulder(bx, PAPER_Y + lift + BRUSH_L, bz - 0.02, lean, -1, tA);
    ik2(tA[0], tA[1], tA[2], UA, FA, tB);
    if (shR.current && elR.current && wrR.current) {
      shR.current.rotation.set(tB[1], tB[0], 0);
      elR.current.rotation.set(tB[2], 0, 0);
      // cổ tay giữ bút thẳng đứng (bù góc lưng + vai + khuỷu), hơi nghiêng theo nét
      wrR.current.rotation.set(-(tB[1] + tB[2] + lean) + 0.15, 0, -0.15 + (st < STROKE_T ? 0.1 * Math.sin(st * 9) : 0));
    }

    // ── tay trái: đặt lên bàn ↔ vuốt râu ──
    const k = (beardPhase / 2.6) * 2; // 2 lần vuốt
    const along = k < 2 ? 0.5 - 0.5 * Math.cos(k * Math.PI * 2) : 0; // 0 cằm → 1 ngọn râu
    const restX = 0.32;
    const restY = TABLE_Y + 0.1;
    const restZ = TABLE_D - 0.3;
    const headY = SPINE_Y + 0.56 + 0.12;
    const bxL = lerp(restX, 0.06, S.beardW);
    const byL = lerp(restY, lerp(headY - 0.05, headY - 0.36, along), S.beardW);
    const bzL = lerp(restZ, 0.34 + 0.04 * along, S.beardW);
    toShoulder(bxL, byL, bzL, lean, 1, tA);
    ik2(tA[0], tA[1], tA[2], UA, FA, tB);
    if (shL.current && elL.current) {
      shL.current.rotation.set(tB[1], tB[0], 0);
      elL.current.rotation.set(tB[2], 0, 0);
    }

    // ── râu đung đưa trễ, mắt chớp, miệng nói, lông mày ──
    const ra = S.ba.step(-0.1 + -S.lookPitch * 0.35 - bodyVy * 0.4 + 0.03 * Math.sin(t * 1.3) - nod * 0.8, dt);
    const rb = S.bb.step(ra * 0.6 + 0.04 * Math.sin(t * 1.9 + 1), dt);
    if (beardA.current) beardA.current.rotation.set(ra, 0, 0.04 * Math.sin(t * 1.1) - S.lookYaw * 0.05);
    if (beardB.current) beardB.current.rotation.set(rb - ra * 0.4 + S.beardW * 0.15 * bump(along, 0.4, 1), 0, 0.05 * Math.sin(t * 1.5 + 0.5));
    if (eyes.current) eyes.current.scale.y = Math.max(0.1, blinkOpen(t, 3.3, 4.2) * (1 - 0.6 * chuckle));
    if (mouth.current) {
      const talk = S.nodT < 2.2 ? (0.5 + 0.5 * Math.sin(S.nodT * 17)) * (1 - S.nodT / 2.2) : 0;
      const op = Math.max(talk, chuckle * (0.5 + 0.5 * Math.sin(S.chuckleT * 22)));
      mouth.current.scale.set(0.07, 0.012 + 0.05 * op, 0.03);
    }
    if (brows.current) brows.current.position.y = 0.012 * facing + 0.015 * chuckle + pulse(t, 6.5, 0.5) * 0.015;
  });

  const robe = cmat(ROBE, { rough: 0.55 });
  const robeDk = cmat(ROBE_DK, { rough: 0.6 });
  const gold = cmat(GOLD, { rough: 0.35, metal: 0.4 });
  const skin = cmat(SKIN, { rough: 0.6, emissive: SKIN, ei: 0.22 });
  const whiteHair = cmat(WHITE_HAIR, { rough: 0.9 });
  const turban = cmat(TURBAN, { rough: 0.7 });
  const wood = cmat(WOOD, { rough: 0.6 });
  const woodDk = cmat(WOOD_DK, { rough: 0.6 });
  const ink = cmat('#141414', { rough: 0.3 });
  const eyeM = bmat('#1b1310');
  const cheek = bmat('#f19a9a', 0.55);
  const paperM = useMemo(() => cmat('#ffffff', { rough: 0.9, map: calligraphyTexture() }), []);

  // vị trí bàn (tính tay vì group xoay)
  const fx = Math.sin(rotY);
  const fz = Math.cos(rotY);
  const tableX = x + fx * TABLE_D;
  const tableZ = z + fz * TABLE_D;

  const arm = (side: 1 | -1, sh: typeof shL, el: typeof elL, children?: ReactNode) => (
    <group ref={sh} position={[side * SH_X, SH_Y, 0]} rotation-order="YXZ">
      <mesh geometry={G_UARM} material={robe} castShadow />
      <group ref={el} position={[0, -UA, 0]}>
        <mesh geometry={G_FARM} material={robe} castShadow />
        <mesh geometry={G_CUFF} material={gold} position={[0, -0.255, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <mesh geometry={SPH} material={skin} position={[0, -FA, 0]} scale={[0.13, 0.15, 0.12]} />
        {children}
      </group>
    </group>
  );

  return (
    <>
      <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
        <group ref={body}>
          {/* áo dài the: vạt xoè chạm đất + viền vàng */}
          <mesh geometry={G_SKIRT} material={robe} castShadow scale={[1, 1, 0.9]} />
          <M geo={G_HEM_TRIM} m={gold} p={[0, 0.025, 0]} r={[Math.PI / 2, 0, 0]} s={[1, 0.9, 1]} />
          <group ref={spine} position={[0, SPINE_Y, 0]}>
            <group scale={[1, 1, 0.86]}>
              <mesh geometry={G_TORSO} material={robe} castShadow />
              <mesh geometry={G_PLACKET} material={gold} />
            </group>
            <M geo={G_COLLAR} c="#f8f3e6" p={[0, 0.52, 0]} />
            {/* đai lưng */}
            <M geo={torusGeo(0.285, 0.025)} m={robeDk} p={[0, 0.02, 0]} r={[Math.PI / 2, 0, 0]} s={[1, 0.86, 1]} />
            {arm(-1, shR, elR,
              <group ref={wrR} position={[0, -FA, 0]}>
                {/* bút lông: cán tre + ngòi đen, đầu bút hướng xuống */}
                <group position={[0, 0.02, 0.0]}>
                  <mesh geometry={G_BRUSH} material={wood} position={[0, 0.1, 0]} />
                  <mesh geometry={G_BRUSH_TIP} material={ink} position={[0, -0.17, 0]} />
                </group>
              </group>,
            )}
            {arm(1, shL, elL)}
            {/* đầu */}
            <group ref={head} position={[0, 0.56, 0]}>
              <M geo={SPH} m={skin} p={[0, 0.06, 0.0]} s={0.16} />
              <M geo={SPH} m={skin} p={[0, 0.27, 0]} s={[0.56, 0.56, 0.54]} cast />
              {/* tai */}
              <M geo={SPH} m={skin} p={[0.275, 0.26, -0.01]} s={[0.07, 0.12, 0.08]} />
              <M geo={SPH} m={skin} p={[-0.275, 0.26, -0.01]} s={[0.07, 0.12, 0.08]} />
              {/* tóc bạc sau gáy */}
              <M geo={SPH} m={whiteHair} p={[0, 0.25, -0.12]} s={[0.54, 0.4, 0.38]} />
              {/* khăn đóng */}
              <M geo={G_TURBAN} m={turban} p={[0, 0.36, -0.01]} s={[1.0, 1, 0.98]} cast />
              <M geo={torusGeo(0.282, 0.012)} m={gold} p={[0, 0.39, -0.01]} r={[Math.PI / 2, 0, 0]} />
              {/* mắt hiền (chớp) */}
              <group ref={eyes} position={[0, 0.28, 0.25]}>
                <M geo={SPH} m={eyeM} p={[0.09, 0, 0]} s={[0.045, 0.05, 0.03]} />
                <M geo={SPH} m={eyeM} p={[-0.09, 0, 0]} s={[0.045, 0.05, 0.03]} />
              </group>
              <M geo={G_EYE_ARC} m={cmat('#8a5a3a')} p={[0.09, 0.255, 0.255]} r={[0, 0.3, Math.PI]} />
              <M geo={G_EYE_ARC} m={cmat('#8a5a3a')} p={[-0.09, 0.255, 0.255]} r={[0, -0.3, Math.PI]} />
              {/* lông mày bạc rậm, rủ xuống */}
              <group ref={brows}>
                <M geo={G_BROW} m={whiteHair} p={[0.04, 0.345, 0.245]} r={[0, -0.35, 0]} />
                <M geo={G_BROW} m={whiteHair} p={[-0.04, 0.345, 0.245]} r={[0, Math.PI + 0.35, 0]} />
              </group>
              {/* mũi + má */}
              <M geo={SPH} m={skin} p={[0, 0.22, 0.28]} s={[0.075, 0.07, 0.07]} />
              <M geo={SPH} m={cheek} p={[0.15, 0.2, 0.22]} s={[0.08, 0.05, 0.03]} r={[0, 0.6, 0]} />
              <M geo={SPH} m={cheek} p={[-0.15, 0.2, 0.22]} s={[0.08, 0.05, 0.03]} r={[0, -0.6, 0]} />
              {/* miệng (ẩn dưới ria) */}
              <mesh ref={mouth} geometry={SPH} material={bmat('#6a2a24')} position={[0, 0.14, 0.255]} scale={[0.07, 0.012, 0.03]} />
              {/* ria mép */}
              <M geo={G_MUST} m={whiteHair} p={[0.01, 0.175, 0.27]} r={[0.2, -0.3, 0]} />
              <M geo={G_MUST} m={whiteHair} p={[-0.01, 0.175, 0.27]} r={[0.2, Math.PI + 0.3, 0]} s={[1, 1, -1]} />
              {/* râu dài 2 đoạn */}
              <group ref={beardA} position={[0, 0.12, 0.2]}>
                <M geo={G_BEARD_A} m={whiteHair} s={[1, 1, 0.65]} />
                <group ref={beardB} position={[0, -0.21, 0]}>
                  <M geo={G_BEARD_B} m={whiteHair} s={[1, 1, 0.7]} />
                </group>
              </group>
            </group>
          </group>
        </group>

        {/* bàn thấp: mặt bo tròn, chân cong */}
        <group position={[0, 0, TABLE_D]}>
          <M geo="rbox" m={wood} p={[0, TABLE_Y, 0]} s={[1.3, 0.07, 0.7]} cast />
          <M geo="rbox" m={woodDk} p={[0, TABLE_Y - 0.07, 0]} s={[1.18, 0.08, 0.6]} />
          {[-0.55, 0.55].flatMap((lx) =>
            [-0.26, 0.26].map((lz) => (
              <group key={`${lx}${lz}`} position={[lx, 0, lz]} rotation={[0, Math.atan2(lx, lz), 0]}>
                <mesh geometry={G_TABLE_LEG} material={woodDk} castShadow />
                <M geo={SPH} m={woodDk} p={[0.03, 0.03, 0.03]} s={0.09} />
              </group>
            )),
          )}
          {/* giấy dó có chữ, chặn giấy */}
          <M geo="rbox" m={paperM} p={[-0.1, TABLE_Y + 0.04, -0.12]} s={[0.56, 0.008, 0.4]} r={[0, Math.PI, 0]} />
          <M geo="rbox" c="#3a2a1a" p={[-0.1, TABLE_Y + 0.05, -0.33]} s={[0.5, 0.025, 0.04]} />
          {/* nghiên mực + đế gác bút */}
          <M geo="rbox" c="#2b2b2b" p={[0.38, TABLE_Y + 0.055, -0.12]} s={[0.22, 0.05, 0.28]} o={{ rough: 0.3 }} />
          <M geo={SPH} m={ink} p={[0.38, TABLE_Y + 0.075, -0.16]} s={[0.15, 0.02, 0.12]} />
          {/* cuộn giấy đã viết */}
          <group position={[0.36, TABLE_Y + 0.085, 0.18]} rotation={[0, 0.3, Math.PI / 2]}>
            <mesh geometry={G_SCROLL} material={cmat('#fbf3df', { rough: 0.9 })} castShadow />
            <M geo={torusGeo(0.046, 0.008)} c="#c62828" r={[Math.PI / 2, 0, 0]} />
            <M geo={G_ROD} m={woodDk} p={[0, 0.23, 0]} />
          </group>
          {/* ấn son */}
          <M geo="rbox" c="#c62828" p={[0.12, TABLE_Y + 0.065, 0.2]} s={[0.07, 0.07, 0.07]} />
        </group>
      </group>

      {/* lời thoại */}
      <TextSprite
        text={lines[lineIdx % lines.length]}
        height={0.2}
        color="#2b1d12"
        background="rgba(255,248,234,0.96)"
        position={[x, 3.0, z]}
      />

      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.9, 0.45]} position={[x, 0.9, z]} />
        <CuboidCollider args={[0.65, 0.35, 0.36]} position={[tableX, 0.35, tableZ]} rotation={[0, rotY, 0]} />
      </RigidBody>
    </>
  );
}
