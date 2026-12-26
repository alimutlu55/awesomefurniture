import { plannedRefused } from '../spec/domain/sets/set-requirements';
import { mountEditor, type MountEditorOptions } from '../editor/presentation/mount-editor';
import { BACKGROUND_WORK } from './background-work';
import { bindPageViewport } from '../kit/presentation/page-viewport';
import { mountDesignLibrary } from '../saving/presentation/designs/design-library';
import type { LibraryPage } from '../saving/presentation/designs/library-tabs';
import { createDesignPreview } from '../saving/presentation/designs/design-preview';
import { createDesignCollection } from '../saving/application/design-collection';
import { DesignUnavailableError, type OpenDesign } from '../saving/application/design-collection';
import { createEditorMapper } from '../saving/application/editor-mapper';
import { connectSessions } from './session-platform';
import type { SessionPlatform } from './session-bootstrap';
import { createCreditPlatform, type CheckoutReturn } from './credit-platform';
import { createImagePlatform } from './image-platform';
import { libraryPage, libraryView } from './library-address';
import { createAccountWindow } from '../account/presentation/account-window';
import type { AccountApi } from '../account/presentation/account-sheet';
import { createAccountPlatform } from './account-platform';
import { createLoadingState, paintLoading } from '../kit/presentation/components/loading-state';
import { translateInSense } from '../kit/presentation/i18n/language';
import { noopAnalytics, type AnalyticsPort } from '../usage/application/analytics-port';
import type { AnalyticsEventMap } from '../usage/domain/analytics-events';
import { starterDesignFromUrl } from '../ideas/domain/project/starter-design';
import { readyMadeOffer } from '../ideas/domain/ready-made-offer';
import type { KeepWorkOffer, ReturnVisit } from '../account/presentation/retention/return-card.ports';
import type { UsageConsentPort } from '../account/presentation/retention/usage-consent.ports';
import type { StudioSettings } from '../setup/domain/business-profile';
import { hasDesignWork } from '../account/application/guest-work';
import { createSessionStart } from '../ideas/application/projects/session-start';
import { appCatalog } from './audience';
import type { FeaturesPort } from '../setup/domain/features/feature-on';
import type { SpecOffer } from '../spec/application/spec-offer';

export interface WorkspaceOptions {
  root: HTMLElement;
  platform: SessionPlatform;
  changed(editor: ReturnType<typeof mountEditor> | null): void;
  initialLink(): Promise<void>;
  /** The design is a starter that its link just built: what its editor opens on (mount-editor.ts). */
  begin?: MountEditorOptions['begin'];
  /** A checkout that just sent the person back here, for the first editor to confirm. */
  checkout?: CheckoutReturn | null;
  analytics?: AnalyticsPort;
  /** Someone coming back (src/app/return-visit.ts): greets the first design this visit opens, and no other. */
  returnVisit?: Omit<ReturnVisit, 'designName'> | null;
  /** A guest who may be offered an account once, in the first design this visit opens. */
  keepWork?: KeepWorkOffer | null;
  /** Asks whether a visit's steps may be kept together, and the menu's switch for it (src/app/usage-consent.ts). */
  usageConsent?: UsageConsentPort | null;
  features: FeaturesPort;
  studio: StudioSettings;
  /** Whether this address serves the terms and the privacy policy: the menu, sign-up and checkout link to them. */
  legalPages?: boolean;
  /** What a spec is held to (B67); its `port` is the catalog the editor's lists read (B79). */
  specOffer: SpecOffer;
}

