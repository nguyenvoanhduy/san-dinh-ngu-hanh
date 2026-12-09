// Cổng tam quan (mái cong mềm, đầu đao cuộn) + Thầy Đồ (NPC nhập ngày sinh).
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { type Group } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CHI, HANH, type Reading } from '@xemmenh/core';
import { LAYOUT, type Vec3 } from '../layout';
import { useGame } from '../store';
import { Interactable } from '../interact/Interactable';
import { TextSprite } from '../ui3d/TextSprite';
import { ReadingView } from '../ui/ReadingView';
import { Part, mat } from './shared';
import { capsuleBar, columnGeo, pedestalGeo } from './softGeo';
import { CurvedRoof } from './softRoof';
import { HoiAnLantern } from './softLantern';
import { ThayDo } from './ThayDo';
import { FarLOD } from '../perf/merge';
import { LOW } from '../quality';

const RED = '#b3261e';
const DARK_WOOD = '#4a2b17';
const TILE = '#6b4a3a';

const signBoxGeo = new RoundedBoxGeometry(5.8, 1.3, 2.2, 4, 0.26);
const wingGeo = new RoundedBoxGeometry(6.2, 1.6, 0.5, 4, 0.2);
const parapetGeo = new RoundedBoxGeometry(3.2, 1.1, 0.4, 4, 0.16);

const PILLAR_X = [-6.4, -2.7, 2.7, 6.4];
const PILLAR_Z = [-1.1, 1.1];

function Gate() {
  const [gx, , gz] = LAYOUT.gate.pos;
  const lanterns = useRef<(Group | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    lanterns.current.forEach((g, i) => {
      if (g) g.rotation.z = Math.sin(t * 1.4 + i * 1.7) * 0.07;
    });
  });
  return (
    <group position={[gx, 0, gz]}>
      {/* cột tròn: chân bệ đá uốn, thân thon, đầu cột tròn */}
      {PILLAR_X.flatMap((x) =>
        PILLAR_Z.map((z) => (
          <group key={`${x}_${z}`} position={[x, 0, z]}>
            <mesh geometry={pedestalGeo(0.58, 0.42, 0.42)} material={mat('#8f8a80')} castShadow />
            <mesh geometry={columnGeo(0.31, 0.26, 4.1, 0.035)} material={mat(RED, { rough: 0.55 })} position={[0, 0.4, 0]} castShadow />
            <Part g="sphere" c={DARK_WOOD} p={[0, 4.55, 0]} s={[0.78, 0.34, 0.78]} />
          </group>
        )),
      )}
      {/* xà ngang tròn */}
      {PILLAR_Z.map((z) => (
        <mesh key={z} geometry={capsuleBar(0.24, 13.7)} material={mat(DARK_WOOD)} position={[0, 4.5, z]} castShadow />
      ))}
      {PILLAR_X.map((x) => (
        <mesh key={x} geometry={capsuleBar(0.2, 2.1)} material={mat(DARK_WOOD)} position={[x, 4.5, 0]} rotation={[0, Math.PI / 2, 0]} />
      ))}
      {/* lan can hai gian bên */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * 4.55, 0, 0]}>
          <mesh geometry={parapetGeo} material={mat('#efe3c8')} position={[0, 0.55, 0]} castShadow />
          <mesh geometry={capsuleBar(0.17, 3.3)} material={mat('#8a5a3c')} position={[0, 1.18, 0]} scale={[1, 0.8, 1.5]} />
          <mesh geometry={capsuleBar(0.06, 3.2)} material={mat(RED)} position={[0, 2.5, 0]} />
          <mesh geometry={capsuleBar(0.06, 3.2)} material={mat(RED)} position={[0, 3.6, 0]} />
          {[-1.2, -0.4, 0.4, 1.2].map((x) => (
            <Part key={x} g="cyl" c="#7a1812" p={[x, 3.05, 0]} s={[0.1, 1.15, 0.1]} />
          ))}
        </group>
      ))}
      {/* mái tầng dưới + tầng trên: cong võng, bốn góc vút */}
      <group position={[0, 4.75, 0]}>
        <CurvedRoof a={8.3} b={3.3} rl={5.0} H={1.5} lift={1.0} flare={0.6} q={1.8} color={TILE} sun={false} ornament={1.25} />
      </group>
      <mesh geometry={signBoxGeo} material={mat(RED, { rough: 0.6 })} position={[0, 6.35, 0]} castShadow />
      {[-1, 1].map((sx) => (
        <Part key={sx} g="rbox" c={DARK_WOOD} p={[sx * 2.95, 6.35, 0]} s={[0.35, 1.4, 2.4]} />
      ))}
      <group position={[0, 6.95, 0]}>
        <CurvedRoof a={4.5} b={2.1} rl={1.9} H={1.3} lift={0.8} flare={0.45} q={1.8} color={TILE} ornament={1.1} />
      </group>

      {/* bảng hiệu hai mặt */}
      <group position={[0, 6.35, 1.13]}>
        <TextSprite text="SÂN ĐÌNH NGŨ HÀNH" height={0.46} color="#ffd54f" background="rgba(60,15,10,0.92)" billboard={false} />
      </group>
      <group position={[0, 6.35, -1.13]} rotation={[0, Math.PI, 0]}>
        <TextSprite text="SÂN ĐÌNH NGŨ HÀNH" height={0.46} color="#ffd54f" background="rgba(60,15,10,0.92)" billboard={false} />
      </group>

      {/* đèn lồng treo đung đưa */}
      {[-4.5, 4.5, -1.5, 1.5].map((x, i) => (
        <group key={x} ref={(g) => { lanterns.current[i] = g; }} position={[x, 4.3, 1.3]}>
          <Part g="cyl" c="#333" p={[0, -0.12, 0]} s={[0.03, 0.34, 0.03]} />
          <HoiAnLantern position={[0, -1.02, 0]} scale={0.78} />
        </group>
      ))}

      {/* tường cánh */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * 9.8, 0, 0]}>
          <mesh geometry={wingGeo} material={mat('#efe3c8')} position={[0, 0.8, 0]} castShadow />
          <mesh geometry={capsuleBar(0.2, 6.0)} material={mat('#8a5a3c')} position={[0, 1.72, 0]} scale={[1, 0.8, 1.6]} />
        </group>
      ))}

      {/* collider */}
      <RigidBody type="fixed" colliders={false}>
        {PILLAR_X.flatMap((x) =>
          PILLAR_Z.map((z) => <CuboidCollider key={`${x}_${z}`} args={[0.38, 2.4, 0.38]} position={[gx + x, 2.4, gz + z]} />),
        )}
        {[-1, 1].map((sx) => (
          <CuboidCollider key={`lan${sx}`} args={[1.7, 1, 0.22]} position={[gx + sx * 4.55, 1, gz]} />
        ))}
        {[-1, 1].map((sx) => (
          <CuboidCollider key={`wing${sx}`} args={[3.1, 0.9, 0.3]} position={[gx + sx * 9.8, 0.9, gz]} />
        ))}
      </RigidBody>
    </group>
  );
}

