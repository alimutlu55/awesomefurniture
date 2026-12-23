import type { ProjectDocument } from '../../../design/domain/project/project';
import type { SessionDraft } from '../../application/session-autosave';
import { BrowserCopyError } from '../../application/browser-copy';
import type { ProjectSummary } from '../../application/ports/project-repository';
import { createProjectCodec } from '../serialization/project-codec';
import { isRetiredFixtureDocument } from '../serialization/retired-fixtures';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** The reverted 3D editor saved ceiling fields the original editor cannot read. */
function withoutRetiredCeilings(document: unknown): unknown {
  if (!object(document) || (document.schemaVersion !== 1 && document.schemaVersion !== 2) || !object(document.studio)) return document;
  const ceilings = document.studio.ceilings;
  if (!Array.isArray(ceilings)) return document;
  const shaped = ceilings.some(ceiling => object(ceiling) && 'shape' in ceiling);
  // Version 2 belonged to the reverted ceiling-shape editor. Only recover that
  // known format; the normal parser still rejects unrelated future documents.
  if (document.schemaVersion === 2 && !shaped) return document;
  const retired = (ceiling: unknown) => object(ceiling) && ('outline' in ceiling || 'sections' in ceiling);
  if (!shaped && !ceilings.some(retired)) return document;
  return { ...document, schemaVersion: 1, studio: { ...document.studio, ceilings: ceilings.filter(ceiling => !retired(ceiling)).map(ceiling => {
    if (!object(ceiling) || !('shape' in ceiling)) return ceiling;
    const { shape: _retiredShape, ...supported } = ceiling;
    return supported;
  }) } };
}

/**
 * After a guest's designs moved into an account (account_merge), their browser drafts move with them: a draft that was
 * newer than its saved design keeps its revision and is saved by the account. An account's own draft is never replaced.
 */
export function adoptDrafts(storage: Storage, from: string, to: string) {
  const kinds = ['draft', 'preview', 'deleted'];
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (key && kinds.some(kind => key.startsWith(`wardrobe:${kind}:${from}:`))) keys.push(key);
  }
  for (const key of keys) {
    const moved = key.replace(`:${from}:`, `:${to}:`), value = storage.getItem(key);
    if (value !== null && storage.getItem(moved) === null) storage.setItem(moved, value);
    storage.removeItem(key);
  }
  const active = storage.getItem(`wardrobe:active:${from}`);
  if (active) storage.setItem(`wardrobe:active:${to}`, active);
  storage.removeItem(`wardrobe:active:${from}`);
}

/**
 * Signing out: a design belongs to its owner, so nothing of it stays in this browser. Removes every draft, preview,
 * deletion marker, recovery copy and the "open design" pointer kept for this account. Save to the account first.
 */
export function forgetDrafts(storage: Storage, scope: string) {
  const prefixes = ['draft', 'preview', 'deleted', 'recovery'].map(kind => `wardrobe:${kind}:${scope}:`);
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (key && (prefixes.some(prefix => key.startsWith(prefix)) || key === `wardrobe:active:${scope}`)) keys.push(key);
  }
  keys.forEach(key => storage.removeItem(key));
  return keys.length;
}

