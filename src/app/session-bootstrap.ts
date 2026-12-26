import { createBrowserSupabase } from '../saving/infrastructure/supabase/client';
import { browserStorage } from '../kit/infrastructure/browser-storage';
import { translate, translateInSense } from '../kit/presentation/i18n/language';
import { UNREADABLE_COPY } from '../saving/application/browser-copy';
import { nameWith } from '../saving/application/design-collection';
import { BLOCKED_STORAGE, BLOCKED_STORAGE_MESSAGE } from '../saving/infrastructure/persistence/blocked-storage';
import { createBrowserDrafts } from '../saving/infrastructure/persistence/browser-drafts';
import { createProjectRecords, SupabaseProjectRepository, unopenedShareMessage } from '../saving/infrastructure/supabase/project-repository';
import { resolveSupabaseProject } from '../kit/infrastructure/supabase/project-config';
import { createGuestHandover, refreshGuest, type Handover } from '../account/infrastructure/guest-handover';
import { appCatalog, appStudio } from './audience';
import { createSessionStart } from '../ideas/application/projects/session-start';
import type { PageCatalog } from './page-catalog';
import { createProject, type ProjectDocument } from '../design/domain/project/project';
import type { SessionDraft } from '../saving/application/session-autosave';
import type { ProjectRepository, StoredProject } from '../saving/application/ports/project-repository';
import { authCaptchaOptions } from '../account/infrastructure/auth-captcha';

type Client = ReturnType<typeof createBrowserSupabase>;
type Drafts = ReturnType<typeof createBrowserDrafts>;

/** What the editor opens with. */
interface Opening {
  /** The design; null when there is none yet, and a new one opens. */
  readonly draft: SessionDraft | null;
  /** The cloud has the design as it is here. */
  readonly saved: boolean;
  /** What the person is told of it. */
  readonly warning: string | null;
  /** A design someone shared (`?session=`): whether it opened, for analytics. */
  readonly sharedSession: 'opened' | 'invalid' | null;
}
const NOTHING: Opening = { draft: null, saved: false, warning: null, sharedSession: null };

/** What tells the server who asks, in each request: it is fresh each time. Null without accounts. */
export async function accountToken(client: Client | null): Promise<string | null> {
  return (await client?.auth.getSession())?.data.session?.access_token ?? null;
}

/** What Auth answers when a session is over for good; any other failure to renew one can pass. */
const SESSION_OVER = new Set<number | undefined>([400, 401, 403]);

/** The server did not take who asks for an account: whether there is one, with a session that has just been renewed. False
 * when nobody is signed in here, only a guest, or the session is over. Throws when that cannot be found out now. */
export async function renewAccount(client: Client | null): Promise<boolean> {
  const over = (error: { status?: number | undefined }) => { if (SESSION_OVER.has(error.status)) return false; throw error; };
  if (!client) return false;
  const known = await client.auth.getSession();
  if (known.error) return over(known.error);
  if (!known.data.session?.user.email || known.data.session.user.is_anonymous) return false;
  const renewed = await client.auth.refreshSession();
  return renewed.error ? over(renewed.error) : !!renewed.data.session;
}

/** The person this browser knows already, or a new guest: no account is required to design. */
async function identity(client: Client | null) {
  if (!client) return null;
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (data.session) return data.session.user;
  const created = await client.auth.signInAnonymously({ options: await authCaptchaOptions() });
  if (created.error) throw created.error;
  return created.data.user;
}
type Person = Awaited<ReturnType<typeof identity>>;

/** Who the person is; nobody, with what they are told, when that cannot be found out. */
async function signIn(client: Client | null): Promise<{ user: Person; warning: string | null }> {
  const ask = () => identity(client);
  // Two fresh tabs must reuse the same persisted identity instead of racing sign-ins.
  try { return { user: navigator.locks ? await navigator.locks.request('wardrobe-identity', ask) : await ask(), warning: null }; }
  catch { return { user: null, warning: 'Cloud save unavailable. Edit in this browser.' }; }
}

/** Whether another tab signed in or out since: this one stops saving as the old identity and reloads
 * (src/app/account-platform.ts). Listens from now on. */
