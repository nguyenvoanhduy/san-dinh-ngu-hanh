// Lối Thiên Can: 10 cột đèn lồng dọc đường — bên trái là Can Dương, bên phải là Can Âm (Giáp–Ất, Bính–Đinh...)
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { Color, DoubleSide, MeshStandardMaterial, type Group, type Mesh, type PointLight } from 'three';
import { CAN, HANH, canChiOfYear, canRelation, type Can } from '@xemmenh/core';
import { LAYOUT } from '../layout';
import { useGame } from '../store';
import { Interactable } from '../interact/Interactable';
import { TextSprite } from '../ui3d/TextSprite';
import { HanhChip } from '../ui/ReadingView';
import { GEO } from './shared';
import { HOOK, hookPostGeo, lanternBodyGeo, lanternMats, lanternTasselGeo, lanternTrimGeo } from './softLantern';

const FUN: string[] = [
  'Giáp đứng đầu bảng Thiên Can — lúc nào cũng xếp hàng số 1 và hay nhắc mọi người điều đó.',
  'Ất mềm như cọng cỏ: gió thổi nghiêng bên nào cũng sống khỏe re.',
  'Bính chói chang như mặt trời — đi đâu cũng khỏi cần bật đèn.',
  'Đinh là ngọn đèn dầu nhỏ: không chói nhưng mất điện là ai cũng nhớ tới.',
  'Mậu vững như núi: bạn bè dựa quen rồi, núi mệt cũng… không dám kêu.',
  'Kỷ là đất ruộng: trồng gì cũng mọc, riêng chuyện trồng ra tiền thì phải tự đi làm.',
  'Canh sắc như kiếm: nói thẳng nói thật, đôi khi thẳng quá làm bạn… đứt tay.',
  'Tân là trang sức: nhỏ xíu nhưng cực kỳ quan tâm mình có sáng hay không.',
  'Nhâm là sông lớn: đã chảy là chảy, ngăn bằng… ý kiến cũng không được.',
  'Quý là sương mai: nhẹ nhàng, thấm sâu — nhưng nắng lên là biến mất.',
];

/** Chữ số cuối của năm dương ứng với Can (Giáp = 4 … Quý = 3) */
const lastDigit = (can: Can) => (can.index + 4) % 10;

function CanPanel({ can }: { can: Can }) {
  const reading = useGame.getState().reading;
  const digit = lastDigit(can);
  const hop = CAN[(can.index + 5) % 10];
  const xung = CAN.filter((o) => o.index !== can.index && canRelation(can.index, o.index).score === -1);
  const years: number[] = [];
  for (let y = 1984; y <= 2043; y++) if (y % 10 === digit) years.push(y);
  return (
    <div>
      <p style={{ margin: '0 0 6px' }}>
        <b>{can.amDuong}</b> · <HanhChip h={can.hanh} /> · Thứ {can.index + 1} trong 10 Thiên Can
      </p>
      <p className="quote" style={{ marginTop: 0 }}>{can.meaning}</p>

      <h4 style={{ margin: '12px 0 4px', color: 'var(--red)' }}>📅 Năm nào mang Can {can.name}?</h4>
      <p style={{ margin: '4px 0' }}>
        Những năm dương lịch có số cuối là <b>{digit}</b>. Ví dụ:
      </p>
      <div className="pillars">
        {years.map((y) => {
          const cc = canChiOfYear(y);
          return (
            <div className="pillar" key={y} style={{ minWidth: 70, padding: '4px 8px' }}>
              <div className="pl-label">{y}</div>
              <div style={{ fontWeight: 800 }}>{cc.name}</div>
              <div>{cc.chi.emoji}</div>
            </div>
          );
        })}
      </div>

      <h4 style={{ margin: '12px 0 4px', color: 'var(--red)' }}>🤝 Hợp – xung</h4>
      <ul style={{ margin: 0, paddingLeft: 20 }}>
        <li>
          Can hợp: <b>{hop.name}</b> (<HanhChip h={hop.hanh} />) — cách nhau 5 Can, “hợp” thành đôi.
        </li>
        <li>
          Can xung:{' '}
          {xung.length ? (
            xung.map((o) => (
              <b key={o.index} style={{ marginRight: 6 }}>{o.name}</b>
            ))
          ) : (
            <span>không có cặp xung rõ rệt (Can này thuộc nhóm “hiền”)</span>
          )}
        </li>
      </ul>

      <p className="note" style={{ marginTop: 12 }}>😄 {FUN[can.index]}</p>
      {reading && (
        <p style={{ marginTop: 8 }}>
          Can năm của bạn là <b>{CAN[reading.year.can.index].name}</b> → {canRelation(reading.year.can.index, can.index).text}.
        </p>
      )}
    </div>
  );
}

interface PostProps {
  can: Can;
  x: number;
  z: number;
  mine: boolean;
  sideSign: number;
}

const LAMP_S = 0.95;
const LAMP_Y = -(0.12 + 0.76 * LAMP_S);

