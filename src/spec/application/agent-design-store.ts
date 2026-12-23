import type { ProjectDocument } from '../../design/domain/project/project';
import type { StudioContext } from '../../catalogue/domain/studio-context';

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

/** The designs kept for one business: read and written under its studio context. */
export interface AgentDesignStore {
  create(document: ProjectDocument): Promise<KeptDesign>;
  load(id: string): Promise<KeptDesign | null>;
  /** Saves over `revision`; throws `KeptDesignConflict` when the design has moved on since. */
  save(document: ProjectDocument, revision: number): Promise<KeptDesign>;
  /** The design as it was before `revision`, for undo; null when no earlier one is kept. */
  previous(id: string, revision: number): Promise<ProjectDocument | null>;
  share(id: string, revision: number): Promise<KeptDesign>;
  /** A design someone shared under this business (a `?session=` link), to start from; null when it is not open here. */
  openShared(id: string): Promise<ProjectDocument | null>;
}

/** The business a request answers for, and its studio context. */
export interface AgentDesignStudio {
  readonly studioCtx: StudioContext;
  readonly business: string;
}

/** Where the server keeps designs: the store for each request's business, made when the request is answered. */
export type AgentDesignStores = (studio: AgentDesignStudio) => AgentDesignStore;

export class KeptDesignConflict extends Error {
  constructor() { super('The design changed since you last looked at it: view it again, then apply your change to what it is now.'); }
}

/** How long an unshared design is kept without a change. */
export const KEPT_DAYS = 30;

/** A design id an agent cannot guess: 128 random bits. */
export const keptDesignId = () => 'agent-' + crypto.randomUUID().replace(/-/g, '');

/** A store in memory: the dev server and tests, and a server with no database. Every revision is kept for undo. */
export function memoryDesignStores(): AgentDesignStores {
  const designs = new Map<string, { business: string; history: ProjectDocument[]; shared: boolean }>();
  const kept = (id: string, entry: { history: ProjectDocument[]; shared: boolean }): KeptDesign =>
    ({ id, revision: entry.history.length, document: structuredClone(entry.history.at(-1)!), shared: entry.shared });
  const find = (business: string, id: string) => {
    const entry = designs.get(id);
    return entry && entry.business === business ? entry : undefined;
  };
  return function createMemoryDesignStore({ business }: AgentDesignStudio): AgentDesignStore {
    return {
      async create(document) {
        designs.set(document.id, { business, history: [structuredClone(document)], shared: false });
        return kept(document.id, designs.get(document.id)!);
      },
      async load(id) {
        const entry = find(business, id);
        return entry ? kept(id, entry) : null;
      },
      async save(document, revision) {
        const entry = find(business, document.id);
        if (!entry || entry.history.length !== revision) throw new KeptDesignConflict();
        entry.history.push(structuredClone(document));
        return kept(document.id, entry);
      },
      async previous(id, revision) {
        const entry = find(business, id);
        return entry && revision >= 2 ? structuredClone(entry.history[revision - 2]!) : null;
      },
      async share(id, revision) {
        const entry = find(business, id);
        if (!entry || entry.history.length !== revision) throw new KeptDesignConflict();
        entry.shared = true;
        return kept(id, entry);
      },
      async openShared(id) {
        const entry = find(business, id);
        return entry?.shared ? structuredClone(entry.history.at(-1)!) : null;
      },
    };
  };
}
