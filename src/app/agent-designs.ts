import type { Catalog } from '../domain/catalog/resolve-catalog';
import type { KnownItems } from '../domain/catalog/known-items';
import type { ProjectDocument } from '../domain/project/project';
import type { SpecProblem } from '../domain/spec/design-spec';
import { projectToScene } from '../application/projects/editor-mapper';
import { specOffer } from '../application/spec/build-from-spec';
import { describeScene, type SceneReport, type WardrobeReport } from '../application/spec/describe-scene';
import { makeReport } from '../application/spec/make-report';
import { designInput } from '../application/engine/engine-service';
import { engineReport } from '../application/engine/engine-report';
import { keptDesignId, KeptDesignConflict, type AgentDesignStore, type KeptDesign } from '../application/spec/agent-design-store';
import { checkSpecFor, specFromLink, type InspectCurrency } from './agent-design';
import { partActions, type PartRef } from './agent-actions';
import { deserializeProject, serializeProject } from '../infrastructure/serialization/project-codec';
import { hasDesign, projectFromLink, projectLink } from './design-link';
import { actionProblem, changeSpec, type AgentAction } from './agent-apply';

/**
 * The agents' kept designs (the MCP server's design tools): a design is started from a room, a ready-made room, a whole
 * spec or a link, kept as the editor saves it, viewed part by part, asked what can be done to a part, changed by actions
 * (all or none, or undone) and shared as the editor shares it. Each answer gives the design's id and revision; a change
 * names the revision it was made from, so two agents never write over each other's work.
 */
export interface DesignContext {
  readonly catalog: Catalog;
  readonly known: KnownItems;
  readonly business: string;
  readonly store: AgentDesignStore;
  readonly origin: string;
  readonly sketch: boolean;
  /** Whether a design is shared by a short link (`?session=`); else the link carries the design. */
  readonly shareable: boolean;
  /** Runs synchronous work with the request's items answering every lookup (whileAnswering): building, reporting. */
  readonly answering: <T>(run: () => T) => T;
}
type Answer = { readonly value: unknown; readonly failed?: true };
const refused = (problems: readonly SpecProblem[]): Answer => ({ value: { ok: false, problems }, failed: true });
const problem = (path: string, message: string) => refused([{ path, message }]);

/** A design as a short summary: its room, and each piece by number with what it is, where, its size and how it is dressed. */
function summary(kept: KeptDesign, report: SceneReport) {
  const piece = (w: WardrobeReport) => ({
    piece: w.wardrobe, kind: w.kind, against: w.against, from: w.from, width: w.width, height: w.height, depth: w.depth,
    bays: w.sections.length, fittings: w.sections.reduce((n, s) => n + s.fittings.length, 0),
    finishes: { carcass: w.finishes.carcass, fronts: w.finishes.fronts }, doors: w.fronts && { kind: w.fronts.kind, style: w.fronts.style },
    handle: w.handle && `${w.handle.kind}${w.handle.size ? ' ' + w.handle.size : ''} ${w.handle.finish}`, ...(w.warnings.length ? { warnings: w.warnings } : {}),
  });
  return {
    design: kept.id, revision: kept.revision, shared: kept.shared,
    room: report.room && { height: report.room.height, walls: report.room.walls.map(w => ({ wall: w.wall, length: w.length, openings: w.openings.length })),
      fixtures: report.room.fixtures.length, furnishings: report.room.furnishings.length },
    pieces: report.wardrobes.map(piece),
  };
}

const sceneOf = (document: ProjectDocument) => projectToScene(document) ?? null;
const EMPTY: SceneReport = { reportVersion: 1, room: null, ceilings: [], wardrobes: [] };
/** The summary of a kept design, read with the request's items. */
const summed = (ctx: DesignContext, kept: KeptDesign) => ctx.answering(() => { const scene = sceneOf(kept.document); return summary(kept, scene ? describeScene(scene) : EMPTY); });

