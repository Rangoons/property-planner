import { Grid } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { SRGBColorSpace } from 'three';
import { CameraRig } from './CameraRig';
import { Ground } from './Ground';
import { ItemPreview } from './Items';
import { Levels, OnCurrentLevel } from './Levels';
import { GroundInput, RoomToolPreview, WallToolPreview } from './RoomTool';

// One scene unit is one foot, matching the editor core.
export function Scene() {
  return (
    <Canvas
      // Linear workflow: colors are converted to linear on input and the
      // renderer writes sRGB on output (linear={false} is R3F's default).
      linear={false}
      gl={{ outputColorSpace: SRGBColorSpace, antialias: true }}
      camera={{ fov: 45, near: 0.5, far: 8000 }}
    >
      <color attach="background" args={['#dfe6ea']} />
      <hemisphereLight args={['#ffffff', '#b9c2b0', 1]} />
      <directionalLight position={[50, 80, 30]} intensity={1.5} />
      <Ground />
      <OnCurrentLevel>
        <Grid
          infiniteGrid
          cellSize={1}
          sectionSize={10}
          cellColor="#9aa5ad"
          sectionColor="#6b7780"
          fadeDistance={2500}
          fadeStrength={1.5}
        />
      </OnCurrentLevel>
      <Levels />
      <OnCurrentLevel>
        <ItemPreview />
        <RoomToolPreview />
        <WallToolPreview />
        <GroundInput />
      </OnCurrentLevel>
      <CameraRig />
    </Canvas>
  );
}
