import { createBrowserSupabase } from '../infrastructure/supabase/client';
import { createBrowserDrafts } from '../infrastructure/persistence/browser-drafts';
import { loadPublicSession, SupabaseProjectRepository, unopenedShareMessage } from '../infrastructure/supabase/project-repository';
import { resolveSupabaseProject } from '../infrastructure/supabase/project-config';
import { handOver, refreshGuest, type Handover } from '../infrastructure/account/guest-handover';
import { activeCatalog } from '../domain/catalog/active-catalog';
import { appCatalog, appStudio } from './audience';
import { untouchedStart } from '../application/projects/editor-model';
import { knownItems } from '../domain/catalog/known-items';
import { createProject, type ProjectDocument } from '../domain/project/project';
import type { SessionDraft } from '../application/projects/session-autosave';
import { authCaptchaOptions } from '../infrastructure/account/auth-captcha';

/**
 * A persistent anonymous identity owns the design until the person signs in; no account is required to design. After
 * signing in, a guest that has real work is offered to the person (nothing moves unless they agree), and the editor
 * opens the account's own designs meanwhile.
 */
export async function prepareSession(url: URL, starter?: ProjectDocument | null, allowDesignLink = true, cloudSaving = true) {
  const project = cloudSaving
    ? resolveSupabaseProject(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
    : { url: '', publishableKey: '' };
  const client = cloudSaving ? createBrowserSupabase(project.url, project.publishableKey) : null;
  async function identity() {
    if (!client) return null;
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session) return data.session.user;
    const created = await client.auth.signInAnonymously({ options: await authCaptchaOptions() });
    if (created.error) throw created.error;
    return created.data.user;
  }
  // Two fresh tabs must reuse the same persisted identity instead of racing sign-ins.
  let warning: string | null = null;
  let user: Awaited<ReturnType<typeof identity>> = null;
  try {
    user = navigator.locks
      ? await navigator.locks.request('wardrobe-identity', identity) : await identity();
  } catch { warning = 'Cloud saving is unavailable. Your design can still be edited in this browser.'; }
  const known = knownItems(activeCatalog());
  const handover: Handover = client && user ? await handOver(client, { url: project.url, key: project.publishableKey }, localStorage, known, fetch,
    appStudio().startingRoom, untouchedStart(appCatalog(), appStudio().startingRoom)) : { status: 'none' };
  // Another tab signed in or out: this one stops saving as the old identity and reloads (src/app/account-platform.ts).
  let switched = false;
  client?.auth.onAuthStateChange((event, session) => {
    if (user && (session?.user.id ?? null) !== user.id) switched = true;
    if (event === 'TOKEN_REFRESHED' && session?.user.is_anonymous) refreshGuest(localStorage, session);
  });
  const repository = client && user ? new SupabaseProjectRepository(client, user.id, activeCatalog().business, known) : null;
  const drafts = createBrowserDrafts(localStorage, user?.id ?? 'guest', known);
  const hasInline = allowDesignLink ? /(?:^#|&)(?:design|spec)=/.test(url.hash) : /(?:^#|&)spec=/.test(url.hash);
  const requestedId = hasInline ? null : url.searchParams.get('session') ?? url.searchParams.get('project');
  let draft: SessionDraft | null = null;
  let saved = false;
  /** A design someone shared (`?session=`): whether it opened, for analytics. */
  let sharedSession: 'opened' | 'invalid' | null = null;
  /** The design that was open last, if it still exists; otherwise the account's newest design; otherwise nothing. */
  async function restore() {
    try { draft = drafts.read(); } catch {
      warning = 'The previous browser draft could not be read. It is still stored.';
    }
    if (draft && repository) {
      try {
        const stored = await repository.load(draft.document.id);
        // Saved before, and no longer in the cloud: it was removed (here or on another device).
        if (!stored && draft.expectedRevision !== null) draft = null;
        else saved = !!stored && draft.expectedRevision === stored.revision && JSON.stringify(draft.document) === JSON.stringify(stored.document);
      } catch { warning = 'Cloud saving is unavailable. Your browser draft has been restored.'; }
    }
    if (!draft && repository) {
      try {
        const newest = (await repository.list())[0];
        const stored = newest ? await repository.load(newest.id) : null;
        if (stored) { draft = { document: stored.document, expectedRevision: stored.revision }; saved = true; }
      } catch { /* a new design opens instead */ }
    }
    if (!draft && user) {
      const guest = createBrowserDrafts(localStorage, 'guest', known).read();
      if (guest) draft = { document: { ...guest.document, id: crypto.randomUUID() }, expectedRevision: null };
    }
  }
  if (requestedId && repository && client) {
    let owned;
    try { owned = await repository.load(requestedId); }
    catch (error) {
      draft = drafts.read(requestedId);
      if (!draft) throw error;
      warning = 'Cloud saving is unavailable. Your browser draft has been restored.';
    }
    if (owned) {
      draft = drafts.read(requestedId) ?? { document: owned.document, expectedRevision: owned.revision };
      saved = draft.expectedRevision === owned.revision && JSON.stringify(draft.document) === JSON.stringify(owned.document);
    } else if (!draft && (handover.status === 'pending' || handover.status === 'offer')) {
      // The design is still the guest's until the person decides: open the account's own work meanwhile.
      await restore();
    } else if (!draft) {
      try {
        const shared = await loadPublicSession(client, requestedId, activeCatalog().business, known);
        // The recipient sees the shared design but edits an independently owned session.
        draft = { document: {
          ...shared.document, id: crypto.randomUUID(), name: shared.document.name.slice(0, 113) + ' · Copy',
        }, expectedRevision: null };
        sharedSession = 'opened';
      } catch {
        sharedSession = 'invalid';
        // Another studio's link, or removed, private or never shared (an old address, or one from before signing in):
        // say which, and open the person's own work. A warning from the restore itself is kept.
        const unopened = await unopenedShareMessage(client, requestedId, activeCatalog().business);
        await restore();
        warning ??= unopened;
      }
    }
  } else if (requestedId) {
    draft = drafts.read(requestedId);
    if (!draft) throw new Error('This design is not available in this browser while cloud saving is unavailable.');
  } else if (starter) {
    draft = { document: starter, expectedRevision: null };
  } else if (!hasInline) {
    await restore();
  }
  const deferCreation = !draft || (!saved && draft.expectedRevision === null && !drafts.read(draft.document.id));
  draft ??= { document: createProject(crypto.randomUUID(), 'Untitled design'), expectedRevision: null };
  return { client, user, repository, drafts, draft, saved, deferCreation, warning, handover, sharedSession, switched: () => switched };
}
export type SessionPlatform = Awaited<ReturnType<typeof prepareSession>>;
