import type { ProjectDocument } from '../../domain/project/project';
import type { SessionDraft } from '../../application/projects/session-autosave';
import { BrowserCopyError } from '../../application/projects/browser-copy';
import type { ProjectSummary } from '../../application/ports/project-repository';
import { createProjectCodec } from '../serialization/project-codec';
import { isRetiredFixtureDocument } from '../serialization/retired-fixtures';
import type { StudioContext } from '../../domain/catalog/studio-context';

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
    if (recovered !== value.document || retiredFixtures) {
      // Preserve the complete original before replacing only the incompatible draft.
      const suffix = retiredFixtures ? 'before-fixture-rollback' : object(value.document) && value.document.schemaVersion === 2 ? 'before-ceiling-shape-rollback' : 'before-ceiling-rollback';
      const backup = `wardrobe:recovery:${scope}:${document.id}:${suffix}`;
      if (storage.getItem(backup) === null) storage.setItem(backup, raw);
      storage.setItem(key, JSON.stringify({ ...value, document }));
    }
    return { ...value, document, expectedRevision: revision as number | null };
  }
  /** The design that opens on the next visit. With no room to keep that, this one still opens and saves. */
  function activate(id: string) {
    try { storage.setItem(activeKey, id); } catch { /* the next visit opens the design it would have opened before */ }
  }
  return {
    deleted: (id: string) => storage.getItem(deletedKey(id)) !== null,
    activate,
    /** Drops this browser's copy only: unlike `remove`, the design lives on in the cloud and may be written here again. */
    discard(id: string) { storage.removeItem(prefix + id); },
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
    read(id = storage.getItem(activeKey)): SessionDraft | null {
      if (!id) return null;
      if (storage.getItem(deletedKey(id))) return null;
      const value = load(prefix + id);
      return value ? { document: value.document, expectedRevision: value.expectedRevision } : null;
    },
    write(draft: SessionDraft, makeActive = true) {
      if (storage.getItem(deletedKey(draft.document.id))) throw new Error('This design was deleted in another tab.');
      try { storage.setItem(prefix + draft.document.id, JSON.stringify({ ...draft, savedAt: new Date().toISOString() })); }
      catch (error) { throw new BrowserCopyError(error instanceof Error ? error.message : String(error), { cause: error }); }
      if (makeActive) activate(draft.document.id);
      return Promise.resolve();
    },
  };
}
