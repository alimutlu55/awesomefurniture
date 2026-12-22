import type { EditorCabinet } from '../projects/editor-scene';
import { METHODS } from '../../domain/construction/methods';
import { builtMethodKeys, withMethod } from '../../domain/construction/piece-methods';
import { choiceRefusal } from '../../domain/construction/method-choice';
import { allows } from '../../domain/construction/parameter-limit';
import { TOP_EDGE } from '../../domain/construction/top-edge-methods';
import { cabinetBoards } from '../../domain/drawings/cabinet-boards';
import { familyDefault } from '../../domain/construction/method-registry';
import { furnitureModule } from '../../domain/furniture/furniture';
import { carcassThicknessMm } from '../../domain/make/board-values';
import { constructionOf, isDefaultConstruction } from '../../domain/make/make-construction';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { withTop } from '../../domain/wardrobe/top-change';
import { topReachRefusal } from '../../domain/wardrobe/top-reach';
import { topStocks } from '../../domain/wardrobe/top-stocks';
import { hasOwnTop, savedTop, topThicknessMm } from '../../domain/wardrobe/top-values';
import { createMethodChoices } from './method-commands';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

interface TopOptions {
  checkpoint(): void;
  /** Why the top was not set. */
  refused(reason: string): void;
  active(): EditorCabinet;
  /** Why the piece cannot be so where it stands (its top would run into something), else null. */
  blocked(candidate: EditorCabinet): string | null;
}

/** A change to a piece's top, in millimetres: how thick, how far past the fronts and past the sides, and its edge (a method
 * of the `top-edge` family). Null is as the carcass has it: as thick as its boards, flush in front. */
export interface TopEdit {
  readonly thicknessMm?: number | null | undefined;
  readonly frontMm?: number | null | undefined;
  readonly sideMm?: number | undefined;
  readonly edge?: string | undefined;
}
/** One value a row of the top's settings offers: `mm` for a thickness or a reach (null: as the carcass has it), an edge's
 * method as its `key`. With no `label` it is a length, shown in the person's unit. `says`: the label in full, where it is short.
 * `blocked`: why the piece cannot take it as
 * it is built now. */
export interface TopOption { readonly key: string; readonly mm?: number | null | undefined; readonly label?: string | undefined; readonly says?: string | undefined; readonly chosen: boolean; readonly blocked?: string | undefined }
/** What Legs & top and an agent's spec offer of a piece's top: a row with nothing in it does not apply to the piece. */
export interface TopOffer { readonly thickness: readonly TopOption[]; readonly front: readonly TopOption[]; readonly side: readonly TopOption[]; readonly edge: readonly TopOption[] }

/** The values the rows offer of how far a top may stand out, millimetres; its parameters (make/top-parameters.ts) allow any
 * between their ends, and a studio's own list or range decides what of these it offers. How thick it may be: `topStocks`. */
const REACHES_MM = [10, 20];
const EMPTY: TopOffer = Object.freeze({ thickness: [], front: [], side: [], edge: [] });

