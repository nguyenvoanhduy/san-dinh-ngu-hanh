import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';
import { Vector3 } from 'three';
import type { HanhKey } from '@xemmenh/core';
import { playerState } from '../player/playerState';
import { useGame } from '../store';

/** Trạng thái kết nối hiển thị cho người chơi */
export type NetStatus = 'connecting' | 'online' | 'solo' | 'full';

/** Dữ liệu từng khung hình của người chơi khác — đối tượng mutable, KHÔNG nằm trong React state */
export interface Remote {
  id: string;
  name: string;
  lunarYear: number | null;
  menh: HanhKey | null;
  /** vị trí tâm capsule mới nhất từ server */
  target: Vector3;
  /** vị trí đã làm mượt (NetLayer cập nhật mỗi frame) */
  pos: Vector3;
  targetRot: number;
  rotY: number;
  speed: number;
  dancing: boolean;
  /** true sau khi nhận snapshot đầu tiên (để không "trượt" từ gốc tọa độ) */
  placed: boolean;
  emote: { emoji: string; at: number } | null;
  bubble: { text: string; at: number } | null;
}

/** Map id → người chơi khác (mutable). Component chỉ re-render khi `useNet.ids/rev` đổi. */
export const remotes = new Map<string, Remote>();

interface NetState {
  status: NetStatus;
  selfId: string | null;
  /** danh sách id (đổi tham chiếu khi có người vào/ra) */
  ids: string[];
  /** tăng khi có người đổi tên/tuổi */
  rev: number;
}

export const useNet = create<NetState>(() => ({ status: 'connecting', selfId: null, ids: [], rev: 0 }));

const SERVER_URL = (import.meta.env.VITE_SERVER_URL as string | undefined) || undefined;
const SEND_HZ = 12;

let socket: Socket | null = null;
let sendTimer: ReturnType<typeof setInterval> | null = null;
let joined = false;
let started = false;

interface NetPlayerInfo {
  id: string;
  name: string;
  lunarYear: number | null;
  menh: HanhKey | null;
  p?: [number, number, number];
  r?: number;
  s?: number;
  d?: boolean;
}

function syncIds() {
  useNet.setState({ ids: [...remotes.keys()] });
}
function bumpRev() {
  useNet.setState({ rev: useNet.getState().rev + 1 });
}

function addRemote(p: NetPlayerInfo) {
  const pos = new Vector3(...(p.p ?? [0, 1, 30]));
  remotes.set(p.id, {
    id: p.id, name: p.name, lunarYear: p.lunarYear, menh: p.menh,
    target: pos.clone(), pos, targetRot: p.r ?? 0, rotY: p.r ?? 0,
    speed: p.s ?? 0, dancing: !!p.d, placed: !!p.p, emote: null, bubble: null,
  });
}

function myProfile() {
  const reading = useGame.getState().reading;
  return { name: useGame.getState().playerName, lunarYear: reading?.lunar.year ?? null };
}

// ───────── gửi vị trí cục bộ ─────────
const last = { x: 1e9, y: 1e9, z: 1e9, r: 1e9, s: -1, d: false, t: 0 };

