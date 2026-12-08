// Sân Ngũ Hành: đài Thổ ở giữa, bốn cột Kim (Tây) – Thủy (Bắc) – Mộc (Đông) – Hỏa (Nam).
// Hạt sáng chảy theo vòng Tương Sinh; vạch đỏ đứt nét là Tương Khắc.
import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderCollider, RigidBody } from '@react-three/rapier';
import {
  Color, DoubleSide, InstancedMesh, MeshBasicMaterial, Object3D,
  type Group, type Mesh, type MeshBasicMaterial as MBM, type PointLight,
} from 'three';
import {
  HANH, HANH_ORDER, KHAC, NAP_AM, SINH, describeHanhRelation, hanhKhacMinh, hanhSinhRa, type HanhKey,
} from '@xemmenh/core';
import { LAYOUT, type Vec3 } from '../layout';
import { useGame } from '../store';
import { Interactable } from '../interact/Interactable';
import { TextSprite } from '../ui3d/TextSprite';
import { HanhChip } from '../ui/ReadingView';
import { GEO, Inst, Part, mat, mix, textOn, type InstItem } from './shared';
import { cachedLathe, capsuleBar, columnGeo, PILL, pedestalGeo, taperTube, TEARDROP } from './softGeo';
import { puffGeo } from './softNature';

const [CX, , CZ] = LAYOUT.nguHanh.center;
const R = LAYOUT.nguHanh.radius;

/** Vị trí từng hành (x, z) */
const SPOT: Record<HanhKey, [number, number]> = {
  thuy: [CX, CZ - R], // Bắc
  hoa: [CX, CZ + R], // Nam
  moc: [CX + R, CZ], // Đông
  kim: [CX - R, CZ], // Tây
  tho: [CX, CZ],
};
const ORB_Y = 1.6;

const SINH_WHY: Record<HanhKey, string> = {
  kim: 'kim loại gặp nóng thì chảy ra như nước',
  thuy: 'nước tưới cho cây cối tươi tốt',
  moc: 'củi gỗ cháy thành lửa',
  hoa: 'lửa đốt xong để lại tro, tro hóa thành đất',
  tho: 'lòng đất kết tinh ra khoáng sản kim loại',
};
const KHAC_WHY: Record<HanhKey, string> = {
  kim: 'dao búa chặt đổ cây',
  moc: 'rễ cây đâm xuyên, hút kiệt chất đất',
  tho: 'đất đắp đê ngăn dòng nước',
  thuy: 'nước dập tắt lửa',
  hoa: 'lửa nung chảy kim loại',
};
const FUN: Record<HanhKey, string> = {
  kim: 'Kim: “Tui cứng cáp, nguyên tắc… nhưng gặp lửa là tui chảy liền, đừng hỏi.”',
  moc: 'Mộc: “Tui lớn lên mỗi ngày! Còn lớn ngang hay lớn dọc thì… tùy bữa ăn.”',
  thuy: 'Thủy: “Tui đi đâu cũng được, miễn là chảy xuống chỗ thấp. Lười? Không, thuận tự nhiên!”',
  hoa: 'Hỏa: “Nóng tính hả? Không, tui chỉ… nhiệt tình quá mức thôi.”',
  tho: 'Thổ: “Mọi người cứ dựa vào tui. Tui vững lắm. Chỉ hơi… lì thôi.”',
};

