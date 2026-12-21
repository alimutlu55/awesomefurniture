import { createSceneDescriber, type SceneReport } from '../application/spec/describe-scene';
import type { EditorScene } from '../application/projects/editor-scene';
import { designInput } from '../application/engine/engine-service';
import { type EngineReport, createEngineReport } from '../application/engine/engine-report';
import type { Catalog } from '../domain/catalog/resolve-catalog';
import { studioContext } from '../domain/catalog/studio-context';
import type { ProjectDocument } from '../domain/project/project';
import type { SpecProblem } from '../domain/spec/design-spec';
import { createDesignSpecJsonSchema } from '../infrastructure/serialization/design-spec-codec';
import { parameterLimits } from '../domain/catalog/parameter-limits-port';
import type { TrackEvent } from '../application/analytics/analytics-port';
import type { FeaturesPort } from '../domain/features/feature-on';
import { designLink } from './design-link';
import { EXAMPLE_SPEC, agentGuide, checkSpecFor, inspectSpecFor, makeSpecFor, specLink, type AgentResult } from './agent-design';
import { type MakeReport, createMakeReport } from '../application/spec/make-report';

export { EXAMPLE_SPEC, LINK_EXAMPLE, LINK_EXAMPLE_PATH, agentGuide, fromBase64Url, specFromLink, type AgentResult } from './agent-design';

/**
 * The editor's welcome for AI agents. A browser agent can read the guide (`help()`, also /llms.txt), call
 * functions on `window.furnidraw`, use the same functions as WebMCP tools where the browser offers them,
 * or open a design from a link (`#spec=`). Every design goes through the spec codec and the interpreter, so
 * an agent gets exactly what the editor's own commands build, and the person can undo it in one step. What is built
 * for a catalog is `agent-design.ts`; this module gives it the page's catalog, which the page resolved from its entry.
 */
export interface MountedEditor {
  replaceDesign(project: ProjectDocument): void;
  scene(): EditorScene;
  notify(message: string): void;
}

/** Checks and builds a spec without touching the editor. `opening`: a design someone was given a link to, which opens with
 * what it has (the editor says what does not work in it) where a new one would be refused. */
export function checkSpec(catalog: Catalog, value: unknown, options: { readonly sketch?: boolean; readonly opening?: boolean } = {}): { result: AgentResult; project?: ProjectDocument } {
  return checkSpecFor(catalog, value, options);
}

/** Why a browser without 3D shows no design, and what an agent does instead. */
export const NO_EDITOR_NOTE = 'This browser cannot show the 3D editor (WebGL is off), so nothing was shown. The design builds: give the person this link to open in their own browser.';

const unavailable = (features: FeaturesPort, toolName: string): { ok: false; problems: readonly SpecProblem[] } => ({
  ok: false,
  problems: [{ path: '', message: `${features.toolLabel(toolName)} is not available here` }],
});

/**
 * The functions on `window.furnidraw`, and the WebMCP tools where the browser offers them. They work
 * before the editor starts and in a browser that cannot start it (agents' browsers often have no WebGL):
 * then `build` shows nothing and answers with a link for the person, and `describe` reports the last build.
 */
