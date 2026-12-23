import { createBrowserSupabase } from '../saving/infrastructure/supabase/client';
import { createBrowserDrafts } from '../saving/infrastructure/persistence/browser-drafts';
import { createProjectRecords, SupabaseProjectRepository, unopenedShareMessage } from '../saving/infrastructure/supabase/project-repository';
import { resolveSupabaseProject } from '../kit/infrastructure/supabase/project-config';
import { createGuestHandover, refreshGuest, type Handover } from '../account/infrastructure/guest-handover';
import { appCatalog, appStudio } from './audience';
import { createSessionStart } from '../editing/application/projects/editor-model';
import type { PageCatalog } from './page-catalog';
import { createProject, type ProjectDocument } from '../design/domain/project/project';
import type { SessionDraft } from '../saving/application/session-autosave';
import type { ProjectRepository, StoredProject } from '../saving/application/ports/project-repository';
import type { StudioContext } from '../catalogue/domain/studio-context';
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
function watchIdentity(client: Client | null, user: Person): () => boolean {
  let switched = false;
  client?.auth.onAuthStateChange((event, session) => {
    if (user && (session?.user.id ?? null) !== user.id) switched = true;
    if (event === 'TOKEN_REFRESHED' && session?.user.is_anonymous) refreshGuest(localStorage, session);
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

/** The account's newest design; none when it has none, or when the cloud does not answer: a new design opens instead. */
async function newestDesign(repository: ProjectRepository): Promise<SessionDraft | null> {
  try {
    const newest = (await repository.list())[0];
    const stored = newest ? await repository.load(newest.id) : null;
    return stored && { document: stored.document, expectedRevision: stored.revision };
  } catch { return null; }
}

/** The design that was open last, if it still exists; otherwise the account's newest design; otherwise what this browser
 * kept before it had an identity; otherwise nothing. */
async function openLast(studioCtx: StudioContext, user: Person, repository: ProjectRepository | null, drafts: Drafts): Promise<Opening> {
  let draft: SessionDraft | null = null, saved = false, warning: string | null = null;
  try { draft = drafts.read(); } catch {
    warning = 'The previous browser draft could not be read. It is still stored.';
  }
  if (draft && repository) {
    try {
      const stored = await repository.load(draft.document.id);
      // Saved before, and no longer in the cloud: it was removed (here or on another device).
      if (!stored && draft.expectedRevision !== null) draft = null;
      else saved = asStored(draft, stored);
    } catch { warning = 'Cloud save unavailable. Local draft restored.'; }
  }
  if (!draft && repository) {
    draft = await newestDesign(repository);
    saved = !!draft;
  }
  if (!draft && user) {
    const guest = createBrowserDrafts(studioCtx, localStorage, 'guest').read();
    if (guest) draft = { document: { ...guest.document, id: crypto.randomUUID() }, expectedRevision: null };
  }
  return { ...NOTHING, draft, saved, warning };
}

/** The person's own design by its id, this browser's copy where it has one; null when they have no such design. */
async function openOwned(requestedId: string, repository: ProjectRepository, drafts: Drafts): Promise<Opening | null> {
  let owned: StoredProject | null;
  try { owned = await repository.load(requestedId); }
  catch (error) {
    const draft = drafts.read(requestedId);
    if (!draft) throw error;
    return { ...NOTHING, draft, warning: 'Cloud save unavailable. Local draft restored.' };
  }
  if (!owned) return null;
  const draft = drafts.read(requestedId) ?? { document: owned.document, expectedRevision: owned.revision };
  return { ...NOTHING, draft, saved: asStored(draft, owned) };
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
      ...shared.document, id: crypto.randomUUID(), name: shared.document.name.slice(0, 113) + ' · Copy',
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
  const { user, warning } = await signIn(client);
  const known = page.studioCtx, { business } = page.catalog;
  const { loadPublicSession } = createProjectRecords({ studioCtx: known });
  const { handOver } = createGuestHandover({ studioCtx: known });
  const handover: Handover = client && user ? await handOver(client, { url: project.url, key: project.publishableKey }, localStorage, fetch,
    appStudio(page).startingRoom, createSessionStart({ studioCtx: appCatalog(page) }).untouched(appStudio(page).startingRoom)) : { status: 'none' };
  const switched = watchIdentity(client, user);
  const repository = client && user ? new SupabaseProjectRepository(known, client, user.id, business) : null;
  const drafts = createBrowserDrafts(known, localStorage, user?.id ?? 'guest');
  const { inLink, requestedId } = askedFor(url, allowDesignLink), restore = () => openLast(known, user, repository, drafts);

  let opening = NOTHING;
  if (requestedId && repository && client) {
    // The design may still be the guest's until the person decides: open the account's own work meanwhile.
    const undecided = handover.status === 'pending' || handover.status === 'offer';
    opening = await openOwned(requestedId, repository, drafts)
      ?? await (undecided ? restore() : openShared({ client, business, loadPublicSession }, requestedId, restore));
  } else if (requestedId) {
    opening = { ...NOTHING, draft: drafts.read(requestedId) };
    if (!opening.draft) throw new Error('This design is not available in this browser while cloud saving is unavailable.');
  } else if (starter) {
    opening = { ...NOTHING, draft: { document: starter, expectedRevision: null } };
  } else if (!inLink) {
    opening = await restore();
  }
  const { saved, sharedSession } = opening;
  const deferCreation = !opening.draft || (!saved && opening.draft.expectedRevision === null && !drafts.read(opening.draft.document.id));
  const draft = opening.draft ?? { document: createProject(crypto.randomUUID(), 'Untitled design'), expectedRevision: null };
  return { page, client, user, repository, drafts, draft, saved, deferCreation, warning: opening.warning ?? warning, handover, sharedSession, switched };
}
export type SessionPlatform = Awaited<ReturnType<typeof prepareSession>>;