// ---------------- Panel ----------------
function HanhPanel({ hk }: { hk: HanhKey }) {
  const h = HANH[hk];
  const reading = useGame.getState().reading;
  const naps = NAP_AM.filter((n) => n.hanh === hk);
  const sinhRa = hanhSinhRa(hk);
  const khacMinh = hanhKhacMinh(hk);
  const dotStyle = (ok: boolean) => ({
    display: 'inline-block', padding: '1px 9px', margin: '2px 4px 2px 0', borderRadius: 999, fontSize: 13,
    background: ok ? '#dff3d2' : '#fbd9d5', border: `1px solid ${ok ? '#8bc34a' : '#e57373'}`,
  });
  return (
    <div>
      <p style={{ margin: '0 0 6px' }}>
        <HanhChip h={hk} /> — {h.desc}
      </p>
      <p style={{ margin: '4px 0' }}>🎭 <b>Tính cách:</b> {h.personality}</p>
      <ul style={{ margin: '6px 0', paddingLeft: 20 }}>
        <li>Hướng: <b>{h.direction}</b> · Mùa: <b>{h.season}</b></li>
        <li>Con số (Hà Đồ): <b>{h.numbers.join(', ')}</b> · Tạng phủ: <b>{h.organ}</b></li>
      </ul>
      <div>
        👍 Màu hợp: {h.luckyColors.map((c) => <span key={c} style={dotStyle(true)}>{c}</span>)}
      </div>
      <div>
        👎 Màu kỵ: {h.badColors.map((c) => <span key={c} style={dotStyle(false)}>{c}</span>)}
      </div>

      <h4 style={{ margin: '12px 0 4px', color: 'var(--red)' }}>🔄 Sinh – Khắc</h4>
      <ul style={{ margin: 0, paddingLeft: 20 }}>
        <li>🌱 {h.name} <b>sinh</b> <HanhChip h={SINH[hk]} /> — {SINH_WHY[hk]}.</li>
        <li>🤲 {h.name} <b>được sinh bởi</b> <HanhChip h={sinhRa} /> — {SINH_WHY[sinhRa]}.</li>
        <li>⚔️ {h.name} <b>khắc</b> <HanhChip h={KHAC[hk]} /> — {KHAC_WHY[hk]}.</li>
        <li>🛡️ {h.name} <b>bị khắc bởi</b> <HanhChip h={khacMinh} /> — {KHAC_WHY[khacMinh]}.</li>
      </ul>

      <h4 style={{ margin: '12px 0 4px', color: 'var(--red)' }}>🎶 6 Nạp Âm hành {h.name}</h4>
      <ul style={{ margin: 0, paddingLeft: 20, columns: 2 }}>
        {naps.map((n) => (
          <li key={n.name}><b>{n.name}</b> <span style={{ opacity: 0.75 }}>({n.meaning})</span></li>
        ))}
      </ul>

      <p className="note" style={{ marginTop: 12 }}>😄 {FUN[hk]}</p>
      {reading && (
        <p>
          Mệnh của bạn là <HanhChip h={reading.menh} /> → {describeHanhRelation(reading.menh, hk)}.
        </p>
      )}
    </div>
  );
}

