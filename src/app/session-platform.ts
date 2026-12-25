import type { mountEditor } from '../editor/presentation/mount-editor';
import { createSessionAutosave } from '../saving/application/session-autosave';
import type { SessionDraft } from '../saving/application/session-autosave';
import { copySaved, tryCopy } from '../saving/application/browser-copy';
import { ProjectConflictError } from '../saving/application/ports/project-repository';
import { createEditorMapper } from '../saving/application/editor-mapper';
import { designLink } from '../assistants/app/design-link';
import type { SessionPlatform } from './session-bootstrap';
import { DesignUnavailableError } from '../saving/application/design-collection';

/** Background persistence only. The existing editor and Share menu own all UI. */
export function connectSessions(platform: SessionPlatform, editor: ReturnType<typeof mountEditor>, recovered?: (id: string) => void, started?: (id: string) => void) {
  const { repository, drafts } = platform, known = platform.page.studioCtx;
  const { sceneToProject } = createEditorMapper({ studioCtx: known });
  let disposed = false;
  const capture = () => { editor.snapshot(); return structuredClone(editor.scene()); };
  const createSaver = (draft: SessionDraft, saved = false) => createSessionAutosave({
    ...draft, document: sceneToProject(draft.document, capture()),
  }, {
    repository, capture: base => sceneToProject(base, capture()),
    recover: draft => drafts.write(draft, false), discard: id => drafts.discard(id), status: () => undefined,
  }, saved);
  let saver = createSaver(platform.draft, platform.saved);
  const initialKey = JSON.stringify(saver.document);
  let persisted = !platform.deferCreation;
  if (persisted) drafts.activate?.(saver.document.id);
  function begin(force = false) {
    if (!persisted && (force || JSON.stringify(sceneToProject(saver.document, capture())) !== initialKey)) {
      drafts.activate?.(saver.document.id);
      persisted = true;
      started?.(saver.document.id);
    }
    return persisted;
  }
  let pending: Promise<unknown> = Promise.resolve();
  function ordered<T>(work: () => Promise<T>): Promise<T> {
    const result = pending.catch(() => undefined).then(work);
    pending = result; return result;
  }
  async function flush() {
    if (!begin()) return;
    try { await saver.flush(); } catch (error) {
      if (!(error instanceof ProjectConflictError)) throw error;
    }
    if (saver.blocked) {
      if (repository && !await repository.load(saver.document.id)) throw new DesignUnavailableError();
      // Keep both versions automatically; never overwrite another tab's newer design.
      const document = sceneToProject(saver.document, capture());
      await saver.dispose();
      const name = document.name.slice(0, 102) + ' · Recovered copy';
      saver = createSaver({ document: { ...document, name, id: crypto.randomUUID() }, expectedRevision: null });
      await tryCopy(drafts, { document: sceneToProject(saver.document, capture()), expectedRevision: null });
      drafts.activate?.(saver.document.id);
      recovered?.(saver.document.id);
      await saver.flush();
    }
  }
  // Background failures stay quiet. Autosave keeps the browser draft and the next tick retries.
  const tick = () => {
    // After signing in or out (here or in another tab) the old identity can no longer save; the page reloads.
    if (!disposed && !platform.switched?.()) void ordered(flush).catch(() => undefined);
  };
  const ready = ordered(flush).catch(() => undefined); // Fresh landing designs stay in memory until the design changes.
  const timer = window.setInterval(tick, 2500);
  const beforeUnload = (event: BeforeUnloadEvent) => {
    // Another tab signed out (its browser copies are erased) or switched account: this page must not write them back.
    if (platform.switched?.() || !begin()) return;
    const document = sceneToProject(saver.document, capture());
    try { void drafts.write({ document, expectedRevision: saver.revision }, false); }
    catch { if (!saver.holds(document)) event.preventDefault(); }
  };
  window.addEventListener('beforeunload', beforeUnload);
  window.addEventListener('online', tick);
  function stop() {
    disposed = true; clearInterval(timer);
    window.removeEventListener('beforeunload', beforeUnload); window.removeEventListener('online', tick);
  }
  return {
    ready,
    get id() { return saver.document.id; },
    get persisted() { return persisted; },
    /** Saves the design to the account now, without closing the editor. False when it could not be saved (offline). */
    save: (force = false) => ordered(async () => {
      if (!begin(force)) return true;
      try { await flush(); } catch (error) { return !force && error instanceof DesignUnavailableError; }
      return !!repository;
    }),
    /** The design as it stands in the editor now. */
    document: () => sceneToProject(saver.document, capture()),
    /** Keeps the design before the person leaves the page or pays for something of it, an untouched one too: in the account,
     * and where that cannot be reached in this browser. False when neither could take it. */
    keep: () => ordered(async () => {
      begin(true);
      try { await flush(); return true; } catch (error) {
        // Removed elsewhere: a copy here would not open again.
        if (error instanceof DesignUnavailableError) return false;
        try { return !await tryCopy(drafts, { document: sceneToProject(saver.document, capture()), expectedRevision: saver.revision }); }
        catch { return false; }
      }
    }),
    /** Caller freezes editor input until this resolves; no later capture may read a new editor. */
    close: () => ordered(async () => {
      if (!begin()) {
        stop(); await saver.dispose();
        return { draft: platform.draft, saved: false, deferCreation: true };
      }
      const document = sceneToProject(saver.document, capture());
      await tryCopy(drafts, { document, expectedRevision: saver.revision });
      let saved = false;
      try { await flush(); saved = !!repository; }
      catch (error) { if (error instanceof DesignUnavailableError) throw error; }
      const draft = { document: sceneToProject(saver.document, capture()), expectedRevision: saver.revision };
      // With no cloud save, this also surfaces local recovery failure instead of leaving a blank editor.
      if (saved) await copySaved(drafts, draft); else await drafts.write(draft, false);
      stop(); await saver.dispose();
      return { draft, saved };
    }),
    share: () => ordered(async () => {
      begin(true);
      if (!repository) {
        if (platform.client) throw new Error('The cloud session could not be created.');
        return designLink(known, capture(), location.href);
      }
      await flush();
      const saved = await repository.visibility(saver.document.id, saver.revision!, 'public');
      saver.accept(saved);
      await copySaved(drafts, { document: sceneToProject(saved.document, capture()), expectedRevision: saved.revision });
      const url = new URL(location.href); url.search = ''; url.hash = '';
      url.searchParams.set('session', saved.document.id);
      return url.href;
    }),
    dispose(): Promise<void> {
      stop();
      return pending.catch(() => undefined).then(() => saver.dispose());
    },
  };
}
