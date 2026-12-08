import { useEffect, useRef } from 'react';
import { HANH, HANH_ORDER } from '@xemmenh/core';

import { useGame } from '../store';

const COUNT = 150;
const DURATION = 3000; // ms
const GRAVITY = 0.32; // px / frame² (chuẩn hóa 60 fps)
const COLORS = [...HANH_ORDER.map((k) => HANH[k].color), '#ffd700'];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  flip: number;
  vflip: number;
  w: number;
  h: number;
  color: string;
}

/**
 * Pháo giấy DOM overlay: mỗi lần store.celebrate tăng sẽ bắn một đợt confetti.
 * Dùng canvas 2D thuần, không thư viện.
 */
export function Confetti() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const piecesRef = useRef<Piece[]>([]);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef(0);
  const lastRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    const frame = (now: number) => {
      const elapsed = now - startRef.current;
      const dt = Math.min(3, (now - lastRef.current) / (1000 / 60));
      lastRef.current = now;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const alive: Piece[] = [];
      const fade = elapsed > DURATION - 800 ? Math.max(0, (DURATION - elapsed) / 800) : 1;
      for (const p of piecesRef.current) {
        p.vy += GRAVITY * dt;
        p.vx *= Math.pow(0.99, dt);
        p.vy *= Math.pow(0.99, dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        p.flip += p.vflip * dt;
        if (p.y > window.innerHeight + 20) continue;
        alive.push(p);

        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.flip));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      piecesRef.current = alive;

      if (alive.length > 0 && elapsed < DURATION + 500) {
        rafRef.current = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        rafRef.current = null;
        piecesRef.current = [];
      }
    };

    const burst = () => {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight * 0.35;
      for (let i = 0; i < COUNT; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 4 + Math.random() * 9;
        piecesRef.current.push({
          x: cx + (Math.random() - 0.5) * 60,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 6,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.3,
          flip: Math.random() * Math.PI * 2,
          vflip: 0.1 + Math.random() * 0.2,
          w: 7 + Math.random() * 6,
          h: 4 + Math.random() * 4,
          color: COLORS[i % COLORS.length],
        });
      }
      startRef.current = performance.now();
      if (rafRef.current === null) {
        lastRef.current = startRef.current;
        rafRef.current = requestAnimationFrame(frame);
      }
    };

    // chỉ bắn khi celebrate tăng sau lần mount (không bắn lúc mở trang)
    const unsub = useGame.subscribe((s, prev) => {
      if (s.celebrate !== prev.celebrate) burst();
    });

    return () => {
      unsub();
      window.removeEventListener('resize', resize);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      piecesRef.current = [];
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 60,
      }}
    />
  );
}
