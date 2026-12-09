import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { DoubleSide, type Group } from 'three';
import { dailyFortune, HANH, type HanhKey } from '@xemmenh/core';
import { LAYOUT } from '../layout';
import { useGame } from '../store';
import { Interactable } from '../interact/Interactable';
import { TextSprite } from '../ui3d/TextSprite';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CurvedRoof } from '../zones/softRoof';
import { cachedLathe, columnGeo, pedestalGeo } from '../zones/softGeo';

const SHAKE_TIME = 1.2; // giây
const BASE = 0.4; // độ cao mặt bục đá
const CUP_POS: [number, number, number] = [0, BASE + 1.05, -0.1]; // ống xăm, local trên bàn thờ
const STICK_COUNT = 7;

const baseGeo = new RoundedBoxGeometry(3.4, BASE, 3.4, 5, 0.18);
const plateGeo = new RoundedBoxGeometry(2.9, 0.1, 2.9, 4, 0.045);
const altarGeo = new RoundedBoxGeometry(2.0, 0.9, 0.8, 5, 0.14);
const neckGeo = new RoundedBoxGeometry(1.3, 0.7, 1.3, 5, 0.2);
const censerGeo = cachedLathe('censer', () => [[0, 0], [0.12, 0], [0.18, 0.08], [0.22, 0.2], [0.19, 0.3], [0.23, 0.34], [0.0, 0.32]], 24);

const LEVEL_COLOR: Record<string, string> = {
  'Đại Cát': '#f5b400',
  Cát: '#2e9e4f',
  Bình: '#2f6fd6',
  'Tiểu Hung': '#7a7a7a',
};

// Tạo vài que xăm cố định trong ống (vị trí + nghiêng)
const STICKS = Array.from({ length: STICK_COUNT }, (_, i) => ({
  x: Math.cos(i * 2.1) * 0.07,
  z: Math.sin(i * 2.1) * 0.07,
  tilt: 0.06 * (i % 2 ? 1 : -1),
}));

function FortuneBody({ menh, seed }: { menh: HanhKey; seed: string }) {
  const f = dailyFortune(seed, menh);
  const color = LEVEL_COLOR[f.level] ?? '#2f6fd6';
  const hm = HANH[menh];
  return (
    <div style={{ fontFamily: '"Segoe UI", Roboto, Arial, sans-serif', color: '#2b2b2b', lineHeight: 1.5 }}>
      <div style={{ textAlign: 'center', marginBottom: 12 }}>
        <div style={{ fontSize: 64, lineHeight: 1.1 }}>{f.emoji}</div>
        <div style={{ fontSize: 22, fontWeight: 800, color }}>{f.level}</div>
      </div>
      <p style={{ fontSize: 16, margin: '8px 0 14px' }}>{f.text}</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 14 }}>
        <div style={{ background: '#fff7e0', borderRadius: 10, padding: 8 }}>
          🔢 <b>Số may mắn</b>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{f.luckyNumber}</div>
        </div>
        <div style={{ background: '#eef6ff', borderRadius: 10, padding: 8 }}>
          🎨 <b>Màu may mắn</b>
          <div style={{ fontSize: 18, fontWeight: 800 }}>{f.luckyColor}</div>
        </div>
      </div>
      <div style={{ marginTop: 12, fontSize: 14, background: '#f4f4f4', borderRadius: 10, padding: 10 }}>
        📅 <b>Ngày {f.dayCanChi}</b>: {f.dayNote}
      </div>
      <div style={{ marginTop: 10, fontSize: 13, color: '#666' }}>
        {hm.symbol} Bản mệnh {hm.name} của bạn vẫn là chính — quẻ hôm nay chỉ thêm chút gia vị.
      </div>
      <p style={{ marginTop: 16, fontSize: 12, fontStyle: 'italic', color: '#888', textAlign: 'center' }}>
        Quẻ chỉ để vui — mỗi ngày một quẻ, mai quay lại nhé!
      </p>
    </div>
  );
}

/** Mở bảng quẻ sau khi lắc xong (đọc state mới nhất từ store) */
function showFortune() {
  const { reading, openPanel, fireCelebrate } = useGame.getState();
  if (!reading) return;
  const seed = `${reading.input.name ?? ''}${reading.lunar.year}`;
  const f = dailyFortune(seed, reading.menh);
  openPanel({
    title: '🎋 Quẻ Vui Hôm Nay',
    content: <FortuneBody menh={reading.menh} seed={seed} />,
    size: 'sm',
  });
  if (f.level === 'Đại Cát') fireCelebrate();
}

