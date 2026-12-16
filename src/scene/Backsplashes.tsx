import { useEffect, useMemo } from 'react';
import { BoxGeometry } from 'three';
import type { Backsplash } from '../core/backsplash';
import type { Id } from '../core/model';
import { DEFAULT_BACKSPLASH, swatchById } from '../core/swatches';
import { useEditorQuery } from '../store';
import { sceneYaw, toScene } from './coords';
import { pickOnClick } from './picking';
import { useSwatchTexture } from './swatchTextures';

/** How far the tile stands off the wall, in feet. */
const TILE_THICKNESS = 0.375 / 12;

interface Props {
  levelId: Id;
  /** Only the current level's backsplash can be clicked. */
  current: boolean;
  opacity: number;
}

/** The backsplash on the wall faces behind a level's countertop runs, worked out by the editor core. */
export function Backsplashes({ levelId, current, opacity }: Props) {
  const pieces = useEditorQuery((q) => q.backsplashes(levelId), [levelId]);
  return (
    <group>
      {pieces.map((piece) => (
        <BacksplashPiece
          key={`${piece.wallId}:${piece.side}:${piece.start.x},${piece.start.y}:${piece.bottom}`}
          piece={piece}
          current={current}
          opacity={opacity}
        />
      ))}
    </group>
  );
}

function BacksplashPiece({ piece, current, opacity }: { piece: Backsplash; current: boolean; opacity: number }) {
  const swatch = swatchById(piece.material) ?? swatchById(DEFAULT_BACKSPLASH)!;
  const texture = useSwatchTexture(swatch);
  const { start, end, normal, bottom, top } = piece;
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const height = top - bottom;
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  // The tile's faces are UV-mapped in feet, along the wall direction and up from the floor, so pieces line up.
  const geometry = useMemo(() => {
    const geometry = new BoxGeometry(length, height, TILE_THICKNESS);
    const along = start.x * Math.cos(angle) + start.y * Math.sin(angle);
    const uv = geometry.getAttribute('uv');
    for (let i = 16; i < 24; i++) {
      const u = uv.getX(i) * length;
      uv.setXY(i, i < 20 ? along + u : along + length - u, bottom + uv.getY(i) * height);
    }
    uv.needsUpdate = true;
    return geometry;
  }, [length, height, bottom, start.x, start.y, angle]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const center = {
    x: (start.x + end.x) / 2 + (normal.x * TILE_THICKNESS) / 2,
    y: (start.y + end.y) / 2 + (normal.y * TILE_THICKNESS) / 2,
  };
  // Clicking the backsplash clicks the wall face behind it, so the backsplash tool can change it.
  const onClick = current ? pickOnClick(() => ({ kind: 'wall', wallId: piece.wallId, face: piece.side })) : undefined;
  return (
    <mesh
      position={toScene(center, bottom + height / 2)}
      rotation={[0, sceneYaw(angle), 0]}
      geometry={geometry}
      receiveShadow
      onClick={onClick}
    >
      <meshStandardMaterial
        key={texture ? texture.uuid : 'plain'}
        map={texture}
        color={swatch.color}
        roughness={swatch.roughness}
        transparent={opacity < 1}
        opacity={opacity}
      />
    </mesh>
  );
}
