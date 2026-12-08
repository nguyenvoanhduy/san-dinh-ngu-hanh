import { Suspense, useMemo } from 'react';
import { LOW } from '../quality';
import { Color, Float32BufferAttribute, PlaneGeometry } from 'three';
import { Physics, RigidBody, CuboidCollider } from '@react-three/rapier';
import { Environment, Lightformer, Sky } from '@react-three/drei';
import { Player } from '../player/Player';
import { WORLD_SIZE } from '../layout';
// Khu vực kiến thức (subagent "zones")
import { Scenery } from '../zones/Scenery';
import { GateZone } from '../zones/GateZone';
import { CanLane } from '../zones/CanLane';
import { NguHanhZone } from '../zones/NguHanhZone';
import { ChiRing } from '../zones/ChiRing';
import { HoaGiapWall } from '../zones/HoaGiapWall';
import { BatTrachZone } from '../zones/BatTrachZone';
// Yếu tố vui (subagent "fun")
import { MieuQue } from '../fun/MieuQue';
import { Gems } from '../fun/Gems';
import { Pet } from '../fun/Pet';
// Nhiều người chơi (subagent "net")
import { NetLayer } from '../net/NetLayer';

/** Màu cỏ biến thiên mềm theo vị trí (sóng sin chồng nhau) → mặt đất không còn một màu phẳng */
function makeGroundGeometry() {
  const g = new PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 72, 72);
  const pos = g.getAttribute('position');
  const cols = new Float32Array(pos.count * 3);
  const base = new Color('#7fb069');
  const light = new Color('#9ccb73');
  const dark = new Color('#5f9a57');
  const warm = new Color('#a8bf6a');
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = -pos.getY(i);
    const n1 = Math.sin(x * 0.09 + 1.3) * Math.sin(z * 0.07 + 0.4);
    const n2 = Math.sin(x * 0.23 + z * 0.17 + 2.1) * 0.5;
    const n3 = Math.sin(x * 0.5 - z * 0.37) * Math.sin(z * 0.43 + x * 0.21) * 0.35;
    const v = n1 + n2 + n3;
    c.copy(base);
    if (v > 0) c.lerp(v > 0.9 ? warm : light, Math.min(1, v * 0.55));
    else c.lerp(dark, Math.min(1, -v * 0.5));
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new Float32BufferAttribute(cols, 3));
  return g;
}

function Ground() {
  const half = WORLD_SIZE / 2;
  const geo = useMemo(makeGroundGeometry, []);
  return (
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[half, 0.5, half]} position={[0, -0.5, 0]} />
      {/* tường vô hình quanh sân */}
      <CuboidCollider args={[half, 4, 0.5]} position={[0, 4, -half]} />
      <CuboidCollider args={[half, 4, 0.5]} position={[0, 4, half]} />
      <CuboidCollider args={[0.5, 4, half]} position={[-half, 4, 0]} />
      <CuboidCollider args={[0.5, 4, half]} position={[half, 4, 0]} />
      <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <meshStandardMaterial vertexColors roughness={1} />
      </mesh>
    </RigidBody>
  );
}

/** Ánh sáng ấm, mềm: sky + hemisphere + nắng có bóng mờ + môi trường dựng từ các tấm Lightformer (không tải HDR) */
function Atmosphere() {
  return (
    <>
      <Sky sunPosition={[60, 40, 30]} turbidity={5} rayleigh={1.5} mieCoefficient={0.006} mieDirectionalG={0.85} />
      <fog attach="fog" args={['#d9e6d6', 55, 135]} />
      <hemisphereLight args={['#fff0d6', '#5d7d44', 0.38]} />
      <directionalLight
        position={[30, 45, 20]}
        color="#fff1da"
        intensity={1.35}
        castShadow
        shadow-mapSize={LOW ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-50}
        shadow-camera-right={50}
        shadow-camera-top={50}
        shadow-camera-bottom={-50}
        shadow-camera-far={150}
        shadow-radius={4}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <Environment resolution={64} environmentIntensity={0.22}>
        <Lightformer form="rect" intensity={2.2} color="#fff4e0" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[24, 24, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#ffd9a8" position={[10, 4, -6]} rotation-y={-Math.PI / 2} scale={[14, 8, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#cfe3ff" position={[-10, 3, 6]} rotation-y={Math.PI / 2} scale={[14, 8, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#9fcf86" position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[30, 30, 1]} />
      </Environment>
    </>
  );
}

export function World() {
  return (
    <>
      <Atmosphere />
      <Physics gravity={[0, -20, 0]}>
        <Ground />
        <Suspense fallback={null}>
          <Scenery />
          <GateZone />
          <CanLane />
          <NguHanhZone />
          <ChiRing />
          <HoaGiapWall />
          <BatTrachZone />
          <MieuQue />
          <Gems />
        </Suspense>
        <Player />
      </Physics>
      <Pet />
      <NetLayer />
    </>
  );
}
