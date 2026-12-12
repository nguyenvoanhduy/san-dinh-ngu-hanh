// Bức tường Lục Thập Hoa Giáp: 60 ô (6 hàng × 10 cột; cột = 10 Thiên Can) vẽ trên MỘT canvas texture duy nhất.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { CanvasTexture, CatmullRomCurve3, ExtrudeGeometry, Shape, SRGBColorSpace, TubeGeometry, Vector3, type Group, type MeshBasicMaterial as MBM } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CAN, HANH, NAP_AM, canChiOfYear, hoaGiapAt, napAmOf, type Reading } from '@xemmenh/core';
import { LAYOUT } from '../layout';
import { useGame } from '../store';
import { Interactable } from '../interact/Interactable';
import { TextSprite } from '../ui3d/TextSprite';
import { HanhChip } from '../ui/ReadingView';
import { Part, mat, mix, textOn } from './shared';
import { capsuleBar, columnGeo, pedestalGeo, TEARDROP } from './softGeo';
import { TEX_SCALE } from '../quality';

const [WX, , WZ] = LAYOUT.hoaGiapWall.pos;

const COLS = 10;
const ROWS = 6;
const CELL_W = 200;
const CELL_H = 128;
const TITLE_H = 110;
const HEAD_H = 70;
const CANVAS_W = COLS * CELL_W;
const CANVAS_H = TITLE_H + HEAD_H + ROWS * CELL_H;
const PX_PER_M = CELL_W / 1.5; // mỗi ô rộng 1.5 m
const PLANE_W = CANVAS_W / PX_PER_M; // 15 m
const PLANE_H = CANVAS_H / PX_PER_M;
const PLANE_BOTTOM = 0.55;
const FACE_X = WX + 0.27; // mặt trước tường (hướng +X)
const FONT = '"Segoe UI", "Noto Sans", Roboto, Arial, sans-serif';