/** Sơ đồ ngũ giác: cạnh ngoài xanh = Tương Sinh, ngôi sao đỏ đứt nét = Tương Khắc */
function Diagram() {
  const cx = 170;
  const cy = 158;
  const r = 108;
  const nr = 27;
  const pts = HANH_ORDER.map((_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
  const short = (a: { x: number; y: number }, b: { x: number; y: number }, pad: number) => {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / d;
    const uy = (b.y - a.y) / d;
    return { x1: a.x + ux * pad, y1: a.y + uy * pad, x2: b.x - ux * pad, y2: b.y - uy * pad };
  };
  return (
    <svg viewBox="0 25 340 265" style={{ width: '100%', maxWidth: 400, display: 'block', margin: '0 auto' }}>
      <defs>
        <marker id="ng-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#2e9d3a" />
        </marker>
        <marker id="ng-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#d32f2f" />
        </marker>
      </defs>
      {HANH_ORDER.map((_, i) => {
        const l = short(pts[i], pts[(i + 2) % 5], nr + 3);
        return <line key={`k${i}`} {...l} stroke="#d32f2f" strokeWidth="2" strokeDasharray="6 5" markerEnd="url(#ng-r)" opacity="0.8" />;
      })}
      {HANH_ORDER.map((_, i) => {
        const l = short(pts[i], pts[(i + 1) % 5], nr + 3);
        return <line key={`s${i}`} {...l} stroke="#2e9d3a" strokeWidth="4" markerEnd="url(#ng-g)" />;
      })}
      {HANH_ORDER.map((k, i) => (
        <g key={k}>
          <circle cx={pts[i].x} cy={pts[i].y} r={nr} fill={HANH[k].color} stroke="#2b1d12" strokeWidth="2" />
          <text x={pts[i].x} y={pts[i].y - 2} textAnchor="middle" fontSize="18">{HANH[k].symbol}</text>
          <text x={pts[i].x} y={pts[i].y + 15} textAnchor="middle" fontSize="12" fontWeight="800" fill={textOn(HANH[k].color)}>{HANH[k].name}</text>
        </g>
      ))}
      <text x="170" y="150" textAnchor="middle" fontSize="12" fill="#2e9d3a" fontWeight="700">━ Tương Sinh</text>
      <text x="170" y="168" textAnchor="middle" fontSize="12" fill="#d32f2f" fontWeight="700">┅ Tương Khắc</text>
    </svg>
  );
}

function AltarPanel() {
  const reading = useGame.getState().reading;
  return (
    <div>
      <p style={{ margin: '0 0 4px' }}>
        <b>Ngũ Hành</b> gồm Kim, Mộc, Thủy, Hỏa, Thổ — năm “chất” cơ bản của vạn vật. Chúng không đứng yên mà luôn
        <b> nuôi nhau (tương sinh)</b> và <b>kiềm chế nhau (tương khắc)</b> để giữ thế cân bằng.
      </p>
      <Diagram />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div className="note" style={{ background: '#e4f5dc' }}>
          <b>🌱 Tương sinh (vòng tròn)</b>
          <div style={{ fontSize: 14 }}>
            {HANH_ORDER.map((k) => (
              <div key={k}>{HANH[k].symbol} {HANH[k].name} sinh {HANH[SINH[k]].name}</div>
            ))}
          </div>
        </div>
        <div className="note" style={{ background: '#fde5e2' }}>
          <b>⚔️ Tương khắc (ngôi sao)</b>
          <div style={{ fontSize: 14 }}>
            {HANH_ORDER.map((k) => (
              <div key={k}>{HANH[k].symbol} {HANH[k].name} khắc {HANH[KHAC[k]].name}</div>
            ))}
          </div>
        </div>
      </div>
      <p className="quote">Mẹo nhớ: nước (Thủy) dập lửa (Hỏa), nhưng cũng chính nước nuôi cây (Mộc). Cùng một chất, tùy chỗ mà thành bạn hay thành… “khắc tinh”.</p>
      <div className="row" style={{ justifyContent: 'flex-start', marginBottom: 8 }}>
        <button
          className="ghost"
          onClick={() => useGame.getState().openPanel({ title: `${HANH.tho.symbol} Hành Thổ`, content: <HanhPanel hk="tho" />, size: 'md' })}
        >
          ⛰️ Xem chi tiết hành Thổ
        </button>
      </div>
      {reading ? (
        <div className="note">
          🎯 Mệnh bạn là <b>{HANH[reading.menh].name}</b> {HANH[reading.menh].symbol}: <b>hợp</b>{' '}
          <HanhChip h={reading.menhSinhRa} /> (sinh cho bạn) và cùng hành <HanhChip h={reading.menh} />; <b>kỵ</b>{' '}
          <HanhChip h={reading.khacMenh} /> (khắc bạn). Bạn sinh <HanhChip h={reading.menhSinh} /> và khắc{' '}
          <HanhChip h={reading.menhKhac} />.
        </div>
      ) : (
        <div className="row" style={{ justifyContent: 'flex-start' }}>
          <button
            className="primary"
            onClick={() => {
              const g = useGame.getState();
              g.closePanel();
              g.setFormOpen(true);
            }}
          >
            ✍️ Nhập ngày sinh để biết mệnh của bạn
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------- 3D ----------------
// nén bạc / vàng thỏi (nguyên bảo): thân lathe cong, kéo dẹp, hai đầu vểnh lên
const ingotGeo = cachedLathe('ingot', () => [[0, 0], [0.42, 0], [0.6, 0.08], [0.72, 0.22], [0.7, 0.34], [0.52, 0.3], [0.3, 0.4], [0.12, 0.44], [0, 0.44]], 32);
const trunkGeo = taperTube([[0, 0, 0], [0.1, 0.7, 0.04], [-0.08, 1.4, -0.04], [0.04, 2.2, 0]], 0.5, 0.3, { segs: 24, radial: 12, radiusFn: (t) => 0.3 + 0.34 * Math.exp(-t * 5) });
const vaseGeo = cachedLathe('vase', () => [[0, 0.3], [0.5, 0.3], [0.78, 0.45], [0.86, 0.75], [0.7, 1.05], [0.5, 1.22], [0.5, 1.4], [0.68, 1.55], [0.6, 1.6], [0.0, 1.6]], 36);
const urnGeo = cachedLathe('urn', () => [[0, 0.3], [0.62, 0.3], [0.5, 0.5], [0.42, 0.8], [0.5, 1.1], [0.74, 1.35], [0.98, 1.58], [0.92, 1.66], [0.7, 1.55], [0.0, 1.5]], 36);

interface ShellProps {
  hk: HanhKey;
  mine: boolean;
  shaft: ReactNode;
  top: ReactNode;
  topY: number;
  labelY: number;
  /** vòng sáng dưới chân: [y, bán kính trong, bán kính ngoài]; plain = không vẽ nền đá */
  ring?: [number, number, number];
  plain?: boolean;
}
/** Khung chung của mỗi cột: nền đá, vòng sáng dưới chân, phần đỉnh bay lơ lửng, nhãn */
function Shell({ hk, mine, shaft, top, topY, labelY, ring: ringDef = [0.34, 1.25, 1.75], plain }: ShellProps) {
  const h = HANH[hk];
  const mineRef = useRef(mine);
  mineRef.current = mine;
  const topRef = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const g = topRef.current;
    const m = mineRef.current;
    if (g) {
      g.position.y = topY + (m ? 0.4 + Math.sin(t * 2.2) * 0.14 : Math.sin(t * 1.2) * 0.03);
      g.rotation.y = m ? Math.sin(t * 1.3) * 0.25 : 0;
    }
    if (ring.current) {
      ring.current.visible = m;
      if (m) (ring.current.material as MBM).opacity = 0.45 + Math.sin(t * 3) * 0.2;
    }
  });
  return (
    <>
      {!plain && <mesh geometry={pedestalGeo(1.25, 1.02, 0.3)} material={mat(mix(h.color, '#6d6a63', 0.6))} castShadow receiveShadow />}
      <mesh ref={ring} position={[0, ringDef[0], 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[ringDef[1], ringDef[2], 32]} />
        <meshBasicMaterial color={h.color === '#e8e6df' ? '#ffd54f' : h.color} transparent opacity={0.5} toneMapped={false} depthWrite={false} />
      </mesh>
      {shaft}
      <group ref={topRef} position={[0, topY, 0]}>{top}</group>
      <TextSprite
        text={`${h.symbol} ${h.name} · ${hk === 'tho' ? 'Trung tâm' : h.direction}`}
        height={0.26}
        color={textOn(h.color)}
        background={h.color + 'ee'}
        position={[0, labelY, 0]}
      />
      {mine && <TextSprite text="✨ Mệnh của bạn" height={0.2} color="#2b1d12" background="rgba(255,213,79,0.95)" position={[0, labelY + 0.65, 0]} />}
    </>
  );
}

function KimPillar({ mine }: { mine: boolean }) {
  const sword = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (sword.current) sword.current.rotation.y = clock.elapsedTime * 1.2;
  });
  return (
    <Shell
      hk="kim"
      mine={mine}
      topY={2.5}
      labelY={4.7}
      shaft={
        <>
          <mesh geometry={columnGeo(0.58, 0.46, 2.1, 0.06)} material={mat('#e8e6df', { metal: 0.35, rough: 0.35 })} position={[0, 0.3, 0]} castShadow />
          <Part g="torus" c="#d4a62a" p={[0, 0.42, 0]} s={1.18} r={[Math.PI / 2, 0, 0]} o={{ metal: 0.3, rough: 0.4 }} />
          <Part g="torus" c="#d4a62a" p={[0, 2.34, 0]} s={0.96} r={[Math.PI / 2, 0, 0]} o={{ metal: 0.3, rough: 0.4 }} />
        </>
      }
      top={
        <>
          <mesh geometry={ingotGeo} material={mat('#f2c94c', { metal: 0.3, rough: 0.35, emissive: '#7a5a00', ei: 0.4 })} rotation={[0, Math.PI / 4, 0]} position={[0, 0, 0]} castShadow />
          <group ref={sword} position={[0, 0.2, 0]}>
            <mesh geometry={TEARDROP} material={mat('#f4f4f0', { metal: 0.4, rough: 0.3, emissive: '#aaaaaa', ei: 0.35 })} position={[0, 0.25, 0]} scale={[0.2, 1.7, 0.05]} />
            <mesh geometry={capsuleBar(0.045, 0.5)} material={mat('#c9a227', { metal: 0.3 })} position={[0, 0.22, 0]} />
            <Part g="cyl" c="#5a3b22" p={[0, -0.05, 0]} s={[0.1, 0.4, 0.1]} />
          </group>
        </>
      }
    />
  );
}

function MocPillar({ mine }: { mine: boolean }) {
  const crown = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (crown.current) crown.current.rotation.z = Math.sin(clock.elapsedTime * 1.3) * 0.05;
  });
  return (
    <Shell
      hk="moc"
      mine={mine}
      topY={2.2}
      labelY={5.2}
      shaft={
        <>
          <mesh geometry={trunkGeo} material={mat('#7a5230', { rough: 0.9 })} position={[0, 0.2, 0]} castShadow />
        </>
      }
      top={
        <group ref={crown}>
          <mesh geometry={puffGeo} material={mat('#3f8f3a')} position={[0, 0.5, 0]} scale={[2.2, 1.7, 2.2]} castShadow />
          <mesh geometry={puffGeo} material={mat('#58ad4a')} position={[0.7, 1.15, 0.3]} scale={[1.4, 1.15, 1.4]} castShadow />
          <mesh geometry={puffGeo} material={mat('#2f7d32')} position={[-0.7, 0.95, -0.3]} scale={[1.3, 1.05, 1.3]} castShadow />
          <mesh geometry={puffGeo} material={mat('#6fbf5a')} position={[0.1, 1.75, -0.1]} scale={[1.0, 0.8, 1.0]} />
          <mesh geometry={puffGeo} material={mat('#4aa043')} position={[-0.2, 0.2, 0.9]} scale={[1.1, 0.9, 1.1]} />
          <Part g="sphere" c="#ff8fb1" p={[0.9, 0.7, 0.8]} s={0.2} />
          <Part g="sphere" c="#ffe082" p={[-0.9, 1.2, 0.6]} s={0.2} />
        </group>
      }
    />
  );
}

function ThuyPillar({ mine }: { mine: boolean }) {
  const blob = useRef<Mesh>(null);
  const waves = useRef<(Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (blob.current) {
      const s = 1.35;
      blob.current.scale.set(s + Math.sin(t * 2.1) * 0.08, s + Math.cos(t * 2.7) * 0.1, s + Math.sin(t * 1.7) * 0.08);
    }
    waves.current.forEach((m, i) => {
      if (!m) return;
      const ph = (t * 0.45 + i / 2) % 1;
      m.scale.setScalar(1.0 + ph * 1.4);
      (m.material as MBM).opacity = (1 - ph) * 0.6;
    });
  });
  return (
    <Shell
      hk="thuy"
      mine={mine}
      topY={2.5}
      labelY={4.7}
      shaft={
        <>
          <mesh geometry={vaseGeo} material={mat('#2f6fd6', { opacity: 0.85, emissive: '#1b4aa0', ei: 0.4, rough: 0.3 })} castShadow />
          <mesh position={[0, 0.34, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[1.9, 24]} />
            <meshStandardMaterial color="#4a8bea" transparent opacity={0.7} roughness={0.15} />
          </mesh>
        </>
      }
      top={
        <>
          <mesh ref={blob} geometry={GEO.ico1} material={mat('#4b8cf0', { opacity: 0.88, emissive: '#2f6fd6', ei: 0.7, rough: 0.2 })} scale={1.35} castShadow />
          {[0, 1].map((i) => (
            <mesh key={i} ref={(m) => { waves.current[i] = m; }} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.7, 0]}>
              <ringGeometry args={[0.9, 1.0, 28]} />
              <meshBasicMaterial color="#bfe0ff" transparent opacity={0.5} depthWrite={false} side={DoubleSide} />
            </mesh>
          ))}
        </>
      }
    />
  );
}