export function MieuQue() {
  const [px, py, pz] = LAYOUT.mieuQue.pos;
  const hasReading = useGame((s) => s.reading !== null);

  const cupRef = useRef<Group>(null);
  const stickRef = useRef<Group>(null);
  const clockNow = useRef(0); // thời gian R3F hiện tại (giây)
  const shakeStart = useRef(-1); // <0: không lắc

  const mats = useMemo(
    () => ({
      red: { color: '#c62828', roughness: 0.6 },
      roof: { color: '#8d2b1d', roughness: 0.7 },
      roofTop: { color: '#b5472f', roughness: 0.7 },
      wood: { color: '#6d4c2a', roughness: 0.8 },
      bamboo: { color: '#c9a45c', roughness: 0.6 },
      stone: { color: '#b8b1a0', roughness: 0.9 },
      gold: { color: '#f2c14e', roughness: 0.4, metalness: 0.3 },
      incense: { color: '#5d4037', roughness: 0.9 },
      stick: { color: '#e0c07a', roughness: 0.7 },
      luckyStick: { color: '#fff1c1', roughness: 0.6 },
      ember: { color: '#ff7043', emissive: '#ff5722', emissiveIntensity: 0.8 },
    }),
    [],
  );

  useFrame((state) => {
    clockNow.current = state.clock.elapsedTime;
    const cup = cupRef.current;
    const stick = stickRef.current;
    if (!cup || !stick || shakeStart.current < 0) return;

    const t = state.clock.elapsedTime - shakeStart.current;
    if (t < SHAKE_TIME) {
      // lắc: biên độ tăng nhanh rồi giảm dần ở cuối
      const env = Math.min(1, t / 0.3) * Math.min(1, Math.max(0, (SHAKE_TIME - t) / 0.3));
      cup.rotation.z = Math.sin(t * 34) * 0.2 * env;
      cup.rotation.x = Math.cos(t * 27) * 0.1 * env;
      cup.position.y = CUP_POS[1] + Math.abs(Math.sin(t * 17)) * 0.04 * env;
      // que xăm bật lên ở giai đoạn cuối
      const up = Math.max(0, Math.min(1, (t - 0.85) / 0.3));
      stick.position.y = up * 0.45;
      stick.visible = up > 0;
    } else {
      shakeStart.current = -1;
      cup.rotation.set(0, 0, 0);
      cup.position.set(CUP_POS[0], CUP_POS[1], CUP_POS[2]);
      stick.visible = false;
      stick.position.y = 0;
      showFortune();
    }
  });

  const onInteract = () => {
    const s = useGame.getState();
    if (!s.reading) {
      s.toast('Cần nhập ngày sinh trước khi xin quẻ nha 🎋');
      s.setFormOpen(true);
      return;
    }
    if (shakeStart.current >= 0) return; // đang lắc
    shakeStart.current = clockNow.current;
  };

  const cupWorld: [number, number, number] = [px + CUP_POS[0], py + CUP_POS[1], pz + CUP_POS[2]];

  return (
    <group position={[px, py, pz]}>
      {/* bục đá bo tròn */}
      <mesh geometry={baseGeo} position={[0, BASE / 2, 0]} receiveShadow castShadow>
        <meshStandardMaterial {...mats.stone} />
      </mesh>
      <mesh geometry={plateGeo} position={[0, BASE + 0.03, 0]} receiveShadow>
        <meshStandardMaterial color="#d9d2c0" roughness={0.8} />
      </mesh>

      {/* 4 cột đỏ tròn thon, chân đế tròn, đầu cột bo */}
      {COLUMNS.map(([x, z], i) => (
        <group key={i} position={[x, BASE, z]}>
          <mesh geometry={pedestalGeo(0.3, 0.22, 0.14)} castShadow>
            <meshStandardMaterial color="#9a948a" roughness={0.9} />
          </mesh>
          <mesh geometry={columnGeo(0.15, 0.12, 2.35, 0.012)} position={[0, 0.12, 0]} castShadow>
            <meshStandardMaterial {...mats.red} />
          </mesh>
          <mesh position={[0, 2.5, 0]} scale={[0.34, 0.2, 0.34]}>
            <sphereGeometry args={[0.5, 16, 12]} />
            <meshStandardMaterial {...mats.wood} />
          </mesh>
        </group>
      ))}

      {/* mái đình 2 tầng: cong võng, bốn góc vút cong, ngọn bầu */}
      <group position={[0, BASE + 2.5, 0]}>
        <CurvedRoof a={2.4} b={2.4} rl={0} H={0.95} lift={0.62} flare={0.4} q={1.8} color="#8d2b1d" ornament={0.9} finial={false} />
      </group>
      <mesh geometry={neckGeo} position={[0, BASE + 3.0, 0]} castShadow>
        <meshStandardMaterial {...mats.red} />
      </mesh>
      <group position={[0, BASE + 3.3, 0]}>
        <CurvedRoof a={1.3} b={1.3} rl={0} H={0.8} lift={0.4} flare={0.28} q={1.8} color="#b5472f" ornament={0.7} />
      </group>

      {/* bàn thờ + lư hương + nhang */}
      <mesh geometry={altarGeo} position={[0, BASE + 0.45, -0.7]} castShadow>
        <meshStandardMaterial {...mats.wood} />
      </mesh>
      <mesh geometry={censerGeo} position={[0, BASE + 0.9, -1.0]}>
        <meshStandardMaterial {...mats.gold} />
      </mesh>
      <mesh position={[0, BASE + 1.2, -1.0]}>
        <sphereGeometry args={[0.1, 14, 10]} />
        <meshStandardMaterial {...mats.ember} />
      </mesh>
      <mesh position={[0, BASE + 1.45, -1.0]}>
        <cylinderGeometry args={[0.015, 0.02, 0.45, 8]} />
        <meshStandardMaterial {...mats.incense} />
      </mesh>

      {/* ống xăm (bamboo) */}
      <group ref={cupRef} position={CUP_POS} userData={{ noMerge: true }}>
        <mesh>
          <cylinderGeometry args={[0.22, 0.2, 0.5, 28, 1, true]} />
          <meshStandardMaterial {...mats.bamboo} side={DoubleSide} />
        </mesh>
        <mesh position={[0, -0.25, 0]}>
          <cylinderGeometry args={[0.2, 0.2, 0.02, 28]} />
          <meshStandardMaterial {...mats.bamboo} />
        </mesh>
        {STICKS.map((s, i) => (
          <mesh key={i} position={[s.x, 0.05, s.z]} rotation={[s.tilt, 0, s.tilt]}>
            <cylinderGeometry args={[0.02, 0.02, 0.5, 8]} />
            <meshStandardMaterial {...mats.stick} />
          </mesh>
        ))}
        {/* que xăm bật lên khi lắc */}
        <group ref={stickRef} visible={false}>
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.024, 0.024, 0.6, 8]} />
            <meshStandardMaterial {...mats.luckyStick} />
          </mesh>
          <mesh position={[0, 0.52, 0]}>
            <sphereGeometry args={[0.04, 12, 8]} />
            <meshStandardMaterial {...mats.red} />
          </mesh>
        </group>
      </group>

      {/* biển hiệu */}
      <TextSprite
        text="🎋 Xin Quẻ Vui"
        height={0.32}
        color="#fff8e1"
        background="rgba(120,40,20,0.9)"
        position={[0, BASE + 5.5, 0.2]}
        padding={0.35}
      />

      {/* collider cố định: bục, cột, bàn thờ (mái ở trên cao, không cần chặn) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[1.7, BASE / 2, 1.7]} position={[0, BASE / 2, 0]} />
        {COLUMNS.map(([x, z], i) => (
          <CuboidCollider key={i} args={[0.16, 1.25, 0.16]} position={[x, BASE + 1.25, z]} />
        ))}
        <CuboidCollider args={[1.0, 0.45, 0.4]} position={[0, BASE + 0.45, -0.7]} />
      </RigidBody>

      {/* điểm tương tác: bán kính 3.5 m quanh ống xăm */}
      <Interactable
        id="mieu-que"
        position={cupWorld}
        radius={3.5}
        label={hasReading ? 'Lắc ống xăm 🎋' : 'Xin quẻ (cần nhập ngày sinh)'}
        onInteract={onInteract}
      />
    </group>
  );
}

const COLUMNS: [number, number][] = [
  [-1.2, -1.2],
  [1.2, -1.2],
  [-1.2, 1.2],
  [1.2, 1.2],
];
