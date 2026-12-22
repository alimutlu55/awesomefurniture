import { frontSvg, planSvg } from './agent-views';
import type { StudioContext } from '../domain/catalog/studio-context';
import type { ProjectDocument } from '../domain/project/project';
import type { SpecProblem } from '../domain/spec/design-spec';
import { createEditorMapper } from '../application/projects/editor-mapper';
import { type AlsoDone, createSpecOffer } from '../application/spec/build-from-spec';
import { createSceneDescriber } from '../application/spec/describe-scene';
import { createPieceView } from '../application/spec/piece-view';
import type { EditorScene } from '../application/projects/editor-scene';
import { createChangeReader } from '../application/spec/change-reading';
import { createDesignReader, shortDesign, wholeDesign } from '../application/spec/read-design';
import { practiceReview } from '../domain/practice/practice-rules';
import { createMakeReport } from '../application/spec/make-report';
import { designInput } from '../application/engine/engine-service';
import { createEngineReport } from '../application/engine/engine-report';
import { keptDesignId, KeptDesignConflict, type AgentDesignStore, type KeptDesign } from '../application/spec/agent-design-store';
import { checkSpecFor, specFromLink, type InspectCurrency } from './agent-design';
import { partActions, type PartRef } from './agent-actions';
import { roomSpecs } from '../application/projects/starter-layouts';
import { readyRooms } from './agent-catalog-topics';
import { createProjectCodec } from '../infrastructure/serialization/project-codec';
import { hasDesign, projectFromLink, projectLink } from './design-link';
import { actionProblem, changeSpec, type AgentAction } from './agent-apply';
import { STUDIO_TEMPLATES, studioTemplate } from '../domain/studio/studio-templates';

/**
 * The agents' kept designs (the MCP server's design tools): a design is started from a room, a ready-made room, a whole
 * spec or a link, kept as the editor saves it, viewed part by part, asked what can be done to a part, changed by actions
 * (all or none, or undone) and shared as the editor shares it. Each answer gives the design's id and revision; a change
 * names the revision it was made from, so two agents never write over each other's work.
 */
export interface DesignContext {
  readonly studioCtx: StudioContext;
  readonly business: string;
  readonly store: AgentDesignStore;
  readonly origin: string;
  readonly sketch: boolean;
  /** Whether a design is shared by a short link (`?session=`); else the link carries the design. */
  readonly shareable: boolean;
  /** Whether the business's ready-made rooms can be started from (its sets and rooms features on). */
  readonly readyRooms: boolean;
  /** Whether the business shows prices (its price estimates feature). */
  readonly prices: boolean;
}
type Answer = { readonly value: unknown; readonly failed?: true };
const refused = (problems: readonly SpecProblem[]): Answer => ({ value: { ok: false, problems }, failed: true });
const problem = (path: string, message: string) => refused([{ path, message }]);

const sceneOf = (studioCtx: StudioContext, document: ProjectDocument) => createEditorMapper({ studioCtx }).projectToScene(document) ?? null;
/** The design in short, read with the request's items: what start_design and view_design answer. */
const summed = (ctx: DesignContext, kept: KeptDesign) => {
  const scene = sceneOf(ctx.studioCtx, kept.document), at = { design: kept.id, revision: kept.revision, shared: kept.shared };
  if (!scene) return { ...at, room: null, walls: [], pieces: [] };
  const short = shortDesign(createDesignReader({ studioCtx: ctx.studioCtx }).readDesign(scene));
  return { ...at, ...short, ...('dress' in short ? createPieceView({ studioCtx: ctx.studioCtx }).finishesNamed(short.dress) : {}) };
};

async function load(ctx: DesignContext, id: unknown): Promise<KeptDesign | Answer> {
  if (typeof id !== 'string' || !id) return problem('design', 'Give "design": the id start_design gave.');
  const kept = await ctx.store.load(id);
  return kept ?? problem('design', `There is no design "${id}" here: start one with start_design.`);
}
const isAnswer = (value: KeptDesign | Answer): value is Answer => 'value' in value;
const isRefusal = (value: unknown): value is Answer => !!value && typeof value === 'object' && (value as Answer).failed === true;