// ---------- Thầy Đồ ----------
function openReadingPanel() {
  const g = useGame.getState();
  if (g.reading) g.openPanel({ title: '📜 Lá số của bạn', content: <ReadingView r={g.reading} />, size: 'lg' });
}

function Greeting({ r }: { r: Reading }) {
  const chi = CHI[r.year.chi.index];
  const h = HANH[r.menh];
  const who = r.input.name || 'con';
  return (
    <div>
      <div className="npc-line">
        <div className="npc-face">👴</div>
        <p>
          “Chào {who}! Tuổi <b>{r.year.name}</b> {chi.emoji} mệnh <b>{r.napAm.name}</b> {h.symbol} — Thầy nhìn là
          biết ngay, người có số ăn Tết nhàn mà không cần nhìn lịch!”
        </p>
      </div>
      <p className="quote" style={{ marginTop: 10 }}>
        Con {chi.animal} trong {who} nhắn lại: “{chi.joke}”
      </p>
      <p>{r.summary}</p>
      <div className="row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
        <button className="primary" onClick={openReadingPanel}>📜 Xem lại lá số</button>
        <button
          className="ghost"
          onClick={() => {
            const g = useGame.getState();
            g.closePanel();
            g.setFormOpen(true);
          }}
        >
          ✍️ Nhập ngày sinh khác
        </button>
      </div>
      <p className="disclaimer">Thầy dặn: xem cho vui, đừng vì lá số mà bỏ bữa ăn nha con.</p>
    </div>
  );
}

export function GateZone() {
  const reading = useGame((s) => s.reading);
  const openPanel = useGame((s) => s.openPanel);
  const setFormOpen = useGame((s) => s.setFormOpen);

  const [tx, , tz] = LAYOUT.thayDo.pos;
  const pos: Vec3 = [tx, 0, tz];
  return (
    <>
      <Gate />
      <group userData={{ noMerge: true }}>
        {LOW ? (
          <FarLOD far={12}>
            <ThayDo reading={reading} />
          </FarLOD>
        ) : (
          <ThayDo reading={reading} />
        )}
      </group>
      <Interactable
        id="thay-do"
        position={pos}
        radius={3.2}
        label={reading ? 'Hỏi Thầy Đồ' : 'Nhờ Thầy Đồ xem tuổi'}
        onInteract={() => {
          const r = useGame.getState().reading;
          if (!r) setFormOpen(true);
          else openPanel({ title: '👴 Thầy Đồ', content: <Greeting r={r} />, size: 'sm' });
        }}
      />
    </>
  );
}
