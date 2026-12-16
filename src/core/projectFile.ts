// Export and import (SPEC.md §4.8): the whole project in one `.homeplan`
// file, JSON with the satellite image embedded.
import type { Editor } from './editor';
import type { Id, Project } from './model';
import { migrateProject, ProjectFileError, type Migrations } from './migrations';
import type { ProjectStorage } from './storage';

export { ProjectFileError } from './migrations';

export const FILE_EXTENSION = '.homeplan';

/** Marks a JSON document as a project file, so other JSON is turned away. */
const FORMAT = 'property-planner.homeplan';

/** Turns an image into text for the file and back. The shell's version uses data URLs. */
export interface ImageCodec<Image> {
  encode(image: Image): Promise<string>;
  decode(data: string): Promise<Image>;
}

interface FileContents {
  format: typeof FORMAT;
  project: Project;
  /** Every image the project refers to, encoded, by id. */
  images: Record<Id, string>;
}

/** A project file that has been read, checked and brought up to date. Nothing is changed yet. */
export interface ProjectFile<Image> {
  project: Project;
  images: Map<Id, Image>;
}

/**
 * Writes the project and its image to the text of a `.homeplan` file, and
 * records the export time on the project.
 */
export async function exportProjectFile<Image>(
  editor: Editor,
  storage: ProjectStorage<Image>,
  codec: ImageCodec<Image>,
  now: Date,
): Promise<string> {
  const images: Record<Id, string> = {};
  for (const id of imageIds(editor.query.project())) {
    const image = await storage.get(id);
    if (image === undefined) throw new Error(`Image ${id} is missing from storage`);
    images[id] = await codec.encode(image);
  }
  editor.markExported(now.toISOString());
  const contents: FileContents = { format: FORMAT, project: editor.query.project(), images };
  return JSON.stringify(contents);
}

/**
 * Reads the text of a `.homeplan` file, running any migrations it needs.
 * Throws a ProjectFileError with a message for the user when the file can't
 * be opened.
 */
export async function readProjectFile<Image>(
  text: string,
  codec: ImageCodec<Image>,
  migrations?: Migrations,
): Promise<ProjectFile<Image>> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ProjectFileError('This file is damaged or is not a project file.');
  }
  if (!isRecord(data) || data.format !== FORMAT) {
    throw new ProjectFileError('This is not a project file.');
  }
  const project = migrateProject(data.project, migrations);
  const encoded = isRecord(data.images) ? data.images : {};
  const images = new Map<Id, Image>();
  for (const id of imageIds(project)) {
    const image = encoded[id];
    if (typeof image !== 'string') throw new ProjectFileError('The satellite image is missing from this file.');
    try {
      images.set(id, await codec.decode(image));
    } catch {
      throw new ProjectFileError('The satellite image in this file is damaged.');
    }
  }
  return { project, images };
}

/**
 * Replaces the current project with one read from a file. Like reopening
 * the app, it starts with an empty undo history. Images the old project
 * used are removed from storage.
 */
export async function importProjectFile<Image>(
  editor: Editor,
  storage: ProjectStorage<Image>,
  file: ProjectFile<Image>,
): Promise<void> {
  for (const [id, image] of file.images) await storage.put(id, image);
  editor.replaceProject(file.project);
  for (const id of await storage.ids()) {
    if (!file.images.has(id)) await storage.delete(id);
  }
}

function imageIds(project: Project): Id[] {
  return project.site.imageId === null ? [] : [project.site.imageId];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
