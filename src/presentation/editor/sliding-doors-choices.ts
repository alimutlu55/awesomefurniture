import { doorBuildProblem } from '../../domain/wardrobe/door-build';
import type { CatalogPort } from '../../domain/catalog/catalog-port';
import { findDecor } from '../../domain/materials/decor-catalog';
import { SLIDING_CARRIAGES, offeredSlidingGear, panelLayoutOf, slides, slidingLeafCounts, slidingSetup, slidingProblem, slidingStart } from '../../domain/wardrobe/sliding-doors';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { keptFirst } from './kept-choice';
import type { KnownItems } from '../../domain/catalog/known-items';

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

/** The offered choices, the piece's own first and marked where the business no longer offers it (`keptFirst`). */
const withKept = (offered: readonly SlidingChoice[], current: string | undefined, known: (id: string) => Omit<SlidingChoice, 'kept'>): readonly SlidingChoice[] =>
  keptFirst(offered, current, c => c.key, id => ({ ...known(id), kept: true })).items;

/** The builds, layouts, carriages and glasses a piece's sliding doors may take, the piece's own kept where the business no
 * longer offers it (D3: a saved choice still shows; the commands refuse choosing it again). */
export function slidingChoices(design: EditorDesign, catalog: Pick<CatalogPort, 'offered' | 'known'>, known: KnownItems): SlidingChoices {
  const on = slides(design), setup = slidingSetup(design, known), systems = catalog.offered('sliding-systems').map(e => e.item);
  const builds = catalog.offered('sliding-leaf-builds'), gear = offeredSlidingGear(systems);
  const label = (collection: 'sliding-leaf-builds', id: string) => catalog.known(collection).find(e => e.id === id);
  const build = (id: string) => ({ key: id, name: label('sliding-leaf-builds', id)?.label ?? id, title: label('sliding-leaf-builds', id)?.item.use ?? '' });
  const carriage = (key: string) => { const c = SLIDING_CARRIAGES.find(x => x.key === key); return { key, name: c?.name ?? key, title: c?.use ?? '' }; };
  const layouts = catalog.offered('panel-layouts').map(e => ({ key: e.id, name: e.label.replace(/ panels?$/, ''), title: e.label + ' in every leaf', kept: false, shares: e.item.shares }));
  const leaves = Array.from({ length: setup.leaves }, (_, k) => panelLayoutOf(design, k, layouts, known));
  const glass = catalog.offered('materials').filter(e => e.item.category === 'glass_mirror')
    .map(e => ({ key: e.id, name: e.item.name.replace(/ Glass$/, ''), title: '', kept: false }));
  const used = on ? [...Object.values(design.fronts?.sliding?.decors ?? {}), ...Object.values(design.fronts?.sliding?.panels ?? {}).flatMap(p => p.decors ?? [])] : [];
  const keptGlass = [...new Set(used)].flatMap(id => {
    const sku = id ? findDecor(id, known) : undefined;
    return sku?.category === 'glass_mirror' && !glass.some(g => g.key === id) ? [{ key: sku.id, name: sku.name.replace(/ Glass$/, ''), title: sku.name, kept: true }] : [];
  });
  return {
    offered: !!slidingStart(builds.map(e => e.id), systems),
    builds: withKept(builds.map(e => ({ ...build(e.id), kept: false })), on ? setup.build : undefined, build),
    layouts, layout: leaves.every(l => l === leaves[0]) ? leaves[0] : undefined,
    carriages: withKept(gear.carriages.map(key => ({ ...carriage(key), kept: false })), on ? setup.system.carriage : undefined, carriage),
    threeTracks: slidingLeafCounts(design, known).includes(3) && gear.tracks(setup.system.carriage).includes(3),
    glasses: [...keptGlass, ...glass],
  };
}

/** Check the same starting gear and saved settings the Sliding button will apply. */
export function canStartSliding(design: EditorDesign, catalog: Pick<CatalogPort, 'offered'>, known: KnownItems): boolean {
  const systems = catalog.offered('sliding-systems').map(e => e.item);
  const start = slidingStart(catalog.offered('sliding-leaf-builds').map(e => e.id), systems);
  if (!start) return false;
  const sliding = { ...design.fronts?.sliding, ...start };
  const candidate: EditorDesign = { ...design, doors: design.doors === 'none' ? 'hinged' : design.doors, fronts: { ...design.fronts, sliding } };
  return systems.some(s => s.key === slidingSetup(candidate, known).system.key) && !slidingProblem(candidate, known) && !doorBuildProblem(candidate, known);
}