function Post({ can, x, z, mine, sideSign }: PostProps) {
  const h = HANH[can.hanh];
  const mineRef = useRef(mine);
  mineRef.current = mine;
  const swing = useRef<Group>(null);
  const lampGroup = useRef<Group>(null);
  const halo = useRef<Mesh>(null);
  const lampMat = useMemo(
    () => new MeshStandardMaterial({ color: new Color(h.color), emissive: new Color(h.color), emissiveIntensity: 0.55, roughness: 0.5, side: DoubleSide }),
    [h.color],
  );
  const haloMat = useMemo(
    () => new MeshStandardMaterial({ color: new Color(h.color), emissive: new Color(h.color), emissiveIntensity: 2, transparent: true, opacity: 0.2, depthWrite: false }),
    [h.color],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const g = lampGroup.current;
    if (swing.current) swing.current.rotation.z = Math.sin(t * 1.3 + can.index * 1.1) * 0.035;
    if (mineRef.current) {
      const p = Math.sin(t * 3.2);
      lampMat.emissiveIntensity = 2.2 + p * 0.9;
      if (g) {
        const s = LAMP_S * (1.3 + p * 0.07);
        g.scale.set(s, s, s);
        g.position.y = LAMP_Y - 0.1 + Math.sin(t * 2) * 0.05;
      }
      if (halo.current) {
        halo.current.visible = true;
        halo.current.scale.setScalar(1.7 + p * 0.2);
        haloMat.opacity = 0.2 + (p + 1) * 0.08;
      }
    } else {
      lampMat.emissiveIntensity = 0.55 + Math.sin(t * 1.5 + can.index) * 0.1;
      if (g) {
        g.scale.set(LAMP_S, LAMP_S, LAMP_S);
        g.position.y = LAMP_Y;
      }
      if (halo.current) halo.current.visible = false;
    }
  });

  return (
    <group position={[x, 0, z]}>
      {/* cột sắt uốn, móc cong hướng vào lối đi */}
      <mesh geometry={hookPostGeo} material={lanternMats.iron} rotation={[0, sideSign < 0 ? 0 : Math.PI, 0]} castShadow />
      <group position={[-sideSign * HOOK.x, HOOK.y, 0]}>
        <group ref={swing}>
          <mesh geometry={GEO.cyl} material={lanternMats.iron} position={[0, -0.07, 0]} scale={[0.025, 0.2, 0.025]} />
          <group ref={lampGroup} position={[0, LAMP_Y, 0]} scale={LAMP_S}>
            <mesh geometry={lanternBodyGeo} material={lampMat} castShadow />
            <mesh geometry={lanternTrimGeo} material={lanternMats.trim} />
            <mesh geometry={lanternTasselGeo} material={lanternMats.tassel} />
            <mesh ref={halo} geometry={GEO.sphere} material={haloMat} scale={1.7} visible={false} />
          </group>
        </group>
      </group>
      <TextSprite text={can.name} height={mine ? 0.34 : 0.26} color="#fff" background="rgba(43,29,18,0.7)" position={[0, 3.95, 0]} />
      <TextSprite text={`${can.amDuong} · ${h.name} ${h.symbol}`} height={0.13} color="#fff" background={`${h.color}cc`} position={[0, 3.55, 0]} />
      {mine && (
        <TextSprite
          text={sideSign < 0 ? 'Can của bạn →' : '← Can của bạn'}
          height={0.24}
          color="#2b1d12"
          background="rgba(255,213,79,0.95)"
          position={[sideSign * 1.9, 2.7, 0]}
        />
      )}
    </group>
  );
}

export function CanLane() {
  const reading = useGame((s) => s.reading);
  const openPanel = useGame((s) => s.openPanel);
  const { startZ, endZ, x } = LAYOUT.canLane;
  const myCan = reading ? reading.year.can.index : -1;
  const light = useRef<PointLight>(null);

  // hàng i (0..4): trái = Can Dương (2i), phải = Can Âm (2i+1)
  const posts = useMemo(
    () =>
      CAN.map((can) => {
        const row = Math.floor(can.index / 2);
        const z = startZ + ((endZ - startZ) * row) / 4;
        const left = can.index % 2 === 0;
        return { can, x: left ? -x : x, z, side: left ? -1 : 1 };
      }),
    [startZ, endZ, x],
  );

  // một đèn điểm duy nhất, đặt cạnh cột Can của người chơi (luôn tồn tại để khỏi biên dịch lại shader)
  useFrame(({ clock }) => {
    const l = light.current;
    if (!l) return;
    const p = posts[myCan];
    if (!p) {
      l.intensity = 0;
      return;
    }
    l.position.set(p.x - p.side * HOOK.x, 2.2, p.z);
    l.color.set(HANH[p.can.hanh].color);
    l.intensity = 7 + Math.sin(clock.elapsedTime * 3.2) * 2.5;
  });

  return (
    <group>
      <pointLight ref={light} intensity={0} distance={9} decay={2} />
      {posts.map((p) => (
        <Post key={p.can.index} can={p.can} x={p.x} z={p.z} mine={p.can.index === myCan} sideSign={p.side} />
      ))}
      <RigidBody type="fixed" colliders={false}>
        {posts.map((p) => (
          <CuboidCollider key={p.can.index} args={[0.4, 1.4, 0.4]} position={[p.x, 1.4, p.z]} />
        ))}
      </RigidBody>
      {posts.map((p) => (
        <Interactable
          key={p.can.index}
          id={`can-${p.can.index}`}
          position={[p.x, 0, p.z]}
          radius={3.2}
          label={`Xem Thiên Can ${p.can.name}`}
          onInteract={() => openPanel({ title: `🏮 Thiên Can ${p.can.name}`, content: <CanPanel can={p.can} />, size: 'md' })}
        />
      ))}
    </group>
  );
}
