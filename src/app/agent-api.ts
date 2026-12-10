import { buildFromSpec, specOffer } from '../application/spec/build-from-spec';
import { describeScene, type SceneReport } from '../application/spec/describe-scene';
import type { EditorScene } from '../application/projects/editor-scene';
import { projectToScene } from '../application/projects/editor-mapper';
import { designInput } from '../application/engine/engine-service';
import { type EngineReport, engineReport } from '../application/engine/engine-report';
import { activeCatalog } from '../domain/catalog/active-catalog';
import { knownItems, type KnownItems } from '../domain/catalog/known-items';
import type { BoardDecorSKU } from '../domain/materials/decor-types';
import type { ProjectDocument } from '../domain/project/project';
import type { DesignSpec, SpecProblem } from '../domain/spec/design-spec';
import { designSpecJsonSchema, parseDesignSpec } from '../infrastructure/serialization/design-spec-codec';
import { STUDIO_TEMPLATES } from '../domain/studio/studio-templates';
import { CEILING_SHAPES } from '../domain/studio/studio-ceiling';
import { SHAPE_TEMPLATES } from '../domain/wardrobe/shape/shape-templates';
import { POSSESSIONS } from '../domain/wardrobe/possessions';
import { MAX_LEAVES } from '../domain/wardrobe/front-styles';
import { limitValues } from '../domain/construction/parameter-limit';
import { parameterLimits, type ParameterLimits } from '../domain/catalog/parameter-limits-port';
import { FURNITURE } from '../domain/furniture/furniture';
import { HINGE_SOURCE } from '../domain/wardrobe/hinges';
import { DOOR_LIMITS } from '../domain/wardrobe/door-layout';
import type { TrackEvent } from '../application/analytics/analytics-port';
import type { FeaturesPort } from '../domain/features/feature-on';

/**
 * The editor's welcome for AI agents. A browser agent can read the guide (`help()`, also /llms.txt), call
 * functions on `window.furnidraw`, use the same functions as WebMCP tools where the browser offers them,
 * or open a design from a link (`#spec=`). Every design goes through the spec codec and the interpreter, so
 * an agent gets exactly what the editor's own commands build, and the person can undo it in one step.
 */
export type AgentResult = { ok: true; report: SceneReport; shown?: false; link?: string; note?: string } | { ok: false; problems: readonly SpecProblem[] };
export interface MountedEditor {
  replaceDesign(project: ProjectDocument): void;
  scene(): EditorScene;
  notify(message: string): void;
}

/** A spec an agent can start from: the space under a turning staircase, with a wardrobe filling its wall. */
export const EXAMPLE_SPEC: DesignSpec = {
  specVersion: 1, name: 'Under the stairs',
  room: { width: 380, depth: 115, height: 260, openings: [{ wall: 4, kind: 'door', width: 80 }] },
  ceilings: [{ wall: 1, shape: 'landing', points: [[95, 205], [185, 205], [320, 105], [380, 105]] }],
  wardrobes: [{ against: 1, fill: true, for: { short: 20, pants: 10 } }],
};

/** A small design and the link path that opens it, for assistants that cannot run JavaScript. */
export const LINK_EXAMPLE: DesignSpec = { specVersion: 1, room: { template: 'bedroom' }, wardrobes: [{ against: 1, width: 240, for: { short: 30, shoes: 10 } }] };
export const LINK_EXAMPLE_PATH = '/#spec=' + encodeURIComponent(JSON.stringify(LINK_EXAMPLE));

/** The spec in a design link: JSON as written (URL-encoded or not), or base64url JSON (what `link()` makes). */
export function specFromLink(hash: string): unknown {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get('spec');
  if (!value) return null;
  const text = value.trim();
  return JSON.parse(text.startsWith('{') ? text : fromBase64Url(text));
}

const list = (items: readonly { id: string; description: string }[]) => items.map(t => `- \`${t.id}\`: ${t.description}`).join('\n');

/** The guide lists the business's front decors by name only when it offers this many or fewer (the platform's
 * hundreds stay out of the guide; an agent finds them by id). */
const LISTED_FRONT_DECORS = 40;

