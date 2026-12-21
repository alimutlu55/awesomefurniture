import type { ProjectDocument } from '../../domain/project/project';
import type { StudioContext } from '../../domain/catalog/studio-context';

/**
 * Where the agents' server keeps the designs it works on between calls (`start_design`, `apply`, `share`): a design is
 * saved as the editor saves one, private, under the business it was made for, and found again by its id, which is long
 * and random and is all an agent holds. Its revision moves on with each save, so a change made from an older look is
 * refused, not written over another. A design shared becomes public as the editor's Share does; one left unshared is
 * removed after `KEPT_DAYS` without a change.
 */
export interface KeptDesign {
  readonly id: string;
  readonly revision: number;
  readonly document: ProjectDocument;
  readonly shared: boolean;
}

export interface AgentDesignStore {
  create(studioCtx: StudioContext, business: string, document: ProjectDocument): Promise<KeptDesign>;
  load(studioCtx: StudioContext, business: string, id: string): Promise<KeptDesign | null>;
  /** Saves over `revision`; throws `KeptDesignConflict` when the design has moved on since. */
  save(studioCtx: StudioContext, business: string, document: ProjectDocument, revision: number): Promise<KeptDesign>;
  /** The design as it was before `revision`, for undo; null when no earlier one is kept. */
  previous(studioCtx: StudioContext, business: string, id: string, revision: number): Promise<ProjectDocument | null>;
  share(studioCtx: StudioContext, business: string, id: string, revision: number): Promise<KeptDesign>;
  /** A design someone shared under this business (a `?session=` link), to start from; null when it is not open here. */
  openShared(studioCtx: StudioContext, business: string, id: string): Promise<ProjectDocument | null>;
}

export class KeptDesignConflict extends Error {
  constructor() { super('The design changed since you last looked at it: view it again, then apply your change to what it is now.'); }
}

/** How long an unshared design is kept without a change. */
export const KEPT_DAYS = 30;

/** A design id an agent cannot guess: 128 random bits. */
export const keptDesignId = () => 'agent-' + crypto.randomUUID().replace(/-/g, '');

/** A store in memory: the dev server and tests, and a server with no database. Every revision is kept for undo. */
export function memoryDesignStore(): AgentDesignStore {
  const designs = new Map<string, { business: string; history: ProjectDocument[]; shared: boolean }>();
  const kept = (id: string, entry: { history: ProjectDocument[]; shared: boolean }): KeptDesign =>
    ({ id, revision: entry.history.length, document: structuredClone(entry.history.at(-1)!), shared: entry.shared });
  const find = (business: string, id: string) => {
    const entry = designs.get(id);
    return entry && entry.business === business ? entry : undefined;
  };
  return {
    async create(_studioCtx, business, document) {
      designs.set(document.id, { business, history: [structuredClone(document)], shared: false });
      return kept(document.id, designs.get(document.id)!);
    },
    async load(_studioCtx, business, id) {
      const entry = find(business, id);
      return entry ? kept(id, entry) : null;
    },
    async save(_studioCtx, business, document, revision) {
      const entry = find(business, document.id);
      if (!entry || entry.history.length !== revision) throw new KeptDesignConflict();
      entry.history.push(structuredClone(document));
      return kept(document.id, entry);
    },
    async previous(_studioCtx, business, id, revision) {
      const entry = find(business, id);
      return entry && revision >= 2 ? structuredClone(entry.history[revision - 2]!) : null;
    },
    async share(_studioCtx, business, id, revision) {
      const entry = find(business, id);
      if (!entry || entry.history.length !== revision) throw new KeptDesignConflict();
      entry.shared = true;
      return kept(id, entry);
    },
    async openShared(_studioCtx, business, id) {
      const entry = find(business, id);
      return entry?.shared ? structuredClone(entry.history.at(-1)!) : null;
    },
  };
}
