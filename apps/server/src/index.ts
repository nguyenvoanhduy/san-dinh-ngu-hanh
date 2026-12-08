import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import { canChiOfYear, napAmOf, type HanhKey } from '@xemmenh/core';

// ───────────────────────── Cấu hình ─────────────────────────
const PORT = Number(process.env.PORT) || 3001;
const ROOM = 'san-dinh';
const MAX_PLAYERS = 50;
const WORLD_LIMIT = 50;
const TICK_MS = 1000 / 12;
const EMOTES = new Set(['👋', '😂', '❤️', '🎉', '🙏', '😮']);
const CHAT_MAX = 120;
const CHAT_BURST = 3;
const CHAT_REFILL_PER_SEC = 1;

const HERE = fileURLToPath(new URL('.', import.meta.url));
const DIST = resolve(HERE, '../../web/dist');

// ───────────────────────── Trạng thái ─────────────────────────
interface Player {
  id: string;
  name: string;
  lunarYear: number | null;
  menh: HanhKey | null;
  p: [number, number, number];
  r: number;
  s: number;
  d: boolean;
  emote: string | null;
  dirty: boolean;
  tokens: number;
  tokenAt: number;
}

const players = new Map<string, Player>();

function sanitizeName(raw: unknown): string {
  if (typeof raw === 'string') {
    const s = raw.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
    const cut = Array.from(s).slice(0, 20).join('').trim();
    if (cut) return cut;
  }
  return 'Khách' + (100 + Math.floor(Math.random() * 900));
}

function sanitizeYear(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isInteger(raw)) return null;
  return raw >= 1899 && raw <= 2101 ? raw : null;
}

function menhOf(year: number | null): HanhKey | null {
  if (year == null) return null;
  try {
    return napAmOf(canChiOfYear(year)).hanh;
  } catch {
    return null;
  }
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const publicInfo = (p: Player) => ({
  id: p.id, name: p.name, lunarYear: p.lunarYear, menh: p.menh,
  p: p.p, r: p.r, s: p.s, d: p.d, emote: p.emote,
});

// ───────────────────────── HTTP (tĩnh) ─────────────────────────
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
  '.hdr': 'application/octet-stream',
};

async function fileIfExists(path: string): Promise<string | null> {
  try {
    const st = await stat(path);
    return st.isFile() ? path : null;
  } catch {
    return null;
  }
}

async function serveStatic(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://x').pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }
  if (pathname.includes('\0')) {
    res.writeHead(400).end('Bad request');
    return;
  }
  const rel = normalize(pathname).replace(/^([/\\])+/, '');
  const full = resolve(DIST, rel);
  // chống path traversal
  if (full !== DIST && !full.startsWith(DIST + sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  let target = await fileIfExists(full);
  if (!target && extname(pathname) === '') target = await fileIfExists(join(DIST, 'index.html')); // SPA fallback
  if (!target) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Không tìm thấy');
    return;
  }
  const ext = extname(target).toLowerCase();
  const isAsset = target.includes(`${sep}assets${sep}`);
  const body = await readFile(target);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

const hasDist = existsSync(join(DIST, 'index.html'));
const httpServer = createServer((req, res) => {
  const url = req.url || '/';
  if (url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, players: players.size }));
    return;
  }
  if (!hasDist && !existsSync(join(DIST, 'index.html'))) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Sân Đình Ngũ Hành — máy chủ realtime đang chạy. (Chưa build web: chạy `npm run build`.)');
    return;
  }
  serveStatic(req, res).catch(() => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});

// ───────────────────────── socket.io ─────────────────────────
const io = new Server(httpServer, {
  path: '/socket.io',
  cors: { origin: true },
  maxHttpBufferSize: 10_000,
  pingInterval: 10_000,
  pingTimeout: 10_000,
});

const broadcastCount = () => io.to(ROOM).emit('count', players.size);

function allowChat(p: Player): boolean {
  const now = Date.now();
  p.tokens = Math.min(CHAT_BURST, p.tokens + ((now - p.tokenAt) / 1000) * CHAT_REFILL_PER_SEC);
  p.tokenAt = now;
  if (p.tokens < 1) return false;
  p.tokens -= 1;
  return true;
}

