// La bàn Bát Trạch: bệ bát giác, mặt la bàn vẽ bằng canvas (Bắc ở phía -Z), kim quay chậm.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderCollider, RigidBody } from '@react-three/rapier';
import { CanvasTexture, MeshBasicMaterial, SRGBColorSpace, TorusGeometry, type Group } from 'three';
import { HANH, cungMenh, type Cung, type Gender, type Reading } from '@xemmenh/core';
import { LAYOUT } from '../layout';
import { useGame } from '../store';
import { Interactable } from '../interact/Interactable';
import { TextSprite } from '../ui3d/TextSprite';
import { HanhChip } from '../ui/ReadingView';
import { Part, mat, mix } from './shared';
import { cachedLathe } from './softGeo';
import { HOOK, hookPostGeo, lanternBodyGeo, lanternMats, lanternTasselGeo, lanternTrimGeo } from './softLantern';
import { TEX_SCALE } from '../quality';

const [BX, , BZ] = LAYOUT.batTrach.pos;
const FACE_R = 5.9;
const FONT = '"Segoe UI", "Noto Sans", Roboto, Arial, sans-serif';

/** 8 hướng theo chiều kim đồng hồ bắt đầu từ Bắc (góc k × 45°) */
const DIRS = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];

/** Lấy đủ 8 cung (quái) từ cungMenh để không phải chép tay dữ liệu */
const CUNGS: Cung[] = (() => {
  const m = new Map<string, Cung>();
  for (let y = 0; y < 9; y++) for (const g of ['nam', 'nu'] as Gender[]) m.set(cungMenh(y, g).name, cungMenh(y, g));
  return [...m.values()];
})();
const cungAt = (dir: string) => CUNGS.find((c) => c.direction === dir)!;

/** vạch quẻ từ dưới lên: 1 = vạch liền (dương), 0 = vạch đứt (âm) */
const TRIGRAM: Record<string, number[]> = {
  Càn: [1, 1, 1], Đoài: [1, 1, 0], Ly: [1, 0, 1], Chấn: [1, 0, 0],
  Tốn: [0, 1, 1], Khảm: [0, 1, 0], Cấn: [0, 0, 1], Khôn: [0, 0, 0],
};
const GOOD_LABEL: { key: keyof Cung['good']; name: string; hint: string }[] = [
  { key: 'sinhKhi', name: 'Sinh Khí', hint: 'tài lộc, phát triển' },
  { key: 'thienY', name: 'Thiên Y', hint: 'sức khỏe, gặp quý nhân' },
  { key: 'dienNien', name: 'Diên Niên', hint: 'tình cảm, các mối quan hệ' },
  { key: 'phucVi', name: 'Phục Vị', hint: 'bình an, vững vàng' },
];

