import type { Id } from './model';

/**
 * Holds images by id; the project refers to them only by id. Generic over
 * the image type so the core stays free of DOM types (the shell stores Blobs).
 * Async so a persistent version backed by IndexedDB can stand in.
 */
export interface ImageStore<Image> {
  put(id: Id, image: Image): Promise<void>;
  get(id: Id): Promise<Image | undefined>;
  delete(id: Id): Promise<void>;
  /** The ids of every image held. */
  ids(): Promise<Id[]>;
}

export function createMemoryImageStore<Image>(): ImageStore<Image> {
  const images = new Map<Id, Image>();
  return {
    put: async (id, image) => {
      images.set(id, image);
    },
    get: async (id) => images.get(id),
    delete: async (id) => {
      images.delete(id);
    },
    ids: async () => [...images.keys()],
  };
}