function HoaPillar({ mine }: { mine: boolean }) {
  const flames = useRef<(Mesh | null)[]>([]);
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    flames.current.forEach((m, i) => {
      if (!m) return;
      const f = 1 + Math.sin(t * (9 + i * 3.1) + i) * 0.14 + Math.sin(t * 5.3 + i * 2) * 0.1;
      const base = [1.0, 0.75, 0.5][i];
      m.scale.set(0.8 * base * (2 - f * 0.7), 1.5 * base * f, 0.8 * base * (2 - f * 0.7));
      m.rotation.y = t * (1.5 + i);
    });
    if (light.current) light.current.intensity = 8 + Math.sin(t * 17) * 1.4 + Math.sin(t * 9.3) * 1;
  });
  return (
    <Shell
      hk="hoa"
      mine={mine}
      topY={1.95}
      labelY={4.5}
      shaft={
        <>
          <mesh geometry={urnGeo} material={mat('#8a2a1c', { rough: 0.6 })} castShadow />
          <Part g="torus" c="#d4a62a" p={[0, 1.6, 0]} s={1.9} r={[Math.PI / 2, 0, 0]} o={{ metal: 0.3, rough: 0.4 }} />
        </>
      }
      top={
        <>
          <mesh ref={(m) => { flames.current[0] = m; }} geometry={TEARDROP} material={mat('#e53935', { emissive: '#ff3d00', ei: 1.4 })} position={[0, 0.7, 0]} />
          <mesh ref={(m) => { flames.current[1] = m; }} geometry={TEARDROP} material={mat('#ff9800', { emissive: '#ff9100', ei: 1.6 })} position={[0, 0.65, 0]} />
          <mesh ref={(m) => { flames.current[2] = m; }} geometry={TEARDROP} material={mat('#ffeb3b', { emissive: '#ffea00', ei: 1.8 })} position={[0, 0.55, 0]} />
          <pointLight ref={light} color="#ff8a3d" distance={12} decay={2} intensity={8} position={[0, 1, 0]} />
        </>
      }
    />
  );
}

