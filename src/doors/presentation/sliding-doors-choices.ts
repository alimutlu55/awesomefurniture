import { doorBuildProblem } from '../domain/door-build';
import { findDecor } from '../../catalogue/domain/materials/decor-catalog';
import { SLIDING_CARRIAGES, SLIDING_LIMITS, offeredSlidingGear, panelLayoutOf, slides, slidingLeafCounts, slidingSetup, slidingProblem, slidingStart } from '../../furniture/domain/wardrobe/sliding-doors';
import { pulloutNotice, slidingAccess } from '../../furniture/domain/geometry/wardrobe-rules/sliding-access';
import { depthForHangers } from '../../furniture/domain/wardrobe/interior-values';
import { hasTrait } from '../../design/domain/wardrobe/fittings';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { keptFirst } from '../../kit/presentation/kept-choice';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

/** One card or button of the sliding panel: its id, its name, what its title says, and whether it is the piece's own
 * choice that the business no longer offers (`kept`: shown first, chosen, never offered again). */
export interface SlidingChoice { readonly key: string; readonly name: string; readonly title: string; readonly kept: boolean }
/** What the sliding panel offers a piece under a business's catalog (B83). */
export interface SlidingChoices {
  /** The business offers sliding doors (`slidingStart`): else the Sliding card is not offered on a piece without them. */
  readonly offered: boolean;
  readonly builds: readonly SlidingChoice[];
  /** The offered split-panel layouts, each with its transom shares for its picture. */
  readonly layouts: readonly (SlidingChoice & { readonly shares: readonly number[] })[];
  /** The layout every leaf is split as, when they share one the business offers. */
  readonly layout: string | undefined;
  readonly carriages: readonly SlidingChoice[];
  /** Three tracks can be chosen: the front takes three leaves and the carriage has an offered three-track system. */
  readonly threeTracks: boolean;
  /** The swatches after "Front": the offered glasses and mirrors, after any the piece's leaves keep. */
  readonly glasses: readonly SlidingChoice[];
}

/** What stands between a piece and sliding doors: nothing, a depth it would need (cm), or a `problem` no depth mends. */
export interface SlidingStart { readonly offered: boolean; readonly depth?: number; readonly problem?: string }
const hangsSideways = (design: EditorDesign) => design.secs.slice(0, design.n).some(items => items.some(it => hasTrait(it.k, 'hanging') && !it.front));

/** The offered choices, the piece's own first and marked where the business no longer offers it (`keptFirst`). */
const withKept = (offered: readonly SlidingChoice[], current: string | undefined, lookUp: (id: string) => Omit<SlidingChoice, 'kept'>): readonly SlidingChoice[] =>
  keptFirst(offered, current, c => c.key, id => ({ ...lookUp(id), kept: true })).items;

/** The sliding door choices the studio offers. */
export function createSlidingDoorsChoices({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSlidingDoorsChoices');

  /** The builds, layouts, carriages and glasses a piece's sliding doors may take, the piece's own kept where the business no
   * longer offers it (D3: a saved choice still shows; the commands refuse choosing it again). */
  function slidingChoices(design: EditorDesign): SlidingChoices {
    const on = slides(design), setup = slidingSetup(studioCtx, design), systems = studioCtx.offered('sliding-systems').map(e => e.item);
    const builds = studioCtx.offered('sliding-leaf-builds'), gear = offeredSlidingGear(systems);
    const label = (collection: 'sliding-leaf-builds', id: string) => studioCtx.all(collection).find(e => e.id === id);
    const build = (id: string) => ({ key: id, name: label('sliding-leaf-builds', id)?.label ?? id, title: label('sliding-leaf-builds', id)?.item.use ?? '' });
    const carriage = (key: string) => { const c = SLIDING_CARRIAGES.find(x => x.key === key); return { key, name: c?.name ?? key, title: c?.use ?? '' }; };
    const layouts = studioCtx.offered('panel-layouts').map(e => ({ key: e.id, name: e.label.replace(/ panels?$/, ''), title: e.label + ' in every leaf', kept: false, shares: e.item.shares }));
    const leaves = Array.from({ length: setup.leaves }, (_, k) => panelLayoutOf(studioCtx, design, k, layouts));
    const glass = studioCtx.offered('materials').filter(e => e.item.category === 'glass_mirror')
      .map(e => ({ key: e.id, name: e.item.name.replace(/ Glass$/, ''), title: '', kept: false }));
    const used = on ? [...Object.values(design.fronts?.sliding?.decors ?? {}), ...Object.values(design.fronts?.sliding?.panels ?? {}).flatMap(p => p.decors ?? [])] : [];
    const keptGlass = [...new Set(used)].flatMap(id => {
      const sku = id ? findDecor(studioCtx, id) : undefined;
      return sku?.category === 'glass_mirror' && !glass.some(g => g.key === id) ? [{ key: sku.id, name: sku.name.replace(/ Glass$/, ''), title: sku.name, kept: true }] : [];
    });
    return {
      offered: !!slidingStart(builds.map(e => e.id), systems),
      builds: withKept(builds.map(e => ({ ...build(e.id), kept: false })), on ? setup.build : undefined, build),
      layouts, layout: leaves.every(l => l === leaves[0]) ? leaves[0] : undefined,
      carriages: withKept(gear.carriages.map(key => ({ ...carriage(key), kept: false })), on ? setup.system.carriage : undefined, carriage),
      threeTracks: slidingLeafCounts(studioCtx, design).includes(3) && gear.tracks(setup.system.carriage).includes(3),
      glasses: [...keptGlass, ...glass],
    };
  }

  /** Whether the Sliding button's starting gear and the saved settings go on this piece; else why not, and the depth that is
   * all it takes, where it is. `offered` false: the business has no sliding doors to start with. */
  function slidingStartOf(design: EditorDesign): SlidingStart {
    const systems = studioCtx.offered('sliding-systems').map(e => e.item);
    const start = slidingStart(studioCtx.offered('sliding-leaf-builds').map(e => e.id), systems);
    if (!start) return { offered: false };
    const sliding = { ...design.fronts?.sliding, ...start };
    const candidate: EditorDesign = { ...design, doors: design.doors === 'none' ? 'hinged' : design.doors, fronts: { ...design.fronts, sliding } };
    if (!systems.some(s => s.key === slidingSetup(studioCtx, candidate).system.key)) return { offered: false };
    const problemOf = (piece: EditorDesign) => slidingProblem(studioCtx, piece) ?? doorBuildProblem(studioCtx, piece);
    const problem = problemOf(candidate);
    if (!problem) return { offered: true };
    const depth = Math.max(SLIDING_LIMITS.depth, hangsSideways(candidate) ? depthForHangers(studioCtx, candidate) : 0);
    if (depth > candidate.d && !problemOf({ ...candidate, d: depth })) return { offered: true, depth };
    // What the doors would keep shut is said as the doors themselves say it (syncAccess).
    const shut = slidingProblem(studioCtx, candidate) ? undefined : slidingAccess(studioCtx, candidate)?.pullouts.find(p => !p.opens);
    return { offered: true, problem: shut ? pulloutNotice(shut) : problem };
  }
  const canStartSliding = (design: EditorDesign): boolean => { const { offered, problem, depth } = slidingStartOf(design); return offered && !problem && !depth; };
  return { slidingChoices, slidingStartOf, canStartSliding };
}
