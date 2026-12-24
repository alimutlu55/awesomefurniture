import type { ProjectRepository, ProjectSummary } from './ports/project-repository';
import { ProjectConflictError } from './ports/project-repository';
import type { SessionDraft } from './session-autosave';
import { createProject, PROJECT_NAME_LENGTH } from '../../design/domain/project/project';
import { renameProject } from './commands/rename-project';
import { createEditorMapper } from './editor-mapper';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { copySaved, tryCopy, UNREADABLE_COPY, type BrowserCopies } from './browser-copy';

export interface DesignDraftStore extends BrowserCopies {
  list(): readonly ProjectSummary[];
  read(id?: string): SessionDraft | null;
  unreadable(id?: string): boolean;
  deleted(id: string): boolean;
  remove(id: string): void;
}
/** `warning`: what the person has to know of it, once it is open. */
export interface OpenDesign { draft: SessionDraft; saved: boolean; deferCreation?: boolean; warning?: string | null }
export class DesignUnavailableError extends Error {
  constructor() { super('This design is private, deleted, or unavailable.'); }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A design's name with what the design is now after it, no longer than a name may be. */
export const nameWith = (name: string, added: string) => `${name.slice(0, PROJECT_NAME_LENGTH - added.length - 3)} · ${added}`;

/** Collection operations run only after the live editor has checkpointed and stopped. */
export function createDesignCollection(studioCtx: StudioContext, repository: ProjectRepository | null, drafts: DesignDraftStore, newId: () => string,
  /** The words a copy is named with, in the person's language. */
  say: (words: 'Copy' | 'Recovered copy') => string = words => words) {
  const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx });
  async function persist(draft: SessionDraft): Promise<OpenDesign> {
    const uncopied = await tryCopy(drafts, draft);
    if (!repository) {
      if (uncopied) throw uncopied;
      return { draft, saved: false };
    }
    let stored;
    try { stored = await repository.save(draft.document, draft.expectedRevision); }
    catch (error) {
      if (error instanceof ProjectConflictError) throw error;
      if (uncopied) throw uncopied;
      // A complete browser draft is sufficient for working offline.
      return { draft, saved: false };
    }
    const next = { document: stored.document, expectedRevision: stored.revision };
    await copySaved(drafts, next);
    return { draft: next, saved: true };
  }
  async function list() {
    let cloud: readonly ProjectSummary[] = [], warning: string | null = null;
    if (repository) {
      try { cloud = await repository.list(); }
      catch { warning = 'Cloud designs could not be loaded. Your browser designs are available below.'; }
    }
    const merged = new Map(cloud.filter(row => !drafts.deleted(row.id)).map(row => [row.id, row]));
    for (const local of drafts.list()) {
      const remote = merged.get(local.id);
      // A draft that was saved before (it has a revision) but is not in the cloud list was deleted elsewhere: it cannot
      // be opened, so it is not listed (the draft itself stays in this browser).
      if (!remote && local.revision > 0 && repository && !warning) continue;
      if (!remote || local.revision >= remote.revision) merged.set(local.id, local);
    }
    return { items: [...merged.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id)), warning };
  }
  async function open(id: string): Promise<OpenDesign> {
    if (drafts.deleted(id)) throw new DesignUnavailableError();
    const local = drafts.read(id), unreadable = !local && drafts.unreadable(id);
    if (!repository) {
      if (!local) throw new DesignUnavailableError();
      return { draft: local, saved: false };
    }
    let stored;
    try { stored = await repository.load(id); }
    catch (error) {
      if (local) return { draft: local, saved: false };
      throw error;
    }
    if (drafts.deleted(id)) throw new DesignUnavailableError();
    if (!stored) {
      if (local?.expectedRevision === null) return { draft: local, saved: false };
      throw new DesignUnavailableError();
    }
    const remote = { document: stored.document, expectedRevision: stored.revision };
    if (local && local.expectedRevision !== stored.revision && !same(local.document, stored.document)) {
      // Preserve the local version; never apply its snapshot to the remote revision.
      const name = nameWith(local.document.name, say('Recovered copy'));
      await persist({ document: { ...local.document, id: newId(), name }, expectedRevision: null });
    }
    const draft = local?.expectedRevision === stored.revision ? local : remote;
    if (unreadable) return { draft, saved: true, warning: UNREADABLE_COPY };
    // The browser already holds its own draft: with no room to write it again, that one stays.
    if (draft === remote) await copySaved(drafts, draft); else await tryCopy(drafts, draft);
    return { draft, saved: same(draft.document, stored.document) };
  }
  return {
    list, open,
    async create(name: string) {
      return persist({ document: createProject(newId(), name), expectedRevision: null });
    },
    async rename(id: string, name: string) {
      const { draft, warning = null } = await open(id);
      return { ...await persist({ ...draft, document: renameProject(draft.document, name) }), warning };
    },
    async duplicate(id: string) {
      const { draft, warning = null } = await open(id);
      const name = nameWith(draft.document.name, say('Copy'));
      const base = createProject(newId(), name);
      const scene = projectToScene(draft.document);
      const document = scene ? sceneToProject(base, scene) : base;
      return { ...await persist({ document, expectedRevision: null }), warning };
    },
    async remove(id: string, expectedRevision: number) {
      if (repository) {
        const stored = await repository.load(id);
        if (stored) {
          if (expectedRevision !== stored.revision) throw new ProjectConflictError();
          await repository.delete(id, stored.revision);
        }
      }
      drafts.remove(id);
    },
  };
}
export type DesignCollection = ReturnType<typeof createDesignCollection>;
