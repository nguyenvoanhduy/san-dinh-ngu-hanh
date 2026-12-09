import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, type Group } from 'three';
import { CHI, HANH, canChiOfYear, compatibility, napAmOf, type CompatInput } from '@xemmenh/core';
import { Avatar, type AvatarMotion } from '../player/Avatar';
import { playerState } from '../player/playerState';
import { TextSprite } from '../ui3d/TextSprite';
import { interactables, type InteractableEntry } from '../interact/registry';
import { useGame } from '../store';
import { remotes, startNet, useNet, type Remote } from './socket';
import { LOW } from '../quality';
import { GEO, mat } from '../zones/shared';

/** Chế độ nhẹ: người chơi xa hơn khoảng này (m) vẽ bằng hình nhân đơn giản */
const FAR_BLOB = 20;

const EMOTE_MS = 3500;
const BUBBLE_MS = 5000;
const NEAR = 3;
const NEUTRAL = '#9e9e9e';

// ───────── tiện ích ─────────
function compatInputOf(lunarYear: number): CompatInput {
  const year = canChiOfYear(lunarYear);
  return { year, napAm: napAmOf(year) };
}

function localCompatInput(): CompatInput | null {
  const r = useGame.getState().reading;
  return r ? { year: r.year, napAm: r.napAm } : null;
}

/** Ngắt dòng ~28 ký tự theo từ */
function wrap(text: string, max = 28): string {
  const lines: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let w = word;
    while (Array.from(w).length > max) {
      if (cur) { lines.push(cur); cur = ''; }
      const chars = Array.from(w);
      lines.push(chars.slice(0, max).join(''));
      w = chars.slice(max).join('');
    }
    if (!cur) cur = w;
    else if (Array.from(cur).length + 1 + Array.from(w).length <= max) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 5).join('\n');
}

function shortestAngleLerp(a: number, b: number, k: number): number {
  const twoPi = Math.PI * 2;
  let d = (b - a) % twoPi;
  if (d > Math.PI) d -= twoPi;
  else if (d < -Math.PI) d += twoPi;
  return a + d * k;
}

const scoreText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

// ───────── bảng hợp tuổi ─────────
function Row({ children }: { children: ReactNode }) {
  return <li style={{ margin: '6px 0', lineHeight: 1.45 }}>{children}</li>;
}

