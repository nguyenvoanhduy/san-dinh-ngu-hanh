import { useEffect, useRef, useState } from 'react';
import { CHI, HANH, HANH_ORDER } from '@xemmenh/core';
import { useGame } from '../store';
import { input, playerState } from '../player/playerState';
import { triggerInteract } from '../interact/registry';
import { ReadingView } from './ReadingView';
import { GPU, QUALITY, QUALITY_LABEL, SOFTWARE_GL } from '../quality';
import { GraphicsSettings } from './GraphicsSettings';

const EMOTES = ['👋', '😂', '❤️', '🎉', '🙏', '😮'];

export function InfoPanel() {
  const panel = useGame((s) => s.panel);
  const close = useGame((s) => s.closePanel);
  if (!panel) return null;
  return (
    <div className="modal-backdrop" onClick={close}>
      <div className={`modal panel ${panel.size ?? 'md'}`} onClick={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <h3>{panel.title}</h3>
          <button className="x" onClick={close} aria-label="Đóng">
            ✕
          </button>
        </div>
        <div className="panel-body">{panel.content}</div>
      </div>
    </div>
  );
}

export function PromptHint() {
  const prompt = useGame((s) => s.prompt);
  const panel = useGame((s) => s.panel);
  const form = useGame((s) => s.formOpen);
  if (!prompt || panel || form) return null;
  return (
    <button className="prompt" onClick={() => triggerInteract()}>
      <kbd>E</kbd> {prompt.label}
    </button>
  );
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div className="toast" key={t.id}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

function ProfileCard() {
  const reading = useGame((s) => s.reading);
  const openPanel = useGame((s) => s.openPanel);
  const setFormOpen = useGame((s) => s.setFormOpen);
  const playerName = useGame((s) => s.playerName);
  const setNameFormOpen = useGame((s) => s.setNameFormOpen);
  if (!reading) {
    return (
      <>
        <div className="card profile guest">
          <div className="pf-emoji">🙂</div>
          <div className="pf-info">
            <b>{playerName || 'Khách'}</b>
            <span>Chưa xem tuổi</span>
          </div>
          <div className="pf-actions">
            <button className="ghost" onClick={() => setNameFormOpen(true)}>
              ✏️ Đổi tên
            </button>
          </div>
        </div>
        <button className="card cta" onClick={() => setFormOpen(true)}>
          🔮 Nhập ngày sinh để xem tuổi & mệnh
        </button>
      </>
    );
  }
  const chi = CHI[reading.year.chi.index];
  const h = HANH[reading.menh];
  return (
    <div className="card profile" style={{ borderColor: h.color }}>
      <div className="pf-emoji">{chi.emoji}</div>
      <div className="pf-info">
        <b>
          {playerName || 'Bạn'}{' '}
          <button className="rename" title="Đổi tên" onClick={() => setNameFormOpen(true)}>
            ✏️
          </button>
        </b>
        <span>
          {reading.year.name} · {h.symbol} {reading.napAm.name}
        </span>
        <span>
          {reading.ageReal} tuổi · mụ {reading.ageLunar}
        </span>
      </div>
      <div className="pf-actions">
        <button onClick={() => openPanel({ title: '📜 Lá số của bạn', content: <ReadingView r={reading} />, size: 'lg' })}>
          Lá số
        </button>
        <button className="ghost" onClick={() => setFormOpen(true)}>
          Sửa
        </button>
      </div>
    </div>
  );
}

function GemBar() {
  const gems = useGame((s) => s.gems);
  return (
    <div className="card gems" title="Tìm 5 viên ngọc Ngũ Hành giấu quanh sân đình!">
      {HANH_ORDER.map((k) => (
        <span key={k} className={gems.includes(k) ? 'gem on' : 'gem'} style={{ color: HANH[k].color }}>
          ◆
        </span>
      ))}
      <small>{gems.length}/5 ngọc</small>
    </div>
  );
}

function EmoteBar() {
  const setEmote = useGame((s) => s.setEmote);
  return (
    <div className="emotes">
      {EMOTES.map((e) => (
        <button key={e} onClick={() => setEmote(e)}>
          {e}
        </button>
      ))}
      <button title="Nhảy (G)" onClick={() => (playerState.dancing = !playerState.dancing)}>
        💃
      </button>
    </div>
  );
}

/** Joystick ảo cho điện thoại */
function Joystick() {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pid = useRef(-1);
  const R = 48;
  const handle = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > R) {
      dx = (dx / l) * R;
      dy = (dy / l) * R;
    }
    setKnob({ x: dx, y: dy });
    input.right = dx / R;
    input.forward = -dy / R;
    input.run = l > R * 0.95;
  };
  const end = () => {
    pid.current = -1;
    setKnob({ x: 0, y: 0 });
    input.right = input.forward = 0;
    input.run = false;
  };
  return (
    <div
      ref={base}
      className="joystick"
      onPointerDown={(e) => {
        pid.current = e.pointerId;
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        handle(e);
      }}
      onPointerMove={(e) => e.pointerId === pid.current && handle(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

function TouchButtons() {
  return (
    <div className="touch-btns">
      <button
        onPointerDown={() => (input.jump = true)}
        onPointerUp={() => (input.jump = false)}
        onPointerLeave={() => (input.jump = false)}
      >
        ⤒
      </button>
      <button onClick={() => triggerInteract()}>E</button>
    </div>
  );
}

function Help() {
  const [open, setOpen] = useState(() => !localStorage.getItem('xemmenh.help.seen'));
  const nameFormOpen = useGame((s) => s.nameFormOpen);
  useEffect(() => {
    if (!open) localStorage.setItem('xemmenh.help.seen', '1');
  }, [open]);
  if (!open || nameFormOpen)
    return (
      <button className="help-btn" onClick={() => setOpen(true)}>
        ?
      </button>
    );
  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal help" onClick={(e) => e.stopPropagation()}>
        <h3>☯️ Chào mừng tới Sân Đình Ngũ Hành!</h3>
        <ul>
          <li>
            <kbd>W A S D</kbd> / mũi tên: đi · <kbd>Shift</kbd>: chạy · <kbd>Space</kbd>: nhảy
          </li>
          <li>Kéo chuột / vuốt màn hình: xoay camera · cuộn: zoom</li>
          <li>
            <kbd>E</kbd>: tương tác · <kbd>G</kbd>: nhảy múa · <kbd>Enter</kbd>: chat
          </li>
          <li>👴 Gặp <b>Thầy Đồ</b> ở cổng để nhập ngày sinh · ✏️ đổi tên nhân vật ở góc trên bên trái</li>
          <li>🏮 Đi dọc lối đèn lồng Thiên Can, ghé vòng 12 con giáp, đài Ngũ Hành, tường Hoa Giáp, la bàn Bát Trạch</li>
          <li>🎋 Ghé miếu xin quẻ vui mỗi ngày · 💎 tìm đủ 5 viên ngọc Ngũ Hành có quà!</li>
          <li>👥 Đứng gần người chơi khác để xem hai bạn có hợp tuổi không</li>
        </ul>
        <button className="primary" onClick={() => setOpen(false)}>
          Vào sân thôi!
        </button>
      </div>
    </div>
  );
}

/** Cảnh báo khi trình duyệt vẽ 3D bằng CPU (tắt tăng tốc phần cứng) → game chỉ vài FPS */
function SoftwareGlWarning() {
  const [open, setOpen] = useState(SOFTWARE_GL && !sessionStorage.getItem('xemmenh.swgl.hide'));
  if (!open) return null;
  return (
    <div className="swgl">
      <b>⚠️ Trình duyệt đang vẽ 3D bằng CPU nên game sẽ rất giật.</b>
      <ol>
        <li>
          Chrome / Edge: mở <b>Cài đặt → Hệ thống</b>, bật <b>“Sử dụng tính năng tăng tốc phần cứng khi có”</b>, rồi khởi động
          lại trình duyệt.
        </li>
        <li>Laptop có 2 card đồ họa: Windows <b>Cài đặt → Hiển thị → Đồ họa</b>, chọn trình duyệt → <b>Hiệu suất cao</b>.</li>
        <li>
          Kiểm tra lại ở địa chỉ <code>chrome://gpu</code> (dòng WebGL phải là “Hardware accelerated”).
        </li>
      </ol>
      <small>Đã tự chuyển sang đồ họa nhẹ. Đang dùng: {GPU.renderer}</small>
      <button
        className="ghost"
        onClick={() => {
          sessionStorage.setItem('xemmenh.swgl.hide', '1');
          setOpen(false);
        }}
      >
        Đã hiểu
      </button>
    </div>
  );
}

export function Hud() {
  const online = useGame((s) => s.onlineCount);
  const isTouch = typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  return (
    <>
      <div className="hud-tl">
        <ProfileCard />
        <GemBar />
      </div>
      <div className="hud-tr">
        <span className="card online">🟢 {online} người trong sân</span>
        <button
          className="card quality"
          title="Cài đặt đồ họa: chất lượng & độ nét"
          onClick={() => useGame.getState().openPanel({ title: '⚙️ Cài đặt đồ họa', content: <GraphicsSettings />, size: 'md' })}
        >
          ⚙️ Đồ họa: {QUALITY_LABEL[QUALITY]}
        </button>
      </div>
      <EmoteBar />
      <PromptHint />
      <Toasts />
      {isTouch && (
        <>
          <Joystick />
          <TouchButtons />
        </>
      )}
      <Help />
      <SoftwareGlWarning />
    </>
  );
}

/** màu ngũ hành dùng cho legend */
export const HANH_LEGEND = HANH_ORDER.map((k) => HANH[k]);