export function createAgentApi(
  /** The page's catalog: what every design is built under, and what the guide and the schema name. */
  catalog: Catalog,
  current: () => MountedEditor | null,
  location: { href: string },
  track: TrackEvent = () => {},
  getFeatures: () => FeaturesPort,
  /** Saves the design shown to the person's designs, as the editor's own saving does; false when it could not. */
  saveDesign: () => Promise<boolean> = () => Promise.resolve(false),
  /** The Share menu's link to the design shown: saved, opened to whoever has the link, and short (`?session=`). */
  shareDesign: () => Promise<string> = () => Promise.reject(new Error('Sharing is not ready.')),
) {
  let last: SceneReport | null = null;
  const known = studioContext(catalog);
  const { makeReport } = createMakeReport({ studioCtx: known });
  const { describeScene } = createSceneDescriber({ studioCtx: known });
  const { engineReport } = createEngineReport({ studioCtx: known });
  // Each kind of call is counted once per page: agents call check() in loops while they adjust a spec.
  const counted = new Set<string>();
  const once = (method: 'help' | 'check' | 'build' | 'change' | 'save' | 'share' | 'link' | 'describe' | 'inspect' | 'make', ok = true) => {
    if (!counted.has(method + ok)) { counted.add(method + ok); track('agent_api_invoked', { method, ok }); }
  };
  const specCheck = (spec: unknown) => checkSpec(catalog, spec, { sketch: getFeatures().on('sketch') });
  const refused = (toolName: string) => {
    const features = getFeatures();
    return features.agentTool(toolName) ? null : unavailable(features, toolName);
  };
  // The guide and the schema name the items of the page's catalog: a business's own on its host.
  const guide = () => {
    return agentGuide({ priceEstimates: getFeatures().on('price-estimates'), readySets: getFeatures().on('furniture-sets'), readyRooms: getFeatures().on('room-templates'), studioCtx: known, limits: parameterLimits(catalog) });
  };
  const api = {
    version: 1,
    help: () => refused('design_guide') ?? (once('help'), guide()),
    schema: () => createDesignSpecJsonSchema(known),
    example: () => structuredClone(EXAMPLE_SPEC),
    check: (spec: unknown) => {
      const blocked = refused('check_design');
      if (blocked) { once('check', false); return blocked; }
      const result = specCheck(spec).result;
      once('check', result.ok);
      return result;
    },
    build(spec: unknown): AgentResult {
      const blocked = refused('build_design');
      if (blocked) { once('build', false); return blocked; }
      const { result, project } = specCheck(spec), editor = current();
      once('build', result.ok);
      if (!project || !result.ok) return result;
      last = result.report;
      if (!editor) return { ...result, shown: false, link: api.link(spec) as string, note: NO_EDITOR_NOTE };
      editor.replaceDesign(project);
      editor.notify('Design built by an assistant. Undo restores yours.');
      return result;
    },
    /** Adds to and changes the design shown now, as one step the person can undo: the spec's pieces are added to what
     * is there, its `edit` changes or removes pieces already there (by their number in `describe()`), and its `room`
     * gives only what changes in the room. Nothing changes when any part is refused. */
    change(spec: unknown): AgentResult {
      const blocked = refused('change_design');
      if (blocked) { once('change', false); return blocked; }
      const editor = current();
      if (!editor) { once('change', false); return { ok: false, problems: [{ path: '', message: 'No design is shown here to change: build one with build(spec), or give the person a link.' }] }; }
      const { result, project } = checkSpecFor(catalog, spec, { sketch: getFeatures().on('sketch'), onto: editor.scene() });
      once('change', result.ok);
      if (!project || !result.ok) return result;
      last = result.report;
      editor.replaceDesign(project);
      editor.notify('Design changed by an assistant. Undo restores yours.');
      return result;
    },
    /** Saves the design shown to the person's designs (their account when they are signed in), as the editor saves it. */
    async save(): Promise<{ ok: true; saved: true } | { ok: false; problems: readonly SpecProblem[] }> {
      const blocked = refused('save_design');
      if (blocked) { once('save', false); return blocked; }
      const saved = current() ? await saveDesign().catch(() => false) : false;
      once('save', saved);
      return saved ? { ok: true, saved: true }
        : { ok: false, problems: [{ path: '', message: current() ? 'The design could not be saved now (offline, or nothing to save yet). The person can save it from the editor.' : 'No design is shown here to save.' }] };
    },
    /** The link to give the person for the design shown, as Share design gives it: the design is saved and anyone with
     * the link opens their own copy. Short (`?session=`) where designs are saved; where they cannot be (offline, no
     * cloud here) the link carries the whole design, and `note` says so. */
    async share(): Promise<{ ok: true; link: string; note?: string } | { ok: false; problems: readonly SpecProblem[] }> {
      const blocked = refused('share_design');
      if (blocked) { once('share', false); return blocked; }
      const editor = current();
      if (!editor) { once('share', false); return { ok: false, problems: [{ path: '', message: 'No design is shown here to share: build one with build(spec) first, or give the person link(spec).' }] }; }
      try {
        const link = await shareDesign();
        once('share');
        return { ok: true, link };
      } catch {
        once('share', false);
        const link = await designLink(known, editor.scene(), location.href);
        return { ok: true, link, note: 'The design could not be saved here, so this link carries the whole design. Give it whole: a link cut short does not open.' };
      }
    },
    describe(): SceneReport | { ok: false; problems: readonly SpecProblem[] } | null {
      const blocked = refused('describe_design');
      if (blocked) { once('describe', false); return blocked; }
      const editor = current();
      once('describe');
      return editor ? describeScene(editor.scene()) : last;
    },
    /** The engine's design check, passport and prices of a spec, or of the design shown now; null when there is none. */
    inspect(spec?: unknown, currency: 'pln' | 'eur' | 'usd' = 'eur'): EngineReport | { ok: false; problems: readonly SpecProblem[] } | null {
      const blocked = refused('inspect_design');
      if (blocked) { once('inspect', false); return blocked; }
      once('inspect');
      const includePrices = getFeatures().on('price-estimates');
      if (spec !== undefined && spec !== null) {
        return inspectSpecFor(catalog, spec, currency, { sketch: getFeatures().on('sketch'), includePrices });
      }
      const editor = current();
      return editor && editor.scene().wardrobes.length ? engineReport(designInput(editor.scene()), currency, { includePrices }) : null;
    },
    /** Make's report of a spec, or of the design shown now: each piece's parts, the hardware to buy, whether it can be
     * built and how it goes together; null when there is none. */
    make(spec?: unknown): MakeReport | { ok: false; problems: readonly SpecProblem[] } | null {
      const blocked = refused('make_design');
      if (blocked) { once('make', false); return blocked; }
      once('make');
      if (spec !== undefined && spec !== null) return makeSpecFor(catalog, spec, { sketch: getFeatures().on('sketch') });
      const editor = current();
      return editor && editor.scene().wardrobes.length ? makeReport(editor.scene()) : null;
    },
    link(spec: unknown): string | { ok: false; problems: readonly SpecProblem[] } {
      const blocked = refused('design_link');
      if (blocked) { once('link', false); return blocked; }
      once('link');
      return specLink(location.href, spec);
    },
  };
  return Object.freeze(api);
}