function PersonCard({ title, name, year, napAm }: { title: string; name: string; year: CompatInput['year']; napAm: CompatInput['napAm'] }) {
  const color = HANH[napAm.hanh].color;
  return (
    <div style={{ flex: 1, minWidth: 0, textAlign: 'center', padding: '10px 6px', borderRadius: 14, background: '#fff', borderTop: `6px solid ${color}`, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
      <div style={{ fontSize: 12, opacity: 0.6 }}>{title}</div>
      <div style={{ fontSize: 34 }}>{CHI[year.chi.index].emoji}</div>
      <div style={{ fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
      <div style={{ fontSize: 14 }}>{year.name}</div>
      <div style={{ fontSize: 13, opacity: 0.8 }}>
        {HANH[napAm.hanh].symbol} Mệnh {HANH[napAm.hanh].name} · {napAm.name}
      </div>
    </div>
  );
}

function CompatPanelBody({ remoteId }: { remoteId: string }) {
  const r = remotes.get(remoteId);
  const mine = localCompatInput();
  const reading = useGame.getState().reading;
  const hello = () => {
    useGame.getState().setEmote('👋');
    useGame.getState().toast(`👋 Đã gửi lời chào${r ? ' tới ' + r.name : ''}!`);
  };

  if (!r) return <p>Bạn ấy vừa rời sân đình mất rồi. 🍃</p>;

  if (!mine) {
    return (
      <div>
        <p>
          Bạn chưa cho Thầy Đồ biết ngày sinh nên chưa xem được độ hợp với <b>{r.name}</b>. Ghé Thầy Đồ (hoặc bấm nút bên dưới) để xem tuổi nhé! 🧙
        </p>
        <button className="primary" onClick={() => { useGame.getState().closePanel(); useGame.getState().setFormOpen(true); }}>
          Xem tuổi của tôi
        </button>
      </div>
    );
  }
  if (r.lunarYear == null) {
    return (
      <div>
        <p>
          <b>{r.name}</b> chưa xem tuổi nên chưa biết hợp hay khắc. Rủ bạn ấy ghé Thầy Đồ đi! 😄
        </p>
        <button className="primary" onClick={hello}>Gửi lời chào 👋</button>
      </div>
    );
  }

  const theirs = compatInputOf(r.lunarYear);
  const res = compatibility(mine, theirs);
  const color = res.score >= 7.5 ? '#2e7d32' : res.score >= 5 ? '#e08a00' : '#c62828';
  return (
    <div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'stretch' }}>
        <PersonCard title="Bạn" name={reading?.input.name || 'Bạn'} year={mine.year} napAm={mine.napAm} />
        <div style={{ alignSelf: 'center', fontSize: 26 }}>{res.emoji}</div>
        <PersonCard title="Người chơi" name={r.name} year={theirs.year} napAm={theirs.napAm} />
      </div>
      <div style={{ textAlign: 'center', margin: '14px 0 6px' }}>
        <div style={{ fontSize: 46, fontWeight: 900, color, lineHeight: 1 }}>
          {scoreText(res.score)}<span style={{ fontSize: 24 }}>/10</span> {res.emoji}
        </div>
        <div style={{ fontSize: 20, fontWeight: 800, color }}>{res.verdict}</div>
      </div>
      <ul style={{ paddingLeft: 20, margin: '8px 0' }}>
        <Row>🌿 {res.menh}</Row>
        <Row>🐾 {res.chi}</Row>
        <Row>☯️ {res.can}</Row>
      </ul>
      <p className="note" style={{ textAlign: 'center', fontStyle: 'italic' }}>{res.funny}</p>
      <div style={{ textAlign: 'center' }}>
        <button className="primary" onClick={hello}>Gửi lời chào 👋</button>
      </div>
      <p className="disclaimer">Chỉ để vui thôi nha — duyên phận do mình tạo, đâu phải do con giáp! 😉</p>
    </div>
  );
}

function openCompat(remoteId: string) {
  const r = remotes.get(remoteId);
  useGame.getState().openPanel({
    title: r ? `Hợp tuổi với ${r.name}` : 'Hợp tuổi',
    size: 'md',
    content: <CompatPanelBody remoteId={remoteId} />,
  });
}

// ───────── người chơi khác ─────────
function RemotePlayer({ id }: { id: string }) {
  // đọc lại khi profile đổi (useNet.rev kích hoạt render ở NetLayer)
  const r = remotes.get(id);
  const group = useRef<Group>(null);
  const full = useRef<Group>(null);
  const blob = useRef<Group>(null);
  const speedRef = useRef(0);
  const dancingRef = useRef(false);
  /** vy suy ra từ độ cao nội suy (làm mượt) → hoạt ảnh nhảy/rơi/tiếp đất cho người chơi khác */
  const motionRef = useRef<AvatarMotion>({ vy: 0, grounded: true });
  const yTrack = useRef({ prevY: NaN, vy: 0, air: false });
  const [emote, setEmote] = useState<string | null>(null);
  const [emoteAt, setEmoteAt] = useState(0);
  const [bubble, setBubble] = useState<string | null>(null);

  const entry = useMemo<InteractableEntry>(
    () => ({
      id: 'player:' + id,
      position: new Vector3(),
      radius: NEAR,
      label: `Xem hợp tuổi với ${r?.name ?? ''}`,
      onInteract: () => openCompat(id),
    }),
    [id], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    interactables.set(entry.id, entry);
    return () => {
      interactables.delete(entry.id);
    };
  }, [entry]);

  useFrame(({ camera: cam }, dt) => {
    const p: Remote | undefined = remotes.get(id);
    if (!p || !group.current) return;
    if (p.pos.distanceToSquared(p.target) > 20 * 20) p.pos.copy(p.target); // dịch chuyển xa → nhảy thẳng tới
    const k = 1 - Math.exp(-dt * 14);
    p.pos.lerp(p.target, k);
    p.rotY = shortestAngleLerp(p.rotY, p.targetRot, 1 - Math.exp(-dt * 12));
    group.current.position.set(p.pos.x, p.pos.y - 0.9, p.pos.z);
    group.current.rotation.y = p.rotY;
    speedRef.current = p.speed;
    dancingRef.current = p.dancing;
    const yt = yTrack.current;
    if (dt > 0) {
      if (Number.isNaN(yt.prevY) || Math.abs(p.pos.y - yt.prevY) > 3) yt.prevY = p.pos.y; // vừa xuất hiện / dịch chuyển
      yt.vy += ((p.pos.y - yt.prevY) / dt - yt.vy) * (1 - Math.exp(-dt * 10));
      yt.prevY = p.pos.y;
      // trễ (hysteresis): bay khi |vy| > 1.2, chạm đất khi < 0.5
      yt.air = yt.air ? Math.abs(yt.vy) > 0.5 : Math.abs(yt.vy) > 1.2;
      motionRef.current.vy = yt.vy;
      motionRef.current.grounded = !yt.air;
    }
    entry.position.copy(p.pos);
    entry.label = `Xem hợp tuổi với ${p.name}`;
    // chế độ nhẹ: ở xa → hình nhân đơn giản (3 lệnh vẽ) thay cho nhân vật đầy đủ (~40)
    if (LOW && full.current && blob.current) {
      const isFar = p.pos.distanceTo(cam.position) > FAR_BLOB;
      full.current.visible = !isFar;
      blob.current.visible = isFar;
    }

    const now = performance.now();
    const e = p.emote && now - p.emote.at < EMOTE_MS ? p.emote.emoji : null;
    setEmote((cur) => (cur === e ? cur : e));
    const ea = e && p.emote ? p.emote.at : 0;
    setEmoteAt((cur) => (cur === ea || !ea ? cur : ea));
    const b = p.bubble && now - p.bubble.at < BUBBLE_MS ? p.bubble.text : null;
    setBubble((cur) => (cur === b ? cur : b));
  });

  if (!r) return null;
  const color = r.menh ? HANH[r.menh].color : NEUTRAL;
  const badge = r.lunarYear != null ? CHI[canChiOfYear(r.lunarYear).chi.index].emoji : undefined;
  const wrapped = bubble ? wrap(bubble) : null;
  const lines = wrapped ? wrapped.split('\n').length : 0;
  const bh = 0.22 * (lines + 0.5);

  return (
    <group ref={group} position={[r.pos.x, r.pos.y - 0.9, r.pos.z]}>
      <group ref={full}>
        <Avatar
          color={color}
          name={r.name}
          badge={badge}
          emote={emote}
          emoteKey={emoteAt}
          speedRef={speedRef}
          dancingRef={dancingRef}
          motionRef={motionRef}
        />
      </group>
      {LOW && (
        <group ref={blob} visible={false}>
          <mesh geometry={GEO.capsule} material={mat(color)} position={[0, 0.75, 0]} scale={[0.7, 1.1, 0.6]} />
          <mesh geometry={GEO.sphere} material={mat('#f1c9a0')} position={[0, 1.6, 0]} scale={0.62} />
          <mesh geometry={GEO.cone} material={mat('#e9d38a')} position={[0, 2.02, 0]} scale={[1.1, 0.4, 1.1]} />
        </group>
      )}
      {wrapped && (
        <TextSprite text={wrapped} height={0.22} color="#2b1d12" background="rgba(255,248,234,0.95)" fontWeight={600} position={[0, 4.05 + bh / 2, 0]} />
      )}
    </group>
  );
}

/** Toast "💞 Bạn và Minh: Rất hợp (8.5/10)" khi lại gần lần đầu (mỗi cặp một lần/phiên) */
function ProximityToasts() {
  const greeted = useRef(new Set<string>());
  const acc = useRef(0);
  useFrame((_, dt) => {
    acc.current += dt;
    if (acc.current < 0.25) return;
    acc.current = 0;
    const mine = localCompatInput();
    if (!mine) return;
    for (const r of remotes.values()) {
      if (r.lunarYear == null || !r.placed || greeted.current.has(r.id)) continue;
      if (r.pos.distanceToSquared(playerState.pos) > NEAR * NEAR) continue;
      greeted.current.add(r.id);
      const res = compatibility(mine, compatInputOf(r.lunarYear));
      useGame.getState().toast(`${res.emoji} Bạn và ${r.name}: ${res.verdict} (${scoreText(res.score)}/10) — nhấn E để xem`);
    }
  });
  // người rời đi rồi quay lại với id mới → được tính là cặp mới (id socket thay đổi) — chấp nhận
  return null;
}

export function NetLayer() {
  useEffect(() => {
    startNet();
  }, []);
  const ids = useNet((s) => s.ids);
  useNet((s) => s.rev); // render lại khi ai đó đổi tên/tuổi
  return (
    <>
      {ids.map((id) => (
        <RemotePlayer key={id} id={id} />
      ))}
      <ProximityToasts />
    </>
  );
}