function drawWall(): CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = CANVAS_W * TEX_SCALE;
  cv.height = CANVAS_H * TEX_SCALE;
  const c = cv.getContext('2d')!;
  c.scale(TEX_SCALE, TEX_SCALE); // vẽ theo toạ độ cũ, độ phân giải nhân TEX_SCALE
  c.fillStyle = '#f3e3bf';
  c.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // tiêu đề
  c.fillStyle = '#8a1f17';
  c.fillRect(0, 0, CANVAS_W, TITLE_H);
  c.fillStyle = '#ffd54f';
  c.font = `800 58px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('🐉  LỤC THẬP HOA GIÁP  —  60 năm một vòng  🐢', CANVAS_W / 2, TITLE_H / 2 + 2);

  // hàng tiêu đề cột: 10 Thiên Can
  c.fillStyle = '#5a3b22';
  c.fillRect(0, TITLE_H, CANVAS_W, HEAD_H);
  CAN.forEach((can, i) => {
    c.fillStyle = '#fff';
    c.font = `800 34px ${FONT}`;
    c.fillText(`${can.name} ${HANH[can.hanh].symbol}`, i * CELL_W + CELL_W / 2, TITLE_H + 26);
    c.font = `600 20px ${FONT}`;
    c.fillStyle = '#f5deb3';
    c.fillText(`${can.amDuong} ${HANH[can.hanh].name}`, i * CELL_W + CELL_W / 2, TITLE_H + 53);
  });

  // 60 ô
  for (let r = 0; r < ROWS; r++) {
    for (let col = 0; col < COLS; col++) {
      const i = r * 10 + col;
      const cc = hoaGiapAt(i);
      const na = napAmOf(cc);
      const x = col * CELL_W + 6;
      const y = TITLE_H + HEAD_H + r * CELL_H + 6;
      const w = CELL_W - 12;
      const h = CELL_H - 12;
      const fill = mix(HANH[na.hanh].color, '#ffffff', 0.18);
      c.fillStyle = fill;
      c.strokeStyle = 'rgba(43,29,18,0.55)';
      c.lineWidth = 3;
      c.beginPath();
      c.roundRect(x, y, w, h, 14);
      c.fill();
      c.stroke();
      const ink = textOn(fill);
      c.fillStyle = ink;
      c.textAlign = 'center';
      let fs = 42;
      c.font = `800 ${fs}px ${FONT}`;
      const tw = c.measureText(cc.name).width;
      if (tw > w - 24) {
        fs = Math.floor((fs * (w - 24)) / tw);
        c.font = `800 ${fs}px ${FONT}`;
      }
      c.fillText(cc.name, x + w / 2, y + 62);
      fs = 21;
      c.font = `600 ${fs}px ${FONT}`;
      const nw = c.measureText(na.name).width;
      if (nw > w - 16) c.font = `600 ${Math.floor((fs * (w - 16)) / nw)}px ${FONT}`;
      c.fillText(na.name, x + w / 2, y + 98);
      c.textAlign = 'left';
      c.globalAlpha = 0.75;
      c.font = `700 18px ${FONT}`;
      c.fillText(String(i + 1), x + 10, y + 22);
      c.globalAlpha = 1;
      c.textAlign = 'right';
      c.font = `30px ${FONT}`;
      c.fillText(cc.chi.emoji, x + w - 8, y + 28);
      c.textAlign = 'center';
    }
  }
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------- Panel ----------
/** bỏ dấu để lọc tiếng Việt dễ hơn */
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

function HoaGiapPanel({ reading }: { reading: Reading | null }) {
  const thisYear = new Date().getFullYear();
  const [yearText, setYearText] = useState(String(reading ? reading.lunar.year : thisYear));
  const [filter, setFilter] = useState('');
  const myRow = useRef<HTMLTableRowElement>(null);
  const myPair = reading ? Math.floor(reading.year.hoaGiap / 2) : -1;

  useEffect(() => {
    myRow.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  const y = Number(yearText);
  const valid = Number.isInteger(y) && y >= 1900 && y <= 2100;
  const cc = valid ? canChiOfYear(y) : null;
  const na = cc ? napAmOf(cc) : null;
  const age = y <= thisYear ? thisYear - y : null;

  // năm trong chu kỳ 1984–2043 của từng cặp Nạp Âm
  const yearsOfPair = useMemo(() => {
    const m: number[][] = Array.from({ length: 30 }, () => []);
    for (let yy = 1984; yy <= 2043; yy++) m[Math.floor(canChiOfYear(yy).hoaGiap / 2)].push(yy);
    return m;
  }, []);

  const rows = NAP_AM.map((n, p) => ({ n, p, a: hoaGiapAt(p * 2), b: hoaGiapAt(p * 2 + 1) })).filter(
    ({ n, a, b }) => !filter || plain(`${a.name} ${b.name} ${n.name} ${n.meaning} ${HANH[n.hanh].name}`).includes(plain(filter)),
  );

  const inputStyle = { font: 'inherit', padding: '6px 10px', borderRadius: 10, border: '1px solid #d8c39a', background: '#fff' } as const;
  return (
    <div>
      <p style={{ margin: '0 0 8px' }}>
        60 năm Can Chi lặp lại thành một vòng — người xưa gọi là <b>một giáp</b>. Mỗi <b>2 năm liên tiếp</b> chung một
        Nạp Âm, nên có tất cả 30 cặp. Gõ một năm để tra nhé!
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={{ fontWeight: 700 }}>Năm:</label>
        <input
          type="number"
          min={1900}
          max={2100}
          value={yearText}
          onChange={(e) => setYearText(e.target.value)}
          style={{ ...inputStyle, width: 110 }}
        />
        <button className="ghost" onClick={() => setYearText(String(thisYear))}>Năm nay</button>
        {reading && <button className="ghost" onClick={() => setYearText(String(reading.lunar.year))}>Năm sinh của tôi</button>}
      </div>

      <div className="reading-hero" style={{ marginTop: 10, borderColor: na ? HANH[na.hanh].color : '#ccc' }}>
        {cc && na ? (
          <>
            <div className="big-emoji" style={{ fontSize: 48 }}>{cc.chi.emoji}</div>
            <div>
              <div className="hero-title" style={{ fontSize: 22 }}>{y}: {cc.name}</div>
              <div className="hero-sub">
                Nạp Âm: <b>{na.name}</b> ({na.meaning}) <HanhChip h={na.hanh} />
              </div>
              <div className="hero-sub" style={{ fontSize: 13 }}>
                Cặp năm: {na.pair} · Cùng Can Chi: {y - 60}, {y + 60}
              </div>
              <div className="hero-sub" style={{ fontSize: 13 }}>
                {age !== null ? `Sinh năm này thì nay ${age} tuổi (tuổi mụ ${age + 1}).` : 'Năm này ở tương lai — chưa sinh đâu nha!'}
              </div>
            </div>
          </>
        ) : (
          <p className="error" style={{ margin: 0 }}>Nhập năm trong khoảng 1900 – 2100 nhé.</p>
        )}
      </div>
      <p style={{ fontSize: 12, opacity: 0.7, margin: '4px 0 0' }}>
        Lưu ý: năm Can Chi tính theo âm lịch — sinh trước Tết thì thuộc năm trước.
      </p>

      <h4 style={{ margin: '14px 0 6px', color: 'var(--red)' }}>📜 30 cặp Nạp Âm</h4>
      <input
        placeholder="Lọc: vd. Ngọ, Kim, lửa, Thân..."
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        style={{ ...inputStyle, width: '100%', marginBottom: 6 }}
      />
      <div style={{ maxHeight: 340, overflow: 'auto', border: '1px solid #ecd9b0', borderRadius: 10 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ position: 'sticky', top: 0, background: '#f3e3bf' }}>
              <th style={{ textAlign: 'left', padding: 6 }}>#</th>
              <th style={{ textAlign: 'left', padding: 6 }}>Hai năm</th>
              <th style={{ textAlign: 'left', padding: 6 }}>Nạp Âm</th>
              <th style={{ textAlign: 'left', padding: 6 }}>Năm (1984–2043)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ n, p, a, b }) => {
              const mine = p === myPair;
              return (
                <tr
                  key={p}
                  ref={mine ? myRow : undefined}
                  style={{ borderTop: '1px dashed #e4d3ad', background: mine ? '#fff0b8' : undefined, fontWeight: mine ? 700 : undefined }}
                >
                  <td style={{ padding: '4px 6px' }}>{p + 1}</td>
                  <td style={{ padding: '4px 6px' }}>{a.name} – {b.name}{mine && ' ⭐'}</td>
                  <td style={{ padding: '4px 6px' }}>
                    <HanhChip h={n.hanh} /> {n.name} <span style={{ opacity: 0.7, fontWeight: 400 }}>({n.meaning})</span>
                  </td>
                  <td style={{ padding: '4px 6px' }}>{yearsOfPair[p].join(', ')}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={4} style={{ padding: 10, textAlign: 'center' }}>Không tìm thấy — thử từ khác nha 🔍</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- 3D ----------
const tileCenter = (i: number): { x: number; y: number; z: number } => {
  const r = Math.floor(i / 10);
  const col = i % 10;
  const localX = (col + 0.5) * 1.5 - PLANE_W / 2;
  const canvasY = TITLE_H + HEAD_H + (r + 0.5) * CELL_H;
  return { x: FACE_X + 0.04, y: PLANE_BOTTOM + PLANE_H - canvasY / PX_PER_M, z: WZ - localX };
};

function MyTileFrame({ index }: { index: number }) {
  const g = useRef<Group>(null);
  const mats = useRef<(MBM | null)[]>([]);
  const p = tileCenter(index);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const k = (Math.sin(t * 3.4) + 1) / 2;
    if (g.current) g.current.scale.setScalar(1 + k * 0.05);
    mats.current.forEach((m) => {
      if (!m) return;
      m.color.setRGB(1, 0.8 + k * 0.2, 0.2 + k * 0.6);
    });
  });
  const reg = (i: number) => (m: MBM | null) => {
    mats.current[i] = m;
  };
  return (
    <group position={[p.x, p.y, p.z]} rotation={[0, Math.PI / 2, 0]}>
      <group ref={g}>
        <mesh geometry={capsuleBar(0.04, 1.42)} position={[0, 0.47, 0]}><meshBasicMaterial ref={reg(0)} color="#ffd54f" toneMapped={false} /></mesh>
        <mesh geometry={capsuleBar(0.04, 1.42)} position={[0, -0.47, 0]}><meshBasicMaterial ref={reg(1)} color="#ffd54f" toneMapped={false} /></mesh>
        <mesh geometry={capsuleBar(0.04, 0.87)} position={[-0.73, 0, 0]} rotation={[0, 0, Math.PI / 2]}><meshBasicMaterial ref={reg(2)} color="#ffd54f" toneMapped={false} /></mesh>
        <mesh geometry={capsuleBar(0.04, 0.87)} position={[0.73, 0, 0]} rotation={[0, 0, Math.PI / 2]}><meshBasicMaterial ref={reg(3)} color="#ffd54f" toneMapped={false} /></mesh>
        <mesh position={[0, 0, -0.01]}>
          <planeGeometry args={[1.45, 0.9]} />
          <meshBasicMaterial color="#fff59d" transparent opacity={0.18} toneMapped={false} depthWrite={false} />
        </mesh>
      </group>
      <TextSprite text="⭐ Năm sinh của bạn" height={0.16} color="#2b1d12" background="rgba(255,213,79,0.96)" position={[0, 0.85, 0.2]} />
    </group>
  );
}

const WALL_HALF = PLANE_W / 2 + 0.85;
/** đỉnh tường lượn sóng: các múi nhỏ + vòm giữa cao (toạ độ s dọc tường) */
const crestY = (s: number, base: number) =>
  base + 0.16 * (1 + Math.cos((2 * Math.PI * s) / 2.5)) / 2 + 1.25 * Math.exp(-Math.pow(s / 3.4, 4));
const plinthGeo = new RoundedBoxGeometry(1.0, 0.5, PLANE_W + 1.9, 4, 0.2);

function buildWallParts(wallH: number) {
  const N = 120;
  const sh = new Shape();
  sh.moveTo(-WALL_HALF, 0);
  sh.lineTo(WALL_HALF, 0);
  for (let i = 0; i <= N; i++) {
    const sv = WALL_HALF - (2 * WALL_HALF * i) / N;
    sh.lineTo(sv, crestY(sv, wallH));
  }
  sh.closePath();
  const body = new ExtrudeGeometry(sh, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3, curveSegments: 4 });
  body.translate(0, 0, -0.17);
  // mái ngói bo trên đỉnh tường + sống nóc vàng
  const crest = (dy: number) =>
    new CatmullRomCurve3(Array.from({ length: N + 1 }, (_, i) => {
      const sv = -WALL_HALF + (2 * WALL_HALF * i) / N;
      return new Vector3(0, crestY(sv, wallH) + dy, sv);
    }));
  const capTile = new TubeGeometry(crest(0.1), 160, 0.2, 10, false);
  const capRidge = new TubeGeometry(crest(0.28), 160, 0.07, 8, false);
  // vòm cong khung bảng
  const archPts = Array.from({ length: 25 }, (_, i) => {
    const u = i / 24;
    return new Vector3(0, PLANE_BOTTOM + PLANE_H + 0.06 + 0.5 * Math.pow(Math.sin(Math.PI * u), 1.3), (u - 0.5) * (PLANE_W + 0.2));
  });
  const archFrame = new TubeGeometry(new CatmullRomCurve3(archPts), 64, 0.075, 8, false);
  return { body, capTile, capRidge, archFrame };
}

export function HoaGiapWall() {
  const reading = useGame((s) => s.reading);
  const openPanel = useGame((s) => s.openPanel);
  const texture = useMemo(drawWall, []);
  useEffect(() => () => texture.dispose(), [texture]);

  const wallH = PLANE_BOTTOM + PLANE_H + 0.3;
  const openIt = () => {
    const r = useGame.getState().reading;
    openPanel({ title: '🐉 Lục Thập Hoa Giáp', content: <HoaGiapPanel reading={r} />, size: 'lg' });
  };
  const parts = useMemo(() => buildWallParts(wallH), [wallH]);

  return (
    <group>
      {/* thân tường: đỉnh lượn sóng, vòm giữa cao, cạnh bo tròn */}
      <mesh geometry={parts.body} material={mat('#efe3c8')} position={[WX, 0, WZ]} rotation={[0, -Math.PI / 2, 0]} castShadow receiveShadow />
      <mesh geometry={parts.capTile} material={mat('#6b4a3a', { rough: 0.7 })} position={[WX, 0, WZ]} castShadow />
      <mesh geometry={parts.capRidge} material={mat('#c9a227', { metal: 0.3, rough: 0.45 })} position={[WX, 0, WZ]} />
      <mesh geometry={plinthGeo} material={mat('#8f8a80')} position={[WX, 0.25, WZ]} castShadow receiveShadow />
      {/* khung gỗ viền bảng: thanh tròn + vòm cong ở trên */}
      <mesh geometry={capsuleBar(0.075, PLANE_W + 0.2)} material={mat('#5a3b22')} position={[FACE_X, PLANE_BOTTOM - 0.06, WZ]} rotation={[0, Math.PI / 2, 0]} />
      <mesh geometry={parts.archFrame} material={mat('#5a3b22')} position={[FACE_X, 0, WZ]} />
      {[-1, 1].map((sg) => (
        <group key={sg}>
          <mesh geometry={capsuleBar(0.075, PLANE_H + 0.15)} material={mat('#5a3b22')} position={[FACE_X, PLANE_BOTTOM + PLANE_H / 2, WZ + sg * (PLANE_W / 2 + 0.08)]} rotation={[0, 0, Math.PI / 2]} />
          <Part g="sphere" c="#c9a227" p={[FACE_X, PLANE_BOTTOM + PLANE_H + 0.06, WZ + sg * (PLANE_W / 2 + 0.08)]} s={0.3} o={{ metal: 0.3 }} />
          <Part g="sphere" c="#c9a227" p={[FACE_X, PLANE_BOTTOM - 0.06, WZ + sg * (PLANE_W / 2 + 0.08)]} s={0.26} o={{ metal: 0.3 }} />
        </group>
      ))}
      {/* trụ tròn đỏ hai đầu, đỉnh trụ búp sen vàng */}
      {[-1, 1].map((sg) => (
        <group key={sg} position={[WX, 0, WZ + sg * (PLANE_W / 2 + 0.75)]}>
          <mesh geometry={pedestalGeo(0.62, 0.48, 0.5)} material={mat('#8f8a80')} castShadow />
          <mesh geometry={columnGeo(0.42, 0.34, wallH + 0.1, 0.03)} material={mat('#b3261e', { rough: 0.55 })} position={[0, 0.45, 0]} castShadow />
          <mesh geometry={TEARDROP} material={mat('#d4a62a', { metal: 0.3, rough: 0.4 })} position={[0, wallH + 0.5, 0]} scale={[0.56, 0.9, 0.56]} />
        </group>
      ))}

      {/* bảng 60 ô — một mặt phẳng, một texture */}
      <mesh position={[FACE_X, PLANE_BOTTOM + PLANE_H / 2, WZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[PLANE_W, PLANE_H]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {reading && <MyTileFrame index={reading.year.hoaGiap} />}

      <TextSprite text="Nhấn E để tra năm" height={0.2} color="#fff" background="rgba(43,29,18,0.8)" position={[FACE_X + 1.6, 1.6, WZ]} />

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.55, 4.2, PLANE_W / 2 + 0.9]} position={[WX, 4.2, WZ]} />
      </RigidBody>

      {[-4.8, 0, 4.8].map((dz, i) => (
        <Interactable
          key={i}
          id={`hoa-giap-${i}`}
          position={[WX + 3.4, 0, WZ + dz]}
          radius={3.8}
          label="Tra Lục Thập Hoa Giáp"
          onInteract={openIt}
        />
      ))}
    </group>
  );
}