io.on('connection', (socket: Socket) => {
  let me: Player | null = null;

  socket.on('join', (data: unknown) => {
    if (me) return; // đã vào rồi
    if (players.size >= MAX_PLAYERS) {
      socket.emit('error:full', { message: 'Sân đình đang đông quá, thử lại sau nhé!' });
      return;
    }
    const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    const lunarYear = sanitizeYear(d.lunarYear);
    me = {
      id: socket.id,
      name: sanitizeName(d.name),
      lunarYear,
      menh: menhOf(lunarYear),
      p: [0, 1, 30], r: Math.PI, s: 0, d: false, emote: null,
      dirty: true, tokens: CHAT_BURST, tokenAt: Date.now(),
    };
    players.set(me.id, me);
    socket.join(ROOM);
    socket.emit('welcome', { selfId: me.id, players: [...players.values()].map(publicInfo) });
    socket.to(ROOM).emit('player:join', publicInfo(me));
    broadcastCount();
    console.log(`+ ${me.name} (${me.id.slice(0, 5)}) vào sân đình — ${players.size} người`);
  });

  socket.on('profile', (data: unknown) => {
    if (!me || !data || typeof data !== 'object') return;
    const d = data as Record<string, unknown>;
    me.name = sanitizeName(d.name);
    me.lunarYear = sanitizeYear(d.lunarYear);
    me.menh = menhOf(me.lunarYear);
    io.to(ROOM).emit('player:profile', { id: me.id, name: me.name, lunarYear: me.lunarYear, menh: me.menh });
  });

  socket.on('state', (data: unknown) => {
    if (!me || !data || typeof data !== 'object') return;
    const d = data as { p?: unknown; r?: unknown; s?: unknown; d?: unknown };
    const p = Array.isArray(d.p) ? d.p : [];
    me.p = [
      clamp(num(p[0], me.p[0]), -WORLD_LIMIT, WORLD_LIMIT),
      clamp(num(p[1], me.p[1]), -20, 60),
      clamp(num(p[2], me.p[2]), -WORLD_LIMIT, WORLD_LIMIT),
    ];
    me.r = clamp(num(d.r, me.r), -100, 100);
    me.s = clamp(num(d.s, 0), 0, 30);
    me.d = d.d === true;
    me.dirty = true;
  });

  socket.on('emote', (data: unknown) => {
    if (!me || !data || typeof data !== 'object') return;
    const emoji = (data as { emoji?: unknown }).emoji;
    if (typeof emoji !== 'string' || !EMOTES.has(emoji)) return;
    me.emote = emoji;
    socket.to(ROOM).emit('emote', { id: me.id, emoji });
  });

  socket.on('chat', (data: unknown) => {
    if (!me || !data || typeof data !== 'object') return;
    const raw = (data as { text?: unknown }).text;
    if (typeof raw !== 'string') return;
    const text = Array.from(raw.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, CHAT_MAX).join('');
    if (!text) return;
    if (!allowChat(me)) {
      socket.emit('chat:limited', { message: 'Bạn nói nhanh quá, thở chút đã nào! 😅' });
      return;
    }
    io.to(ROOM).emit('chat', { id: me.id, name: me.name, text });
  });

  socket.on('disconnect', () => {
    if (!me) return;
    players.delete(me.id);
    io.to(ROOM).emit('player:leave', { id: me.id });
    broadcastCount();
    console.log(`- ${me.name} (${me.id.slice(0, 5)}) rời sân đình — ${players.size} người`);
    me = null;
  });
});

// Snapshot gộp ~12 Hz (chỉ gửi người có thay đổi)
setInterval(() => {
  if (players.size < 2) {
    for (const p of players.values()) p.dirty = false;
    return;
  }
  const changed: { id: string; p: [number, number, number]; r: number; s: number; d: boolean }[] = [];
  for (const p of players.values()) {
    if (!p.dirty) continue;
    p.dirty = false;
    changed.push({ id: p.id, p: p.p, r: p.r, s: p.s, d: p.d });
  }
  if (changed.length) io.to(ROOM).volatile.emit('snapshot', { players: changed });
}, TICK_MS);

httpServer.listen(PORT, () => {
  console.log(`Sân Đình Ngũ Hành: http://localhost:${PORT} (socket.io: ${ROOM}, tối đa ${MAX_PLAYERS})${hasDist ? ' + web/dist' : ''}`);
});
