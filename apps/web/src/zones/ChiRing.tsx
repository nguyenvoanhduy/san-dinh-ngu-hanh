// Vòng 12 con giáp: tượng thú dễ thương xếp như mặt đồng hồ (Tý ở phía Bắc, đi theo chiều kim đồng hồ nhìn từ trên xuống)
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderCollider, RigidBody } from '@react-three/rapier';
import { MeshBasicMaterial, type Group, type Mesh } from 'three';
import {
  CHI, HANH, TAM_HOP_GROUPS, canChiOfYear, chiRelation, lucHaiOf, lucHopOf, lucXungOf, napAmOf, tuHanhXungOf,
  type ChiRelationKind,
} from '@xemmenh/core';
import { LAYOUT } from '../layout';
import { useGame } from '../store';
import { Interactable } from '../interact/Interactable';
import { TextSprite } from '../ui3d/TextSprite';
import { HanhChip } from '../ui/ReadingView';
import { GEO, GroundStrip, mat } from './shared';
import { cachedLathe, pedestalGeo } from './softGeo';
import { Animal } from './ChiAnimals';
import { FarLOD } from '../perf/merge';
import { LOW } from '../quality';

const [CX, , CZ] = LAYOUT.chiRing.center;
const RING_R = LAYOUT.chiRing.radius;
const PED_H = 0.85;
const PED_BASE = pedestalGeo(1.08, 0.92, 0.17);
const PED_BODY = cachedLathe('chi-ped-body', () => [
  [0, 0.14], [0.95, 0.14], [0.93, 0.2], [0.8, 0.28], [0.67, 0.38], [0.64, 0.48], [0.7, 0.58], [0.8, 0.68], [0.86, 0.76], [0.84, 0.82], [0, 0.82],
], 28);
const PED_TOP = cachedLathe('chi-ped-top', () => [[0, 0.83], [0.76, 0.83], [0.8, 0.84], [0.78, 0.86], [0.7, 0.87], [0, 0.87]], 28);

// ---------- Màu hiệu ứng theo quan hệ với tuổi người chơi ----------
const REL_GLOW: Partial<Record<ChiRelationKind, string>> = {
  trung: '#ffd54f',
  'tam-hop': '#4cd964',
  'luc-hop': '#ff80ab',
  'luc-xung': '#ff3b30',
};
const REL_TEXT: Record<ChiRelationKind, string> = {
  'tam-hop': 'Tam hợp — rất hợp nhau, cùng chí hướng',
  'luc-hop': 'Lục hợp — hợp nhau, hỗ trợ tốt',
  trung: 'Cùng tuổi — hiểu nhau, nhưng dễ “đụng hàng” cá tính',
  'binh-thuong': 'Bình thường — không hợp, không xung',
  'luc-hai': 'Lục hại — dễ hiểu lầm, cần nhường nhịn',
  'tu-hanh-xung': 'Tứ hành xung — dễ bất đồng quan điểm',
  'luc-xung': 'Lục xung — xung khắc mạnh, cần kiên nhẫn',
};