/** The fronts part of the guide: what the business offers (`known`), in registry order, then its own. */
function frontNames(known: KnownItems) {
  const overlays = known.offered('front-overlays'), offeredOverlay = new Set(overlays.map(o => o.id));
  const styles = known.offered('front-styles').map(s => {
    const hung = (s.item.overlays as readonly string[]).filter(key => offeredOverlay.has(key));
    return `\`${s.id}\` (${s.label}${hung.length ? `; hung ${hung.join(' or ')}` : ''})`;
  }).join(', ');
  const hinges = known.offered('hinges').map(h => `  - \`${h.id}\`: ${h.item.use ? `${h.label}. ${h.item.use}.` : `${h.label} (${h.item.role} role).`}`).join('\n');
  const handles = known.offered('handles').map(h => `\`${h.id}\` ${h.label}${h.item.sizes.length ? ': ' + (h.item.sizes as readonly (number | string)[]).join(', ') : ''}`).join('; ');
  const finishes = known.offered('handle-finishes').map(f => `\`${f.id}\``).join(', ');
  const decors = known.offered('materials').filter(m => m.item.allowedZones.includes('fronts'));
  const decorList = decors.length <= LISTED_FRONT_DECORS ? ': ' + decors.map(d => `\`${d.id}\` (${d.label})`).join(', ') : '';
  return { styles, overlays: overlays.map(o => `\`${o.id}\` (${o.label})`).join(', '), hinges, handles, finishes, decorList };
}

/** The guide, with every allowed name read from the registries, every front item from what `known` (the business's
 * catalog) offers, and the reveals from what `limits` (the same catalog) allows a new wardrobe (B69). */
export function agentGuide({ priceEstimates = true, known, limits }: {
  readonly priceEstimates?: boolean; readonly known: KnownItems; readonly limits: Pick<ParameterLimits, 'limitFor'>;
}): string {
  const fronts = frontNames(known);
  const reveals = limitValues(limits.limitFor('frontReveal', FURNITURE[0]!.newDesign()));
  const inspectLine = priceEstimates
    ? '- `inspect(spec?, currency?)`: the design check of a spec (or, without one, of the design shown now): `ready` to build or not,\n'
      + '  every finding (manufacturing, drilling, loads) with why and its fixes, the passport (parts, sheets, holes, hardware, weight,\n'
      + '  assembly hours) and the price built yourself, cut and drilled, or built and fitted, in `"pln"`, `"eur"` or `"usd"`.'
    : '- `inspect(spec?)`: the design check of a spec (or, without one, of the design shown now): `ready` to build or not,\n'
      + '  every finding (manufacturing, drilling, loads) with why and its fixes, and the passport (parts, sheets, holes, hardware, weight,\n'
      + '  assembly hours).';
  const inspectStep = priceEstimates
    ? '4. `inspect` it before you give it to the person: it should be `ready`, and the person may want the price.'
    : '4. `inspect` it before you give it to the person: it should be `ready`.';
  return `# FurniDraw: guide for AI agents

Design a room and fitted wardrobes for a person by describing the result as a design spec (JSON).
The editor builds it with its own rules and reports back what it built, so you can check and adjust.

## In a chat, without running JavaScript: give the person a link
1. Write the design spec as JSON (conventions, names and an example below).
2. Give the person this site's address followed by \`#spec=\` and the JSON, URL-encoded (encodeURIComponent).
   They open it and see the design built, with every measurement. If something cannot be built, the page says
   what and why; ask them for that message and fix the spec.

Example, a 240 cm wardrobe in a bedroom for 30 shirts and 10 pairs of shoes:
\`${LINK_EXAMPLE_PATH}\`

## Functions (\`window.furnidraw\`, and the same as WebMCP tools where the browser offers them)
- \`help()\`: this guide.
- \`schema()\`: the JSON Schema of a design spec, every field described.
- \`example()\`: a complete spec to start from.
- \`check(spec)\`: builds it without changing the editor. Returns \`{ ok: true, report }\` or \`{ ok: false, problems }\`.
- \`build(spec)\`: builds it and shows it in the editor (the person can undo it in one step). Same result.
  In a browser without 3D (WebGL) nothing is shown: the result has \`shown: false\` and a \`link\` for the person.
- \`describe()\`: the report of the design the editor shows now (without 3D, of the last design built).
- \`link(spec)\`: a URL that opens this design in the editor; give it to the person.
${inspectLine}

Without JavaScript, give a link instead (above): \`#spec=\` with the JSON, URL-encoded, or base64url as \`link(spec)\` makes.

## How to work
1. Gather the measurements: the room's inside width and depth and wall height; doors and windows (which wall,
   width, distance from the wall's left end); stairs, landings, sloped ceilings or boxes coming down (which
   wall, heights at points along it); and what the person wants to store, with counts.
2. Write a spec, \`check\` it, fix every problem (each has a \`path\` and says what to do), then \`build\` it.
3. Read the report: gaps, what each wardrobe holds of what was asked, warnings. Adjust and build again.
${inspectStep}

## Conventions
- Centimetres. Walls are numbered from 1: 1 is the back (the wardrobe wall), 2 right, 3 front, 4 left.
- "from" along a wall is measured inside the room from the wall's left end, as you face the wall.
- A wardrobe \`against\` a wall fills its free stretch unless you give a \`width\` (and \`from\` to place it).
  Under stairs or a slope it takes the ceiling's shape. \`for\` plans its fittings with Auto design.

## Names
Built-in rooms (\`room.template\`):
${list(STUDIO_TEMPLATES)}

Ceiling shapes (\`ceilings[].shape\`):
${list(CEILING_SHAPES)}

Wardrobe tops (\`wardrobes[].shape\`):
${list(SHAPE_TEMPLATES)}

What wardrobes hold (\`wardrobes[].for\`, counts):
${POSSESSIONS.map(p => `- \`${p.key}\`: ${p.label}`).join('\n')}

