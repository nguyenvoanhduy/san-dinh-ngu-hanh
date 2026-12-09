import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { GPU, QUALITY, useGfx } from '../quality';

/** Bật bằng ?debug trên URL: góc dưới phải hiện FPS, số lệnh vẽ, số tam giác */
export const DEBUG = typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');

export function PerfProbe() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const el = useRef<HTMLDivElement | null>(null);
  const acc = useRef({ frames: 0, t: 0, worst: 0, calls: 0, tris: 0 });
  // tự reset số liệu mỗi khung → cộng đủ mọi lượt vẽ (cả bóng đổ) của khung trước
  useEffect(() => {
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl]);

  useEffect(() => {
    const d = document.createElement('div');
    d.style.cssText =
      'position:fixed;right:64px;bottom:14px;z-index:70;background:rgba(0,0,0,.7);color:#7CFC00;font:12px/1.4 monospace;padding:6px 8px;border-radius:8px;pointer-events:none;white-space:pre';
    document.body.appendChild(d);
    el.current = d;
    // cho script kiểm thử đọc số liệu
    (window as unknown as { __xmPerf: unknown }).__xmPerf = { gl, scene };
    return () => d.remove();
  }, [gl, scene]);

  useFrame((_, dt) => {
    const a = acc.current;
    a.frames++;
    a.t += dt;
    a.worst = Math.max(a.worst, dt);
    // cộng mọi lượt vẽ của khung vừa rồi (cả bóng đổ) rồi reset
    a.calls += gl.info.render.calls;
    a.tris += gl.info.render.triangles;
    gl.info.reset();
    if (a.t >= 0.5 && el.current) {
      const fps = a.frames / a.t;
      const calls = Math.round(a.calls / a.frames);
      const tris = Math.round(a.tris / a.frames);
      el.current.textContent = `FPS ${fps.toFixed(0)}  (khung chậm nhất ${(a.worst * 1000).toFixed(0)} ms)\nlệnh vẽ ${calls}  tam giác ${(tris / 1000).toFixed(0)}k (TB/khung)\nDPR ${gl.getPixelRatio().toFixed(2)}  chế độ ${QUALITY} (độ nét ${useGfx.getState().dprMode})${GPU.software ? '  ⚠ VẼ BẰNG CPU' : ''}\nGPU: ${GPU.renderer.slice(0, 70)}`;
      (window as unknown as { __xmStats: unknown }).__xmStats = { fps, calls, triangles: tris, dpr: gl.getPixelRatio() };
      a.frames = 0;
      a.t = 0;
      a.worst = 0;
      a.calls = 0;
      a.tris = 0;
    }
  });
  return null;
}
