import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { Plane, SRGBColorSpace, TextureLoader, Vector3, type Texture } from 'three';
import { useEditorQuery, useImageUrl } from '../store';
import { toThree, toThreeYaw } from './coords';
import { pickOnClick } from './picking';

const GRASS = '#7f9a5c';
const GRASS_SIZE = 20000; // ft, far past the camera's reach

/** The satellite image as a texture, once it has loaded; null while there is none. */
export function useSatelliteTexture(): Texture | null {
  const image = useEditorQuery((q) => q.groundImage());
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
  return texture;
}

/**
 * Plain grass, with the satellite image laid on it once the setup is done.
 * Hidden below ground level. Where the ground has been sculpted, the Yard's
 * terrain mesh takes its place: these flat planes are cut away over it
 * (clipped, so lowered ground isn't hidden under them).
 */
export function Ground() {
  const image = useEditorQuery((q) => q.groundImage());
  const satelliteShown = useEditorQuery((q) => q.satelliteShown());
  const shown = useEditorQuery((q) => q.groundShown());
  const texture = useSatelliteTexture();
  const mesh = useEditorQuery((q) => q.terrainMesh());
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    gl.localClippingEnabled = true;
  }, [gl]);
  // A point is clipped when it is on the negative side of a plane; with `clipIntersection`, only when it is on the negative side of all four: the box over the terrain.
  const cut = useMemo(() => {
    if (!mesh) return undefined;
    return [
      new Plane(new Vector3(1, 0, 0), -mesh.max.x),
      new Plane(new Vector3(-1, 0, 0), mesh.min.x),
      new Plane(new Vector3(0, 0, 1), mesh.min.y),
      new Plane(new Vector3(0, 0, -1), -mesh.max.y),
    ];
  }, [mesh?.min.x, mesh?.min.y, mesh?.max.x, mesh?.max.y]);
  // Below ground level, the ground would hide the level being worked on.
  if (!shown) return null;
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.2, 0]} receiveShadow onClick={pickOnClick(() => ({ kind: 'ground' }))}>
        <planeGeometry args={[GRASS_SIZE, GRASS_SIZE]} />
        <meshStandardMaterial
          color={GRASS}
          roughness={1}
          polygonOffset
          polygonOffsetFactor={2}
          polygonOffsetUnits={2}
          clippingPlanes={cut}
          clipIntersection
        />
      </mesh>
      {image && texture && satelliteShown && (
        <group position={toThree({ ...image.center, height: -0.1 })} rotation-y={toThreeYaw(image.rotationDeg)}>
          <mesh rotation-x={-Math.PI / 2}>
            <planeGeometry args={[image.widthFeet, image.heightFeet]} />
            <meshBasicMaterial
              map={texture}
              toneMapped={false}
              polygonOffset
              polygonOffsetFactor={1}
              polygonOffsetUnits={1}
              clippingPlanes={cut}
              clipIntersection
            />
          </mesh>
        </group>
      )}
    </>
  );
}