function drawCompass(reading: Reading | null): CanvasTexture {
  const S = 1024;
  const cv = document.createElement('canvas');
  cv.width = S * TEX_SCALE;
  cv.height = S * TEX_SCALE;
  const c = cv.getContext('2d')!;
  c.scale(TEX_SCALE, TEX_SCALE); // vẽ theo toạ độ S, độ phân giải nhân TEX_SCALE
  const cx = S / 2;
  const R = S / 2 - 6;
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180; // 0° = Bắc = hướng lên trên canvas

  // hướng tốt của người chơi → tên phúc/cát
  const goodOf: Record<string, string> = {};
  if (reading) for (const g of GOOD_LABEL) goodOf[reading.cung.good[g.key]] = g.name;

  c.fillStyle = '#f7ead0';
  c.beginPath();
  c.arc(cx, cx, R, 0, Math.PI * 2);
  c.fill();

  DIRS.forEach((dir, k) => {
    const cung = cungAt(dir);
    const a0 = rad(k * 45 - 22.5);
    const a1 = rad(k * 45 + 22.5);
    const isGood = dir in goodOf;
    c.beginPath();
    c.moveTo(cx, cx);
    c.arc(cx, cx, R - 30, a0, a1);
    c.closePath();
    c.fillStyle = isGood ? '#ffd54f' : mix(HANH[cung.hanh].color, '#ffffff', 0.62);
    c.fill();
    c.strokeStyle = '#5a3b22';
    c.lineWidth = 4;
    c.stroke();
  });

  // cung mệnh của người chơi: viền đỏ dày
  if (reading) {
    const k = DIRS.indexOf(reading.cung.direction);
    c.beginPath();
    c.moveTo(cx, cx);
    c.arc(cx, cx, R - 30, rad(k * 45 - 22.5), rad(k * 45 + 22.5));
    c.closePath();
    c.strokeStyle = '#d32f2f';
    c.lineWidth = 14;
    c.stroke();
  }

  // vòng ngoài trang trí + vạch chia
  c.strokeStyle = '#8a1f17';
  c.lineWidth = 10;
  c.beginPath();
  c.arc(cx, cx, R - 4, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = 3;
  for (let d = 0; d < 360; d += 5) {
    const a = rad(d);
    const l = d % 45 === 0 ? 26 : 12;
    c.beginPath();
    c.moveTo(cx + (R - 30) * Math.cos(a), cx + (R - 30) * Math.sin(a));
    c.lineTo(cx + (R - 30 + l) * Math.cos(a), cx + (R - 30 + l) * Math.sin(a));
    c.stroke();
  }

  c.textAlign = 'center';
  c.textBaseline = 'middle';
  DIRS.forEach((dir, k) => {
    const cung = cungAt(dir);
    const a = rad(k * 45);
    const at = (r: number) => [cx + r * Math.cos(a), cx + r * Math.sin(a)] as const;
    // tên hướng
    const [dx, dy] = at(R - 95);
    c.fillStyle = '#2b1d12';
    c.font = `800 46px ${FONT}`;
    c.fillText(dir, dx, dy);
    // tên quái + hành
    const [qx, qy] = at(R - 175);
    c.font = `800 52px ${FONT}`;
    c.fillStyle = '#5a1a12';
    c.fillText(`${cung.name} ${HANH[cung.hanh].symbol}`, qx, qy);
    // vạch quẻ
    const [tx, ty] = at(R - 255);
    c.fillStyle = '#2b1d12';
    TRIGRAM[cung.name].forEach((yang, i) => {
      const y = ty + 22 - i * 22;
      if (yang) c.fillRect(tx - 36, y - 6, 72, 12);
      else {
        c.fillRect(tx - 36, y - 6, 29, 12);
        c.fillRect(tx + 7, y - 6, 29, 12);
      }
    });
    // nhãn hướng tốt
    if (dir in goodOf) {
      const [gx, gy] = at(R - 330);
      c.fillStyle = '#8a1f17';
      c.font = `800 34px ${FONT}`;
      c.fillText(goodOf[dir], gx, gy);
    }
    if (reading && dir === reading.cung.direction) {
      const [gx, gy] = at(R - 365);
      c.fillStyle = '#d32f2f';
      c.font = `800 28px ${FONT}`;
      c.fillText('★ cung bạn', gx, gy);
    }
  });

  // mặt trời trung tâm
  c.fillStyle = '#fff8ea';
  c.strokeStyle = '#8a1f17';
  c.lineWidth = 8;
  c.beginPath();
  c.arc(cx, cx, 85, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#8a1f17';
  c.font = `800 30px ${FONT}`;
  c.fillText('BÁT', cx, cx - 18);
  c.fillText('TRẠCH', cx, cx + 20);

  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------- Panel ----------
function CungCard({ cung }: { cung: Cung }) {
  return (
    <div className="reading-hero" style={{ borderColor: HANH[cung.hanh].color, flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
      <div className="hero-title" style={{ fontSize: 22 }}>Cung {cung.name} (số {cung.number})</div>
      <div>
        {cung.group} · <HanhChip h={cung.hanh} /> · hướng cung: {cung.direction}
      </div>
      <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>
        {GOOD_LABEL.map((g) => (
          <li key={g.key}>
            <b>{g.name}</b> ({g.hint}): <b style={{ color: '#a5281f' }}>{cung.good[g.key]}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Calculator({ reading }: { reading: Reading | null }) {
  const [year, setYear] = useState(String(reading ? reading.lunar.year : 1995));
  const [gender, setGender] = useState<Gender>(reading ? reading.input.gender : 'nam');
  const y = Number(year);
  const valid = Number.isInteger(y) && y >= 1900 && y <= 2100;
  const cung = valid ? cungMenh(y, gender) : null;
  return (
    <div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={{ fontWeight: 700 }}>Năm sinh (âm lịch):</label>
        <input
          type="number"
          min={1900}
          max={2100}
          value={year}
          onChange={(e) => setYear(e.target.value)}
          style={{ font: 'inherit', padding: '6px 10px', borderRadius: 10, border: '1px solid #d8c39a', width: 110 }}
        />
        {(['nam', 'nu'] as Gender[]).map((g) => (
          <label key={g} style={{ display: 'flex', gap: 4, alignItems: 'center', cursor: 'pointer' }}>
            <input type="radio" name="bt-gender" checked={gender === g} onChange={() => setGender(g)} />
            {g === 'nam' ? '👨 Nam' : '👩 Nữ'}
          </label>
        ))}
      </div>
      <div style={{ marginTop: 8 }}>
        {cung ? <CungCard cung={cung} /> : <p className="error">Nhập năm trong khoảng 1900 – 2100.</p>}
      </div>
      <p style={{ fontSize: 12, opacity: 0.7 }}>
        Dùng năm sinh âm lịch: sinh trước Tết thì lấy năm trước. Nam và nữ tính ngược chiều nhau nên có thể ra cung khác nhau.
      </p>
    </div>
  );
}

function BatTrachPanel({ reading }: { reading: Reading | null }) {
  const dong = CUNGS.filter((c) => c.group === 'Đông tứ mệnh');
  const tay = CUNGS.filter((c) => c.group === 'Tây tứ mệnh');
  const fmt = (l: Cung[]) => l.map((c) => `${c.name} (${c.direction})`).join(', ');
  return (
    <div>
      <p style={{ margin: '0 0 6px' }}>
        <b>Bát Trạch</b> (“tám nhà”) chia không gian thành <b>8 hướng</b> ứng với <b>8 quái</b>. Mỗi người có một
        <b> cung mệnh</b> tính từ năm sinh và giới tính, từ đó biết 4 hướng tốt hợp với mình để đặt cửa, giường, bàn
        làm việc, bàn thờ…
      </p>
      <ul style={{ margin: '4px 0', paddingLeft: 20 }}>
        <li>🌅 <b>Đông tứ mệnh</b>: {fmt(dong)}</li>
        <li>🌇 <b>Tây tứ mệnh</b>: {fmt(tay)}</li>
      </ul>
      <p style={{ margin: '4px 0' }}>
        Người thuộc nhóm nào thì hợp các hướng của nhóm đó. 4 hướng tốt: <b>Sinh Khí</b>, <b>Thiên Y</b>,{' '}
        <b>Diên Niên</b>, <b>Phục Vị</b>; 4 hướng xấu: Tuyệt Mệnh, Ngũ Quỷ, Họa Hại, Lục Sát.
      </p>

      <h4 style={{ margin: '12px 0 4px', color: 'var(--red)' }}>🧭 Cung mệnh của bạn</h4>
      {reading ? (
        <>
          <CungCard cung={reading.cung} />
          <p className="note" style={{ marginTop: 8 }}>
            😄 Kim la bàn đang chỉ về hướng <b>Sinh Khí ({reading.cung.good.sinhKhi})</b> cho bạn. Nhưng nhớ nha: hướng
            tốt nhất vẫn là hướng… có Wi-Fi mạnh!
          </p>
        </>
      ) : (
        <div>
          <p>Bạn chưa nhập ngày sinh nên la bàn chưa biết chỉ hướng nào cho bạn.</p>
          <button
            className="primary"
            onClick={() => {
              const g = useGame.getState();
              g.closePanel();
              g.setFormOpen(true);
            }}
          >
            ✍️ Nhập ngày sinh
          </button>
        </div>
      )}

      <h4 style={{ margin: '14px 0 4px', color: 'var(--red)' }}>🧮 Máy tính cung mệnh</h4>
      <Calculator reading={reading} />
      <p className="disclaimer">Phong thủy mang tính tham khảo văn hóa & giải trí.</p>
    </div>
  );
}

// ---------- 3D ----------
// bệ tròn: mặt phẳng rộng, vành bo tròn mềm, bậc thấp bên ngoài (dễ bước lên)
const platformGeo = cachedLathe('bt-platform', () => [
  [0, 0], [7.5, 0], [7.52, 0.03], [7.4, 0.07], [7.05, 0.09], [6.95, 0.12], [6.97, 0.17], [6.8, 0.2], [6.5, 0.19], [6.1, 0.17], [0, 0.17],
], 96);
const rimMat = new MeshBasicMaterial({ color: '#c9a227', toneMapped: false });
const rimGeo = new TorusGeometry(FACE_R + 0.09, 0.09, 12, 96).rotateX(Math.PI / 2);

function Needle({ reading }: { reading: Reading | null }) {
  const g = useRef<Group>(null);
  const angle = useRef(0);
  const readingRef = useRef(reading);
  readingRef.current = reading;
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const r = readingRef.current;
    if (r) {
      // kim "hít" về hướng Sinh Khí rồi rung rinh
      const k = DIRS.indexOf(r.cung.good.sinhKhi);
      const target = -(k * Math.PI) / 4 + Math.sin(t * 2.6) * 0.07;
      const d = Math.atan2(Math.sin(target - angle.current), Math.cos(target - angle.current));
      angle.current += d * Math.min(1, dt * 2.2);
    } else {
      angle.current += dt * 0.5;
    }
    if (g.current) {
      g.current.rotation.y = angle.current;
      g.current.position.y = 0.32 + Math.sin(t * 2) * 0.02;
    }
  });
  return (
    <group ref={g} position={[0, 0.32, 0]}>
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <Part g="cone" c="#d32f2f" p={[0, 1.2, 0]} s={[0.5, 2.4, 0.12]} o={{ emissive: '#7a0000', ei: 0.4 }} />
      </group>
      <group rotation={[Math.PI / 2, 0, 0]}>
        <Part g="cone" c="#f5f5f5" p={[0, 1.0, 0]} s={[0.5, 2.0, 0.12]} />
      </group>
      <Part g="sphere" c="#c9a227" s={0.4} o={{ metal: 0.3, emissive: '#7a5a00', ei: 0.4 }} />
    </group>
  );
}

export function BatTrachZone() {
  const reading = useGame((s) => s.reading);
  const openPanel = useGame((s) => s.openPanel);
  const texture = useMemo(() => drawCompass(reading), [reading]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group position={[BX, 0, BZ]}>
      {/* bệ tròn thoải để bước lên được */}
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.1, 6.95]} position={[0, 0.1, 0]} />
        <CylinderCollider args={[0.04, 7.5]} position={[0, 0.04, 0]} />
      </RigidBody>
      <mesh geometry={platformGeo} material={mat('#9a948a')} receiveShadow castShadow />
      <mesh position={[0, 0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[FACE_R, 96]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <mesh geometry={rimGeo} material={rimMat} position={[0, 0.19, 0]} />
      <Needle reading={reading} />

      {/* tám cột đèn lồng Hội An quanh bệ (móc cong hướng vào la bàn) */}
      {DIRS.map((_, k) => {
        const a = (k * Math.PI) / 4;
        const x = Math.sin(a) * 7.9;
        const z = -Math.cos(a) * 7.9;
        return (
          <group key={k} position={[x, 0, z]}>
            <mesh geometry={hookPostGeo} material={lanternMats.iron} rotation={[0, Math.atan2(-Math.cos(a), -Math.sin(a)), 0]} castShadow />
            <group position={[-Math.sin(a) * HOOK.x, HOOK.y - 0.54, Math.cos(a) * HOOK.x]} scale={[0.64, 0.7, 0.64]}>
              <mesh geometry={lanternBodyGeo} material={lanternMats.glow} />
              <mesh geometry={lanternTrimGeo} material={lanternMats.trim} />
              <mesh geometry={lanternTasselGeo} material={lanternMats.tassel} />
            </group>
          </group>
        );
      })}
      <TextSprite text="🧭 La bàn Bát Trạch" height={0.3} color="#fff" background="rgba(43,29,18,0.8)" position={[0, 3.2, 0]} />

      <Interactable
        id="bat-trach"
        position={[BX, 0, BZ]}
        radius={6.8}
        label="Xem La bàn Bát Trạch"
        onInteract={() => {
          const r = useGame.getState().reading;
          openPanel({ title: '🧭 Bát Trạch — La bàn hướng nhà', content: <BatTrachPanel reading={r} />, size: 'lg' });
        }}
      />
    </group>
  );
}
