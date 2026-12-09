import { Suspense, useState } from 'react';
import { PerformanceMonitor } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { World } from './world/World';
import { LOW } from './quality';
import { Hud, InfoPanel } from './ui/Hud';
import { BirthForm } from './ui/BirthForm';
import { NameForm } from './ui/NameForm';
import { Confetti } from './fun/Confetti';
import { NetUI } from './net/NetUI';

// Độ phân giải tự điều chỉnh: bắt đầu vừa phải, FPS tụt → hạ, máy dư sức → nâng (trong giới hạn)
const DPR_MIN = LOW ? 0.5 : 0.8;
const DPR_MAX = LOW ? 1 : 1.5;

export function App() {
  const [dpr, setDpr] = useState(Math.min(DPR_MAX, typeof window !== 'undefined' ? window.devicePixelRatio : 1));
  return (
    <div className="app">
      <Canvas shadows={!LOW} gl={{ antialias: !LOW, powerPreference: 'high-performance' }} camera={{ fov: 55, near: 0.1, far: LOW ? 70 : 300, position: [0, 6, 40] }} dpr={dpr}>
        <PerformanceMonitor
          bounds={() => [45, 58]}
          flipflops={6}
          onDecline={() => setDpr((d) => Math.max(DPR_MIN, +(d - 0.2).toFixed(2)))}
          onIncline={() => setDpr((d) => Math.min(DPR_MAX, +(d + 0.1).toFixed(2)))}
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
