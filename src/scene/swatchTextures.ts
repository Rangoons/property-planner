import { useEffect, useState } from 'react';
import { RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three';
import type { Swatch, SwatchTexture } from '../core/catalog/swatches';

/** Where a bundled texture is served from. */
export function textureUrl(texture: SwatchTexture): string {
  return `${import.meta.env.BASE_URL}textures/${texture.file}.jpg`;
}

// One loaded texture per file and size, shared by every surface that uses it.
const cache = new Map<string, Promise<Texture>>();

function loadTexture(swatchTexture: SwatchTexture): Promise<Texture> {
  const key = `${swatchTexture.file}@${swatchTexture.sizeFeet}`;
  let promise = cache.get(key);
  if (!promise) {
    promise = new TextureLoader().loadAsync(textureUrl(swatchTexture)).then((texture) => {
      texture.colorSpace = SRGBColorSpace;
      texture.wrapS = texture.wrapT = RepeatWrapping;
      // Surfaces are UV-mapped in feet, so one copy covers sizeFeet.
      texture.repeat.set(1 / swatchTexture.sizeFeet, 1 / swatchTexture.sizeFeet);
      texture.anisotropy = 8;
      return texture;
    });
    cache.set(key, promise);
  }
  return promise;
}

/** A swatch's texture, or null while it loads or for a plain swatch. */
export function useSwatchTexture(swatch: Swatch | undefined): Texture | null {
  const swatchTexture = swatch?.texture;
  const [texture, setTexture] = useState<Texture | null>(null);
  useEffect(() => {
    setTexture(null);
    if (!swatchTexture) return;
    let cancelled = false;
    loadTexture(swatchTexture).then(
      (loaded) => !cancelled && setTexture(loaded),
      (error: unknown) => console.warn('Could not load texture', swatchTexture.file, error),
    );
    return () => {
      cancelled = true;
    };
  }, [swatchTexture]);
  return texture;
}