## A wardrobe drawn from the front (\`wardrobes[].layout\`, instead of \`for\`)
A tree of boards, as a person draws it: \`{ "axis": "v" | "h", "at": cm, "a": ..., "b": ... }\` is an upright (\`v\`) or a board
across (\`h\`) through the whole space it is drawn in, \`at\` its centre line (from the inside of the left side, or from the
top of the base board); \`a\` is left of it or below, \`b\` right or above. A space is \`{ "fill": "empty" | "shelves" |
"drawers" | "rail", "count": n, "front": "open" | "door" | "pair", "hinge": "left" | "right" }\`. Full-height uprights from
the top make the bays (at most 6). Each space's door follows its \`front\`; \`fronts\` keeps the style, overlay and reveal.

## Doors, fronts and handles (on a wardrobe)
- \`doors\`: \`"none"\` (open, the default), \`"hinged"\` or \`"glass"\`; with a \`layout\`, each space's \`front\` decides and \`"glass"\` glazes them.
- \`fronts.style\`: ${fronts.styles}.
- \`fronts.overlay\`: ${fronts.overlays}. \`fronts.reveal\`: the gap round each leaf, ${reveals.join(', ')} mm.
- \`fronts.leaves\`: settings per door opening, keyed \`"bay.row"\` (\`"0.0"\` is the bottom opening of the left bay), or per
  leaf \`"bay.row.leaf"\`: \`leaves\` (up to ${MAX_LEAVES}; an opening wider than ${DOOR_LIMITS.width} cm gets ${MAX_LEAVES} on its own), \`hinge\`
  (\`"left"\` or \`"right"\`), \`hingeKind\` and \`decor\` (a front decor id, for a glass or mirror leaf among wood ones${fronts.decorList}).
- Hinges (\`hingeKind\`; chosen for each leaf when left out):
${fronts.hinges}
- \`handle\`: \`kind\` (${fronts.handles}), \`size\` (centre-to-centre mm, or
  \`"full"\`) and \`finish\` (${fronts.finishes}). Left out: a 128 mm bar.
- Hardware values follow ${HINGE_SOURCE}.

## Example
\`\`\`json
${JSON.stringify(EXAMPLE_SPEC, null, 2)}
\`\`\`
`;
}

/** Checks and builds a spec without touching the editor. */
export function checkSpec(value: unknown, options: { readonly sketch?: boolean; readonly materials?: readonly BoardDecorSKU[] } = {}): { result: AgentResult; project?: ProjectDocument } {
  // The business's offer and the items it knows, from one catalog: the codec and the build read the same items, a kind,
  // shape or drawn fitting it does not offer is refused by path, and Auto design keeps to it.
  const catalog = activeCatalog(), offer = specOffer(catalog);
  let spec: DesignSpec;
  try { spec = parseDesignSpec(value, offer.known); } catch (e) {
    return { result: { ok: false, problems: String((e as Error).message).split('\n').map(line => ({ path: line.split(':')[0]!, message: line.slice(line.indexOf(':') + 1).trim() })) } };
  }
  const materials = options.materials ?? catalog.collections.get('materials').offered.map(entry => entry.item);
  const built = buildFromSpec(spec, 'agent-' + Date.now().toString(36), { ...options, materials, offer });
  return built.ok ? { result: { ok: true, report: built.report }, project: built.project } : { result: { ok: false, problems: built.problems } };
}

