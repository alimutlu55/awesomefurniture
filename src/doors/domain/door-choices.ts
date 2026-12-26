/**
 * A piece's doors chosen column by column (Fronts, editor/door-panel.ts): the columns its front has, and for the one chosen
 * each way doors close it: none, one that opens left or right, a pair where one would be too wide, or one over another. A
 * door covers its column from bottom to top with every shelf in it behind it, unless upper and lower are asked for. Each
 * choice is the whole piece's fronts as they become, every other door as it was hung; one that cannot be built is not
 * offered. Reading changes nothing.
 */
import { type DesignFronts, type LeafSettings, MAX_LEAVES } from '../../design/domain/wardrobe/front-settings';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { interiorOf } from '../../furniture/domain/interior/interior';
import { cabinetDoorLeaves, cabinetDoors, doorJoinAcross, doorSpaces, type CabinetDoor, type DoorOpening } from '../../furniture/domain/wardrobe/door-layout';
import { autoLeafCount, type DoorArea } from '../../furniture/domain/wardrobe/door-leaf';
import { doorFit } from '../../furniture/domain/wardrobe/door-fit';
import { doorBuildProblem } from './door-build';
import { partedAtShelves, partedKey, partsAtShelf, planOnShelves } from './door-shelves';
import { coverProblem } from '../../furniture/domain/wardrobe/door-contents';
import { leafWidthProblem, tooWideForDoors } from './door-offers';
import { areaOf, chunks, columns, halves, hang, keptDoor, topOver, type Block, type TopEdge } from './door-plans';
import { doorAt, separateDoor, type DoorShapeResult } from '../../furniture/domain/wardrobe/door-shaping';
import { leafKey, resolveFronts } from '../../furniture/domain/wardrobe/front-styles';
import { slides } from '../../furniture/domain/wardrobe/sliding-doors';

type Design = EditorDesign;
/** Part of the front one choice closes: the spaces one above another, or all a door joined over a partition covers. */
export interface DoorColumn {
  readonly key: string; readonly openings: readonly DoorOpening[]; readonly area: DoorArea;
  readonly top: TopEdge;
}
export type ColumnDoors = 'none' | 'left' | 'right' | 'pair' | 'split';
/** A way to close a column: the fronts it makes of the piece, and whether the piece has them now. */
export interface ColumnChoice { readonly id: ColumnDoors; readonly name: string; readonly doors: Design['doors']; readonly fronts: DesignFronts; readonly inside?: Pick<Design, 'secs' | 'dividers'>; readonly current: boolean }

const NAMES: Readonly<Record<ColumnDoors, string>> = { none: 'No door', left: 'Opens left', right: 'Opens right', pair: '2 doors', split: 'Upper + lower' };
/** What each way to close a column hangs, in words. */
export const COLUMN_DOORS_MEANS: Readonly<Record<ColumnDoors, string>> = {
  none: 'No door: the column is open.', left: 'One door with its hinges on the left, its handle on the right.', right: 'One door with its hinges on the right, its handle on the left.',
  pair: 'Two leaves that meet in the middle, each hinged on its outer side.', split: 'An upper and a lower door, meeting at the board nearest the middle.',
};
const ORDER = Object.keys(NAMES) as ColumnDoors[];
const keyOf = (o: Pick<DoorOpening, 'bay' | 'row'>) => leafKey(o.bay, o.row);
const covers = (spaces: readonly DoorOpening[], o: DoorOpening) => spaces.some(q => keyOf(q) === keyOf(o));
const hungOn = (studioCtx: StudioContext, design: Design, widths: readonly number[]): CabinetDoor[] =>
  design.doors === 'none' ? [] : cabinetDoors(studioCtx, design, widths).filter(d => d.of > 0);
const signature = (doors: readonly (readonly DoorOpening[])[]) => doors.map(d => d.map(keyOf).sort().join('+')).sort().join(' ');

