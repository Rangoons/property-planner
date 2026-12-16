import { Grid } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { NeutralToneMapping, PCFShadowMap, SRGBColorSpace } from 'three';
import { CameraRig } from './CameraRig';
import { Ground } from './Ground';
import { Lighting } from './Lighting';
import { RoomFloors } from './RoomFloors';
import { RoomLabels } from './RoomLabels';
import { ItemPreview, Items } from './Items';
import { OpeningPreview, Openings } from './Openings';
import { GroundInput, RoomToolPreview, WallToolPreview } from './RoomTool';
import { Walls } from './Walls';

// One scene unit is one foot, matching the editor core.
export function Scene() {
  return (
    <Canvas
      // Linear workflow: colors are converted to linear on input and the
      // renderer writes sRGB on output (linear={false} is R3F's default).
      linear={false}
      // Neutral tone mapping (Khronos PBR Neutral) keeps base colors true,
      // unlike R3F's default ACES, which shifts and desaturates them.
      gl={{ outputColorSpace: SRGBColorSpace, toneMapping: NeutralToneMapping, antialias: true }}
      // PCF shadows, softened by each light's shadow radius.
      shadows={{ type: PCFShadowMap }}
      camera={{ fov: 45, near: 0.5, far: 8000 }}
    >
      <color attach="background" args={['#dfe6ea']} />
      <Lighting />
      <Ground />
      <Grid
        infiniteGrid
        cellSize={1}
        sectionSize={10}
        cellColor="#9aa5ad"
        sectionColor="#6b7780"
        fadeDistance={2500}
        fadeStrength={1.5}
      />
      <RoomFloors />
      <Walls />
      <Items />
      <ItemPreview />
      <Openings />
      <OpeningPreview />
      <RoomLabels />
      <RoomToolPreview />
      <WallToolPreview />
      <GroundInput />
      <CameraRig />
    </Canvas>
  );
}
