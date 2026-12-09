import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, type Group } from 'three';
import { CHI, HANH } from '@xemmenh/core';
import { useGame } from '../store';
import { playerState } from '../player/playerState';
import { TextSprite } from '../ui3d/TextSprite';
import { ZodiacAnimal } from '../characters/zodiac';
import { FarLOD } from '../perf/merge';
import { LOW } from '../quality';
import { M, SPH, angDiff, bump, clamp, cmat, damp, shade } from '../characters/kit';

const HOVER = 0.55; // chân thú cưng cách mặt đất (m)
const PET_SCALE = 0.4;
const FOLLOW_BACK = 1.8; // đi sau người chơi (m)
const FOLLOW_SIDE = 0.9; // lệch sang bên (m)
const BUBBLE_MS = 4000;

const EXTRA_LINES = [
  'Đi chậm thôi, tui theo không kịp!',
  'Bạn đi đâu vậy? Cho tui theo với nha.',
  'Nhặt được ngọc chưa? Tui biết nó nằm đâu đó, hehe.',
  'Xin quẻ chưa? Quẻ hôm nay nghe hên lắm đó!',
  'Đứng nắng lâu quá, đi tiếp đi, tui khô queo rồi.',
  'Nhớ uống nước nha, sân đình nóng lắm.',
];

/** Ngắt dòng theo số ký tự để bong bóng không quá rộng */
function wrap(text: string, maxChars = 18): string {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > maxChars) {
      lines.push(cur);
      cur = w;
    } else {
      cur = cur ? cur + ' ' + w : w;
    }
  }
  if (cur) lines.push(cur);
  return lines.join('\n');
}

/** Thú cưng con giáp: phiên bản chibi nhỏ của con giáp người chơi, cưỡi đám mây linh khí. Chỉ render khi có lá số. */
export function Pet() {
  const chi = useGame((s) => s.reading?.year.chi.index ?? -1);
  if (chi < 0) return null;
  return <PetInner key={chi} chi={chi} />;
}