/** How high a column's upper edge is at `x`. */
export function topAt({ top }: Pick<DoorColumn, 'top'>, x: number): number {
  const i = top.findIndex((p, k) => k > 0 && x <= p.x), a = top[Math.max(0, i - 1)]!, b = top[i]!;
  if (i < 0) return top.at(-1)!.y;
  return b.x - a.x < 1e-6 ? Math.max(a.y, b.y) : a.y + (b.y - a.y) * Math.max(0, x - a.x) / (b.x - a.x);
}

/** The columns of the piece's front that take doors, left to right; none on sliding ones, which run across it all. */
export function doorColumns(studioCtx: StudioContext, piece: Design, widths: readonly number[]): DoorColumn[] {
  if (slides(piece)) return [];
  const { design } = partedAtShelves(studioCtx, piece, widths);
  const built = interiorOf(studioCtx, design), across = doorJoinAcross(studioCtx, design), { reveal } = doorFit(studioCtx, design), hung = hungOn(studioCtx, design, widths);
  const runs = columns(doorSpaces(studioCtx, design, widths).filter(o => !coverProblem(studioCtx, design, widths, [o], built)), across);
  // A door joined over more than one column is chosen as what it covers.
  const joined = hung.filter(d => !runs.some(run => d.openings.every(o => covers(run, o)))).map(d => d.openings);
  const rest = runs.flatMap(run => columns(run.filter(o => !joined.some(d => covers(d, o))), across));
  return [...joined, ...rest].map(openings => {
    const lead = [...openings].sort((a, b) => a.bay - b.bay || a.row - b.row)[0]!;
    const area = areaOf(studioCtx, design, openings);
    return { key: keyOf(lead), openings, area, top: topOver(studioCtx, design, area) };
  }).filter(({ openings, area }) => hung.some(d => d.openings.some(o => covers(openings, o)))
    || (!tooWideForDoors(area.x1 - area.x0, reveal) && chunks(studioCtx, design, openings).length > 0))
    .sort((a, b) => a.area.x0 - b.area.x0 || a.area.y0 - b.area.y0);
}

/** The doors `id` hangs on a column, by the spaces each covers; nothing where the column has no such doors. */
function blocksOf(studioCtx: StudioContext, design: Design, { openings }: DoorColumn, id: ColumnDoors): DoorOpening[][] | undefined {
  if (id === 'none') return [];
  const one = columns(openings, doorJoinAcross(studioCtx, design)).length === 1;
  if (id !== 'split') return one ? chunks(studioCtx, design, openings) : [[...openings]];
  if (!one || openings.length < 2) return undefined;
  const [lower, upper] = halves(studioCtx, design, openings).map(half => half.length ? chunks(studioCtx, design, half) : []) as [DoorOpening[][], DoorOpening[][]];
  return lower.length && upper.length ? [...lower, ...upper] : undefined;
}

/** What `id` makes of the column `key`: the piece's fronts as they become, or why they cannot. */
export function columnDoors(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string, id: ColumnDoors): DoorShapeResult {
  return planOnShelves(studioCtx, design, widths, piece => doorsOn(studioCtx, piece, widths, key, id));
}
function doorsOn(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string, id: ColumnDoors): DoorShapeResult {
  const column = doorColumns(studioCtx, design, widths).find(c => c.key === key), blocks = column && blocksOf(studioCtx, design, column, id);
  if (column && !blocks) return { reason: 'There is no board here for an upper and a lower door to meet at.' };
  if (!column || !blocks || (id !== 'none' && !blocks.length)) return { reason: 'There is no space here for a door.' };
  const { leaves: set } = resolveFronts(studioCtx, design), hung = hungOn(studioCtx, design, widths), { reveal } = doorFit(studioCtx, design);
  const others = hung.filter(d => !d.openings.some(o => covers(column.openings, o))).map(d => keptDoor(set, d));
  const width = column.area.x1 - column.area.x0, leaves = id === 'pair' ? MAX_LEAVES : id === 'split' ? autoLeafCount(width, reveal) : 1;
  const wide = blocks.length ? leafWidthProblem(studioCtx, design, width, leaves) : undefined;
  if (wide) return { reason: wide };
  /** A new door looks as the one that was there: its style, handle, hinges and board stay. */
  const made = blocks.map((openings): Block => {
    const was = hung.find(d => d.openings.some(o => covers(openings, o)));
    if (!was) return { openings, kept: { leaves } };
    const { join: _join, type: _type, leaves: _leaves, ...own }: LeafSettings = { ...set[keyOf(was)], ...(was.of === 1 ? set[leafKey(was.bay, was.row, 0)] : {}) };
    return { openings, kept: { ...own, leaves } };
  });
  const shaped = hang(studioCtx, design, widths, [...others, ...made], key + '.0');
  if ('reason' in shaped || !blocks.length) return shaped;
  const fronts = { ...shaped.fronts, leaves: { ...shaped.fronts.leaves } };
  if (id === 'left' || id === 'right') for (const block of blocks) {
    const at = keyOf([...block].sort((a, b) => a.bay - b.bay || a.row - b.row)[0]!) + '.0';
    fronts.leaves[at] = { ...fronts.leaves[at], hinge: id };
  }
  // A fault the piece has already is not this door's.
  const problem = doorBuildProblem(studioCtx, { ...design, doors: shaped.doors, fronts });
  return problem && problem !== doorBuildProblem(studioCtx, design) ? { reason: problem } : { ...shaped, fronts };
}