/** Đài Thổ ở giữa: ba tầng đất, viên tinh thể vàng, năm hạt nhỏ quay quanh (năm hành) */
function ThoAltar({ mine }: { mine: boolean }) {
  const orbit = useRef<Group>(null);
  const crystal = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (orbit.current) orbit.current.rotation.y = t * 0.6;
    if (crystal.current) crystal.current.rotation.y = t * 0.9;
  });
  const h = HANH.tho;
  return (
    <>
      <mesh geometry={pedestalGeo(2.05, 1.82, 0.4)} material={mat('#a8782f')} castShadow receiveShadow />
      <mesh geometry={pedestalGeo(1.62, 1.38, 0.5)} material={mat('#b98a3d')} position={[0, 0.4, 0]} castShadow receiveShadow />
      <mesh geometry={pedestalGeo(1.18, 0.98, 0.6)} material={mat('#c8963e')} position={[0, 0.9, 0]} castShadow receiveShadow />
      <Part g="cyl" c="#8a5a3c" p={[0, 1.55, 0]} s={[1.3, 0.12, 1.3]} />
      <Shell
        hk="tho"
        mine={mine}
        topY={2.45}
        labelY={4.4}
        plain
        ring={[0.43, 1.55, 1.95]}
        shaft={null}
        top={
          <mesh ref={crystal} geometry={GEO.ico} material={mat(h.color, { emissive: '#ffb300', ei: 1.1 })} scale={[0.9, 1.3, 0.9]} castShadow />
        }
      />
      <group ref={orbit} position={[0, 2.0, 0]}>
        {HANH_ORDER.map((k, i) => {
          const a = (i / 5) * Math.PI * 2;
          return <Part key={k} g="sphere" c={HANH[k].color} p={[Math.cos(a) * 1.5, Math.sin(a * 2) * 0.12, Math.sin(a) * 1.5]} s={0.22} o={{ emissive: HANH[k].color, ei: 1.2 }} />;
        })}
      </group>
    </>
  );
}