/** The app owns document navigation. A fresh editor mount owns each design's Undo. */
export function createDesignWorkspace({
  root, platform, changed, initialLink, begin, checkout = null, analytics = noopAnalytics,
  returnVisit = null, keepWork = null, usageConsent = null, features, specOffer, studio, legalPages = false,
}: WorkspaceOptions) {
  const collection = createDesignCollection(platform.page.studioCtx, platform.repository, platform.drafts, () => crypto.randomUUID(),
    words => translateInSense(words, 'of a design'));
  const { projectToScene } = createEditorMapper({ studioCtx: platform.page.studioCtx });
  let mounted: ReturnType<typeof mountEditor> | null = null;
  let sessions: ReturnType<typeof connectSessions> | null = null;
  /** Share design for the open design; null while none is open or the business does not offer sharing. */
  let shareOpen: (() => Promise<string>) | null = null;
  let unbindViewport = () => {};
  let current: OpenDesign = { draft: platform.draft, saved: platform.saved, deferCreation: platform.deferCreation };
  let currentId: string | null = platform.drafts.read()?.document.id ?? null;
  let pending: Promise<unknown> = Promise.resolve();
  let disposed = false, navigation = 0;
  const opened = Date.now();
  // A starter the business does not offer opens the session as if there were none (B24).
  const offer = readyMadeOffer(specOffer.studioCtx);
  const starterLink = (key: 'set' | 'room') => features.link(key);
  const initialStarterUrl = starterDesignFromUrl(new URL(location.href), offer, starterLink, plannedRefused(offer, features.on('auto-design'))) ? location.href : null;
  let firstWork = false;
  const previewCache = new Map<string, string>();
  const credits = features.panel('credits') ? createCreditPlatform(platform, {
    designId: () => currentId,
    saveDesignForPass: () => ordered(async () => !!sessions && await sessions.keep()),
    saveDesignToLeave: keepToLeave,
  }, checkout) : undefined;
  // Signing out erases this browser's copy of the designs, so everything open is saved to the account first.
  const account = features.panel('account') ? createAccountPlatform(platform, { save: () => ordered(async () => sessions ? sessions.save() : true), 
    // A start link that nobody touched builds its design again after signing in, in the account.
    keep: () => initialStarterUrl && !sessions?.persisted && location.href === initialStarterUrl ? Promise.resolve(true) : keepToLeave() }) : undefined;
  /** Signing in on the pages of the library, where no editor is open: made when it is first needed. */
  let accountWindow: ReturnType<typeof createAccountWindow> | null = null;
  const openAccount = (options?: Parameters<AccountApi['open']>[0]) => {
    if (!account) return;
    accountWindow ??= createAccountWindow({ page: root.ownerDocument, platform: account, track: analytics.track, legalPages });
    if (options) accountWindow.open(options);
  };
  const imaging = features.on('ai-images') ? createImagePlatform(platform, root.ownerDocument, analytics.track, account ? openAccount : null) : null;
  const transition = createLoadingState(root);
  const libraryAction = (action: AnalyticsEventMap['design_library_action']['action']) =>
    analytics.track('design_library_action', { action, local_only: !platform.repository });
  function ordered<T>(work: () => Promise<T>): Promise<T> {
    const operation = pending.catch(() => undefined).then(async () => {
      if (disposed) throw new Error('The workspace has closed.');
      return work();
    });
    pending = operation;
    return operation;
  }
  /** Paying and signing in load the page anew: what is open is kept first, a design from a link that was not touched yet too.
   * The empty room everybody starts in is not: nothing would be lost, and it would stand in the person's designs. */
  function keepToLeave(): Promise<boolean> {
    return ordered(async () => {
      if (!sessions) return true;
      const untouched = createSessionStart({ studioCtx: appCatalog(platform.page) }).untouched(studio.startingRoom);
      return !sessions.persisted && !hasDesignWork(sessions.document(), studio.startingRoom, untouched) || sessions.keep();
    });
  }
  function route(kind: LibraryPage | 'editor', replace = false) {
    const url = new URL(location.href);
    if (kind === 'editor' && !currentId && starterDesignFromUrl(url, offer, starterLink, plannedRefused(offer, features.on('auto-design')))) return;
    url.search = ''; url.hash = '';
    if (kind !== 'editor') url.searchParams.set('view', libraryView(kind));
    else if (currentId) url.searchParams.set('session', currentId);
    if (url.href !== location.href) history[replace ? 'replaceState' : 'pushState'](null, '', url);
  }
  /** The library's list, asked again; `said`: what the person has to know of what was just done. */
  async function refresh(said: string | null = null) {
    library.loading(true);
    try {
      const { items, warning } = await collection.list();
      library.update({ items, warning: warning ?? said, currentId, localOnly: !platform.repository });
    } catch (error) {
      library.error(error instanceof Error ? error.message : 'Your designs could not be loaded. Try again.');
    } finally { library.loading(false); }
  }
  async function preview(id: string): Promise<string | null> {
    const cached = previewCache.get(id) ?? platform.drafts.preview(id);
    if (cached) return cached;
    const local = platform.drafts.read(id);
    const document = local?.document ?? (await platform.repository?.load(id))?.document;
    if (!document) return null;
    const image = createDesignPreview({ studioCtx: platform.page.studioCtx }).designPreview(document); previewCache.set(id, image); return image;
  }
  function savePreview(id: string) {
    const image = mounted?.preview();
    if (!image) return;
    previewCache.set(id, image);
    try { platform.drafts.preview(id, image); } catch { /* Cache space never blocks saving a design. */ }
  }
  async function release(deleted = false) {
    if (!mounted || !sessions) return;
    root.inert = true;
    try {
      if (!deleted) {
        try {
          current = await sessions.close(); currentId = sessions.persisted ? current.draft.document.id : null;
          if (currentId) savePreview(currentId);
        } catch (error) {
          // The design was removed elsewhere: it cannot be saved, but the person must still be able to leave it.
          if (!(error instanceof DesignUnavailableError)) throw error;
          await sessions.dispose(); currentId = null;
        }
      } else await sessions.dispose();
      mounted.dispose(); unbindViewport();
      mounted = null; sessions = null; shareOpen = null; changed(null); root.hidden = true;
    } finally { root.inert = false; }
  }
  /** `begun`: the design is as the link that opened the page built it. */
  async function attach(design: OpenDesign, initialize = false, begun = initialize) {
    root.hidden = false;
    let connection: ReturnType<typeof connectSessions> | null = null;
    // Share design: the menu's, and an assistant's `share()`.
    const share = async () => {
      if (!connection) throw new Error('Your design is still opening. Try again.');
      const url = await connection.share(); currentId = connection.id; route('editor', true); return url;
    };
    const greeting = initialize && returnVisit ? { ...returnVisit, designName: design.draft.document.name } : undefined;
    const editor = mountEditor({ designId: design.draft.document.id, returnVisit: greeting, keepWork: initialize ? keepWork ?? undefined : undefined,
      usageConsent: usageConsent ?? undefined, begin: begun ? begin : undefined,
      root, initialScene:projectToScene(design.draft.document, studio.startingRoom), credits, account, analytics, features, specOffer, backgroundWork: BACKGROUND_WORK, studio, legalPages,
      onDesignEdit: pieceCount => {
        if (firstWork) return;
        firstWork = true;
        analytics.track('design_first_work_committed', { time_to_first_work_ms: Date.now() - opened, piece_count: pieceCount });
      },
      onBack: () => { leaveFor('designs'); }, images: imaging ? { images: imaging.images, design: () => sessions?.id ?? currentId, show: () => { leaveFor('beside'); } } : undefined,
      shareLink: features.panel('share') ? share : undefined,
    });
    shareOpen = features.panel('share') ? share : null;
    mounted = editor; current = design; currentId = design.draft.document.id; changed(editor);
    unbindViewport = bindPageViewport(root, window);
    try {
      if (initialize) await initialLink();
      connection = connectSessions({ ...platform, ...design, deferCreation: design.deferCreation ?? false }, editor, id => {
        currentId = id;
        if (!library.visible) route('editor', true);
        editor.notify('Another tab changed this design. Your work is kept in a recovered copy.');
      }, id => {
        currentId = id;
        if (!library.visible) route('editor', true);
      });
      sessions = connection;
      await connection.ready;
      currentId = connection.persisted ? connection.id : null;
    } catch (error) {
      await connection?.dispose(); editor.dispose(); unbindViewport(); mounted = null; sessions = null; changed(null);
      throw error;
    }
  }
  /** Leaves the open design, which is saved first, for a page of the library. */
  function leaveFor(page: LibraryPage) {
    if (transition.active) return;
    transition.start();
    void ordered(async () => {
      await paintLoading(root);
      // The way back from the images leads to a design that is kept, one that was not touched yet too.
      try { if (page === 'beside') await sessions?.save(true); await showLibrary(page); }
      catch (error) { mounted?.notify(error instanceof Error ? error.message : 'Your design could not be saved. Try again.'); }
      finally { transition.stop(); }
    });
  }
  async function showLibrary(page: LibraryPage, push = true) {
    await release();
    root.hidden = true;
    library.show(page); libraryAction('opened_library');
    if (push) route(page);
    await refresh();
  }
  /** A design from the library or the address, in the editor, with what there is to say of it. */
  async function show(design: OpenDesign) {
    await attach(design); library.hide();
    if (design.warning) mounted?.notify(design.warning);
  }
  async function open(id: string, push = true) {
    // Validate the destination before disposing a working editor.
    const design = await collection.open(id);
    await release();
    const previous = current;
    try {
      await show(design);
      libraryAction('switched_design');
      if (push) route('editor');
    } catch (error) {
      if (!library.visible) await attach(previous);
      throw error;
    }
  }
  const library = mountDesignLibrary(root.ownerDocument, {
    open: id => ordered(() => open(id)),
    create: name => ordered(async () => {
      const design = await collection.create(name);
      await attach(design); library.hide(); route('editor'); libraryAction('created_design');
    }),
    rename: (id, name) => ordered(async () => {
      const renamed = await collection.rename(id, name);
      if (currentId === id) current = renamed;
      libraryAction('renamed');
      await refresh(renamed.warning);
    }),
    duplicate: id => ordered(async () => {
      const copy = await collection.duplicate(id);
      libraryAction('duplicated');
      const image = previewCache.get(id) ?? platform.drafts.preview(id);
      if (image) {
        previewCache.set(copy.draft.document.id, image);
        try { platform.drafts.preview(copy.draft.document.id, image); } catch { /* Optional cache. */ }
      }
      await refresh(copy.warning);
    }),
    remove: (id, revision) => ordered(async () => {
      await collection.remove(id, revision);
      libraryAction('deleted');
      if (currentId === id) currentId = null;
      previewCache.delete(id); await refresh();
    }),
    refresh: () => ordered(refresh), preview,
    // The two pages are one place: Back leads out of it.
    turned: page => { route(page, true); },
  }, imaging?.view);
  async function followLocation(token: number, url: URL) {
    if (token !== navigation) return;
    try {
      const page = libraryPage(url);
      if (page) { await showLibrary(page, false); route(page, true); }
      else {
        const id = url.searchParams.get('session') ?? url.searchParams.get('project');
        if (id && (id !== currentId || !mounted)) {
          const design = await collection.open(id);
          if (token !== navigation) return;
          await release(); await show(design); route('editor', true);
        } else if (!mounted && url.href === initialStarterUrl) {
          await attach({ draft: platform.draft, saved: false, deferCreation: true }, false, true); library.hide();
        } else if (!mounted && currentId) await open(currentId, false);
        else if (!mounted) await showLibrary('designs', false);
      }
    } catch (error) {
      if (mounted) { route('editor', true); mounted.notify('This design could not be opened. Your current design is still available.'); }
      else {
        library.show(); route('designs', true); await refresh();
        library.error(error instanceof Error ? error.message : 'This design could not be opened.');
      }
    }
  }
  const popstate = () => {
    const token = ++navigation, url = new URL(location.href);
    transition.start(); library.loading(true);
    void ordered(() => followLocation(token, url)).finally(() => { transition.stop(); library.loading(false); });
  };
  const storage = () => {
    if (disposed) return;
    void ordered(async () => {
      const id = sessions?.id ?? currentId;
      if (id && platform.drafts.deleted(id)) {
        await release(true); currentId = null;
        if (!library.visible) { library.show(); route('designs', true); }
        await refresh();
      } else if (library.visible) await refresh();
    });
  };
  window.addEventListener('popstate', popstate);
  window.addEventListener('storage', storage);
  return {
    /** Saves the open design now, as leaving the editor does; false when there is none or it could not be saved. */
    save: () => ordered(async () => sessions ? sessions.save(true) : false),
    /** The Share menu's link to the open design; throws when none is open or it could not be shared. */
    share: () => shareOpen ? shareOpen() : Promise.reject(new Error('No design is open to share.')),
    async start() {
      const page = libraryPage(new URL(location.href));
      if (page) {
        root.hidden = true; library.show(page); await refresh();
        // Signed in on this page with work from before: the sheet asks what becomes of it as it is made.
        if (account?.offer()) openAccount();
      } else {
        await attach(current, true);
        route('editor', true);
        if (platform.warning) mounted?.notify(platform.warning);
      }
    },
    dispose() {
      disposed = true;
      window.removeEventListener('popstate', popstate); window.removeEventListener('storage', storage);
      // Keep the mounted scene alive until pending captures settle.
      void pending.catch(() => undefined).then(async () => {
        await sessions?.dispose(); mounted?.dispose(); unbindViewport(); changed(null); library.dispose(); imaging?.dispose(); accountWindow?.dispose();
      });
    },
  };
}