/** Builds `spec` as a new design and keeps it. `planned`: a design a person already has (a link, a ready-made room). */
async function keep(ctx: DesignContext, spec: unknown, planned = false): Promise<Answer> {
  const id = keptDesignId(), { result, project, also } = checkSpecFor(ctx.studioCtx, spec, { sketch: ctx.sketch, id, planned });
  if (!result.ok || !project) return refused(result.ok ? [{ path: '', message: 'The design did not build.' }] : result.problems);
  const kept = await ctx.store.create(project);
  return { value: { ok: true, ...summed(ctx, kept), ...(also?.length ? { also } : {}), next: `actions {"design":"${kept.id}"} lists what can be done to the room; {"design":"${kept.id}","piece":1} to a piece.` } };
}

/** The specs a `template` starts from, the first that builds: a ready-made room the business offers (the room with its
 * furniture, as the person's gallery opens it), else an empty room of that shape; or why it is neither. */
function templateSpecs(ctx: DesignContext, id: string): readonly unknown[] | Answer {
  const ready = ctx.readyRooms ? readyRooms(ctx.studioCtx).find(entry => entry.id === id) : undefined;
  if (ready) return roomSpecs(ready);
  if (studioTemplate(id)) return [{ specVersion: 1, room: { template: id } }];
  const shapes = STUDIO_TEMPLATES.map(shape => `"${shape.id}"`).join(', ');
  return problem('template', `There is no room "${id}". ${ctx.readyRooms ? 'A ready-made room: an id from catalog {"topic": "rooms"}. ' : ''}An empty room by its shape: ${shapes}; or give "room": {"width", "depth", "height"}.`);
}

export async function startDesign(ctx: DesignContext, args: Readonly<Record<string, unknown>>): Promise<Answer> {
  if (args.spec !== undefined) return keep(ctx, args.spec);
  if (typeof args.template === 'string') {
    const specs = templateSpecs(ctx, args.template);
    if (isRefusal(specs)) return specs;
    let answer = await keep(ctx, specs[0], true);
    for (const spec of specs.slice(1)) if (isRefusal(answer)) answer = await keep(ctx, spec, true);
    return answer;
  }
  if (typeof args.from === 'string') {
    let url: URL;
    try { url = new URL(args.from, ctx.origin); } catch { return problem('from', 'Give "from" as the link the person has.'); }
    const session = url.searchParams.get('session');
    if (session) {
      const shared = await ctx.store.openShared(session);
      if (!shared) return problem('from', 'That shared design is private, removed, or another studio\'s.');
      const kept = await ctx.store.create({ ...shared, id: keptDesignId() });
      return { value: { ok: true, ...summed(ctx, kept) } };
    }
    if (hasDesign(url.hash)) {
      const text = await projectFromLink(url.hash).catch(() => null);
      let document: ProjectDocument | null = null;
      try { document = text === null ? null : createProjectCodec({ studioCtx: ctx.studioCtx }).deserializeProject(text); } catch { /* not a design */ }
      if (!document) return problem('from', 'That link is damaged or cut short: ask the person for the whole link.');
      return { value: { ok: true, ...summed(ctx, await ctx.store.create({ ...document, id: keptDesignId() })) } };
    }
    let spec: unknown;
    try { spec = specFromLink(url.hash); } catch { spec = null; }
    return spec ? keep(ctx, spec, true) : problem('from', 'That link carries no design.');
  }
  const room = args.room && typeof args.room === 'object' ? args.room : { width: 400, depth: 350, height: 250 };
  return keep(ctx, { specVersion: 1, room });
}

