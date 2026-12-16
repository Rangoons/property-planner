import { Grid, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { SRGBColorSpace } from 'three';
import { Ground } from './Ground';

// One scene unit is one foot, matching the editor core.
export function Scene() {
  return (
    <Canvas
      // Linear workflow: colors are converted to linear on input and the
      // renderer writes sRGB on output (linear={false} is R3F's default).
      linear={false}
      gl={{ outputColorSpace: SRGBColorSpace, antialias: true }}
      camera={{ position: [40, 35, 40], fov: 45, near: 0.1, far: 5000 }}
    >
      <color attach="background" args={['#dfe6ea']} />
      <hemisphereLight args={['#ffffff', '#b9c2b0', 1]} />
      <directionalLight position={[50, 80, 30]} intensity={1.5} />
      <Ground />
      <Grid
        infiniteGrid
        cellSize={1}
        sectionSize={10}
        cellColor="#9aa5ad"
        sectionColor="#6b7780"
        fadeDistance={600}
        fadeStrength={1.5}
      />
      <OrbitControls makeDefault maxPolarAngle={Math.PI / 2 - 0.05} minDistance={5} maxDistance={900} />
    </Canvas>
  );
}
