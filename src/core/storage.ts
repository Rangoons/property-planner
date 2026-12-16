import { createMemoryImageStore, type ImageStore } from './imageStore';
import type { Project } from './model';

/**
 * Where the project and its images are kept between visits. The browser
 * version is backed by IndexedDB (src/storage/); the in-memory one is for
 * tests. Images are stored by id, apart from the project that refers to them.
 */
export interface ProjectStorage<Image> extends ImageStore<Image> {
  /**
   * The saved project as stored, or undefined when nothing has been saved.
   * It may come from an older schema version; openEditor migrates it.
   */
  loadProject(): Promise<unknown>;
  saveProject(project: Project): Promise<void>;
}

export function createMemoryStorage<Image>(): ProjectStorage<Image> {
  // Serialized in and out, as a real store would, so nothing is shared by reference.
  let saved: string | undefined;
  return {
    ...createMemoryImageStore<Image>(),
    loadProject: async () => (saved === undefined ? undefined : (JSON.parse(saved) as unknown)),
    saveProject: async (project) => {
      saved = JSON.stringify(project);
    },
  };
}