/** Hạt sáng chạy theo vòng Tương Sinh */
const ORBS_PER_SEG = 4;
function SinhOrbs() {
  const ref = useRef<InstancedMesh>(null);
  const tmp = useMemo(() => ({ o: new Object3D(), a: new Color(), b: new Color(), c: new Color() }), []);
  const mt = useMemo(() => new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), []);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = clock.elapsedTime;
    let idx = 0;
    for (let k = 0; k < 5; k++) {
      const from = HANH_ORDER[k];
      const to = HANH_ORDER[(k + 1) % 5];
      tmp.a.set(HANH[from].color);
      tmp.b.set(HANH[to].color);
      for (let j = 0; j < ORBS_PER_SEG; j++) {
        const u = (t * 0.16 + j / ORBS_PER_SEG) % 1;
        let x: number;
        let z: number;
        if (k < 3) {
          // cung tròn bán kính R: Kim(Tây 270°) → Thủy(Bắc 360°) → Mộc(Đông 90°) → Hỏa(Nam 180°)
          const deg = 270 + 90 * (k + u);
          const a = (deg * Math.PI) / 180;
          x = CX + R * Math.sin(a);
          z = CZ - R * Math.cos(a);
        } else if (k === 3) {
          x = CX;
          z = CZ + R * (1 - u); // Hỏa → Thổ
        } else {
          x = CX - R * u; // Thổ → Kim
          z = CZ;
        }
        const s = Math.min(1, u * 5, (1 - u) * 5);
        tmp.o.position.set(x, ORB_Y + Math.sin(u * Math.PI) * 0.35, z);
        tmp.o.scale.setScalar(0.26 * s + 0.02);
        tmp.o.updateMatrix();
        m.setMatrixAt(idx, tmp.o.matrix);
        tmp.c.copy(tmp.a).lerp(tmp.b, u);
        m.setColorAt(idx, tmp.c);
        idx++;
      }
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[GEO.sphere, mt, 5 * ORBS_PER_SEG]} frustumCulled={false} />;
}

