import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, CanvasTexture, CylinderGeometry, DoubleSide, OctahedronGeometry, SRGBColorSpace, type Group, type Mesh } from 'three';
import { HANH, HANH_ORDER, type HanhKey } from '@xemmenh/core';
import { LAYOUT } from '../layout';
import { useGame } from '../store';
import { playerState } from '../player/playerState';
import { detail } from '../quality';

/** texture mờ dần: radial (quầng sáng) và dọc (cột sáng) — vẽ bằng canvas, không tải file */
function glowTexture(kind: 'radial' | 'beam'): CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = kind === 'radial' ? 128 : 8;
  cv.height = kind === 'radial' ? 128 : 256;
  const c = cv.getContext('2d')!;
  if (kind === 'radial') {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
  } else {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#000000');
    g.addColorStop(0.6, '#595959');
    g.addColorStop(1, '#ffffff');
    c.fillStyle = g;
  }
  c.fillRect(0, 0, cv.width, cv.height);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  return t;
}
let GLOW: CanvasTexture | null = null;
let BEAM: CanvasTexture | null = null;

const FUN_LINES: Record<HanhKey, string> = {
  kim: 'Cứng cáp như kim loại, nhưng viên ngọc này mềm lòng lắm.',
  thuy: 'Mát lạnh như nước giếng. Uống thử đừng, nó là ngọc chứ không phải trà sữa.',
  moc: 'Xanh mướt như lá non. Nhớ tưới cây nha, cây cũng biết buồn đó.',
  hoa: 'Nóng hổi như bánh bao vừa hấp. Cẩn thận kẻo bỏng tay!',
  tho: 'Chắc nịch như đất sân đình. Đứng yên là thắng, chạy đi đâu.',
};

const REWARD_TEXT =
  'Ngũ hành là năm nguyên tố: Kim, Mộc, Thủy, Hỏa, Thổ. Chúng theo vòng tương sinh: ' +
  'Kim sinh Thủy, Thủy sinh Mộc, Mộc sinh Hỏa, Hỏa sinh Thổ, Thổ sinh Kim — hết vòng lại bắt đầu. ' +
  'Còn tương khắc thì Kim khắc Mộc, Mộc khắc Thổ, Thổ khắc Thủy, Thủy khắc Hỏa, Hỏa khắc Kim — ' +
  'nên người khéo là người biết nhường nhịn đúng lúc, để ngũ hành cùng vui vẻ.';

const SHARE_TEXT = 'Mình vừa thu thập đủ 5 viên ngọc Ngũ Hành ở Sân Đình Ngũ Hành! ☯️';

function RewardBody() {
  const share = () => {
    const { toast } = useGame.getState();
    if (!navigator.clipboard) {
      toast(`Không copy được tự động, bạn tự chép nhé: ${SHARE_TEXT}`);
      return;
    }
    navigator.clipboard
      .writeText(SHARE_TEXT)
      .then(() => toast('Đã copy! Dán lên khoe bạn bè đi 🎉'))
      .catch(() => toast(`Không copy được, bạn tự chép nhé: ${SHARE_TEXT}`));
  };
  return (
    <div style={{ fontFamily: '"Segoe UI", Roboto, Arial, sans-serif', color: '#2b2b2b', lineHeight: 1.6 }}>
      <div style={{ textAlign: 'center', fontSize: 48 }}>☯️</div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 8, fontSize: 28, margin: '8px 0 12px' }}>
        {HANH_ORDER.map((k) => (
          <span key={k} title={HANH[k].name}>{HANH[k].symbol}</span>
        ))}
      </div>
      <p style={{ fontSize: 15 }}>{REWARD_TEXT}</p>
      <div style={{ textAlign: 'center', marginTop: 16 }}>
        <button
          onClick={share}
          style={{
            background: '#f5b400',
            color: '#2b2b2b',
            border: 0,
            borderRadius: 999,
            padding: '10px 22px',
            fontWeight: 800,
            fontSize: 15,
            cursor: 'pointer',
          }}
        >
          📋 Chia sẻ
        </button>
      </div>
    </div>
  );
}

