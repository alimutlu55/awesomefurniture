/**
 * The editor opened whole, for a test: the app's own entry (`src/app/editor.ts`) or its workspace, in the browser page of
 * `browser-page.ts`, under FurniDraw's own profile. The test uses it as a person does (`page`) and reads what it saved.
 * `expected` is the same design with no page: the commands alone, for what the editor should have saved.
 */
import './vite-imports';
import { page } from './browser-page';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { TestContext } from 'node:test';
import { siteEntry } from '../../scripts/lib/site-entry';
import { appFeatures, appSpecOffer, appStudio } from '../../src/app/audience';
import { readPageCatalog, type PageCatalog } from '../../src/app/page-catalog';
import type { SessionPlatform } from '../../src/app/session-bootstrap';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createSceneHistory } from '../../src/editing/application/history/scene-history';
import { buildStarterDesign } from '../../src/ideas/application/projects/build-starter-design';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import type { ProjectDocument } from '../../src/design/domain/project/project';
import { starterDesignHref, type StarterDesign } from '../../src/ideas/domain/project/starter-design';
import { withPageEntry } from '../../src/setup/infrastructure/business/business-page';
import { createBrowserDrafts } from '../../src/saving/infrastructure/persistence/browser-drafts';
import { MemoryProjectRepository } from '../../src/saving/infrastructure/persistence/memory/memory-project-repository';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import type { mountEditor } from '../../src/editor/presentation/mount-editor';

export { page };

/** FurniDraw's own agreement but for what reaches a server as the page opens: accounts (a design is then saved in the
 * browser, and nothing costs credits) and the figures sent of a visit. */
const SERVED = ['account', 'analytics'];
const { record, rawProfile, source } = await siteEntry();
const html = withPageEntry(readFileSync('editor.html', 'utf8'), {
  id: record.id, agreement: record.agreement.filter(key => !SERVED.includes(key)), assets: source.assets!, profile: rawProfile,
});

type Editor = ReturnType<typeof mountEditor>;
type Expected = ReturnType<typeof withoutPage>;

/** The page at `address`, before any of the app runs. Whatever is reported as an error from then on fails the next check. */
export function openPage(t: TestContext, address: string) {
  const errors: string[] = [];
  for (const kind of ['error', 'warn'] as const) t.mock.method(console, kind, (...said: unknown[]) => { errors.push(said.map(String).join(' ')); });
  t.mock.method(console, 'info', () => {});
  page.open(address, html);
  const catalog = readPageCatalog(page.window.document), root = page.window.document.querySelector<HTMLElement>('#editor-root')!;
  return { catalog, root, errors, drafts: createBrowserDrafts(catalog.studioCtx, page.window.localStorage, 'guest'),
    /** The editor has opened, and nothing was reported: asked at once, or the first deed would fail for want of a button. */
    assertOpened(editor: Editor | null) {
      assert.deepEqual(errors, [], 'As the page opened');
      assert.ok(editor, 'The editor has not opened');
    },
    /** What the editor says at the moment, in its notice. */
    notice: () => root.shadowRoot!.querySelector('.edit-notice')?.textContent ?? '',
    /** A control by its name in the editor's markup: for one that is in the page and that the stylesheets show to nobody. */
    control: (id: string) => root.shadowRoot!.querySelector<HTMLElement>(`[data-editor-id="${id}"]`)!,
    /** The saved design is the expected one, and nothing was reported. */
    check(step: string, saved: ProjectDocument | undefined, expected: ProjectDocument) {
      assert.deepEqual(errors, [], step);
      assert.ok(saved, `${step}: nothing was saved`);
      assert.deepEqual(asSaved(catalog, saved), asSaved(catalog, expected), step);
    },
    /** Taps the furniture in the picture, at a point of the room (cm). */
    tap: (editor: Editor, x: number, y: number, z: number) => page.tap(page.the('picture', /^Wardrobe editor/), editor.projectPoint(x, y, z)),
  };
}

/** A starter as the page makes it, and the same without a page. */
function starting(catalog: PageCatalog, starter: StarterDesign) {
  const document = buildStarterDesign(starter, randomUUID(), appSpecOffer(catalog), appStudio(catalog).startingRoom)!;
  return { document, expected: withoutPage(catalog, document) };
}

let opened = 0;
/** The app's entry, run as the page's script, on the link that starts `starter`; `expected` is that design without a page. */
export function openEditor(t: TestContext, starter: StarterDesign) {
  const shown = openPage(t, starterDesignHref('en', starter));
  return runEntry(t, shown, starting(shown.catalog, starter).expected);
}

/** The same for someone who comes back to the design this browser keeps: `starter`, as `was` left it. */
export async function openAgain(t: TestContext, starter: StarterDesign, was: (kept: Expected) => void) {
  // An automated browser is greeted only when it asks (src/app/return-visit.ts), as it does here.
  const shown = openPage(t, '/editor/?return=1'), { expected } = starting(shown.catalog, starter);
  was(expected);
  await shown.drafts.write({ document: expected.document(), expectedRevision: null });
  return runEntry(t, shown, expected);
}