async function load(ctx: DesignContext, id: unknown): Promise<KeptDesign | Answer> {
  if (typeof id !== 'string' || !id) return problem('design', 'Give "design": the id start_design gave.');
  const kept = await ctx.store.load(ctx.business, id, ctx.known);
  return kept ?? problem('design', `There is no design "${id}" here: start one with start_design.`);
}
const isAnswer = (value: KeptDesign | Answer): value is Answer => 'value' in value;

/** Builds `spec` as a new design and keeps it. */
async function keep(ctx: DesignContext, spec: unknown): Promise<Answer> {
  const id = keptDesignId(), { result, project } = ctx.answering(() => checkSpecFor(ctx.catalog, spec, { sketch: ctx.sketch, id }));
  if (!result.ok || !project) return refused(result.ok ? [{ path: '', message: 'The design did not build.' }] : result.problems);
  const kept = await ctx.store.create(ctx.business, project, ctx.known);
  return { value: { ok: true, ...summary(kept, result.report), next: `actions {"design":"${kept.id}"} lists what can be done to the room; {"design":"${kept.id}","piece":1} to a piece.` } };
}

export async function startDesign(ctx: DesignContext, args: Readonly<Record<string, unknown>>): Promise<Answer> {
  if (args.spec !== undefined) return keep(ctx, args.spec);
  if (typeof args.template === 'string') return keep(ctx, { specVersion: 1, room: { template: args.template } });
  if (typeof args.from === 'string') {
    let url: URL;
    try { url = new URL(args.from, ctx.origin); } catch { return problem('from', 'Give "from" as the link the person has.'); }
    const session = url.searchParams.get('session');
    if (session) {
      const shared = await ctx.store.openShared(ctx.business, session, ctx.known);
      if (!shared) return problem('from', 'That shared design is private, removed, or another studio\'s.');
      const kept = await ctx.store.create(ctx.business, { ...shared, id: keptDesignId() }, ctx.known);
      return { value: { ok: true, ...summed(ctx, kept) } };
    }
    if (hasDesign(url.hash)) {
      const text = await projectFromLink(url.hash).catch(() => null);
      const document = text === null ? null : ctx.answering(() => { try { return deserializeProject(text, ctx.known); } catch { return null; } });
      if (!document) return problem('from', 'That link is damaged or cut short: ask the person for the whole link.');
      return { value: { ok: true, ...summed(ctx, await ctx.store.create(ctx.business, { ...document, id: keptDesignId() }, ctx.known)) } };
    }
    let spec: unknown;
    try { spec = specFromLink(url.hash); } catch { spec = null; }
    return spec ? keep(ctx, spec) : problem('from', 'That link carries no design.');
  }
  const room = args.room && typeof args.room === 'object' ? args.room : { width: 400, depth: 350, height: 250 };
  return keep(ctx, { specVersion: 1, room });
}

export async function viewDesign(ctx: DesignContext, args: Readonly<Record<string, unknown>>): Promise<Answer> {
  const kept = await load(ctx, args.design);
  if (isAnswer(kept)) return kept;
  const report = ctx.answering(() => { const scene = sceneOf(kept.document); return scene ? describeScene(scene) : null; });
  if (!report) return problem('design', 'The design could not be read.');
  if (args.part === 'room') return { value: { design: kept.id, revision: kept.revision, room: report.room, ceilings: report.ceilings } };
  if (typeof args.piece === 'number') {
    const piece = report.wardrobes[args.piece - 1];
    return piece ? { value: { design: kept.id, revision: kept.revision, ...piece } } : problem('piece', `There is no piece ${args.piece}: the design has ${report.wardrobes.length}.`);
  }
  return { value: summary(kept, report) };
}