/** What the studio lets a piece's top be, and the change that sets it. */
export function createTopChanges({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createTopChanges');
  const { withMethodDefaults } = createMethodChoices({ studioCtx });
  const limitOf = (key: string, design: EditorDesign) => studioCtx.limits.limitFor(studioCtx, key, design);

  /** The piece with the edge `method`; its family's default is saved as nothing. */
  function withEdge(design: EditorDesign, method: string): { design: EditorDesign } | { refusal: string } {
    const offered = studioCtx.offeredMethods(TOP_EDGE.key);
    if (!METHODS.isMethod(TOP_EDGE.key, method) || !offered.some(entry => entry.key === method)) return { refusal: 'This edge is not offered here.' };
    if (method === familyDefault(TOP_EDGE, furnitureModule(design).key)) {
      const { [TOP_EDGE.key]: _edge, ...methods } = design.construction?.methods ?? {};
      return { design: { ...design, construction: { ...constructionOf(design), methods: Object.keys(methods).length ? methods : undefined } } };
    }
    const label = METHODS.method(TOP_EDGE.key, method).label, refusal = choiceRefusal(studioCtx, design, TOP_EDGE.key, method);
    if (refusal) return { refusal: `${label}: ${refusal[0]!.toLowerCase() + refusal.slice(1)}.` };
    const next = withMethodDefaults(withMethod(design, TOP_EDGE.key, method), TOP_EDGE.key, method);
    return cabinetBoards(studioCtx, next).some(b => b.profile) ? { design: next } : { refusal: `${label}: the fronts cover the top's edge here. Let the top stand out over them first.` };
  }

  /** The piece's top as `change` sets it, or why not: the studio's limits first, then what the piece can give. */
  function topChange(design: EditorDesign, change: TopEdit): { design: EditorDesign } | { refusal: string } {
    const carcass = carcassThicknessMm(studioCtx, design), thicknessMm = change.thicknessMm === carcass ? null : change.thicknessMm;
    for (const [key, mm] of [['topThickness', thicknessMm], ['topFrontReach', change.frontMm], ['topSideReach', change.sideMm || undefined]] as const) {
      const refused = mm == null ? undefined : studioCtx.limits.refusal(studioCtx, key, design, mm);
      if (refused) return { refusal: refused.message };
    }
    const next = withTop(studioCtx, design, { ...(thicknessMm === undefined ? {} : { thicknessMm }), ...(change.frontMm === undefined ? {} : { frontMm: change.frontMm }),
      ...(change.sideMm === undefined ? {} : { sideMm: change.sideMm || null }) });
    return 'refusal' in next || change.edge === undefined ? next : withEdge(next.design, change.edge);
  }

  /** What each of the top's rows offers on this piece: the platform's values the studio allows, and the piece's own. */
  function topOffer(design: EditorDesign): TopOffer {
    if (!hasOwnTop(design)) return EMPTY;
    const own = savedTop(design, 'topThicknessMm'), front = savedTop(design, 'topFrontReachMm'), side = savedTop(design, 'topSideReachMm') ?? 0;
    const carcass = carcassThicknessMm(studioCtx, design), sorted = (values: readonly number[]) => [...new Set(values)].sort((a, b) => a - b);
    const allowed = (key: string, values: readonly number[], saved: number | undefined) => {
      const limit = limitOf(key, design);
      return sorted([...(limit.kind === 'list' ? limit.values : values.filter(mm => allows(limit, mm))), ...(saved ? [saved] : [])]);
    };
    const refusal = topReachRefusal(studioCtx, design) ?? undefined, blocked = refusal === undefined ? {} : { blocked: refusal };
    // On a piece with no front over its carcass, level with the fronts is flush: one choice.
    const overlaid = cabinetBoards(studioCtx, design).some(b => (b.stock === 'front' || b.stock === 'door') && b.z1 > design.d + .01);
    const thickness = sorted([carcass, ...topStocks(studioCtx, design), ...(own ? [own] : [])]), fronts = allowed('topFrontReach', REACHES_MM, front);
    const sides = allowed('topSideReach', REACHES_MM, side), built = builtMethodKeys(design)[TOP_EDGE.key];
    const level = overlaid && allows(limitOf('topFrontReach', design), 0) ? [0] : [], shapes = own !== undefined || front !== undefined || side > 0;
    const edges = shapes ? studioCtx.offeredMethods(TOP_EDGE.key) : [];
    return {
      thickness: thickness.map(mm => ({ key: String(mm), mm: mm === carcass ? null : mm, label: `${mm} mm`, chosen: topThicknessMm(studioCtx, design) === mm })),
      front: [{ key: 'flush', mm: null, label: 'None', chosen: front === undefined || front === 0 && !level.length },
        ...[...level, ...fronts].map(mm => ({ key: String(mm), mm, ...(mm ? {} : { label: 'Level', says: 'Level with the fronts' }), chosen: front === mm, ...blocked }))],
      side: [{ key: '0', mm: 0, label: 'None', chosen: !side }, ...sides.map(mm => ({ key: String(mm), mm, chosen: side === mm, ...blocked }))],
      edge: edges.map(method => {
        const set = method.key === built ? undefined : withEdge(design, method.key);
        return { key: method.key, label: method.short ?? method.label, chosen: method.key === built, ...(set && 'refusal' in set ? { blocked: set.refusal } : {}) };
      }),
    };
  }
  return { topChange, topOffer };
}

/** The chosen piece's top (wardrobe/top-change.ts): each change one undo step, refused with the reason and nothing changed. */
export function createTopCommands(studioCtx: StudioContext, { checkpoint, refused, active, blocked }: TopOptions) {
  const { topChange } = createTopChanges({ studioCtx });
  return {
    setTop(change: TopEdit): boolean {
      const cabinet = active(), state = cabinet.state, next = topChange(state, change);
      if ('refusal' in next) { refused(next.refusal); return false; }
      const construction = constructionOf(next.design), saved = isDefaultConstruction(construction) ? undefined : construction;
      const design: EditorDesign = { ...next.design, construction: saved };
      if (JSON.stringify(design) === JSON.stringify({ ...state, construction: state.construction })) return false;
      const wider = topReachOf(design) > topReachOf(state) ? blocked({ ...cabinet, state: { ...state, ...design } }) : null;
      if (wider) { refused(wider); return false; }
      checkpoint();
      Object.assign(state, design);
      if (!saved) delete state.construction;
      return true;
    },
  };
}
const topReachOf = (design: EditorDesign) => savedTop(design, 'topSideReachMm') ?? 0;