/** Vạch Tương Khắc: các nét đỏ đứt trên sân (cung Bézier để không chồng lên nhau) */
function KhacDashes() {
  const items = useMemo<InstItem[]>(() => {
    // điểm điều khiển lệch khỏi đường thẳng để năm nét tách bạch
    const ctrl: Record<HanhKey, [number, number]> = {
      kim: [CX, CZ + 4.5], // Kim → Mộc, vồng xuống phía Nam
      moc: [CX + 4.6, CZ + 1.4], // Mộc → Thổ
      tho: [CX + 1.3, CZ - 4.6], // Thổ → Thủy
      thuy: [CX - 4.5, CZ], // Thủy → Hỏa, vồng sang phía Tây
      hoa: [CX - 7.5, CZ + 7.5], // Hỏa → Kim, vồng ra ngoài
    };
    const out: InstItem[] = [];
    (Object.keys(KHAC) as HanhKey[]).forEach((a) => {
      const [ax, az] = SPOT[a];
      const [bx, bz] = SPOT[KHAC[a]];
      const [qx, qz] = ctrl[a];
      const N = 16;
      for (let i = 0; i < N; i++) {
        const t = (i + 0.5) / N;
        const u = 1 - t;
        const x = u * u * ax + 2 * u * t * qx + t * t * bx;
        const z = u * u * az + 2 * u * t * qz + t * t * bz;
        const dx = 2 * u * (qx - ax) + 2 * t * (bx - qx);
        const dz = 2 * u * (qz - az) + 2 * t * (bz - qz);
        out.push({ p: [x, 0.09, z], s: [0.12, 0.03, 0.5], r: [0, Math.atan2(dx, dz), 0] });
      }
    });
    return out;
  }, []);
  const mt = useMemo(() => new MeshBasicMaterial({ color: '#e53935', transparent: true, opacity: 0.42, depthWrite: false }), []);
  return <Inst items={items} geo={PILL} material={mt} />;
}