/** Scoped to the identity. Drafts survive navigation, failures and cloud conflicts. */
export function createBrowserDrafts(studioCtx: StudioContext, storage: Storage, scope: string) {
  const { parseProject } = createProjectCodec({ studioCtx });
  const prefix = `wardrobe:draft:${scope}:`;
  const activeKey = `wardrobe:active:${scope}`;
  const deletedKey = (id: string) => `wardrobe:deleted:${scope}:${id}`;
  const previewKey = (id: string) => `wardrobe:preview:${scope}:${id}`;
  /** The text of each copy as it was read whole or written here, by key: only that text is written over or dropped. */
  const known = new Map<string, string>();
  const readWhole = (key: string) => { const raw = storage.getItem(key); return raw === null || raw === known.get(key); };
  function load(key: string) {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as { document: unknown; expectedRevision: unknown; savedAt?: string };
    const revision = value.expectedRevision;
    if (revision !== null && (!Number.isInteger(revision) || Number(revision) < 1)) throw new Error('Invalid recovery revision.');
    // Shaped ceilings now save an outline too: recover only drafts that do not read as they are.
    let recovered = value.document, document: ProjectDocument;
    try { document = parseProject(recovered); } catch (error) {
      recovered = withoutRetiredCeilings(value.document);
      if (recovered === value.document) throw error;
      document = parseProject(recovered);
    }
    // The reverted fixtures build's drafts are read as version 1 by the codec; keep their original too.
    const retiredFixtures = isRetiredFixtureDocument(value.document);
    let text = raw;
    if (recovered !== value.document || retiredFixtures) {
      // Preserve the complete original before replacing only the incompatible draft.
      const suffix = retiredFixtures ? 'before-fixture-rollback' : object(value.document) && value.document.schemaVersion === 2 ? 'before-ceiling-shape-rollback' : 'before-ceiling-rollback';
      const backup = `wardrobe:recovery:${scope}:${document.id}:${suffix}`;
      text = JSON.stringify({ ...value, document });
      try {
        if (storage.getItem(backup) === null) storage.setItem(backup, raw);
        storage.setItem(key, text);
      } catch { /* no room for both: it opens all the same, and its next save makes room (`makeWay`) */ }
    }
    known.set(key, text);
    return { ...value, document, expectedRevision: revision as number | null };
  }
  /** The design that opens on the next visit. With no room to keep that, this one still opens and saves. */
  function activate(id: string) {
    try { storage.setItem(activeKey, id); } catch { /* the next visit opens the design it would have opened before */ }
  }
  /** The copy of a design, by default of the one opened last. Null: there is none, or it cannot be read (`unreadable`). */
  function read(id = storage.getItem(activeKey)): SessionDraft | null {
    if (!id || storage.getItem(deletedKey(id))) return null;
    try {
      const value = load(prefix + id);
      return value && { document: value.document, expectedRevision: value.expectedRevision };
    } catch { return null; }
  }
  /** Whether there is a copy that cannot be read: cut short, damaged, or saved by a newer version of the app. */
  const unreadable = (id = storage.getItem(activeKey)): boolean =>
    !!id && !storage.getItem(deletedKey(id)) && !!storage.getItem(prefix + id) && !read(id);
  /** Before a design is saved: a copy that was not read whole goes out of its way, and its text is kept. With no room to keep
   * it this throws, and the copy stays where it is. */
  function makeWay(id: string) {
    const key = prefix + id;
    if (readWhole(key)) return;
    // Not read yet, or another tab has written it since.
    read(id);
    if (readWhole(key)) return;
    storage.setItem(`wardrobe:recovery:${scope}:${id}:unreadable-${crypto.randomUUID()}`, storage.getItem(key)!);
    storage.removeItem(key);
  }
  return {
    deleted: (id: string) => storage.getItem(deletedKey(id)) !== null,
    activate,
    read,
    unreadable,
    /** Drops this browser's copy only: unlike `remove`, the design lives on in the cloud and may be written here again. One
     * that was not read whole stays: some of it may be nowhere else. */
    discard(id: string) { if (readWhole(prefix + id)) storage.removeItem(prefix + id); },
    remove(id: string) {
      // Write the tombstone first: other tabs must stop saving this document.
      storage.setItem(deletedKey(id), 'true');
      storage.removeItem(prefix + id);
      storage.removeItem(previewKey(id));
      if (storage.getItem(activeKey) === id) storage.removeItem(activeKey);
    },
    preview(id: string, image?: string): string | null {
      if (image !== undefined) storage.setItem(previewKey(id), image);
      return storage.getItem(previewKey(id));
    },
    list(): readonly ProjectSummary[] {
      const records: ProjectSummary[] = [];
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (!key?.startsWith(prefix)) continue;
        try {
          const value = load(key);
          if (!value) continue;
          const document = value.document;
          if (storage.getItem(deletedKey(document.id))) continue;
          records.push({ id: document.id, name: document.name, revision: value.expectedRevision ?? 0, updatedAt: value.savedAt ?? '' });
        } catch { /* Preserve unreadable drafts for manual recovery; never erase them. */ }
      }
      return records.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    write(draft: SessionDraft, makeActive = true) {
      const { id } = draft.document, key = prefix + id, text = JSON.stringify({ ...draft, savedAt: new Date().toISOString() });
      if (storage.getItem(deletedKey(id))) throw new Error('This design was deleted in another tab.');
      try {
        makeWay(id);
        storage.setItem(key, text);
        known.set(key, text);
      } catch (error) { throw new BrowserCopyError(error instanceof Error ? error.message : String(error), { cause: error }); }
      if (makeActive) activate(id);
      return Promise.resolve();
    },
  };
}