/** The same at `address`, in a browser as `found` left it: for what the page makes of one that is in a bad way. */
export async function openFound(t: TestContext, address: string, found: (shown: ReturnType<typeof openPage>) => void) {
  const shown = openPage(t, address);
  found(shown);
  await readEntry(t, shown);
  return shown;
}

/** The entry runs as it is read: under a new name each time, so that it is read again. Answers with the editor there is. */
async function readEntry(t: TestContext, shown: ReturnType<typeof openPage>) {
  t.after(() => page.leave());
  await import(`../../src/app/editor.ts?opened=${++opened}`);
  await page.pause();
  const editor = () => (page.window as unknown as { __furnidrawEditor: Editor | null }).__furnidrawEditor;
  shown.assertOpened(editor());
  return editor;
}

async function runEntry(t: TestContext, shown: ReturnType<typeof openPage>, expected: Expected) {
  const editor = await readEntry(t, shown);
  return { ...shown, expected,
    get editor() { return editor(); },
    /** The design as the editor saved it by itself, in the editor's own terms. */
    design() {
      const kept = shown.drafts.read();
      assert.ok(kept, 'Nothing was saved');
      return expected.opens(kept.document);
    },
    /** The design as the editor saved it by itself is the expected one. */
    saved(step: string) { shown.check(step, shown.drafts.read()?.document, expected.document()); },
  };
}

/** The app's workspace (the editor, and the person's designs beside it) as the entry makes it for someone with an account,
 * whose designs a repository in memory keeps. It opens on `starter`, or on what `address` asks for. */
export async function openWorkspace(t: TestContext, starter: StarterDesign, address = '/editor/') {
  const { createDesignWorkspace } = await import('../../src/app/design-workspace');
  const shown = openPage(t, address), { catalog, drafts, root } = shown, { document, expected } = starting(catalog, starter);
  const repository = new MemoryProjectRepository(catalog.studioCtx);
  const session = { page: catalog, client: null, user: null, repository, drafts, draft: { document, expectedRevision: null }, saved: false, deferCreation: true,
    warning: null, handover: { status: 'none' }, sharedSession: null, switched: () => false } as unknown as SessionPlatform;
  let editor: Editor | null = null;
  const workspace = createDesignWorkspace({ root, platform: session, features: appFeatures(catalog, session), studio: appStudio(catalog), specOffer: appSpecOffer(catalog),
    changed: value => { editor = value; }, initialLink: () => Promise.resolve() });
  const close = async () => { workspace.dispose(); await page.pause(0); };
  t.after(close);
  await workspace.start();
  await page.pause();
  if (!address.includes('view=')) shown.assertOpened(editor);
  return { ...shown, expected, close, get editor() { return editor; },
    /** The designs the repository keeps, in the order of their names. */
    async kept() {
      const rows = await Promise.all((await repository.list()).map(row => repository.load(row.id)));
      return rows.map(row => row!.document).sort((a, b) => a.name.localeCompare(b.name));
    },
  };
}

/** The same design with no page: a copy of its own, and the commands the editor runs on it. One that is refused throws. */
function withoutPage(catalog: PageCatalog, document: ProjectDocument) {
  const { studioCtx } = catalog, { startingRoom } = appStudio(catalog), { projectToScene, sceneToProject } = createEditorMapper({ studioCtx });
  const model = createEditorModel(studioCtx, projectToScene(document, startingRoom), undefined, furnitureOffer(studioCtx).firstKind, startingRoom);
  const history = createSceneHistory(model.snapshot, model.restore);
  const steps = { checkpoint: () => history.checkpoint(), discardCheckpoint: history.discardCheckpoint, report: (message: string) => { throw new Error('Refused: ' + message); } };
  const commands = {
    scene: createSceneCommands(() => model.scene, { studioCtx, startingRoom, ...steps }),
    piece: createDesignCommands(studioCtx, () => model.activeCabinet(), steps, { fittings: undefined, items: studioCtx, limits: studioCtx.limits }),
    get cabinet() { return model.activeCabinet(); },
    undo: history.undo, redo: history.redo,
  };
  const now = () => { model.snapshot(); return sceneToProject(document, model.scene); };
  return { commands, document: now,
    /** What a saved design is when the editor opens it. */
    opens: (saved: ProjectDocument) => projectToScene(saved, startingRoom)!,
    /** Runs a command. One that changes nothing is a mistake in the test: the page would be asked for nothing. */
    does(command: (on: typeof commands) => unknown) {
      const before = JSON.stringify(now());
      command(commands);
      assert.notEqual(JSON.stringify(now()), before, String(command) + ' changed nothing');
    },
  };
}

/** A design as it is saved and read again, with each identity named by its place: those are drawn anew for every design. */
function asSaved(catalog: PageCatalog, document: ProjectDocument) {
  const names = new Map<string, string>(), nameOf = (id: string) => names.get(id) ?? names.set(id, `identity ${names.size + 1}`).get(id)!;
  const text = createProjectCodec({ studioCtx: catalog.studioCtx }).serializeProject(document);
  return JSON.parse(text.replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, nameOf)) as unknown;
}