export async function viewDesign(ctx: DesignContext, args: Readonly<Record<string, unknown>>): Promise<Answer> {
  const kept = await load(ctx, args.design);
  if (isAnswer(kept)) return kept;
  const scene = sceneOf(ctx.studioCtx, kept.document);
  if (!scene) return problem('design', 'The design could not be read.');
  const at = { design: kept.id, revision: kept.revision };
  if (args.drawing !== undefined) return drawn(ctx, scene, args, at);
  if (args.part === 'room') return { value: { ...at, ...createPieceView({ studioCtx: ctx.studioCtx }).viewRoom(scene) } };
  if (args.piece !== undefined) {
    const piece = createPieceView({ studioCtx: ctx.studioCtx }).viewPiece(scene, Number(args.piece));
    return piece ? { value: { ...at, ...piece } } : noPiece(args.piece, scene.wardrobes.length);
  }
  if (args.part !== 'all') return { value: summed(ctx, kept) };
  const whole = wholeDesign(createDesignReader({ studioCtx: ctx.studioCtx }).readDesign(scene));
  return { value: { ...at, ...whole, ...createPieceView({ studioCtx: ctx.studioCtx }).finishesNamed(whole.dress) } };
}
const noPiece = (piece: unknown, has: number) => problem('piece', `There is no piece ${String(piece)}: the design has ${has}.`);
/** Drawn, to check by eye: the plan from above, or one piece from the front (agent-views.ts). */
function drawn(ctx: DesignContext, scene: EditorScene, args: Readonly<Record<string, unknown>>, at: object): Answer {
  const report = createSceneDescriber({ studioCtx: ctx.studioCtx }).describeScene(scene);
  if (args.drawing === 'plan') { const svg = planSvg(report); return svg ? { value: { ...at, svg } } : problem('drawing', 'There is no room to draw a plan of.'); }
  if (args.drawing !== 'front') return problem('drawing', 'Give "drawing": "plan" (the room from above) or "front" (with "piece": that piece from the front).');
  if (typeof args.piece !== 'number') return problem('piece', 'Give "piece": the piece to draw from the front.');
  const piece = report.wardrobes[args.piece - 1];
  return piece ? { value: { ...at, svg: frontSvg(piece) } } : noPiece(args.piece, report.wardrobes.length);
}

export async function designActions(ctx: DesignContext, args: Readonly<Record<string, unknown>>): Promise<Answer> {
  const kept = await load(ctx, args.design);
  if (isAnswer(kept)) return kept;
  const ref = Object.fromEntries((['wall', 'corner', 'opening', 'ceiling', 'piece', 'bay', 'fitting', 'board', 'door', 'add'] as const).filter(k => args[k] !== undefined).map(k => [k, args[k]])) as PartRef;
  const scene = sceneOf(ctx.studioCtx, kept.document), offered = scene ? partActions(scene, ref, { ...createSpecOffer(ctx.studioCtx), ...(ctx.prices ? { prices: 'eur' as const } : {}) }) : null;
  if (!offered) return problem('design', 'The design could not be read.');
  return { value: { design: kept.id, revision: kept.revision, ...offered,
    apply: 'apply {"design", "revision", "actions": [ {"do": ..., ...its fields} ]}: all or none.' } };
}

export async function applyActions(ctx: DesignContext, args: Readonly<Record<string, unknown>>): Promise<Answer> {
  const kept = await load(ctx, args.design);
  if (isAnswer(kept)) return kept;
  if (args.revision !== kept.revision) return problem('revision', `The design is at revision ${kept.revision}${typeof args.revision === 'number' ? `, not ${args.revision}` : ''}: view it, then apply to what it is now.`);
  const actions = args.actions;
  if (!Array.isArray(actions) || !actions.length || actions.some(a => !a || typeof a !== 'object' || typeof (a as AgentAction).do !== 'string')) {
    return problem('actions', 'Give "actions": a list of {"do": ..., ...its fields}, as the actions tool lists them.');
  }
  const reader = createChangeReader({ studioCtx: ctx.studioCtx }), was = sceneOf(ctx.studioCtx, kept.document), before = was && reader.look(was);
  let document: ProjectDocument | null, also: readonly AlsoDone[] | undefined;
  if (actions.length === 1 && (actions[0] as AgentAction).do === 'undo') {
    document = await ctx.store.previous(kept.id, kept.revision);
    if (!document) return problem('actions[0]', 'There is nothing to undo: this is the design as it was started.');
  } else {
    const change = changeSpec(actions as AgentAction[]);
    if ('problems' in change) return refused(change.problems);
    const { result, project, also: done } = checkSpecFor(ctx.studioCtx, change.spec, { sketch: ctx.sketch, onto: was ?? undefined, id: kept.id });
    if (!result.ok || !project) return refused(result.ok ? [] : result.problems.map(p => actionProblem(p, change.origins)));
    document = project;
    also = done;
  }
  try {
    const saved = await ctx.store.save({ ...document, id: kept.id }, kept.revision), is = sceneOf(ctx.studioCtx, saved.document);
    const after = is && reader.look(is), review = before && after ? practiceReview(after.outline, before.outline) : undefined;
    const changed = before && after ? reader.changeBetween(before, after) : {};
    return { value: { ok: true, design: saved.id, revision: saved.revision, changed, ...createPieceView({ studioCtx: ctx.studioCtx }).finishesNamed(changed),
      ...(also?.length ? { also } : {}), ...(review ? { review } : {}) } };
  } catch (error) {
    if (error instanceof KeptDesignConflict) return problem('revision', error.message);
    throw error;
  }
}