function normAngle(a: number) {
  const twoPi = Math.PI * 2;
  a = ((a + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  return a;
}

function sendState(force = false) {
  if (!socket || !joined || !socket.connected) return;
  const { pos, rotY, speed, dancing } = playerState;
  const now = performance.now();
  const r = normAngle(rotY);
  const moved =
    Math.abs(pos.x - last.x) > 0.02 || Math.abs(pos.y - last.y) > 0.02 || Math.abs(pos.z - last.z) > 0.02 ||
    Math.abs(r - last.r) > 0.03 || Math.abs(speed - last.s) > 0.15 || dancing !== last.d;
  if (!force && !moved && now - last.t < 1000) return;
  last.x = pos.x; last.y = pos.y; last.z = pos.z; last.r = r; last.s = speed; last.d = dancing; last.t = now;
  const q = (n: number) => Math.round(n * 100) / 100;
  socket.volatile.emit('state', { p: [q(pos.x), q(pos.y), q(pos.z)], r: q(r), s: q(speed), d: dancing });
}

function stopSending() {
  if (sendTimer) clearInterval(sendTimer);
  sendTimer = null;
}

function goSolo(status: NetStatus) {
  joined = false;
  stopSending();
  remotes.clear();
  syncIds();
  useNet.setState({ status, selfId: null });
  useGame.getState().setOnlineCount(1);
}

// ───────── API cho UI ─────────
export function isOnline() {
  return !!socket && socket.connected && joined;
}

/** Gửi chat. Online: server phát lại cho mọi người (kể cả mình). Offline: chỉ hiện cục bộ. */
export function sendChat(text: string) {
  const t = text.trim().slice(0, 120);
  if (!t) return;
  if (isOnline()) socket!.emit('chat', { text: t });
  else useGame.getState().pushChat(useGame.getState().playerName || 'Bạn', t);
}

export function sendEmote(emoji: string) {
  if (isOnline()) socket!.emit('emote', { emoji });
}

/** Khởi động lớp mạng (idempotent) — an toàn khi gọi nhiều lần / StrictMode */
export function startNet() {
  if (started) return;
  started = true;
  // VITE_SERVER_URL=none → bản tĩnh (vd GitHub Pages chưa có server): chơi một mình, không thử kết nối
  if (SERVER_URL === 'none') {
    useNet.setState({ status: 'solo' });
    return;
  }

  socket = SERVER_URL
    ? io(SERVER_URL, { path: '/socket.io', transports: ['websocket', 'polling'], reconnectionDelay: 2000, reconnectionDelayMax: 15000 })
    : io({ path: '/socket.io', transports: ['websocket', 'polling'], reconnectionDelay: 2000, reconnectionDelayMax: 15000 });
  const s = socket;

  s.on('connect', () => {
    s.emit('join', myProfile());
  });
  s.on('connect_error', () => {
    if (!joined) goSolo('solo');
  });
  s.on('disconnect', () => goSolo('solo'));

  s.on('welcome', (w: { selfId: string; players: NetPlayerInfo[] }) => {
    remotes.clear();
    for (const p of w.players) if (p.id !== w.selfId) addRemote(p);
    joined = true;
    useNet.setState({ status: 'online', selfId: w.selfId, ids: [...remotes.keys()] });
    useGame.getState().setOnlineCount(w.players.length);
    stopSending();
    last.t = 0;
    sendState(true);
    sendTimer = setInterval(() => sendState(), 1000 / SEND_HZ);
  });

  s.on('error:full', () => {
    goSolo('full');
    s.disconnect();
    setTimeout(() => {
      useNet.setState({ status: 'connecting' });
      s.connect();
    }, 20000);
  });

  s.on('player:join', (p: NetPlayerInfo) => {
    if (p.id === useNet.getState().selfId) return;
    addRemote(p);
    syncIds();
    useGame.getState().pushChat('🏮 Sân đình', `${p.name} vừa ghé sân đình 👋`);
  });

  s.on('player:leave', ({ id }: { id: string }) => {
    if (remotes.delete(id)) syncIds();
  });

  s.on('player:profile', (p: { id: string; name: string; lunarYear: number | null; menh: HanhKey | null }) => {
    const r = remotes.get(p.id);
    if (!r) return;
    r.name = p.name;
    r.lunarYear = p.lunarYear;
    r.menh = p.menh;
    bumpRev();
  });

  s.on('snapshot', (snap: { players: { id: string; p: [number, number, number]; r: number; s: number; d: boolean }[] }) => {
    for (const u of snap.players) {
      const r = remotes.get(u.id);
      if (!r) continue;
      r.target.set(u.p[0], u.p[1], u.p[2]);
      r.targetRot = u.r;
      r.speed = u.s;
      r.dancing = u.d;
      if (!r.placed) {
        r.placed = true;
        r.pos.copy(r.target);
        r.rotY = r.targetRot;
      }
    }
  });

  s.on('emote', (e: { id: string; emoji: string }) => {
    const r = remotes.get(e.id);
    if (r) r.emote = { emoji: e.emoji, at: performance.now() };
  });

  s.on('chat', (c: { id: string; name: string; text: string }) => {
    useGame.getState().pushChat(c.name, c.text);
    const r = remotes.get(c.id);
    if (r) r.bubble = { text: c.text, at: performance.now() };
  });

  s.on('chat:limited', (m: { message?: string }) => {
    useGame.getState().toast(m?.message || 'Bạn nói nhanh quá, thở chút đã nào! 😅');
  });

  s.on('count', (n: number) => {
    if (typeof n === 'number') useGame.getState().setOnlineCount(Math.max(1, n));
  });

  // đổi lá số / tên → gửi profile; emote cục bộ → gửi lên server
  useGame.subscribe((st, prev) => {
    if ((st.reading !== prev.reading || st.playerName !== prev.playerName) && isOnline()) s.emit('profile', myProfile());
    if (st.emote !== prev.emote && st.emote) sendEmote(st.emote.emoji);
  });
}