function PetInner({ chi }: { chi: number }) {
  const info = CHI[chi];
  const color = HANH[info.hanh].color;

  const groupRef = useRef<Group>(null);
  const tiltRef = useRef<Group>(null);
  const cloudRef = useRef<Group>(null);
  const pos = useMemo(() => new Vector3(), []);
  const S = useMemo(
    () => ({
      started: false,
      hop: -1, // <0: không nhảy
      wasMoving: false,
      t: 0,
      yaw: 0,
      vx: 0,
      vz: 0,
      spin: -1,
      lastEmoteAt: useGame.getState().emote?.at ?? 0,
    }),
    [],
  );
  const [bubble, setBubble] = useState<string | null>(null);

  // bong bóng lời thoại: cứ 20–30 s hiện 4 s
  useEffect(() => {
    let lineIdx = 0;
    const lines = [info.joke, ...EXTRA_LINES];
    let showTimer: ReturnType<typeof setTimeout> | undefined;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      showTimer = setTimeout(() => {
        setBubble(wrap(lines[lineIdx % lines.length]));
        lineIdx++;
        hideTimer = setTimeout(() => {
          setBubble(null);
          schedule();
        }, BUBBLE_MS);
      }, 20000 + Math.random() * 10000);
    };
    schedule();
    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, [info.joke]);

  useFrame((_, rawDt) => {
    const g = groupRef.current;
    const tilt = tiltRef.current;
    if (!g || !tilt) return;
    const dt = Math.min(rawDt, 0.05);
    S.t += dt;
    const t = S.t;
    const p = playerState.pos;
    const rot = playerState.rotY;
    const fx = Math.sin(rot);
    const fz = Math.cos(rot);
    // vị trí mong muốn: phía sau và lệch một bên so với người chơi
    const tx = p.x - fx * FOLLOW_BACK + fz * FOLLOW_SIDE;
    const tz = p.z - fz * FOLLOW_BACK - fx * FOLLOW_SIDE;
    const ty = p.y - 0.9 + HOVER;

    if (!S.started || pos.distanceToSquared(p) > 30 * 30) {
      pos.set(tx, ty, tz);
      S.started = true;
    }
    const a = damp(4, dt);
    const ox = pos.x;
    const oz = pos.z;
    pos.x += (tx - pos.x) * a;
    pos.z += (tz - pos.z) * a;
    pos.y += (ty - pos.y) * damp(6, dt);
    S.vx += ((pos.x - ox) / dt - S.vx) * damp(8, dt);
    S.vz += ((pos.z - oz) / dt - S.vz) * damp(8, dt);
    const spd = Math.hypot(S.vx, S.vz);

    // nhảy nhẹ khi người chơi vừa dừng lại
    const moving = playerState.speed > 0.1;
    if (S.wasMoving && !moving) S.hop = 0;
    S.wasMoving = moving;
    // người chơi thả emote → xoay vòng vui sướng
    const em = useGame.getState().emote;
    if (em && em.at !== S.lastEmoteAt) {
      S.lastEmoteAt = em.at;
      S.spin = 0;
      S.hop = 0;
    }
    let hopY = 0;
    let squash = 0;
    if (S.hop >= 0) {
      S.hop += dt;
      const k = S.hop / 0.65;
      if (k >= 1) S.hop = -1;
      else {
        hopY = Math.sin(k * Math.PI) * 0.4;
        squash = bump(k, 0, 0.15) * 0.18 - Math.sin(k * Math.PI) * 0.1 + bump(k, 0.85, 1) * 0.15;
      }
    }
    let spinA = 0;
    if (S.spin >= 0) {
      S.spin += dt;
      const k = clamp(S.spin / 0.9, 0, 1);
      spinA = (k * k * (3 - 2 * k)) * Math.PI * 2;
      if (k >= 1) {
        S.spin = -1;
        spinA = 0;
      }
    }
    // nhún theo điệu nhảy của chủ
    const danceBob = playerState.dancing ? Math.abs(Math.sin(t * 5.2)) * 0.15 : 0;

    const bobY = Math.sin(t * 2.6) * 0.07;
    g.position.set(pos.x, pos.y + bobY + hopY + danceBob, pos.z);

    // hướng: bay nhanh → nhìn theo hướng bay; chậm → quay về phía người chơi
    const lookP = Math.atan2(p.x - pos.x, p.z - pos.z);
    const lookV = Math.atan2(S.vx, S.vz);
    const wantYaw = spd > 1.2 ? lookV : lookP;
    S.yaw += angDiff(S.yaw, wantYaw) * damp(spd > 1.2 ? 6 : 4, dt);
    g.rotation.y = S.yaw;
    // nghiêng về phía trước khi bay, lắc nhẹ khi lơ lửng
    tilt.rotation.set(clamp(spd * 0.06, 0, 0.35) + Math.sin(t * 2.6 + 1) * 0.04, spinA, Math.sin(t * 1.7) * 0.05);
    tilt.scale.set(PET_SCALE * (1 + squash * 0.5), PET_SCALE * (1 - squash), PET_SCALE * (1 + squash * 0.5));
    if (cloudRef.current) {
      cloudRef.current.rotation.y = t * 0.8;
      const cs = 1 + Math.sin(t * 2.6) * 0.06;
      cloudRef.current.scale.set(cs, 1, cs);
      cloudRef.current.position.y = -bobY * 0.6 - hopY * 0.7;
    }
  });

  const cloudM = cmat(shade(color, 0.7), { rough: 0.9, emissive: color, ei: 0.25, opacity: 0.85 });
  const cloudM2 = cmat('#ffffff', { rough: 0.9, emissive: shade(color, 0.5), ei: 0.2, opacity: 0.85 });

  return (
    <group ref={groupRef}>
      {/* đám mây linh khí dưới chân */}
      <group ref={cloudRef}>
        <M geo={SPH} m={cloudM} p={[0, -0.04, 0]} s={[0.5, 0.14, 0.45]} />
        <M geo={SPH} m={cloudM2} p={[0.18, 0.0, 0.06]} s={[0.24, 0.16, 0.22]} />
        <M geo={SPH} m={cloudM2} p={[-0.17, 0.0, -0.05]} s={[0.26, 0.16, 0.24]} />
        <M geo={SPH} m={cloudM2} p={[0.02, 0.01, -0.18]} s={[0.22, 0.14, 0.2]} />
      </group>
      <group ref={tiltRef} scale={PET_SCALE}>
        {LOW ? (
          <FarLOD far={0}>
            <ZodiacAnimal idx={chi} speed={1.3} />
          </FarLOD>
        ) : (
          <ZodiacAnimal idx={chi} speed={1.3} />
        )}
      </group>
      {bubble && (
        <TextSprite
          text={bubble}
          height={0.2}
          color="#333"
          background="rgba(255,255,255,0.93)"
          fontWeight={600}
          padding={0.4}
          position={[0, 1.15, 0]}
        />
      )}
    </group>
  );
}
