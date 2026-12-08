// 12 con giáp chibi MỀM (cầu, capsule, lathe, ống cong) + hoạt ảnh idle riêng từng loài.
// Gốc tại chân, nhìn về +Z, cao ~1.2–1.6 m. Mỗi con: 1 useFrame, chỉ xoay/scale các group có tên.
import { useMemo, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import {
  G, M, SPH, SPH_LO, arcGeo, blinkOpen, bmat, bump, cmat, latheC, limbGeo, makeRig, pulse, taperTube, torusGeo,
  type Binder, type V3,
} from './kit';

type Refs = Record<string, Group | undefined>;
interface St {
  t: number;
  seed: number;
  a: number;
  b: number;
}
type Anim = (R: Refs, t: number, dt: number, s: St) => void;

// ───────────── tiện ích xoay/scale quanh tư thế gốc ─────────────
function rest(g: Group): number[] {
  let r = g.userData.r0 as number[] | undefined;
  if (!r) {
    r = [g.rotation.x, g.rotation.y, g.rotation.z, g.position.x, g.position.y, g.position.z, g.scale.x, g.scale.y, g.scale.z];
    g.userData.r0 = r;
  }
  return r;
}
function rot(g: Group | undefined, x = 0, y = 0, z = 0) {
  if (!g) return;
  const r = rest(g);
  g.rotation.set(r[0] + x, r[1] + y, r[2] + z);
}
function mov(g: Group | undefined, x = 0, y = 0, z = 0) {
  if (!g) return;
  const r = rest(g);
  g.position.set(r[3] + x, r[4] + y, r[5] + z);
}
function scl(g: Group | undefined, x = 1, y = 1, z = 1) {
  if (!g) return;
  const r = rest(g);
  g.scale.set(r[6] * x, r[7] * y, r[8] * z);
}
/** thở: phồng xẹp thân */
function breathe(g: Group | undefined, t: number, a = 0.025, f = 1.9) {
  const s = Math.sin(t * f);
  scl(g, 1 + a * s, 1 + a * 0.6 * s, 1 + a * 0.8 * s);
}
function blink(R: Refs, t: number, seed: number, extra = 1) {
  scl(R.eyes, 1, Math.max(0.08, blinkOpen(t, seed) * extra), 1);
}
/** sóng dọc chuỗi đuôi t0..tN */
function tailWave(R: Refs, n: number, t: number, ampY: number, ampX: number, f: number, lag = 0.7, pre = 't') {
  for (let i = 0; i < n; i++) {
    const ph = t * f - i * lag;
    rot(R[pre + i], ampX * Math.sin(ph + 1.2), ampY * Math.sin(ph), 0);
  }
}
function earTwitch(R: Refs, t: number, seed: number, amt = 0.35, axis: 'x' | 'z' = 'z') {
  const pL = pulse(t, 4.3, 0.22, seed);
  const pR = pulse(t, 5.1, 0.22, seed + 2);
  if (axis === 'z') {
    rot(R.earL, 0, 0, pL * amt);
    rot(R.earR, 0, 0, -pR * amt);
  } else {
    rot(R.earL, -pL * amt, 0, 0);
    rot(R.earR, -pR * amt, 0, 0);
  }
}
const mirror = (pts: V3[]): V3[] => pts.map(([x, y, z]) => [-x, y, z]);

// ───────────── bộ phận dùng chung ─────────────
const EYE = bmat('#17110e');
const HI = bmat('#ffffff');
function Eyes({ b, y, z, dx, s = 0.1, ry = 0.3, white }: { b: Binder; y: number; z: number; dx: number; s?: number; ry?: number; white?: string }) {
  return (
    <G n="eyes" b={b} p={[0, y, z]}>
      {[1, -1].map((k) => (
        <group key={k} position={[k * dx, 0, 0]} rotation={[0, k * ry, 0]}>
          {white && <M geo={SPH_LO} m={bmat(white)} s={[s * 1.25, s * 1.3, s * 0.5]} p={[0, 0, -0.01]} />}
          <M geo={SPH_LO} m={EYE} s={[s * 0.82, s, s * 0.55]} />
          <M geo={SPH_LO} m={HI} p={[s * 0.18, s * 0.22, s * 0.2]} s={s * 0.34} />
        </group>
      ))}
    </G>
  );
}
/** Chân thú: khớp hông tại p, chi thuôn xuống, bàn chân/móng ở đáy */
function Leg({ b, n, p, len, r, c, paw, pawS, r2 }: { b: Binder; n: string; p: V3; len: number; r: number; c: string; paw?: string; pawS?: V3; r2?: V3 }) {
  return (
    <G n={n} b={b} p={p} r={r2}>
      <M geo={limbGeo(r, r * 0.88, len, 16)} c={c} cast />
      <M geo={SPH} c={paw ?? c} p={[0, -len - r * 0.25, r * 0.35]} s={pawS ?? [r * 2.1, r * 1.3, r * 2.5]} />
    </G>
  );
}
/** Chuỗi đuôi: mỗi khúc là một group con nối tiếp (t0 → t1 → …) */
function Chain({ b, pre = 't', n, len, r0, r1, c, rots, tipC, tipS, children }: {
  b: Binder; pre?: string; n: number; len: number; r0: number; r1: number; c: string; rots: V3[]; tipC?: string; tipS?: number; children?: ReactNode;
}) {
  let node: ReactNode = (
    <>
      {tipC && <M geo={SPH} c={tipC} p={[0, -len, 0]} s={tipS ?? r1 * 3} />}
      {children}
    </>
  );
  for (let i = n - 1; i >= 0; i--) {
    const ra = r0 + ((r1 - r0) * i) / n;
    const rb = r0 + ((r1 - r0) * (i + 1)) / n;
    node = (
      <G n={pre + i} b={b} p={i === 0 ? undefined : [0, -len, 0]} r={rots[i]}>
        <M geo={limbGeo(+ra.toFixed(3), +rb.toFixed(3), len, 12)} c={c} />
        {node}
      </G>
    );
  }
  return <>{node}</>;
}
const earCone = latheC('z-earcone', [[0, 0], [0.13, 0], [0.13, 0.04], [0.09, 0.14], [0.04, 0.22], [0, 0.25]], 20);
const smileArc = arcGeo(0.05, 0.012);

// ═════════════════════ 0 TÝ — chuột ═════════════════════
const RAT = '#b9b9c4';
const RAT_L = '#dcdce4';
const PINK = '#ffb3c1';
function Rat({ b }: { b: Binder }) {
  const whisk = taperTube('rat-wh', [[0, 0, 0], [0.12, 0.02, -0.02], [0.24, 0.0, -0.06]], 0.008, 0.003, 10, 5);
  const whiskM = taperTube('rat-wh-m', mirror([[0, 0, 0], [0.12, 0.02, -0.02], [0.24, 0.0, -0.06]]), 0.008, 0.003, 10, 5);
  return (
    <G n="body" b={b}>
      <G n="torso" b={b} p={[0, 0.42, 0]}>
        <M geo={SPH} c={RAT} s={[0.78, 0.84, 0.72]} cast />
        <M geo={SPH} c={RAT_L} p={[0, -0.03, 0.2]} s={[0.52, 0.6, 0.36]} />
      </G>
      <M geo={SPH} c={RAT} p={[0.27, 0.2, -0.02]} s={[0.3, 0.32, 0.42]} />
      <M geo={SPH} c={RAT} p={[-0.27, 0.2, -0.02]} s={[0.3, 0.32, 0.42]} />
      <M geo={SPH} c={PINK} p={[0.19, 0.05, 0.22]} s={[0.17, 0.1, 0.3]} />
      <M geo={SPH} c={PINK} p={[-0.19, 0.05, 0.22]} s={[0.17, 0.1, 0.3]} />
      {/* tay ôm hạt */}
      <G n="arms" b={b} p={[0, 0.66, 0.2]}>
        {[1, -1].map((k) => (
          <group key={k} position={[k * 0.17, 0, 0]} rotation={[-1.1, 0, k * 0.5]}>
            <M geo={limbGeo(0.055, 0.045, 0.14, 12)} c={RAT} />
            <M geo={SPH_LO} c={PINK} p={[0, -0.17, 0]} s={0.09} />
          </group>
        ))}
        <M geo={SPH} c="#ffd54f" p={[0, -0.02, 0.16]} s={[0.15, 0.2, 0.13]} o={{ rough: 0.4 }} />
      </G>
      <G n="head" b={b} p={[0, 0.82, 0.05]}>
        <M geo={SPH} c={RAT} p={[0, 0.2, 0.04]} s={[0.64, 0.58, 0.6]} cast />
        <M geo={SPH} c={RAT_L} p={[0, 0.12, 0.3]} s={[0.32, 0.26, 0.34]} />
        <G n="nose" b={b} p={[0, 0.15, 0.47]}>
          <M geo={SPH_LO} c="#ff7e9b" s={0.09} o={{ rough: 0.3 }} />
        </G>
        <M geo={whisk} c="#ffffff" p={[0.1, 0.12, 0.42]} />
        <M geo={whisk} c="#ffffff" p={[0.1, 0.09, 0.42]} r={[0, 0, -0.25]} />
        <M geo={whiskM} c="#ffffff" p={[-0.1, 0.12, 0.42]} />
        <M geo={whiskM} c="#ffffff" p={[-0.1, 0.09, 0.42]} r={[0, 0, 0.25]} />
        {[1, -1].map((k) => (
          <G key={k} n={k > 0 ? 'earL' : 'earR'} b={b} p={[k * 0.24, 0.42, 0.0]} r={[0, 0, -k * 0.25]}>
            <M geo={SPH} c={RAT} s={[0.36, 0.36, 0.08]} />
            <M geo={SPH} c={PINK} p={[0, 0, 0.025]} s={[0.25, 0.25, 0.05]} />
          </G>
        ))}
        <M geo={SPH_LO} m={bmat('#ff9fb0', 0.7)} p={[0.2, 0.12, 0.26]} s={[0.1, 0.06, 0.04]} />
        <M geo={SPH_LO} m={bmat('#ff9fb0', 0.7)} p={[-0.2, 0.12, 0.26]} s={[0.1, 0.06, 0.04]} />
        <Eyes b={b} y={0.25} z={0.3} dx={0.13} s={0.1} />
      </G>
      <G p={[0, 0.16, -0.32]}>
        <Chain b={b} n={3} len={0.26} r0={0.04} r1={0.018} c={PINK} rots={[[1.75, 0, 0], [-0.4, 0, 0], [-0.6, 0, 0]]} />
      </G>
    </G>
  );
}
const ratAnim: Anim = (R, t, _dt, s) => {
  breathe(R.torso, t, 0.03, 2.4);
  blink(R, t, s.seed);
  const nib = pulse(t, 3.2, 1.6, s.seed) > 0 ? 1 : 0;
  const chew = Math.sin(t * 20) * nib;
  rot(R.head, 0.08 + 0.05 * chew, 0.15 * Math.sin(t * 0.7), 0.06 * Math.sin(t * 0.9));
  rot(R.arms, -0.1 * nib + 0.05 * chew, 0, 0);
  mov(R.arms, 0, 0.03 * nib, 0);
  scl(R.nose, 1 + 0.25 * Math.abs(Math.sin(t * 14)), 1 + 0.15 * Math.sin(t * 14), 1);
  earTwitch(R, t, s.seed, 0.4);
  tailWave(R, 3, t, 0.35, 0.12, 2.2, 0.8);
};

// ═════════════════════ 1 SỬU — trâu ═════════════════════
const OX = '#6b4a2f';
const OX_H = '#7a5636';
const OX_M = '#d9b99b';
const hornPts: V3[] = [[0, 0, 0], [0.16, 0.03, -0.02], [0.3, 0.14, -0.07], [0.35, 0.3, -0.06], [0.3, 0.42, 0.0]];
function Ox({ b }: { b: Binder }) {
  return (
    <G n="body" b={b}>
      <G n="torso" b={b} p={[0, 0.74, 0]}>
        <M geo={SPH} c={OX} s={[1.0, 0.84, 1.25]} cast />
        <M geo={SPH} c={OX_H} p={[0, 0.25, -0.1]} s={[0.7, 0.4, 0.8]} />
      </G>
      <Leg b={b} n="legFL" p={[0.3, 0.46, 0.36]} len={0.34} r={0.12} c={OX} paw="#2b1d12" />
      <Leg b={b} n="legFR" p={[-0.3, 0.46, 0.36]} len={0.34} r={0.12} c={OX} paw="#2b1d12" />
      <Leg b={b} n="legBL" p={[0.3, 0.46, -0.36]} len={0.34} r={0.12} c={OX} paw="#2b1d12" />
      <Leg b={b} n="legBR" p={[-0.3, 0.46, -0.36]} len={0.34} r={0.12} c={OX} paw="#2b1d12" />
      <G n="head" b={b} p={[0, 0.98, 0.55]}>
        <M geo={SPH} c={OX_H} p={[0, 0.08, 0.12]} s={[0.72, 0.64, 0.66]} cast />
        <G n="jaw" b={b} p={[0, -0.08, 0.4]}>
          <M geo={SPH} c={OX_M} s={[0.54, 0.38, 0.36]} />
          <M geo={SPH_LO} c="#3a2618" p={[0.1, 0.02, 0.16]} s={[0.07, 0.05, 0.04]} />
          <M geo={SPH_LO} c="#3a2618" p={[-0.1, 0.02, 0.16]} s={[0.07, 0.05, 0.04]} />
          <M geo={smileArc} m={bmat('#4a2e1c')} p={[0, -0.08, 0.16]} r={[0.2, 0, Math.PI]} s={0.9} />
        </G>
        <M geo={taperTube('ox-horn', hornPts, 0.065, 0.018, 20, 10)} c="#f1e6c8" p={[0.2, 0.3, 0.06]} o={{ rough: 0.4 }} />
        <M geo={taperTube('ox-horn-m', mirror(hornPts), 0.065, 0.018, 20, 10)} c="#f1e6c8" p={[-0.2, 0.3, 0.06]} o={{ rough: 0.4 }} />
        <M geo={SPH} c="#3a2618" p={[0, 0.36, 0.14]} s={[0.26, 0.12, 0.2]} />
        {[1, -1].map((k) => (
          <G key={k} n={k > 0 ? 'earL' : 'earR'} b={b} p={[k * 0.36, 0.14, 0.08]} r={[0, 0, -k * 0.3]}>
            <M geo={SPH} c={OX_H} p={[k * 0.1, 0, 0]} s={[0.28, 0.11, 0.15]} />
            <M geo={SPH_LO} c={OX_M} p={[k * 0.1, 0, 0.03]} s={[0.2, 0.07, 0.1]} />
          </G>
        ))}
        <Eyes b={b} y={0.15} z={0.42} dx={0.19} s={0.1} />
      </G>
      <G p={[0, 0.98, -0.6]}>
        <Chain b={b} n={2} len={0.28} r0={0.045} r1={0.03} c={OX} rots={[[0.4, 0, 0], [0.1, 0, 0]]} tipC="#2b1d12" tipS={0.13} />
      </G>
    </G>
  );
}
const oxAnim: Anim = (R, t, _dt, s) => {
  breathe(R.torso, t, 0.02, 1.4);
  blink(R, t, s.seed);
  const chew = Math.sin(t * 5);
  rot(R.jaw, 0.04 * Math.abs(chew), 0, 0.07 * chew);
  const lift = bump((t + s.seed) % 9, 0, 2.5);
  rot(R.head, -0.15 * lift + 0.03 * Math.sin(t * 1.3), 0.12 * Math.sin(t * 0.35), 0.04 * Math.sin(t * 0.8));
  earTwitch(R, t, s.seed, 0.5, 'x');
  tailWave(R, 2, t, 0.1, 0.05, 1.7, 0.6);
  rot(R.t0, 0.05 * Math.sin(t * 1.7), 0, 0.45 * Math.sin(t * 1.7));
};

// ═════════════════════ 2 DẦN — hổ ═════════════════════
const TIG = '#f39c12';
const TIG_W = '#fff3e0';
const STRIPE = '#2b1d12';
function Stripes({ zs, arc = Math.PI * 0.7 }: { zs: number[]; arc?: number }) {
  return (
    <>
      {zs.map((zz, i) => {
        const r = 0.5 * Math.sqrt(1 - (2 * zz) ** 2);
        return (
          <M key={i} geo={torusGeo(+r.toFixed(3), 0.03, arc)} c={STRIPE} p={[0, 0, zz]} r={[0, 0, (Math.PI - arc) / 2]} />
        );
      })}
    </>
  );
}
function Tiger({ b }: { b: Binder }) {
  return (
    <G n="body" b={b}>
      <G n="trunk" b={b} p={[0, 0.7, 0]}>
        <G n="torso" b={b}>
          <M geo={SPH} c={TIG} s={[0.9, 0.78, 1.15]} cast />
          <M geo={SPH} c={TIG_W} p={[0, -0.18, 0.08]} s={[0.6, 0.4, 0.85]} />
          <G s={[0.905, 0.785, 1.155]}>
            <Stripes zs={[-0.3, -0.16, -0.02, 0.12]} />
          </G>
        </G>
        <Leg b={b} n="legFL" p={[0.26, -0.26, 0.34]} len={0.3} r={0.12} c={TIG} paw={TIG_W} />
        <Leg b={b} n="legFR" p={[-0.26, -0.26, 0.34]} len={0.3} r={0.12} c={TIG} paw={TIG_W} />
        <Leg b={b} n="legBL" p={[0.26, -0.26, -0.34]} len={0.3} r={0.12} c={TIG} paw={TIG_W} />
        <Leg b={b} n="legBR" p={[-0.26, -0.26, -0.34]} len={0.3} r={0.12} c={TIG} paw={TIG_W} />
        <G n="head" b={b} p={[0, 0.3, 0.5]}>
          <M geo={SPH} c={TIG} p={[0, 0.12, 0.1]} s={[0.82, 0.7, 0.72]} cast />
          <M geo={SPH} c={TIG_W} p={[0.22, 0.0, 0.26]} s={[0.36, 0.3, 0.3]} />
          <M geo={SPH} c={TIG_W} p={[-0.22, 0.0, 0.26]} s={[0.36, 0.3, 0.3]} />
          <M geo={SPH} c={TIG_W} p={[0, 0.02, 0.38]} s={[0.4, 0.28, 0.28]} />
          <M geo={SPH_LO} c="#e91e63" p={[0, 0.1, 0.52]} s={[0.12, 0.08, 0.08]} o={{ rough: 0.3 }} />
          <G n="jaw" b={b} p={[0, -0.07, 0.38]}>
            <M geo={SPH} c={TIG_W} s={[0.3, 0.12, 0.22]} p={[0, -0.03, 0.02]} />
            <M geo={SPH_LO} c="#b2302f" p={[0, 0.02, 0.04]} s={[0.2, 0.06, 0.16]} />
          </G>
          {/* vằn trán (nằm sát mặt đầu) */}
          <M geo={SPH_LO} c={STRIPE} p={[0, 0.4, 0.33]} r={[-0.85, 0, 0]} s={[0.05, 0.15, 0.03]} />
          <M geo={SPH_LO} c={STRIPE} p={[0.13, 0.37, 0.33]} r={[-0.8, 0.3, 0.45]} s={[0.04, 0.12, 0.03]} />
          <M geo={SPH_LO} c={STRIPE} p={[-0.13, 0.37, 0.33]} r={[-0.8, -0.3, -0.45]} s={[0.04, 0.12, 0.03]} />
          <M geo={SPH_LO} c={STRIPE} p={[0.39, 0.12, 0.17]} r={[0, 1.0, 0.2]} s={[0.035, 0.1, 0.03]} />
          <M geo={SPH_LO} c={STRIPE} p={[-0.39, 0.12, 0.17]} r={[0, -1.0, -0.2]} s={[0.035, 0.1, 0.03]} />
          {[1, -1].map((k) => (
            <G key={k} n={k > 0 ? 'earL' : 'earR'} b={b} p={[k * 0.28, 0.42, 0.06]} r={[0, 0, -k * 0.3]}>
              <M geo={SPH} c={TIG} s={[0.24, 0.24, 0.1]} />
              <M geo={SPH} c={TIG_W} p={[0, -0.01, 0.03]} s={[0.15, 0.15, 0.05]} />
            </G>
          ))}
          <Eyes b={b} y={0.2} z={0.43} dx={0.17} s={0.1} />
        </G>
        <G p={[0, 0.1, -0.55]}>
          <Chain b={b} n={4} len={0.2} r0={0.065} r1={0.05} c={TIG} rots={[[2.3, 0, 0], [-0.3, 0, 0], [-0.4, 0, 0], [-0.3, 0, 0]]} tipC={STRIPE} tipS={0.12} />
        </G>
      </G>
    </G>
  );
}
const tigerAnim: Anim = (R, t, _dt, s) => {
  breathe(R.torso, t, 0.022, 1.6);
  const cyc = (t + s.seed) % 10;
  const st = bump(cyc, 6, 9); // vươn vai + ngáp
  const yawn = bump(cyc, 6.6, 8.6);
  rot(R.trunk, st * 0.22, 0, 0);
  mov(R.trunk, 0, -0.08 * st, -0.05 * st);
  rot(R.legFL, -st * 0.85 - st * 0.22, 0, 0);
  rot(R.legFR, -st * 0.85 - st * 0.22, 0, 0);
  rot(R.legBL, -st * 0.22 + st * 0.15, 0, 0);
  rot(R.legBR, -st * 0.22 + st * 0.15, 0, 0);
  rot(R.head, -st * 0.2 - yawn * 0.35 + 0.03 * Math.sin(t * 1.2), 0.2 * Math.sin(t * 0.4) * (1 - st), 0.05 * Math.sin(t * 0.7));
  rot(R.jaw, yawn * 0.55, 0, 0);
  blink(R, t, s.seed, 1 - yawn);
  earTwitch(R, t, s.seed, 0.35);
  tailWave(R, 4, t, 0.3, 0.12, 1.8, 0.9);
};

// ═════════════════════ 3 MÃO — mèo ═════════════════════
const CAT = '#f6f6f6';
const CAT_O = '#f0a35e';
function Cat({ b }: { b: Binder }) {
  const wh: V3[] = [[0, 0, 0], [0.12, 0.015, -0.01], [0.22, -0.01, -0.05]];
  const whG = taperTube('cat-wh', wh, 0.008, 0.003, 10, 5);
  const whM = taperTube('cat-wh-m', mirror(wh), 0.008, 0.003, 10, 5);
  return (
    <G n="body" b={b}>
      <G n="torso" b={b} p={[0, 0.45, 0]}>
        <M geo={SPH} c={CAT} s={[0.76, 0.86, 0.72]} cast />
        <M geo={SPH} c={CAT_O} p={[0.1, 0.18, -0.14]} s={[0.5, 0.44, 0.48]} />
        <M geo={SPH} c="#ffffff" p={[0, 0.08, 0.24]} s={[0.46, 0.5, 0.3]} />
      </G>
      <M geo={SPH} c={CAT} p={[0.24, 0.18, -0.02]} s={[0.32, 0.32, 0.46]} />
      <M geo={SPH} c={CAT} p={[-0.24, 0.18, -0.02]} s={[0.32, 0.32, 0.46]} />
      <Leg b={b} n="pawL" p={[0.15, 0.55, 0.22]} len={0.42} r={0.075} c={CAT} pawS={[0.17, 0.12, 0.2]} />
      <Leg b={b} n="pawR" p={[-0.15, 0.55, 0.22]} len={0.42} r={0.075} c={CAT} pawS={[0.17, 0.12, 0.2]} />
      <G n="head" b={b} p={[0, 0.95, 0.1]}>
        <M geo={SPH} c={CAT} p={[0, 0.16, 0.05]} s={[0.74, 0.62, 0.64]} cast />
        <M geo={SPH} c={CAT_O} p={[-0.17, 0.3, 0.17]} s={[0.32, 0.28, 0.3]} />
        {[1, -1].map((k) => (
          <G key={k} n={k > 0 ? 'earL' : 'earR'} b={b} p={[k * 0.2, 0.38, 0.04]} r={[-0.1, 0, -k * 0.3]}>
            <M geo={earCone} c={k > 0 ? CAT : CAT_O} s={[1, 1, 0.75]} />
            <M geo={earCone} c="#ffb3c1" p={[0, 0.02, 0.03]} s={[0.6, 0.7, 0.4]} />
          </G>
        ))}
        <M geo={SPH} c="#ffffff" p={[0.07, 0.05, 0.33]} s={[0.17, 0.13, 0.13]} />
        <M geo={SPH} c="#ffffff" p={[-0.07, 0.05, 0.33]} s={[0.17, 0.13, 0.13]} />
        <M geo={SPH_LO} c="#ff8fa3" p={[0, 0.1, 0.39]} s={[0.07, 0.05, 0.05]} />
        <G n="tongue" b={b} p={[0, 0.0, 0.37]}>
          <M geo={SPH_LO} c="#ff7088" p={[0, -0.02, 0.02]} s={[0.06, 0.03, 0.08]} />
        </G>
        <M geo={whG} c="#cccccc" p={[0.13, 0.06, 0.36]} />
        <M geo={whG} c="#cccccc" p={[0.13, 0.03, 0.36]} r={[0, 0, -0.25]} />
        <M geo={whM} c="#cccccc" p={[-0.13, 0.06, 0.36]} />
        <M geo={whM} c="#cccccc" p={[-0.13, 0.03, 0.36]} r={[0, 0, 0.25]} />
        <M geo={SPH_LO} m={bmat('#ff9fb0', 0.65)} p={[0.2, 0.08, 0.27]} s={[0.1, 0.06, 0.04]} />
        <M geo={SPH_LO} m={bmat('#ff9fb0', 0.65)} p={[-0.2, 0.08, 0.27]} s={[0.1, 0.06, 0.04]} />
        <Eyes b={b} y={0.18} z={0.33} dx={0.15} s={0.11} />
      </G>
      <G p={[0, 0.1, -0.32]}>
        <Chain b={b} n={5} len={0.17} r0={0.06} r1={0.045} c={CAT} rots={[[1.5, 0, 0], [0, 0.0, 0.5], [0, 0, 0.5], [0, 0, 0.5], [0, 0, 0.5]]} tipC={CAT_O} tipS={0.1} />
      </G>
    </G>
  );
}
const catAnim: Anim = (R, t, _dt, s) => {
  breathe(R.torso, t, 0.025, 1.7);
  const cyc = (t + s.seed) % 8;
  const lick = bump(cyc, 4, 7.2);
  const lk = lick > 0.6 ? Math.sin(t * 11) : 0;
  rot(R.pawR, -1.75 * lick, -0.5 * lick, 0);
  rot(R.head, 0.25 * lick + 0.06 * lk + 0.03 * Math.sin(t * 1.1), -0.25 * lick + 0.2 * Math.sin(t * 0.45) * (1 - lick), -0.15 * lick + 0.05 * Math.sin(t * 0.8));
  scl(R.tongue, 1, 1, lick > 0.6 ? 0.6 + 0.6 * Math.abs(lk) : 0.001);
  blink(R, t, s.seed, 1 - 0.85 * (lick > 0.5 ? 1 : 0));
  earTwitch(R, t, s.seed, 0.4);
  for (let i = 0; i < 5; i++) rot(R['t' + i], 0, 0, (i === 0 ? 0 : 0.25 * Math.sin(t * 1.4 - i * 0.6)) + (i >= 3 ? 0.3 * pulse(t, 3, 0.8, s.seed) : 0));
};

// ═════════════════════ 4 THÌN — rồng ═════════════════════
const DRG = '#2fae8f';
const DRG_H = '#35c4a2';
const DRG_B = '#ffe082';
const DRG_S = '#ff7043';
const GOLD = '#ffd54f';
const spike = latheC('drg-spike', [[0, 0], [0.11, 0], [0.1, 0.05], [0.06, 0.15], [0.02, 0.22], [0, 0.24]], 18);
const dHorn: V3[] = [[0, 0, 0], [0.04, 0.14, -0.06], [0.07, 0.26, -0.18], [0.09, 0.3, -0.32]];
function Dragon({ b }: { b: Binder }) {
  return (
    <G n="body" b={b}>
      <G n="float" b={b}>
        <G n="torso" b={b} p={[0, 0.74, 0]}>
          <M geo={SPH} c={DRG} s={[0.86, 0.8, 1.0]} cast />
          <M geo={SPH} c={DRG_B} p={[0, -0.1, 0.22]} s={[0.56, 0.56, 0.5]} />
          {[-0.28, -0.08, 0.12].map((zz, i) => (
            <M key={i} geo={spike} c={DRG_S} p={[0, 0.36 - Math.abs(zz) * 0.3, zz]} r={[-0.3, 0, 0]} s={0.9 - i * 0.1} />
          ))}
        </G>
        <Leg b={b} n="legFL" p={[0.28, 0.5, 0.26]} len={0.22} r={0.1} c={DRG} paw={DRG_B} />
        <Leg b={b} n="legFR" p={[-0.28, 0.5, 0.26]} len={0.22} r={0.1} c={DRG} paw={DRG_B} />
        <Leg b={b} n="legBL" p={[0.3, 0.5, -0.26]} len={0.22} r={0.1} c={DRG} paw={DRG_B} />
        <Leg b={b} n="legBR" p={[-0.3, 0.5, -0.26]} len={0.22} r={0.1} c={DRG} paw={DRG_B} />
        <G n="head" b={b} p={[0, 1.06, 0.42]}>
          <M geo={SPH} c={DRG_H} p={[0, 0.15, 0.06]} s={[0.78, 0.66, 0.72]} cast />
          <M geo={SPH} c={DRG_H} p={[0, 0.04, 0.38]} s={[0.5, 0.34, 0.44]} />
          <M geo={SPH_LO} c="#1b6b58" p={[0.09, 0.1, 0.58]} s={[0.07, 0.05, 0.04]} />
          <M geo={SPH_LO} c="#1b6b58" p={[-0.09, 0.1, 0.58]} s={[0.07, 0.05, 0.04]} />
          <M geo={smileArc} m={bmat('#1b5a4a')} p={[0, -0.05, 0.57]} r={[0.3, 0, Math.PI]} s={1.3} />
          <M geo={taperTube('drg-horn', dHorn, 0.05, 0.014, 16, 10)} c={GOLD} p={[0.16, 0.42, 0.02]} o={{ rough: 0.35 }} />
          <M geo={taperTube('drg-horn-m', mirror(dHorn), 0.05, 0.014, 16, 10)} c={GOLD} p={[-0.16, 0.42, 0.02]} o={{ rough: 0.35 }} />
          <M geo={spike} c={DRG_S} p={[0, 0.44, -0.12]} r={[-0.6, 0, 0]} s={0.8} />
          {[1, -1].map((k) => (
            <G key={k} n={k > 0 ? 'earL' : 'earR'} b={b} p={[k * 0.34, 0.24, -0.02]} r={[0, 0, -k * 1.1]}>
              <M geo={earCone} c={DRG_S} s={[0.8, 1, 0.4]} />
            </G>
          ))}
          {/* râu rồng: 2 đoạn mỗi bên, bay lượn */}
          {[1, -1].map((k) => (
            <G key={'w' + k} p={[k * 0.2, 0.04, 0.52]} r={[0, 0, k * 1.2]}>
              <Chain b={b} pre={k > 0 ? 'wl' : 'wr'} n={3} len={0.13} r0={0.018} r1={0.008} c={GOLD} rots={[[0.2, 0, 0], [0.3, 0, k * 0.3], [0.3, 0, k * 0.3]]} />
            </G>
          ))}
          <Eyes b={b} y={0.24} z={0.38} dx={0.19} s={0.11} white="#ffffff" />
        </G>
        <G p={[0, 0.62, -0.42]}>
          <Chain b={b} n={5} len={0.2} r0={0.17} r1={0.06} c={DRG} rots={[[1.65, 0, 0], [0.15, 0, 0], [0.1, 0, 0], [-0.2, 0, 0], [-0.3, 0, 0]]}>
            <M geo={spike} c={DRG_S} p={[0, -0.2, 0]} r={[Math.PI, 0, 0]} s={1.1} />
          </Chain>
        </G>
      </G>
    </G>
  );
}
const dragonAnim: Anim = (R, t, _dt, s) => {
  mov(R.float, 0, 0.12 + 0.08 * Math.sin(t * 1.6), 0);
  rot(R.float, 0.04 * Math.sin(t * 1.6 + 0.8), 0.1 * Math.sin(t * 0.6), 0.05 * Math.sin(t * 0.9));
  breathe(R.torso, t, 0.02, 1.6);
  blink(R, t, s.seed);
  rot(R.head, 0.06 * Math.sin(t * 1.6 + 1.5), 0.18 * Math.sin(t * 0.6 + 0.5), 0.06 * Math.sin(t * 0.8));
  for (const n of ['legFL', 'legFR', 'legBL', 'legBR']) rot(R[n], 0.25 + 0.15 * Math.sin(t * 1.6 + (n.length & 1)), 0, 0);
  tailWave(R, 5, t, 0.32, 0.1, 2.0, 0.8);
  for (let i = 0; i < 3; i++) {
    rot(R['wl' + i], 0.35 * Math.sin(t * 2.6 - i * 0.9), 0, 0.25 * Math.sin(t * 2.1 - i * 0.9));
    rot(R['wr' + i], 0.35 * Math.sin(t * 2.6 - i * 0.9 + 0.7), 0, -0.25 * Math.sin(t * 2.1 - i * 0.9 + 0.7));
  }
  earTwitch(R, t, s.seed, 0.3);
};

// ═════════════════════ 5 TỴ — rắn ═════════════════════
const SNK = '#74c257';
const SNK_L = '#a3d65e';
function Snake({ b }: { b: Binder }) {
  const tail: V3[] = [[0, 0, 0], [0.15, 0.0, -0.05], [0.28, 0.04, -0.02], [0.36, 0.1, 0.05]];
  return (
    <G n="body" b={b}>
      <G n="coil" b={b}>
        <M geo={torusGeo(0.42, 0.17)} c={SNK} p={[0, 0.17, 0]} r={[Math.PI / 2, 0, 0]} cast />
        <M geo={torusGeo(0.31, 0.155)} c={SNK_L} p={[0, 0.44, 0.0]} r={[Math.PI / 2, 0, 0.6]} cast />
        <M geo={torusGeo(0.2, 0.14)} c={SNK} p={[0, 0.68, 0.0]} r={[Math.PI / 2, 0, 1.2]} cast />
        <M geo={SPH} c={SNK_L} p={[0, 0.18, 0]} s={[0.7, 0.3, 0.7]} />
        <M geo={taperTube('snk-tail', tail, 0.12, 0.02, 16, 10)} c={SNK} p={[0.38, 0.12, -0.25]} r={[0, -0.6, 0]} />
        {[0, 1.2, 2.4, 3.6, 4.8].map((a, i) => (
          <M key={i} geo={SPH_LO} c="#ffe082" p={[Math.sin(a) * 0.55, 0.2, Math.cos(a) * 0.55]} s={[0.09, 0.09, 0.05]} r={[0, a, 0]} />
        ))}
      </G>
      <G n="n0" b={b} p={[0, 0.8, 0.05]}>
        <M geo={SPH} c={SNK_L} s={0.27} />
        <G n="n1" b={b} p={[0, 0.17, 0.03]}>
          <M geo={SPH} c={SNK} s={0.255} />
          <G n="n2" b={b} p={[0, 0.17, 0.04]}>
            <M geo={SPH} c={SNK_L} s={0.24} />
            <G n="head" b={b} p={[0, 0.18, 0.06]} r={[0.35, 0, 0]}>
              <M geo={SPH} c={SNK} p={[0, 0.06, 0.1]} s={[0.52, 0.38, 0.6]} cast />
              <M geo={SPH} c="#ffe082" p={[0, -0.04, 0.16]} s={[0.36, 0.16, 0.44]} />
              <M geo={SPH_LO} m={bmat('#ff9fb0', 0.6)} p={[0.17, 0.02, 0.28]} s={[0.08, 0.05, 0.04]} />
              <M geo={SPH_LO} m={bmat('#ff9fb0', 0.6)} p={[-0.17, 0.02, 0.28]} s={[0.08, 0.05, 0.04]} />
              <M geo={smileArc} m={bmat('#2e5d20')} p={[0, -0.01, 0.38]} r={[0.4, 0, Math.PI]} s={1.1} />
              <G n="tongue" b={b} p={[0, -0.02, 0.38]}>
                <M geo={limbGeo(0.012, 0.01, 0.14, 6)} c="#e53935" r={[-Math.PI / 2, 0, 0]} />
                <M geo={limbGeo(0.01, 0.006, 0.05, 6)} c="#e53935" p={[0, 0, 0.14]} r={[-Math.PI / 2, 0.5, 0]} />
                <M geo={limbGeo(0.01, 0.006, 0.05, 6)} c="#e53935" p={[0, 0, 0.14]} r={[-Math.PI / 2, -0.5, 0]} />
              </G>
              <Eyes b={b} y={0.15} z={0.26} dx={0.14} s={0.11} ry={0.45} white="#ffe082" />
            </G>
          </G>
        </G>
      </G>
    </G>
  );
}
const snakeAnim: Anim = (R, t, _dt, s) => {
  breathe(R.coil, t, 0.018, 1.5);
  const sw = 0.18;
  rot(R.n0, 0.1 * Math.sin(t * 1.3), 0, sw * Math.sin(t * 1.5));
  rot(R.n1, 0.1 * Math.sin(t * 1.3 - 0.7), 0, sw * Math.sin(t * 1.5 - 0.9));
  rot(R.n2, 0.08 * Math.sin(t * 1.3 - 1.4), 0, sw * Math.sin(t * 1.5 - 1.8));
  rot(R.head, -0.04 * Math.sin(t * 1.3 - 2.1), 0.25 * Math.sin(t * 0.7), -0.3 * sw * Math.sin(t * 1.5 - 2.7));
  const fl = pulse(t, 2.6, 0.45, s.seed);
  scl(R.tongue, 1, 1, Math.max(0.001, fl * (0.7 + 0.3 * Math.sin(t * 40))));
  blink(R, t, s.seed);
};

// ═════════════════════ 6 NGỌ — ngựa ═════════════════════
const HRS = '#a0522d';
const HRS_H = '#b05f35';
const MANE = '#2b1d12';
function Horse({ b }: { b: Binder }) {
  return (
    <G n="body" b={b}>
      <G n="torso" b={b} p={[0, 0.86, -0.05]}>
        <M geo={SPH} c={HRS} s={[0.8, 0.74, 1.2]} cast />
      </G>
      <Leg b={b} n="legFL" p={[0.24, 0.66, 0.36]} len={0.5} r={0.1} c={HRS} paw="#222" />
      <Leg b={b} n="legFR" p={[-0.24, 0.66, 0.36]} len={0.5} r={0.1} c={HRS} paw="#222" />
      <Leg b={b} n="legBL" p={[0.24, 0.66, -0.42]} len={0.5} r={0.1} c={HRS} paw="#222" />
      <Leg b={b} n="legBR" p={[-0.24, 0.66, -0.42]} len={0.5} r={0.1} c={HRS} paw="#222" />
      <G n="neck" b={b} p={[0, 1.05, 0.4]} r={[0.45, 0, 0]}>
        <M geo={SPH} c={HRS} p={[0, 0.26, 0]} s={[0.4, 0.72, 0.44]} />
        {[0, 1, 2, 3, 4].map((i) => (
          <G key={i} n={'m' + i} b={b} p={[0, 0.06 + i * 0.13, -0.2 + i * 0.012]}>
            <M geo={SPH} c={MANE} s={[0.14, 0.2, 0.18]} r={[-0.3, 0, 0]} />
          </G>
        ))}
        <G n="head" b={b} p={[0, 0.58, 0.04]} r={[-0.45, 0, 0]}>
          <M geo={SPH} c={HRS_H} p={[0, 0.06, 0.1]} s={[0.52, 0.52, 0.62]} cast />
          <M geo={SPH} c="#d7a27a" p={[0, -0.05, 0.4]} s={[0.4, 0.34, 0.42]} />
          <M geo={SPH_LO} c="#5a2e18" p={[0.09, 0.0, 0.6]} s={[0.06, 0.07, 0.03]} />
          <M geo={SPH_LO} c="#5a2e18" p={[-0.09, 0.0, 0.6]} s={[0.06, 0.07, 0.03]} />
          <M geo={smileArc} m={bmat('#5a2e18')} p={[0, -0.13, 0.55]} r={[0.5, 0, Math.PI]} />
          <M geo={limbGeo(0.04, 0.03, 0.22, 10)} c="#ffffff" p={[0, 0.3, 0.3]} r={[1.2, 0, 0]} />
          <M geo={SPH} c={MANE} p={[0, 0.32, 0.12]} s={[0.2, 0.14, 0.2]} />
          {[1, -1].map((k) => (
            <G key={k} n={k > 0 ? 'earL' : 'earR'} b={b} p={[k * 0.14, 0.27, 0.0]} r={[0, 0, -k * 0.2]}>
              <M geo={earCone} c={HRS_H} s={[0.75, 0.9, 0.55]} />
            </G>
          ))}
          <Eyes b={b} y={0.13} z={0.27} dx={0.17} s={0.1} ry={0.5} />
        </G>
      </G>
      <G p={[0, 1.02, -0.62]}>
        <Chain b={b} n={3} len={0.24} r0={0.09} r1={0.06} c={MANE} rots={[[0.7, 0, 0], [-0.25, 0, 0], [-0.2, 0, 0]]} tipC={MANE} tipS={0.13} />
      </G>
    </G>
  );
}
const horseAnim: Anim = (R, t, _dt, s) => {
  breathe(R.torso, t, 0.02, 1.5);
  blink(R, t, s.seed);
  const cyc = (t + s.seed) % 6;
  const lift = bump(cyc, 3.5, 4.3);
  const stomp = cyc > 4.25 && cyc < 4.5 ? Math.sin(((cyc - 4.25) / 0.25) * Math.PI) : 0;
  rot(R.legFR, -0.75 * lift, 0, 0);
  mov(R.body, 0, -0.02 * stomp, 0);
  const toss = bump((t + s.seed * 2) % 9, 0, 1.2);
  rot(R.neck, -0.25 * toss + 0.04 * Math.sin(t * 1.2), 0.12 * Math.sin(t * 0.5), 0);
  rot(R.head, 0.15 * toss, 0.1 * Math.sin(t * 0.7), 0.05 * Math.sin(t * 0.9));
  for (let i = 0; i < 5; i++) rot(R['m' + i], 0, 0, 0.12 * Math.sin(t * 2 - i * 0.7) + 0.3 * toss * Math.sin(t * 12 - i));
  earTwitch(R, t, s.seed, 0.4);
  tailWave(R, 3, t, 0.35, 0.08, 1.9, 0.7);
};

// ═════════════════════ 7 MÙI — dê ═════════════════════
const WOOL = '#f3efe6';
const GHorn: V3[] = [[0, 0, 0], [0.07, 0.12, -0.08], [0.18, 0.14, -0.18], [0.27, 0.03, -0.16], [0.25, -0.09, -0.05], [0.16, -0.08, 0.02]];
function Goat({ b }: { b: Binder }) {
  const puffs: V3[] = [[0.25, 0.25, 0.3], [-0.25, 0.25, 0.3], [0.3, 0.28, -0.2], [-0.3, 0.28, -0.2], [0, 0.38, 0.05], [0, 0.3, -0.4], [0.38, 0.0, 0.05], [-0.38, 0.0, 0.05]];
  return (
    <G n="body" b={b}>
      <G n="torso" b={b} p={[0, 0.74, 0]}>
        <M geo={SPH} c={WOOL} s={[0.92, 0.78, 1.08]} cast />
        {puffs.map((p, i) => (
          <M key={i} geo={SPH} c={i % 2 ? WOOL : '#f8f5ee'} p={p} s={0.42} />
        ))}
      </G>
      <Leg b={b} n="legFL" p={[0.26, 0.45, 0.32]} len={0.36} r={0.075} c="#d9d0bd" paw="#444" />
      <Leg b={b} n="legFR" p={[-0.26, 0.45, 0.32]} len={0.36} r={0.075} c="#d9d0bd" paw="#444" />
      <Leg b={b} n="legBL" p={[0.26, 0.45, -0.32]} len={0.36} r={0.075} c="#d9d0bd" paw="#444" />
      <Leg b={b} n="legBR" p={[-0.26, 0.45, -0.32]} len={0.36} r={0.075} c="#d9d0bd" paw="#444" />
      <G n="head" b={b} p={[0, 1.04, 0.52]}>
        <M geo={SPH} c="#fbf8f0" p={[0, 0.1, 0.1]} s={[0.54, 0.56, 0.6]} cast />
        <G n="jaw" b={b} p={[0, -0.04, 0.36]}>
          <M geo={SPH} c="#efe3d3" s={[0.32, 0.27, 0.3]} />
          <M geo={SPH_LO} c="#7d5a4a" p={[0, 0.05, 0.14]} s={[0.08, 0.05, 0.04]} />
          <M geo={taperTube('goat-beard', [[0, 0, 0], [0, -0.1, 0.02], [0, -0.2, -0.02]], 0.04, 0.008, 10, 8)} c="#ffffff" p={[0, -0.1, 0.02]} />
        </G>
        <M geo={SPH} c={WOOL} p={[0, 0.36, 0.06]} s={[0.42, 0.24, 0.36]} />
        <M geo={taperTube('goat-horn', GHorn, 0.055, 0.015, 24, 10)} c="#cdbb97" p={[0.12, 0.33, 0.02]} o={{ rough: 0.5 }} />
        <M geo={taperTube('goat-horn-m', mirror(GHorn), 0.055, 0.015, 24, 10)} c="#cdbb97" p={[-0.12, 0.33, 0.02]} o={{ rough: 0.5 }} />
        {[1, -1].map((k) => (
          <G key={k} n={k > 0 ? 'earL' : 'earR'} b={b} p={[k * 0.25, 0.14, 0.06]} r={[0, 0, -k * 0.5]}>
            <M geo={SPH} c="#efe3d3" p={[k * 0.12, 0, 0]} s={[0.3, 0.1, 0.15]} />
          </G>
        ))}
        <M geo={SPH_LO} m={bmat('#ffb3c1', 0.6)} p={[0.18, 0.04, 0.3]} s={[0.09, 0.05, 0.04]} />
        <M geo={SPH_LO} m={bmat('#ffb3c1', 0.6)} p={[-0.18, 0.04, 0.3]} s={[0.09, 0.05, 0.04]} />
        <Eyes b={b} y={0.15} z={0.36} dx={0.15} s={0.1} />
      </G>
      <G n="t0" b={b} p={[0, 0.9, -0.58]}>
        <M geo={SPH} c={WOOL} s={0.22} />
      </G>
    </G>
  );
}
const goatAnim: Anim = (R, t, _dt, s) => {
  breathe(R.torso, t, 0.02, 1.7);
  blink(R, t, s.seed);
  const chew = Math.sin(t * 6);
  rot(R.jaw, 0.03 * Math.abs(chew), 0, 0.08 * chew);
  const cyc = (t + s.seed) % 7;
  const shake = cyc > 4 && cyc < 5.4 ? Math.sin((cyc - 4) * 16) * (1 - (cyc - 4) / 1.4) : 0;
  rot(R.head, 0.04 * Math.sin(t * 1.1), 0.45 * shake + 0.12 * Math.sin(t * 0.5), 0.15 * shake);
  rot(R.earL, 0, 0, 0.35 * shake + 0.1 * Math.sin(t * 1.3));
  rot(R.earR, 0, 0, 0.35 * shake - 0.1 * Math.sin(t * 1.3));
  rot(R.t0, 0, 0.4 * Math.sin(t * 9) * pulse(t, 3, 1, s.seed), 0);
};

// ═════════════════════ 8 THÂN — khỉ ═════════════════════
const MNK = '#a9744a';
const MNK_F = '#f0d3ad';
const banana: V3[] = [[0, 0, 0], [0.06, 0.1, 0.0], [0.08, 0.22, 0.02], [0.04, 0.32, 0.04]];
function Monkey({ b }: { b: Binder }) {
  return (
    <G n="body" b={b}>
      <G n="torso" b={b} p={[0, 0.5, 0]}>
        <M geo={SPH} c={MNK} s={[0.72, 0.82, 0.66]} cast />
        <M geo={SPH} c={MNK_F} p={[0, -0.03, 0.2]} s={[0.48, 0.56, 0.3]} />
      </G>
      {/* chân ngồi co */}
      {[1, -1].map((k) => (
        <group key={k}>
          <M geo={SPH} c={MNK} p={[k * 0.22, 0.27, 0.22]} s={[0.24, 0.24, 0.34]} />
          <M geo={SPH} c={MNK_F} p={[k * 0.24, 0.06, 0.42]} s={[0.18, 0.11, 0.26]} />
        </group>
      ))}
      {/* tay trái (gãi đầu) */}
      <G n="armL" b={b} p={[0.3, 0.76, 0.02]} r={[0, 0, 0.35]}>
        <M geo={limbGeo(0.07, 0.06, 0.24, 12)} c={MNK} />
        <G n="foreL" b={b} p={[0, -0.24, 0]} r={[-0.6, 0, 0]}>
          <M geo={limbGeo(0.06, 0.055, 0.22, 12)} c={MNK} />
          <M geo={SPH} c={MNK_F} p={[0, -0.27, 0]} s={0.13} />
        </G>
      </G>
      {/* tay phải cầm chuối */}
      <G n="armR" b={b} p={[-0.3, 0.76, 0.02]} r={[-0.5, 0, -0.35]}>
        <M geo={limbGeo(0.07, 0.06, 0.24, 12)} c={MNK} />
        <G n="foreR" b={b} p={[0, -0.24, 0]} r={[-1.2, 0, 0]}>
          <M geo={limbGeo(0.06, 0.055, 0.22, 12)} c={MNK} />
          <M geo={SPH} c={MNK_F} p={[0, -0.27, 0]} s={0.13} />
          <M geo={taperTube('banana', banana, 0.045, 0.02, 16, 10)} c="#ffe135" p={[0.0, -0.3, 0.04]} r={[0.4, 0, 0.3]} o={{ rough: 0.5 }} />
        </G>
      </G>
      <G n="head" b={b} p={[0, 0.94, 0.04]}>
        <M geo={SPH} c={MNK} p={[0, 0.2, 0]} s={[0.7, 0.66, 0.64]} cast />
        <M geo={SPH} c={MNK_F} p={[0.08, 0.2, 0.18]} s={[0.26, 0.3, 0.28]} />
        <M geo={SPH} c={MNK_F} p={[-0.08, 0.2, 0.18]} s={[0.26, 0.3, 0.28]} />
        <M geo={SPH} c={MNK_F} p={[0, 0.07, 0.24]} s={[0.36, 0.24, 0.24]} />
        <M geo={SPH_LO} c="#5a3b22" p={[0.03, 0.11, 0.36]} s={0.03} />
        <M geo={SPH_LO} c="#5a3b22" p={[-0.03, 0.11, 0.36]} s={0.03} />
        <M geo={smileArc} m={bmat('#6b3f22')} p={[0, 0.05, 0.355]} r={[0.2, 0, Math.PI]} s={0.9} />
        {[1, -1].map((k) => (
          <G key={k} n={k > 0 ? 'earL' : 'earR'} b={b} p={[k * 0.35, 0.2, 0]}>
            <M geo={SPH} c={MNK} s={[0.1, 0.26, 0.26]} />
            <M geo={SPH} c={MNK_F} p={[k * 0.02, 0, 0.02]} s={[0.07, 0.18, 0.18]} />
          </G>
        ))}
        <M geo={taperTube('mnk-tuft', [[0, 0, 0], [0.02, 0.08, 0.02], [0.07, 0.13, 0.05]], 0.05, 0.01, 10, 8)} c={MNK} p={[0, 0.5, 0.02]} />
        <Eyes b={b} y={0.23} z={0.31} dx={0.085} s={0.085} ry={0.2} />
      </G>
      <G p={[0, 0.22, -0.3]}>
        <Chain b={b} n={5} len={0.18} r0={0.05} r1={0.035} c={MNK} rots={[[1.6, 0, 0], [-0.3, 0, 0], [-0.6, 0, 0], [-0.8, 0, 0], [-0.9, 0, 0]]} />
      </G>
    </G>
  );
}
const monkeyAnim: Anim = (R, t, _dt, s) => {
  breathe(R.torso, t, 0.025, 2.0);
  blink(R, t, s.seed);
  const cyc = (t + s.seed) % 7;
  const sc = bump(cyc, 3.5, 6.5);
  const scr = sc > 0.7 ? Math.sin(t * 18) : 0;
  // vung tay ↔ đưa lên gãi đầu
  rot(R.armL, -0.35 * sc + 0.25 * Math.sin(t * 2.2) * (1 - sc), 0, 2.3 * sc + 0.1 * Math.sin(t * 2.2) * (1 - sc));
  rot(R.foreL, -1.5 * sc - 0.2 * scr * sc, 0, 0.2 * scr * sc);
  // ăn chuối
  const eat = bump((t + s.seed * 3) % 5, 0, 1.6);
  rot(R.armR, -0.4 * eat, 0, 0);
  rot(R.foreR, -0.5 * eat, 0, 0);
  rot(R.head, 0.1 * eat + 0.12 * sc, 0.25 * Math.sin(t * 0.8) * (1 - sc), -0.2 * sc + 0.08 * Math.sin(t * 1.1));
  earTwitch(R, t, s.seed, 0.3, 'x');
  for (let i = 0; i < 5; i++) rot(R['t' + i], 0.15 * Math.sin(t * 1.5 - i * 0.6), 0.2 * Math.sin(t * 1.2 - i * 0.7), 0);
};

// ═════════════════════ 9 DẬU — gà trống ═════════════════════
const RST = '#e0572f';
const RST_B = '#f6c28b';
const COMB = '#d32f2f';
const feather = (key: string, k: number) =>
  taperTube(key, [[0, 0, 0], [k * 0.02, 0.22, -0.16], [k * 0.05, 0.48, -0.14], [k * 0.07, 0.6, 0.02]], 0.075, 0.018, 20, 10);
function Rooster({ b }: { b: Binder }) {
  const beak = latheC('rst-beak', [[0, -0.02], [0.07, -0.02], [0.06, 0.04], [0.03, 0.1], [0, 0.14]], 14);
  return (
    <G n="body" b={b}>
      {[1, -1].map((k) => (
        <group key={k} position={[k * 0.15, 0.42, 0]}>
          <M geo={limbGeo(0.04, 0.035, 0.36, 10)} c="#ffb300" />
          <M geo={limbGeo(0.03, 0.02, 0.14, 8)} c="#ffb300" p={[0, -0.38, 0]} r={[-1.45, 0, 0]} />
          <M geo={limbGeo(0.03, 0.02, 0.12, 8)} c="#ffb300" p={[0, -0.38, 0]} r={[-1.45, 0.6, 0]} />
          <M geo={limbGeo(0.03, 0.02, 0.12, 8)} c="#ffb300" p={[0, -0.38, 0]} r={[-1.45, -0.6, 0]} />
        </group>
      ))}
      <G n="pitch" b={b} p={[0, 0.48, 0]}>
        <G n="torso" b={b} p={[0, 0.28, 0]}>
          <M geo={SPH} c={RST} s={[0.74, 0.7, 0.86]} cast />
          <M geo={SPH} c={RST_B} p={[0, -0.06, 0.24]} s={[0.5, 0.5, 0.4]} />
        </G>
        {[1, -1].map((k) => (
          <G key={k} n={k > 0 ? 'wingL' : 'wingR'} b={b} p={[k * 0.34, 0.36, -0.02]} r={[0.25, 0, 0]}>
            <M geo={SPH} c="#c94a22" p={[0, -0.04, -0.06]} s={[0.14, 0.42, 0.6]} />
          </G>
        ))}
        <G n="tail" b={b} p={[0, 0.42, -0.34]}>
          <M geo={feather('rst-f1', 0)} c="#2e7d32" o={{ rough: 0.35 }} />
          <M geo={feather('rst-f2', 1)} c="#1e88e5" r={[0, 0.5, 0.25]} o={{ rough: 0.35 }} />
          <M geo={feather('rst-f3', -1)} c="#ff9800" r={[0, -0.5, -0.25]} o={{ rough: 0.35 }} />
        </G>
        <G n="head" b={b} p={[0, 0.62, 0.28]}>
          <M geo={SPH} c={RST} p={[0, 0.12, 0.04]} s={[0.48, 0.5, 0.48]} cast />
          {([[0, 0.42, 0.08, 0.17], [0, 0.4, -0.06, 0.15], [0, 0.38, 0.2, 0.13]] as [number, number, number, number][]).map(([x, y, z, sz], i) => (
            <M key={i} geo={SPH} c={COMB} p={[x, y, z]} s={[sz * 0.6, sz, sz]} />
          ))}
          <G n="beakU" b={b} p={[0, 0.13, 0.26]} r={[Math.PI / 2 - 0.1, 0, 0]}>
            <M geo={beak} c="#ffb300" s={[1, 1, 0.7]} o={{ rough: 0.4 }} />
          </G>
          <G n="beakL" b={b} p={[0, 0.09, 0.26]} r={[Math.PI / 2 + 0.15, 0, 0]}>
            <M geo={beak} c="#f39c00" s={[0.8, 0.7, 0.5]} />
          </G>
          <M geo={SPH} c={COMB} p={[0, -0.03, 0.24]} s={[0.1, 0.18, 0.1]} />
          <Eyes b={b} y={0.2} z={0.21} dx={0.15} s={0.09} ry={0.6} />
        </G>
      </G>
    </G>
  );
}
const roosterAnim: Anim = (R, t, _dt, s) => {
  breathe(R.torso, t, 0.025, 2.2);
  blink(R, t, s.seed);
  const cyc = (t + s.seed) % 9;
  const peck = cyc > 1 && cyc < 2.4 ? Math.max(0, Math.sin((cyc - 1) * Math.PI * 2 / 0.7)) : 0;
  const crow = bump(cyc, 5, 7.2);
  const crowOpen = cyc > 5.6 && cyc < 6.8 ? 1 : 0;
  rot(R.pitch, 0.55 * peck - 0.18 * crow, 0, 0);
  rot(R.head, 0.5 * peck - 0.55 * crow + 0.05 * Math.sin(t * 2.3), 0.3 * Math.sin(t * 0.9) * (1 - crow), 0);
  rot(R.beakL, 0.45 * crowOpen * (0.7 + 0.3 * Math.sin(t * 25)), 0, 0);
  rot(R.wingL, 0, 0, 0.35 * crow * Math.abs(Math.sin(t * 9)));
  rot(R.wingR, 0, 0, -0.35 * crow * Math.abs(Math.sin(t * 9)));
  rot(R.tail, 0.05 * Math.sin(t * 1.6), 0.12 * Math.sin(t * 1.2), 0);
};

// ═════════════════════ 10 TUẤT — chó ═════════════════════
const DOG = '#c9a06b';
const DOG_D = '#7a5230';
const DOG_L = '#efd9b4';
function Dog({ b }: { b: Binder }) {
  return (
    <G n="body" b={b}>
      <G n="torso" b={b} p={[0, 0.5, -0.02]}>
        <M geo={SPH} c={DOG} s={[0.74, 0.86, 0.74]} cast />
        <M geo={SPH} c={DOG_L} p={[0, 0.06, 0.22]} s={[0.48, 0.56, 0.34]} />
        <M geo={SPH} c={DOG_D} p={[0, 0.2, -0.2]} s={[0.56, 0.4, 0.4]} />
      </G>
      <M geo={SPH} c={DOG} p={[0.25, 0.2, -0.05]} s={[0.32, 0.32, 0.46]} />
      <M geo={SPH} c={DOG} p={[-0.25, 0.2, -0.05]} s={[0.32, 0.32, 0.46]} />
      <Leg b={b} n="legFL" p={[0.15, 0.6, 0.2]} len={0.46} r={0.08} c={DOG} paw={DOG_L} pawS={[0.18, 0.12, 0.22]} />
      <Leg b={b} n="legFR" p={[-0.15, 0.6, 0.2]} len={0.46} r={0.08} c={DOG} paw={DOG_L} pawS={[0.18, 0.12, 0.22]} />
      <G n="head" b={b} p={[0, 0.98, 0.1]}>
        <M geo={SPH} c={DOG} p={[0, 0.15, 0.04]} s={[0.72, 0.66, 0.66]} cast />
        <M geo={SPH} c={DOG_L} p={[0, 0.0, 0.32]} s={[0.38, 0.28, 0.36]} />
        <M geo={SPH} c="#1a1a1a" p={[0, 0.07, 0.5]} s={[0.13, 0.09, 0.08]} o={{ rough: 0.25 }} />
        <M geo={smileArc} m={bmat('#4a3020')} p={[0, -0.04, 0.47]} r={[0.4, 0, Math.PI]} s={1.1} />
        <G n="tongue" b={b} p={[0, -0.08, 0.44]}>
          <M geo={SPH} c="#ff7c95" p={[0, -0.04, 0.02]} s={[0.1, 0.05, 0.14]} r={[0.6, 0, 0]} />
        </G>
        {[1, -1].map((k) => (
          <G key={k} n={k > 0 ? 'earL' : 'earR'} b={b} p={[k * 0.29, 0.36, 0.0]} r={[0, 0, k * 0.35]}>
            <M geo={SPH} c={DOG_D} p={[0, -0.17, 0]} s={[0.15, 0.4, 0.22]} />
          </G>
        ))}
        <M geo={SPH_LO} c={DOG_D} p={[0.11, 0.34, 0.31]} s={[0.07, 0.03, 0.03]} />
        <M geo={SPH_LO} c={DOG_D} p={[-0.11, 0.34, 0.31]} s={[0.07, 0.03, 0.03]} />
        <Eyes b={b} y={0.2} z={0.32} dx={0.14} s={0.1} />
      </G>
      <G p={[0, 0.28, -0.38]}>
        <Chain b={b} n={2} len={0.2} r0={0.06} r1={0.05} c={DOG} rots={[[2.4, 0, 0], [-0.4, 0, 0]]} tipC={DOG_L} tipS={0.11} />
      </G>
    </G>
  );
}
const dogAnim: Anim = (R, t, _dt, s) => {
  const pant = Math.sin(t * 9);
  scl(R.torso, 1 + 0.02 * pant, 1 + 0.015 * pant, 1 + 0.03 * pant);
  blink(R, t, s.seed);
  scl(R.tongue, 1, 1 + 0.15 * pant, 1 + 0.1 * pant);
  rot(R.tongue, 0.1 * pant, 0, 0);
  const wagBurst = 0.4 + 0.6 * (pulse(t, 4, 2.5, s.seed) > 0 ? 1 : 0);
  rot(R.t0, 0, 0, 0.6 * Math.sin(t * 15) * wagBurst);
  rot(R.t1, 0, 0, 0.4 * Math.sin(t * 15 - 0.8) * wagBurst);
  const tilt = bump((t + s.seed) % 6, 2, 4);
  rot(R.head, 0.04 * pant, 0.15 * Math.sin(t * 0.6), 0.32 * tilt);
  rot(R.earL, 0.05 * pant, 0, 0.15 * tilt + 0.08 * Math.sin(t * 2));
  rot(R.earR, 0.05 * pant, 0, 0.15 * tilt - 0.08 * Math.sin(t * 2));
};

// ═════════════════════ 11 HỢI — lợn ═════════════════════
const PIG = '#f4a6b7';
const PIG_H = '#f7b5c3';
const PIG_S = '#e98aa2';
function Pig({ b }: { b: Binder }) {
  const helix: V3[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 3;
    helix.push([Math.cos(a) * 0.07, Math.sin(a) * 0.07, -i * 0.018]);
  }
  const snout = latheC('pig-snout', [[0, -0.07], [0.15, -0.07], [0.17, -0.05], [0.17, 0.05], [0.15, 0.07], [0, 0.07]], 24);
  const earG = latheC('pig-ear', [[0, 0], [0.13, 0], [0.12, 0.05], [0.07, 0.15], [0, 0.2]], 18);
  return (
    <G n="body" b={b}>
      <G n="hop" b={b}>
        <G n="torso" b={b} p={[0, 0.62, 0]}>
          <M geo={SPH} c={PIG} s={[1.0, 0.88, 1.1]} cast />
          <M geo={SPH} c={PIG_H} p={[0, -0.12, 0.1]} s={[0.7, 0.55, 0.8]} />
        </G>
        <Leg b={b} n="legFL" p={[0.3, 0.32, 0.3]} len={0.18} r={0.11} c={PIG_S} paw="#c06a83" />
        <Leg b={b} n="legFR" p={[-0.3, 0.32, 0.3]} len={0.18} r={0.11} c={PIG_S} paw="#c06a83" />
        <Leg b={b} n="legBL" p={[0.3, 0.32, -0.3]} len={0.18} r={0.11} c={PIG_S} paw="#c06a83" />
        <Leg b={b} n="legBR" p={[-0.3, 0.32, -0.3]} len={0.18} r={0.11} c={PIG_S} paw="#c06a83" />
        <G n="head" b={b} p={[0, 0.92, 0.5]}>
          <M geo={SPH} c={PIG_H} p={[0, 0.1, 0.08]} s={[0.8, 0.72, 0.7]} cast />
          <G n="snout" b={b} p={[0, 0.02, 0.44]}>
            <M geo={snout} c={PIG_S} r={[Math.PI / 2, 0, 0]} />
            <M geo={SPH_LO} c="#8a3b52" p={[0.055, 0, 0.07]} s={[0.05, 0.07, 0.03]} />
            <M geo={SPH_LO} c="#8a3b52" p={[-0.055, 0, 0.07]} s={[0.05, 0.07, 0.03]} />
          </G>
          <M geo={smileArc} m={bmat('#8a3b52')} p={[0, -0.12, 0.4]} r={[0.5, 0, Math.PI]} s={1.2} />
          {[1, -1].map((k) => (
            <G key={k} n={k > 0 ? 'earL' : 'earR'} b={b} p={[k * 0.26, 0.4, 0.1]} r={[0.7, 0, -k * 0.45]}>
              <M geo={earG} c={PIG} s={[1, 1, 0.45]} />
            </G>
          ))}
          <M geo={SPH_LO} m={bmat('#ff7f9a', 0.6)} p={[0.25, 0.0, 0.32]} s={[0.11, 0.07, 0.04]} />
          <M geo={SPH_LO} m={bmat('#ff7f9a', 0.6)} p={[-0.25, 0.0, 0.32]} s={[0.11, 0.07, 0.04]} />
          <Eyes b={b} y={0.2} z={0.4} dx={0.19} s={0.1} />
        </G>
        <G n="t0" b={b} p={[0, 0.72, -0.55]}>
          <M geo={taperTube('pig-tail', helix, 0.028, 0.015, 30, 8)} c={PIG_S} />
        </G>
      </G>
    </G>
  );
}
const pigAnim: Anim = (R, t, _dt, s) => {
  breathe(R.torso, t, 0.025, 1.8);
  blink(R, t, s.seed);
  const sn = pulse(t, 2.2, 0.8, s.seed);
  scl(R.snout, 1 + 0.08 * sn * Math.sin(t * 25), 1 + 0.08 * sn * Math.cos(t * 25), 1);
  rot(R.snout, 0, 0, 0.12 * sn * Math.sin(t * 18));
  const hop = (t + s.seed) % 6;
  const h = hop < 0.9 ? Math.abs(Math.sin((hop / 0.9) * Math.PI * 2)) : 0;
  mov(R.hop, 0, 0.12 * h, 0);
  rot(R.head, 0.05 * Math.sin(t * 1.3) - 0.1 * h, 0.15 * Math.sin(t * 0.5), 0.05 * Math.sin(t * 0.9));
  rot(R.t0, 0, 0, t * 3);
  const flap = pulse(t, 3.4, 0.3, s.seed);
  rot(R.earL, -0.4 * flap, 0, 0);
  rot(R.earR, -0.4 * pulse(t, 3.4, 0.3, s.seed + 0.4), 0, 0);
};

const BODIES = [Rat, Ox, Tiger, Cat, Dragon, Snake, Horse, Goat, Monkey, Rooster, Dog, Pig];
const ANIMS: Anim[] = [ratAnim, oxAnim, tigerAnim, catAnim, dragonAnim, snakeAnim, horseAnim, goatAnim, monkeyAnim, roosterAnim, dogAnim, pigAnim];

/** Một con giáp có hoạt ảnh. idx 0..11 (Tý → Hợi). Gốc ở chân, nhìn về +Z. */
export function ZodiacAnimal({ idx, speed = 1 }: { idx: number; speed?: number }) {
  const i = ((idx % 12) + 12) % 12;
  const rig = useMemo(makeRig, []);
  const st = useMemo<St>(() => ({ t: i * 1.37, seed: i * 0.73 + Math.random() * 0.4, a: 0, b: 0 }), [i]);
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05) * speed;
    st.t += dt;
    ANIMS[i](rig.refs, st.t, dt, st);
  });
  const Body = BODIES[i];
  return <Body b={rig.bind} />;
}
