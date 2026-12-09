import { Suspense, useState } from 'react';
import { PerformanceMonitor } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { World } from './world/World';
import { LOW, SOFTWARE_GL } from './quality';
import { Hud, InfoPanel } from './ui/Hud';
import { BirthForm } from './ui/BirthForm';
import { NameForm } from './ui/NameForm';
import { Confetti } from './fun/Confetti';
import { NetUI } from './net/NetUI';

// Độ phân giải tự điều chỉnh: bắt đầu ở mức nét vừa, FPS tụt → hạ, máy dư sức → nâng dần tới độ nét thật của màn hình.
// Điện thoại (màn hình mật độ 2–3) cần DPR cao mới nét; chỉ máy vẽ bằng CPU mới bị khoá ở mức thấp.
const DEVICE_DPR = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
const DPR_MIN = SOFTWARE_GL ? 0.5 : 0.75;
const DPR_MAX = SOFTWARE_GL ? 1 : Math.min(DEVICE_DPR, 2);
const DPR_START = SOFTWARE_GL ? 0.75 : Math.min(DPR_MAX, 1.5);

export function App() {
  const [dpr, setDpr] = useState(DPR_START);
  return (
    <div className="app">
      <Canvas shadows={!LOW} gl={{ antialias: !SOFTWARE_GL, powerPreference: 'high-performance' }} camera={{ fov: 55, near: 0.1, far: LOW ? 70 : 300, position: [0, 6, 40] }} dpr={dpr}>
        <PerformanceMonitor
          bounds={() => [45, 58]}
          flipflops={6}
          onDecline={() => setDpr((d) => Math.max(DPR_MIN, +(d - 0.2).toFixed(2)))}
          onIncline={() => setDpr((d) => Math.min(DPR_MAX, +(d + 0.25).toFixed(2)))}
        />
        <Suspense fallback={null}>
          <World />
        </Suspense>
      </Canvas>
      <Hud />
      <NetUI />
      <BirthForm />
      <NameForm />
      <InfoPanel />
      <Confetti />
    </div>
  );
}