const toBase64Url = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromBase64Url = (code: string) => new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));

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
  current: () => MountedEditor | null,
  location: { href: string },
  track: TrackEvent = () => {},
  getFeatures: () => FeaturesPort,
) {
  let last: SceneReport | null = null;
  // Each kind of call is counted once per page: agents call check() in loops while they adjust a spec.
  const counted = new Set<string>();
  const once = (method: 'help' | 'check' | 'build' | 'link' | 'describe', ok = true) => {
    if (!counted.has(method + ok)) { counted.add(method + ok); track('agent_api_invoked', { method, ok }); }
  };
  const specCheck = (spec: unknown) => checkSpec(spec, { sketch: getFeatures().on('sketch') });
  const refused = (toolName: string) => {
    const features = getFeatures();
    return features.agentTool(toolName) ? null : unavailable(features, toolName);
  };
  // The guide and the schema name the items of the installed catalog: a business's own on its host.
  const guide = () => {
    const catalog = activeCatalog();
    return agentGuide({ priceEstimates: getFeatures().on('price-estimates'), known: knownItems(catalog), limits: parameterLimits(catalog) });
  };
  const api = {
    version: 1,
    help: () => refused('design_guide') ?? (once('help'), guide()),
    schema: () => designSpecJsonSchema(knownItems(activeCatalog())),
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
      if (blocked) return blocked;
      const includePrices = getFeatures().on('price-estimates');
      if (spec !== undefined && spec !== null) {
        const { result, project } = specCheck(spec), scene = project ? projectToScene(project) : null;
        if (!result.ok) return result;
        return scene ? engineReport(designInput(scene), currency, { includePrices }) : null;
      }
      const editor = current();
      return editor && editor.scene().wardrobes.length ? engineReport(designInput(editor.scene()), currency, { includePrices }) : null;
    },
    link(spec: unknown): string | { ok: false; problems: readonly SpecProblem[] } {
      const blocked = refused('design_link');
      if (blocked) { once('link', false); return blocked; }
      once('link');
      const url = new URL(location.href);
      url.hash = 'spec=' + toBase64Url(JSON.stringify(spec));
      return url.toString();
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
  const spec = designSpecJsonSchema(knownItems(activeCatalog())) as object, none = { type: 'object', properties: {} };
  const tools = [
    { name: 'design_guide', description: 'How to design a room and wardrobes in FurniDraw: functions, conventions, allowed names, an example.', inputSchema: none, execute: () => reply(api.help()) },
    { name: 'check_design', description: 'Builds a design spec without changing the editor; returns the report or every problem with its path.', inputSchema: spec, execute: (input: unknown) => reply(api.check(input)) },
    { name: 'build_design', description: 'Builds a design spec and shows it in the editor (the person can undo it); returns the report or the problems.', inputSchema: spec, execute: (input: unknown) => reply(api.build(input)) },
    { name: 'describe_design', description: 'Reports the design the editor shows now: walls, ceilings, wardrobes, gaps, what they hold, warnings.', inputSchema: none, execute: () => reply(api.describe()) },
    { name: 'design_link', description: 'A URL that opens a design spec in the editor.', inputSchema: spec, execute: (input: unknown) => reply(api.link(input)) },
    { name: 'inspect_design', description: features.on('price-estimates')
      ? 'The design check of the design shown now: ready to build or not, every finding with its fix, '
        + 'parts, sheets, weight and assembly time, and the price three ways (yourself, cut and drilled, built and fitted).'
      : 'The design check of the design shown now: ready to build or not, every finding with its fix, '
        + 'parts, sheets, weight and assembly time.', inputSchema: none, execute: () => reply(api.inspect()) },
  ].filter(tool => features.agentTool(tool.name));
  try { for (const tool of tools) context.registerTool(tool); return true; } catch { return false; }
}
