import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { World } from './world/World';
import { LOW } from './quality';
import { Hud, InfoPanel } from './ui/Hud';
import { BirthForm } from './ui/BirthForm';
import { NameForm } from './ui/NameForm';
import { Confetti } from './fun/Confetti';
import { NetUI } from './net/NetUI';

export function App() {
  return (
    <div className="app">
      <Canvas shadows camera={{ fov: 55, near: 0.1, far: 300, position: [0, 6, 40] }} dpr={LOW ? [1, 1.25] : [1, 1.75]}>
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