export function NguHanhZone() {
  const reading = useGame((s) => s.reading);
  const openPanel = useGame((s) => s.openPanel);
  const menh = reading?.menh;
  const open = (hk: HanhKey) =>
    openPanel({ title: `${HANH[hk].symbol} Hành ${HANH[hk].name}`, content: <HanhPanel hk={hk} />, size: 'md' });

  const rel = (hk: HanhKey) => (
    <group key={hk} position={[SPOT[hk][0], 0, SPOT[hk][1]]}>
      {hk === 'kim' && <KimPillar mine={menh === 'kim'} />}
      {hk === 'moc' && <MocPillar mine={menh === 'moc'} />}
      {hk === 'thuy' && <ThuyPillar mine={menh === 'thuy'} />}
      {hk === 'hoa' && <HoaPillar mine={menh === 'hoa'} />}
      {hk === 'tho' && <ThoAltar mine={menh === 'tho'} />}
    </group>
  );

  return (
    <group>
      {HANH_ORDER.map(rel)}
      {/* vòng sáng Tương Sinh trên sân */}
      <mesh position={[CX, 0.08, CZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[R - 0.09, R + 0.09, 72]} />
        <meshBasicMaterial color="#6bd36b" transparent opacity={0.35} depthWrite={false} toneMapped={false} />
      </mesh>
      <SinhOrbs />
      <KhacDashes />

      <RigidBody type="fixed" colliders={false}>
        {HANH_ORDER.filter((k) => k !== 'tho').map((k) => (
          <CylinderCollider key={k} args={[1.2, 0.95]} position={[SPOT[k][0], 1.2, SPOT[k][1]]} />
        ))}
        <CylinderCollider args={[0.8, 2.0]} position={[CX, 0.8, CZ]} />
      </RigidBody>

      {HANH_ORDER.map((k) => {
        const pos: Vec3 = [SPOT[k][0], 0, SPOT[k][1]];
        return (
          <Interactable
            key={k}
            id={`hanh-${k}`}
            position={pos}
            radius={k === 'tho' ? 3.8 : 3.2}
            label={k === 'tho' ? 'Xem đài Ngũ Hành (Thổ)' : `Xem hành ${HANH[k].name} ${HANH[k].symbol}`}
            onInteract={() =>
              k === 'tho'
                ? openPanel({ title: '🌀 Ngũ Hành tương sinh – tương khắc', content: <AltarPanel />, size: 'md' })
                : open(k)
            }
          />
        );
      })}
    </group>
  );
}