type ToolContext = { registerTool(tool: { name: string; description: string; inputSchema: object; execute(input: unknown): Promise<unknown> }): unknown };
/** Offers the functions as WebMCP tools when the browser has them (an experimental API, so detected, never assumed). */
export function registerWebMcpTools(
  api: ReturnType<typeof createAgentApi>,
  doc: unknown,
  nav: unknown,
  features: FeaturesPort,
) {
  const context = ((doc as { modelContext?: ToolContext }).modelContext ?? (nav as { modelContext?: ToolContext }).modelContext);
  if (!context?.registerTool) return false;
  const reply = (value: unknown) => Promise.resolve({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }] });
  const spec = api.schema() as object, none = { type: 'object', properties: {} };
  const tools = [
    { name: 'design_guide', description: 'How to design a room and wardrobes in FurniDraw: functions, conventions, allowed names, an example.', inputSchema: none, execute: () => reply(api.help()) },
    { name: 'check_design', description: 'Builds a design spec without changing the editor; returns the report or every problem with its path.', inputSchema: spec, execute: (input: unknown) => reply(api.check(input)) },
    { name: 'build_design', description: 'Builds a design spec and shows it in the editor (the person can undo it); returns the report or the problems.', inputSchema: spec, execute: (input: unknown) => reply(api.build(input)) },
    { name: 'change_design', description: 'Adds to and changes the design shown now, as one step the person can undo: the spec\'s pieces are added, '
      + 'its "edit" changes or removes pieces already there by their number in the report, its "room" gives only what changes in the room.', inputSchema: spec, execute: (input: unknown) => reply(api.change(input)) },
    { name: 'save_design', description: 'Saves the design shown to the person\'s designs (their account when they are signed in).', inputSchema: none, execute: () => api.save().then(reply) },
    { name: 'share_design', description: 'The short link to give the person for the design shown, as Share design gives it: '
      + 'the design is saved and whoever opens the link gets their own copy.', inputSchema: none, execute: () => api.share().then(reply) },
    { name: 'describe_design', description: 'Reports the design the editor shows now: walls, ceilings, wardrobes, gaps, what they hold, warnings.', inputSchema: none, execute: () => reply(api.describe()) },
    { name: 'design_link', description: 'A URL that carries a whole design spec and opens it in the editor: long. For the design shown, share_design gives the short link.',
      inputSchema: spec, execute: (input: unknown) => reply(api.link(input)) },
    { name: 'inspect_design', description: features.on('price-estimates')
      ? 'The design check of the design shown now: ready to build or not, every finding with its fix, '
        + 'parts, sheets, weight and assembly time, and the price three ways (yourself, cut and drilled, built and fitted).'
      : 'The design check of the design shown now: ready to build or not, every finding with its fix, '
        + 'parts, sheets, weight and assembly time.', inputSchema: none, execute: () => reply(api.inspect()) },
    { name: 'make_design', description: 'The design shown now taken down to its parts, as Make does: each part with its finished size and material, '
      + 'the hardware to buy, whether each piece can be built, and the order it goes together.', inputSchema: none, execute: () => reply(api.make()) },
  ].filter(tool => features.agentTool(tool.name));
  try { for (const tool of tools) context.registerTool(tool); return true; } catch { return false; }
}