export async function designActions(ctx: DesignContext, args: Readonly<Record<string, unknown>>): Promise<Answer> {
  const kept = await load(ctx, args.design);
  if (isAnswer(kept)) return kept;
  const ref = Object.fromEntries((['wall', 'piece', 'bay', 'fitting', 'board', 'door'] as const).filter(k => args[k] !== undefined).map(k => [k, args[k]])) as PartRef;
  const offered = ctx.answering(() => { const scene = sceneOf(kept.document); return scene ? partActions(scene, ref, specOffer(ctx.catalog)) : null; });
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
  let document: ProjectDocument | null;
  if (actions.length === 1 && (actions[0] as AgentAction).do === 'undo') {
    document = await ctx.store.previous(ctx.business, kept.id, kept.revision, ctx.known);
    if (!document) return problem('actions[0]', 'There is nothing to undo: this is the design as it was started.');
  } else {
    const change = changeSpec(actions as AgentAction[]);
    if ('problems' in change) return refused(change.problems);
    const { result, project } = ctx.answering(() => checkSpecFor(ctx.catalog, change.spec, { sketch: ctx.sketch, onto: sceneOf(kept.document) ?? undefined, id: kept.id }));
    if (!result.ok || !project) return refused(result.ok ? [] : result.problems.map(p => actionProblem(p, change.origins)));
    document = project;
  }
  try {
    const saved = await ctx.store.save(ctx.business, { ...document, id: kept.id }, kept.revision, ctx.known);
    return { value: { ok: true, ...summed(ctx, saved) } };
  } catch (error) {
    if (error instanceof KeptDesignConflict) return problem('revision', error.message);
    throw error;
  }
}

export async function checkKept(ctx: DesignContext, args: Readonly<Record<string, unknown>>, currency: InspectCurrency, includePrices: boolean): Promise<Answer> {
  const kept = await load(ctx, args.design);
  if (isAnswer(kept)) return kept;
  const report = ctx.answering(() => { const scene = sceneOf(kept.document); return scene?.wardrobes.length ? engineReport(designInput(scene), currency, { includePrices }) : null; });
  if (!report) return problem('design', 'The design has no piece of furniture to check.');
  return { value: { design: kept.id, revision: kept.revision, ...report } };
}

export async function makeKept(ctx: DesignContext, args: Readonly<Record<string, unknown>>): Promise<Answer> {
  const kept = await load(ctx, args.design);
  if (isAnswer(kept)) return kept;
  return ctx.answering(() => {
    const scene = sceneOf(kept.document);
    if (!scene?.wardrobes.length) return problem('design', 'The design has no piece of furniture to make.');
    if (typeof args.piece === 'number') {
      const piece = scene.wardrobes[args.piece - 1];
      if (!piece) return problem('piece', `There is no piece ${args.piece}: the design has ${scene.wardrobes.length}.`);
      return { value: { design: kept.id, revision: kept.revision, ...makeReport({ ...scene, wardrobes: [piece], activeWardrobe: piece.id }) } };
    }
    return { value: { design: kept.id, revision: kept.revision, ...makeReport(scene) } };
  });
}

export async function shareKept(ctx: DesignContext, args: Readonly<Record<string, unknown>>): Promise<Answer> {
  const kept = await load(ctx, args.design);
  if (isAnswer(kept)) return kept;
  if (!ctx.shareable) {
    // Written with the request's items in reach (the server installs none), then packed into the link.
    const text = ctx.answering(() => serializeProject(kept.document, ctx.known));
    return { value: { ok: true, design: kept.id, link: await projectLink(text, ctx.origin + '/editor/'),
      note: 'Designs are not saved here, so this link carries the whole design. Give it whole: a link cut short does not open.' } };
  }
  try {
    const shared = kept.shared ? kept : await ctx.store.share(ctx.business, kept.id, kept.revision, ctx.known);
    return { value: { ok: true, design: shared.id, link: `${ctx.origin}/editor/?session=${shared.id}` } };
  } catch (error) {
    if (error instanceof KeptDesignConflict) return problem('revision', error.message);
    throw error;
  }
}
