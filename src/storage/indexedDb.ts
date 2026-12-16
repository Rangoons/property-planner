import { openDB, type DBSchema } from 'idb';
import type { Id, Project } from '../core/model';
import type { ProjectStorage } from '../core/storage';

const DB_NAME = 'property-planner';
const DB_VERSION = 1;
// One project for now (SPEC.md §3 leaves more than one project for later).
const PROJECT_KEY = 'current';

interface PlannerDB extends DBSchema {
  projects: { key: string; value: Project };
  images: { key: Id; value: Blob };
}

/** The browser's storage for the project and its images, backed by IndexedDB. */
export function createIndexedDbStorage(): ProjectStorage<Blob> {
  const db = openDB<PlannerDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      db.createObjectStore('projects');
      db.createObjectStore('images');
    },
  });
  return {
    loadProject: async () => (await db).get('projects', PROJECT_KEY),
    saveProject: async (project) => {
      await (await db).put('projects', project, PROJECT_KEY);
    },
    put: async (id, image) => {
      await (await db).put('images', image, id);
    },
    get: async (id) => (await db).get('images', id),
    delete: async (id) => {
      await (await db).delete('images', id);
    },
    ids: async () => (await db).getAllKeys('images'),
  };
}

/** Asks the browser not to clear the site's data when space runs low. */
export async function requestPersistentStorage(): Promise<void> {
  if (!navigator.storage?.persist) return;
  if (await navigator.storage.persisted()) return;
  await navigator.storage.persist();
}