export async function checkKept(ctx: DesignContext, args: Readonly<Record<string, unknown>>, currency: InspectCurrency, includePrices: boolean): Promise<Answer> {
  const kept = await load(ctx, args.design);
  if (isAnswer(kept)) return kept;
  const scene = sceneOf(ctx.studioCtx, kept.document);
  const report = scene?.wardrobes.length ? createEngineReport({ studioCtx: ctx.studioCtx }).engineReport(designInput(scene), currency, { includePrices, asActions: true }) : null;
  if (!scene || !report) return problem('design', 'The design has no piece of furniture to check.');
  // What view_design warns of piece by piece (room to open, what it holds, a style not made, a step in the worktop): here too.
  const warnings = createSceneDescriber({ studioCtx: ctx.studioCtx }).describeScene(scene).wardrobes.filter(w => w.warnings.length).map(w => ({ piece: w.wardrobe, warnings: w.warnings }));
  return { value: { design: kept.id, revision: kept.revision, ...report, warnings } };
}

export async function makeKept(ctx: DesignContext, args: Readonly<Record<string, unknown>>): Promise<Answer> {
  const kept = await load(ctx, args.design);
  if (isAnswer(kept)) return kept;
  const scene = sceneOf(ctx.studioCtx, kept.document);
  if (!scene?.wardrobes.length) return problem('design', 'The design has no piece of furniture to make.');
  if (typeof args.piece === 'number') {
    const piece = scene.wardrobes[args.piece - 1];
    if (!piece) return problem('piece', `There is no piece ${args.piece}: the design has ${scene.wardrobes.length}.`);
    const report = createMakeReport({ studioCtx: ctx.studioCtx }).makeReport({ ...scene, wardrobes: [piece], activeWardrobe: piece.id });
    // Taken down on its own, it keeps the number it has in the design.
    return { value: { design: kept.id, revision: kept.revision, ...report, pieces: report.pieces.map(p => ({ ...p, piece: args.piece })) } };
  }
  return { value: { design: kept.id, revision: kept.revision, ...createMakeReport({ studioCtx: ctx.studioCtx }).makeReport(scene) } };
}

export async function shareKept(ctx: DesignContext, args: Readonly<Record<string, unknown>>): Promise<Answer> {
  const kept = await load(ctx, args.design);
  if (isAnswer(kept)) return kept;
  if (!ctx.shareable) {
    // Written with the request's items, then packed into the link.
    const text = createProjectCodec({ studioCtx: ctx.studioCtx }).serializeProject(kept.document);
    return { value: { ok: true, design: kept.id, link: await projectLink(text, ctx.origin + '/editor/'),
      note: 'Designs are not saved here, so this link carries the whole design. Give it whole: a link cut short does not open.' } };
  }
  try {
    const shared = kept.shared ? kept : await ctx.store.share(kept.id, kept.revision);
    return { value: { ok: true, design: shared.id, link: `${ctx.origin}/editor/?session=${shared.id}` } };
  } catch (error) {
    if (error instanceof KeptDesignConflict) return problem('revision', error.message);
    throw error;
  }
}