function watchIdentity(client: Client | null, user: Person, storage: Storage): () => boolean {
  let switched = false;
  client?.auth.onAuthStateChange((event, session) => {
    if (user && (session?.user.id ?? null) !== user.id) switched = true;
    if (event === 'TOKEN_REFRESHED' && session?.user.is_anonymous) refreshGuest(storage, session);
  });
  return () => switched;
}

/** What the address asks for: a design that is in the link itself, which opens over an empty one, or one by its id. */
function askedFor(url: URL, allowDesignLink: boolean) {
  const inLink = allowDesignLink ? /(?:^#|&)(?:design|spec)=/.test(url.hash) : /(?:^#|&)spec=/.test(url.hash);
  return { inLink, requestedId: inLink ? null : url.searchParams.get('session') ?? url.searchParams.get('project') };
}

const asStored = (draft: SessionDraft, stored: StoredProject | null) =>
  !!stored && draft.expectedRevision === stored.revision && JSON.stringify(draft.document) === JSON.stringify(stored.document);

/** A design the cloud holds, as this browser's `copy` has it where there is one, and what to say of a copy that cannot be read. */
function openStored(stored: StoredProject, copy: SessionDraft | null, drafts: Drafts): Opening {
  const draft = copy ?? { document: stored.document, expectedRevision: stored.revision };
  return { ...NOTHING, draft, saved: asStored(draft, stored), warning: !copy && drafts.unreadable(stored.document.id) ? UNREADABLE_COPY : null };
}

/** The account's newest design, with what was changed in it here and not saved yet; none when it has none, or when the cloud
 * does not answer: a new design opens instead. */
async function newestDesign(repository: ProjectRepository, drafts: Drafts): Promise<Opening | null> {
  try {
    const newest = (await repository.list())[0], stored = newest ? await repository.load(newest.id) : null;
    if (!stored) return null;
    const copy = drafts.read(stored.document.id);
    return openStored(stored, copy?.expectedRevision === stored.revision ? copy : null, drafts);
  } catch { return null; }
}

/** The design that was open last, if it still exists; otherwise the account's newest design; otherwise what this browser
 * kept before it had an identity; otherwise nothing. */
async function openLast(user: Person, repository: ProjectRepository | null, drafts: Drafts, guestDrafts: Drafts): Promise<Opening> {
  let draft = drafts.read(), saved = false, warning = !draft && drafts.unreadable() ? UNREADABLE_COPY : null;
  if (draft && repository) {
    try {
      const stored = await repository.load(draft.document.id);
      // Saved before, and no longer in the cloud: it was removed (here or on another device).
      if (!stored && draft.expectedRevision !== null) draft = null;
      else saved = asStored(draft, stored);
    } catch { warning = 'Cloud save unavailable. Local draft restored.'; }
  }
  if (!draft && repository) {
    const newest = await newestDesign(repository, drafts);
    if (newest) return { ...newest, warning: warning ?? newest.warning };
  }
  if (!draft && user) {
    const guest = guestDrafts.read();
    if (guest) draft = { document: { ...guest.document, id: crypto.randomUUID() }, expectedRevision: null };
    else if (guestDrafts.unreadable()) warning = UNREADABLE_COPY;
  }
  return { ...NOTHING, draft, saved, warning };
}

/** The person's own design by its id, this browser's copy where it has one; null when they have no such design. */
async function openOwned(requestedId: string, repository: ProjectRepository, drafts: Drafts): Promise<Opening | null> {
  let owned: StoredProject | null;
  // The copy is read once the cloud has answered: another tab may have written a later one meanwhile.
  try { owned = await repository.load(requestedId); }
  catch (error) {
    const draft = drafts.read(requestedId);
    if (!draft) throw error;
    return { ...NOTHING, draft, warning: 'Cloud save unavailable. Local draft restored.' };
  }
  const copy = drafts.read(requestedId);
  if (owned) return openStored(owned, copy, drafts);
  // One that never reached the cloud is in this browser only.
  return copy?.expectedRevision === null ? { ...NOTHING, draft: copy } : null;
}

/** Where shared designs are read: the cloud, asked as the page's business. */
interface SharedDesigns {
  readonly client: Client;
  readonly business: string;
  readonly loadPublicSession: ReturnType<typeof createProjectRecords>['loadPublicSession'];
}
/** A design someone shared, as a copy of the person's own; one that does not open says why, over their own work. */
async function openShared({ client, business, loadPublicSession }: SharedDesigns, requestedId: string, restore: () => Promise<Opening>): Promise<Opening> {
  try {
    const shared = await loadPublicSession(client, requestedId, business);
    // The recipient sees the shared design but edits an independently owned session.
    return { ...NOTHING, sharedSession: 'opened', draft: { document: {
      ...shared.document, id: crypto.randomUUID(), name: nameWith(shared.document.name, translateInSense('Copy', 'of a design')),
    }, expectedRevision: null } };
  } catch {
    const sharedSession = 'invalid';
    // Another studio's link, or removed, private or never shared (an old address, or one from before signing in):
    // say which, and open the person's own work. A warning from the restore itself is kept.
    const unopened = await unopenedShareMessage(client, requestedId, business);
    let { warning, ...own } = await restore();
    warning ??= unopened;
    return { ...own, warning, sharedSession };
  }
}

/**
 * A persistent anonymous identity owns the design until the person signs in; no account is required to design. After
 * signing in, a guest that has real work is offered to the person (nothing moves unless they agree), and the editor
 * opens the account's own designs meanwhile. `page`: the page's catalog, which every design is read and saved under.
 */
export async function prepareSession(page: PageCatalog, url: URL, starter?: ProjectDocument | null, allowDesignLink = true, cloudSaving = true) {
  const project = cloudSaving
    ? resolveSupabaseProject(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
    : { url: '', publishableKey: '' };
  const client = cloudSaving ? createBrowserSupabase(project.url, project.publishableKey) : null;
  const { user, warning } = await signIn(client), kept = browserStorage('localStorage'), storage = kept ?? BLOCKED_STORAGE;
  const known = page.studioCtx, { business } = page.catalog;
  const { loadPublicSession } = createProjectRecords({ studioCtx: known });
  const { handOver } = createGuestHandover({ studioCtx: known });
  const handover: Handover = client && user ? await handOver(client, { url: project.url, key: project.publishableKey }, storage, fetch,
    appStudio(page).startingRoom, createSessionStart({ studioCtx: appCatalog(page) }).untouched(appStudio(page).startingRoom)) : { status: 'none' };
  const switched = watchIdentity(client, user, storage);
  const repository = client && user ? new SupabaseProjectRepository(known, client, user.id, business) : null;
  const draftsOf = (scope: string) => createBrowserDrafts(known, storage, scope), drafts = draftsOf(user?.id ?? 'guest');
  const { inLink, requestedId } = askedFor(url, allowDesignLink), restore = () => openLast(user, repository, drafts, draftsOf('guest'));

  let opening = NOTHING;
  if (requestedId && repository && client) {
    // The design may still be the guest's until the person decides: open the account's own work meanwhile.
    const undecided = handover.status === 'pending' || handover.status === 'offer';
    opening = await openOwned(requestedId, repository, drafts)
      ?? await (undecided ? restore() : openShared({ client, business, loadPublicSession }, requestedId, restore));
  } else if (requestedId) {
    const draft = drafts.read(requestedId), unreadable = !draft && drafts.unreadable(requestedId);
    // Trying again may find the cloud there; it finds nothing new where the copy cannot be read or none can be kept.
    if (!draft && !unreadable && kept) throw new Error('This design is not available in this browser while cloud saving is unavailable.');
    opening = { ...NOTHING, draft, warning: unreadable ? UNREADABLE_COPY : null };
  } else if (starter) {
    opening = { ...NOTHING, draft: { document: starter, expectedRevision: null } };
  } else if (!inLink) {
    opening = await restore();
  }
  const { saved, sharedSession } = opening;
  const deferCreation = !opening.draft || (!saved && opening.draft.expectedRevision === null && !drafts.read(opening.draft.document.id));
  const draft = opening.draft ?? { document: createProject(crypto.randomUUID(), translate('Untitled design')), expectedRevision: null };
  return { page, client, user, repository, storage, drafts, draft, saved, deferCreation, warning: opening.warning ?? (kept ? warning : BLOCKED_STORAGE_MESSAGE),
    handover, sharedSession, switched };
}
export type SessionPlatform = Awaited<ReturnType<typeof prepareSession>>;
