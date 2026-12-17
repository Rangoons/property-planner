import { useEffect, useState } from 'react';
import { SRGBColorSpace, TextureLoader, type Texture } from 'three';
import { useEditorQuery, useImageUrl } from '../store';
import { toThree, toThreeYaw } from './coords';
import { pickOnClick } from './picking';

const GRASS = '#7f9a5c';
const GRASS_SIZE = 20000; // ft, far past the camera's reach

/** Plain grass, with the satellite image laid on it once the setup is done. Hidden below ground level. */
export function Ground() {
  const image = useEditorQuery((q) => q.groundImage());
  const satelliteShown = useEditorQuery((q) => q.satelliteShown());
  const shown = useEditorQuery((q) => q.groundShown());
  const url = useImageUrl(image?.imageId ?? null);
  const [texture, setTexture] = useState<Texture | null>(null);

  useEffect(() => {
    setTexture(null);
    if (!url) return;
    let cancelled = false;
    const loaded = new TextureLoader().load(url, () => {
      if (!cancelled) setTexture(loaded);
    });
    loaded.colorSpace = SRGBColorSpace;
    loaded.anisotropy = 8;
    return () => {
      cancelled = true;
      loaded.dispose();
    };
  }, [url]);

  // Below ground level, the ground would hide the level being worked on.
  if (!shown) return null;
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.2, 0]} receiveShadow onClick={pickOnClick(() => ({ kind: 'ground' }))}>
        <planeGeometry args={[GRASS_SIZE, GRASS_SIZE]} />
        <meshStandardMaterial color={GRASS} roughness={1} polygonOffset polygonOffsetFactor={2} polygonOffsetUnits={2} />
      </mesh>
      {image && texture && satelliteShown && (
        <group position={toThree({ ...image.center, height: -0.1 })} rotation-y={toThreeYaw(image.rotationDeg)}>
          <mesh rotation-x={-Math.PI / 2}>
            <planeGeometry args={[image.widthFeet, image.heightFeet]} />
            <meshBasicMaterial map={texture} toneMapped={false} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
          </mesh>
        </group>
      )}
    </>
  );
}