// ---------- Panel ----------
function ChiPanel({ idx }: { idx: number }) {
  const reading = useGame.getState().reading;
  const c = CHI[idx];
  const group = TAM_HOP_GROUPS.find((g) => g.chi.includes(idx))!;
  const nm = (i: number) => `${CHI[i].emoji} ${CHI[i].name}`;
  const years: number[] = [];
  for (let y = 1924; y <= 2043; y++) if (canChiOfYear(y).chi.index === idx) years.push(y);
  return (
    <div>
      <div className="reading-hero" style={{ borderColor: HANH[c.hanh].color }}>
        <div className="big-emoji">{c.emoji}</div>
        <div>
          <div className="hero-title">{c.name} — {c.animal}</div>
          <div className="hero-sub">
            {c.amDuong} · <HanhChip h={c.hanh} /> · Giờ {c.hours} · Hướng {c.direction}
          </div>
        </div>
      </div>
      <p style={{ margin: '8px 0 2px' }}>🎭 {c.trait}</p>
      <p className="quote" style={{ margin: '2px 0' }}>“{c.joke}”</p>

      <h4 style={{ margin: '12px 0 4px', color: 'var(--red)' }}>🤝 Hợp – xung</h4>
      <ul style={{ margin: 0, paddingLeft: 20 }}>
        <li>Tam hợp: <b>{group.name}</b> ({group.cuc})</li>
        <li>Lục hợp: <b>{nm(lucHopOf(idx))}</b></li>
        <li>Lục xung: <b>{nm(lucXungOf(idx))}</b></li>
        <li>Lục hại: <b>{nm(lucHaiOf(idx))}</b></li>
        <li>Tứ hành xung: <b>{tuHanhXungOf(idx).map(nm).join(', ')}</b></li>
      </ul>
      {reading && (
        <p className="note" style={{ marginTop: 8 }}>
          Bạn tuổi {reading.year.chi.name} {CHI[reading.year.chi.index].emoji} — so với {c.name} {c.emoji}:{' '}
          <b>{REL_TEXT[chiRelation(reading.year.chi.index, idx)]}</b>.
        </p>
      )}

      <h4 style={{ margin: '12px 0 4px', color: 'var(--red)' }}>📅 Các năm tuổi {c.name} (1924 – 2043)</h4>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <tbody>
          {years.map((y) => {
            const cc = canChiOfYear(y);
            const na = napAmOf(cc);
            const mine = reading?.year.hoaGiap === cc.hoaGiap && reading.lunar.year === y;
            return (
              <tr key={y} style={{ borderBottom: '1px dashed #e4d3ad', background: mine ? '#fff0b8' : undefined }}>
                <td style={{ padding: '3px 6px', fontWeight: 700 }}>{y}</td>
                <td style={{ padding: '3px 6px' }}>{cc.name}</td>
                <td style={{ padding: '3px 6px' }}>{na.name}</td>
                <td style={{ padding: '3px 6px' }}><HanhChip h={na.hanh} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Tượng ----------
const ANGLE = (i: number) => (i * Math.PI) / 6; // 30° mỗi con, Tý = Bắc, theo chiều kim đồng hồ
const statuePos = (i: number): [number, number] => [CX + RING_R * Math.sin(ANGLE(i)), CZ - RING_R * Math.cos(ANGLE(i))];

function Statue({ idx, glow, isMine }: { idx: number; glow: string | null; isMine: boolean }) {
  const [x, z] = statuePos(idx);
  const c = CHI[idx];
  const animal = useRef<Group>(null);
  const aura = useRef<Mesh>(null);
  const halo = useRef<Mesh>(null);
  const mineRef = useRef(isMine);
  mineRef.current = isMine;
  const glowRef = useRef(glow);
  glowRef.current = glow;
  const auraMat = useMemo(() => new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), []);
  const haloMat = useMemo(() => new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + idx * 0.7;
    const g = animal.current;
    const gl = glowRef.current;
    if (g) {
      if (mineRef.current) {
        // nhảy vui vẻ + xoay nhẹ
        const hop = Math.abs(Math.sin(t * 3.4));
        g.position.y = PED_H + hop * 0.5;
        g.scale.set(1.25 * (1 + (1 - hop) * 0.04), 1.25 * (1 + hop * 0.06), 1.25 * (1 + (1 - hop) * 0.04));
        g.rotation.y = Math.sin(t * 1.7) * 0.35;
      } else {
        g.position.y = PED_H + Math.sin(t * 1.6) * 0.025;
        g.scale.setScalar(1.25);
        g.rotation.y = 0;
      }
    }
    const on = !!gl;
    if (aura.current) aura.current.visible = on;
    if (halo.current) halo.current.visible = on;
    if (on) {
      auraMat.color.set(gl!);
      haloMat.color.set(gl!);
      const p = (Math.sin(t * 3) + 1) / 2;
      auraMat.opacity = 0.1 + p * 0.1;
      haloMat.opacity = 0.35 + p * 0.25;
    }
  });

  return (
    <group position={[x, 0, z]} rotation={[0, -ANGLE(idx), 0]}>
      {/* bệ đá tròn: chân loe, thân eo thắt rồi phình (ogee), mặt trên theo màu hành */}
      <mesh geometry={PED_BASE} material={mat('#7c776d')} castShadow receiveShadow />
      <mesh geometry={PED_BODY} material={mat('#9a948a')} castShadow receiveShadow />
      <mesh geometry={PED_TOP} material={mat(HANH[c.hanh].color, { rough: 0.6 })} />
      <mesh ref={halo} position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]} material={haloMat} visible={false}>
        <ringGeometry args={[1.05, 1.5, 28]} />
      </mesh>
      <group ref={animal} position={[0, PED_H, 0]} scale={1.25}>
        <FarLOD far={LOW ? 9 : 17}>
          <Animal idx={idx} />
        </FarLOD>
        <mesh ref={aura} geometry={GEO.sphere} material={auraMat} position={[0, 0.9, 0]} scale={2.4} visible={false} />
      </group>
    </group>
  );
}

export function ChiRing() {
  const reading = useGame((s) => s.reading);
  const openPanel = useGame((s) => s.openPanel);
  const myChi = reading ? reading.year.chi.index : -1;

  const glows = useMemo(
    () =>
      CHI.map((_, i) => {
        if (myChi < 0) return null;
        return REL_GLOW[chiRelation(myChi, i)] ?? null;
      }),
    [myChi],
  );

  // đường xanh nối tam giác tam hợp
  const tri = useMemo(() => {
    if (myChi < 0) return [];
    const g = TAM_HOP_GROUPS.find((gr) => gr.chi.includes(myChi))!;
    const p = g.chi.map(statuePos);
    return [[p[0], p[1]], [p[1], p[2]], [p[2], p[0]]] as [number, number][][];
  }, [myChi]);

  return (
    <group>
      {CHI.map((_, i) => (
        <Statue key={i} idx={i} glow={glows[i]} isMine={i === myChi} />
      ))}
      {tri.map(([a, b], i) => (
        <GroundStrip key={i} a={a} b={b} w={0.22} y={0.1} color="#4cd964" opacity={0.75} />
      ))}

      {/* nhãn (không xoay theo tượng) */}
      {CHI.map((c, i) => {
        const [x, z] = statuePos(i);
        const mine = i === myChi;
        return (
          <group key={i} position={[x, 0, z]}>
            <TextSprite text={c.emoji} height={mine ? 0.8 : 0.6} position={[0, 3.55 + (mine ? 0.3 : 0), 0]} />
            <TextSprite
              text={`${c.name} · ${HANH[c.hanh].symbol}`}
              height={0.2}
              color="#fff"
              background="rgba(43,29,18,0.75)"
              position={[0, 2.95, 0]}
            />
            {mine && <TextSprite text="⭐ Tuổi của bạn" height={0.18} color="#2b1d12" background="rgba(255,213,79,0.95)" position={[0, 4.4, 0]} />}
          </group>
        );
      })}

      <RigidBody type="fixed" colliders={false}>
        {CHI.map((_, i) => {
          const [x, z] = statuePos(i);
          return <CylinderCollider key={i} args={[1.0, 0.9]} position={[x, 1.0, z]} />;
        })}
      </RigidBody>

      {CHI.map((c, i) => {
        const [x, z] = statuePos(i);
        return (
          <Interactable
            key={i}
            id={`chi-${i}`}
            position={[x, 0, z]}
            radius={3.2}
            label={`Xem tượng ${c.name} ${c.emoji}`}
            onInteract={() => openPanel({ title: `${c.emoji} Tuổi ${c.name} — ${c.animal}`, content: <ChiPanel idx={i} />, size: 'md' })}
          />
        );
      })}
    </group>
  );
}