/** The door under `key` as one door on each space it covers; one too tall over a shelf as an upper and a lower door, each as it was. */
export function separateAt(studioCtx: StudioContext, design: Design, widths: readonly number[], key: string): DoorShapeResult {
  if (!doorAt(studioCtx, design, widths, key)?.openings.some(o => partsAtShelf(studioCtx, design, widths, o))) return separateDoor(studioCtx, design, widths, key);
  const at = partedKey(studioCtx, design, widths, key), space = at.split('.').slice(0, 2).join('.'), column = doorColumns(studioCtx, design, widths).find(c => c.openings.some(o => keyOf(o) === space));
  const split = column && columnDoors(studioCtx, design, widths, column.key, 'split');
  return split && !('reason' in split) ? split : planOnShelves(studioCtx, design, widths, piece => separateDoor(studioCtx, piece, widths, at));
}

/** The ways to close the column `key` that fit it, in one order; one door or a pair by its width, and what hangs there now. */
export function columnChoices(studioCtx: StudioContext, piece: Design, widths: readonly number[], key: string): ColumnChoice[] {
  const { design } = partedAtShelves(studioCtx, piece, widths);
  const column = doorColumns(studioCtx, design, widths).find(c => c.key === key);
  if (!column) return [];
  const there = hungOn(studioCtx, design, widths).filter(d => d.openings.some(o => covers(column.openings, o))), now = signature(there.map(d => d.openings));
  const leaf = there.length ? cabinetDoorLeaves(studioCtx, design, widths).find(l => l.bay === there[0]!.bay && l.row === there[0]!.row) : undefined;
  const width = column.area.x1 - column.area.x0, { reveal } = doorFit(studioCtx, design), one = autoLeafCount(width, reveal) === 1, fits = !tooWideForDoors(width, reveal);
  return ORDER.flatMap((id): ColumnChoice[] => {
    const blocks = blocksOf(studioCtx, design, column, id), same = !!blocks && signature(blocks) === now;
    const current = same && (id === 'none' || id === 'split' || ((leaf?.type ?? 'hinged') === 'hinged' && (id === 'pair' ? leaf?.of === MAX_LEAVES : leaf?.of === 1 && leaf.hinge === id)));
    // What hangs there is shown as it is, wider than a door may be now or not.
    if (current) return [{ id, name: NAMES[id], doors: piece.doors, fronts: piece.fronts ?? {}, current }];
    if (id !== 'none' && (!fits || (id === 'pair' ? one : id !== 'split' && !one))) return [];
    const made = columnDoors(studioCtx, piece, widths, key, id);
    return 'reason' in made ? [] : [{ id, name: NAMES[id], doors: made.doors, fronts: made.fronts, ...(made.inside ? { inside: made.inside } : {}), current }];
  });
}
