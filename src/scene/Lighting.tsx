import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Lighting tuned so a swatch looks like its color (SPEC.md §5): white light
// from every direction, adding up to about 1 on a lit surface, so a painted
// wall in sun shows close to its sRGB value without a tint. Checked by hand.

/** Sun position relative to the scene's center, in feet. */
const SUN: [number, number, number] = [60, 100, 40];
/** Half the width of the area the sun casts shadows over, in feet. */
const SHADOW_EXTENT = 80;

/**
 * A soft, neutral environment for gentle reflections and fill light, built
 * in code (three.js's RoomEnvironment) so nothing is fetched at runtime.
 */
function NeutralEnvironment({ intensity }: { intensity: number }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    scene.environment = environment;
    scene.environmentIntensity = intensity;
    return () => {
      scene.environment = null;
      environment.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, intensity]);
  return null;
}

export function Lighting() {
  return (
    <>
      <NeutralEnvironment intensity={0.5} />
      <hemisphereLight args={['#ffffff', '#e4e2de', 0.7]} />
      <directionalLight
        position={SUN}
        intensity={1.0}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-radius={4}
        shadow-camera-left={-SHADOW_EXTENT}
        shadow-camera-right={SHADOW_EXTENT}
        shadow-camera-top={SHADOW_EXTENT}
        shadow-camera-bottom={-SHADOW_EXTENT}
        shadow-camera-near={1}
        shadow-camera-far={400}
      />
    </>
  );
}
