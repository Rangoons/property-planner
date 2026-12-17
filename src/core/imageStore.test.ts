import { describe, expect, it } from 'vitest';
import { createMemoryImageStore } from './imageStore';

describe('the in-memory image store', () => {
  it('gives back an image by its id', async () => {
    const store = createMemoryImageStore<string>();

    await store.put('img-1', 'satellite pixels');

    expect(await store.get('img-1')).toBe('satellite pixels');
    expect(await store.get('img-2')).toBeUndefined();
  });

  it('forgets a deleted image', async () => {
    const store = createMemoryImageStore<string>();
    await store.put('img-1', 'satellite pixels');

    await store.delete('img-1');

    expect(await store.get('img-1')).toBeUndefined();
  });
});
