import { useEffect, useRef, useState, type FormEvent } from 'react';
import { isTyping, useGame } from '../store';
import { sendChat, startNet, useNet, type NetStatus } from './socket';

const VISIBLE_MS = 9000;
const FADE_MS = 2500;

const CSS = `
.net-status { position: fixed; top: 52px; right: 12px; font-size: 12px; padding: 3px 10px; border-radius: 999px;
  background: rgba(255,248,234,0.85); color: #2b1d12; box-shadow: 0 2px 8px rgba(0,0,0,0.12); pointer-events: none; user-select: none; }
.net-chat { position: fixed; left: 12px; bottom: 14px; width: min(320px, calc(100vw - 24px)); display: flex; flex-direction: column;
  gap: 6px; pointer-events: none; z-index: 20; }
.net-msgs { display: flex; flex-direction: column; gap: 3px; }
.net-msg { background: rgba(43,29,18,0.62); color: #fff; padding: 4px 10px; border-radius: 12px; font-size: 14px; line-height: 1.35;
  word-break: break-word; width: fit-content; max-width: 100%; transition: opacity .6s; }
.net-msg b { color: #ffd77a; margin-right: 4px; }
.net-box { background: rgba(255,248,234,0.95); border-radius: 14px; padding: 8px; box-shadow: 0 4px 16px rgba(0,0,0,0.25);
  display: flex; flex-direction: column; gap: 6px; pointer-events: auto; }
.net-box .net-msgs { max-height: 180px; overflow-y: auto; padding-right: 2px; }
.net-box .net-msg { background: #fff; color: #2b1d12; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
.net-box .net-msg b { color: #b3261e; }
.net-form { display: flex; gap: 6px; }
.net-form input { flex: 1; min-width: 0; border: 2px solid #d8c39a; border-radius: 10px; padding: 6px 10px; font: inherit; font-size: 15px; background: #fff; color: #2b1d12; }
.net-form input:focus { outline: none; border-color: #d4a017; }
.net-form button { padding: 6px 12px; }
.net-hint { font-size: 11px; opacity: 0.6; text-align: right; }
.net-open { pointer-events: auto; width: fit-content; background: rgba(43,29,18,0.7); color: #fff; padding: 5px 12px; border-radius: 999px; font-size: 14px; }
.net-open kbd { margin-left: 4px; }
@media (pointer: coarse) { .net-chat { bottom: 212px; } .net-open kbd { display: none; } }
`;

const STATUS_TEXT: Record<NetStatus, string> = {
  connecting: '⏳ Đang kết nối…',
  online: '🌐 Trực tuyến',
  solo: '🧍 Chơi một mình',
  full: '🏮 Sân đang đông, chơi một mình nhé',
};

function ChatBox() {
  const chat = useGame((s) => s.chat);
  const open = useGame((s) => s.chatOpen);
  const setOpen = useGame((s) => s.setChatOpen);
  const status = useNet((s) => s.status);
  const [text, setText] = useState('');
  const [, tick] = useState(0);
  const seen = useRef(new Map<number, number>());
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  // ghi nhận thời điểm tin nhắn xuất hiện (để mờ dần khi thu gọn)
  const now = performance.now();
  for (const m of chat) if (!seen.current.has(m.id)) seen.current.set(m.id, now);

  const hasFresh = chat.some((m) => now - (seen.current.get(m.id) ?? 0) < VISIBLE_MS);
  useEffect(() => {
    if (!hasFresh || open) return;
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, [hasFresh, open, chat]);

  // Enter (khi không gõ gì và không có bảng nào mở) → mở chat
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || isTyping()) return;
      const st = useGame.getState();
      if (st.chatOpen || st.panel || st.formOpen) return;
      e.preventDefault();
      st.setChatOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [open, chat]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const t = text.trim();
    if (t) sendChat(t);
    setText('');
    setOpen(false);
  };

  const t = performance.now();
  const recent = chat.slice(-3).filter((m) => t - (seen.current.get(m.id) ?? 0) < VISIBLE_MS);

  return (
    <div className="net-chat">
      {open ? (
        <div className="net-box" onKeyDown={(e) => e.stopPropagation()}>
          <div className="net-msgs" ref={list}>
            {chat.length === 0 && <div className="net-msg">Chưa ai nói gì — mở lời đi nào! 🗣️</div>}
            {chat.map((m) => (
              <div className="net-msg" key={m.id}>
                <b>{m.from}:</b>
                {m.text}
              </div>
            ))}
          </div>
          <form className="net-form" onSubmit={submit}>
            <input
              ref={input}
              value={text}
              maxLength={120}
              placeholder={status === 'online' ? 'Nói gì đó với mọi người…' : 'Nhắn cho vui (đang chơi một mình)…'}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setText('');
                  setOpen(false);
                }
              }}
              autoComplete="off"
              enterKeyHint="send"
            />
            <button type="submit">Gửi</button>
            <button type="button" className="ghost" onClick={() => setOpen(false)} aria-label="Đóng chat">
              ✕
            </button>
          </form>
          <div className="net-hint">Enter: gửi · Esc: đóng</div>
        </div>
      ) : (
        <>
          <div className="net-msgs">
            {recent.map((m) => {
              const age = t - (seen.current.get(m.id) ?? 0);
              const op = age > VISIBLE_MS - FADE_MS ? Math.max(0, (VISIBLE_MS - age) / FADE_MS) : 1;
              return (
                <div className="net-msg" key={m.id} style={{ opacity: op }}>
                  <b>{m.from}:</b>
                  {m.text}
                </div>
              );
            })}
          </div>
          <button className="net-open" onClick={() => setOpen(true)} aria-label="Mở chat">
            💬 Chat <kbd>Enter</kbd>
          </button>
        </>
      )}
    </div>
  );
}

export function NetUI() {
  const status = useNet((s) => s.status);
  useEffect(() => {
    startNet();
  }, []);
  return (
    <>
      <style>{CSS}</style>
      <div className="net-status" aria-live="polite">
        {STATUS_TEXT[status]}
      </div>
      <ChatBox />
    </>
  );
}