function GemItem({ k }: { k: HanhKey }) {
  const [x, y, z] = LAYOUT.gems[k];
  const h = HANH[k];
  const groupRef = useRef<Group>(null);
  const bodyRef = useRef<Mesh>(null);
  const phase = useMemo(() => HANH_ORDER.indexOf(k) * 1.3, [k]);

  const geo = useMemo(() => new OctahedronGeometry(0.36), []);
  const beamGeo = useMemo(() => new CylinderGeometry(0.42, 0.7, 13, detail(24), 1, true), []);
  const beamOuterGeo = useMemo(() => new CylinderGeometry(0.7, 1.4, 13, detail(24), 1, true), []);
  const glow = (GLOW ??= glowTexture('radial'));
  const beam = (BEAM ??= glowTexture('beam'));

  useFrame((state, dt) => {
    const g = groupRef.current;
    const body = bodyRef.current;
    if (!g || !body) return;
    const collected = useGame.getState().gems.includes(k);
    g.visible = !collected;
    if (collected) return;

    const t = state.clock.elapsedTime + phase;
    body.rotation.y += dt * 1.6;
    body.rotation.x = Math.sin(t * 0.8) * 0.2;
    body.position.y = 0.45 + Math.sin(t * 2) * 0.12;

    // kiểm tra nhặt: ngang < 1.6 m, dọc < 2.5 m
    const p = playerState.pos;
    const dx = p.x - x;
    const dz = p.z - z;
    const horiz = Math.hypot(dx, dz);
    const vert = Math.abs(p.y - (y + 0.45));
    if (horiz < 1.6 && vert < 2.5) {
      const s = useGame.getState();
      s.collectGem(k);
      const n = useGame.getState().gems.length;
      s.toast(`${h.symbol} Nhặt được Ngọc ${h.name}! (${n}/5) ${FUN_LINES[k]}`);
      if (n >= 5) {
        s.fireCelebrate();
        s.openPanel({ title: '🏆 Ngũ Hành Đại Sư', content: <RewardBody />, size: 'md' });
      }
    }
  });

  return (
    <group ref={groupRef} position={[x, y, z]}>
      <mesh ref={bodyRef} geometry={geo} position={[0, 0.45, 0]} castShadow>
        <meshStandardMaterial
          color={h.color}
          emissive={h.color}
          emissiveIntensity={0.9}
          metalness={0.2}
          roughness={0.25}
        />
      </mesh>
      {/* vầng sáng mềm quanh viên ngọc */}
      <sprite position={[0, 0.45, 0]} scale={[2.6, 2.6, 1]}>
        <spriteMaterial map={glow} color={h.color} transparent opacity={0.7} depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </sprite>
      <mesh position={[0, 0.45, 0]} scale={0.56}>
        <sphereGeometry args={[0.5, 20, 14]} />
        <meshBasicMaterial color={h.color} transparent opacity={0.2} depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </mesh>
      {/* quầng sáng trên mặt đất */}
      <mesh position={[0, -y + 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.2, 4.2]} />
        <meshBasicMaterial map={glow} color={h.color} transparent opacity={0.55} depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </mesh>
      {/* cột sáng mờ dần lên trời để nhìn thấy từ xa (hai lớp lồng nhau cho mép mềm) */}
      <mesh geometry={beamGeo} position={[0, 0.45 + 6.5, 0]}>
        <meshBasicMaterial color={h.color} alphaMap={beam} transparent opacity={0.34} depthWrite={false} blending={AdditiveBlending} side={DoubleSide} toneMapped={false} />
      </mesh>
      <mesh geometry={beamOuterGeo} position={[0, 0.45 + 6.5, 0]}>
        <meshBasicMaterial color={h.color} alphaMap={beam} transparent opacity={0.12} depthWrite={false} blending={AdditiveBlending} side={DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

export function Gems() {
  return (
    <>
      {HANH_ORDER.map((k) => (
        <GemItem key={k} k={k} />
      ))}
    </>
  );
}
