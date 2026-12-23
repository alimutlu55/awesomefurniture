import type { EditorState } from '../../editing/application/projects/editor-scene';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import type { EditorDivider, EditorItem } from '../../design/domain/wardrobe/editor-design';
import { POSSESSION_KEYS } from '../../design/domain/wardrobe/possessions';
import { doorLayoutRefusals } from '../../doors/domain/door-plans';
import { cabinetDoors } from '../../furniture/domain/wardrobe/door-layout';
import { DOOR_LIMITS } from '../../furniture/domain/wardrobe/door-leaf';
import { leafKey } from '../../furniture/domain/wardrobe/front-styles';
import { HINGE_LEAST_EDGE } from '../../furniture/domain/wardrobe/hinge-rules';
import { fitting } from '../../design/domain/wardrobe/fittings';
import { interiorFloorOf } from '../../furniture/domain/wardrobe/carcass';
import { wardrobePanelThickness } from '../../catalogue/domain/make/board-values';
import { createRoomCounter } from './room-for';
import type { StepOffer, StepRun } from './spec-step-types';

/**
 * Doors in two rows on a piece too tall for one (`doors` with the layout `rows`): a shelf board at one height in every
 * bay, then a door under it and one over it. The line is put where the fittings already meet, as high as a door reaches,
 * so what Auto design or an agent set out stays: a fitting that starts at the line gives up the board's thickness.
 */
const LOWEST = .6, CLEAR = 15, SAME = .2;
const r1 = (v: number) => Math.round(v * 10) / 10;
const refuse = (message: string): never => { throw new Error(message); };
const rulesOf = (offer: Pick<StepOffer, 'studioCtx'>, design: EditorState) => createWardrobeGeometry(offer.studioCtx, () => design);

/** A piece whose one door from top to bottom would be too tall to hang. */
export const tallerThanADoor = (design: EditorState): boolean => design.h > DOOR_LIMITS.height;
/** Whether doors hang on it now. */
export const hasDoors = (design: EditorState, offer: Pick<StepOffer, 'studioCtx'>): boolean => cabinetDoors(offer.studioCtx, design, rulesOf(offer, design).widths()).some(d => d.of > 0);

/** Whether a door hangs on it that is too tall to hang. */
export const doorTooTall = (design: EditorState, offer: Pick<StepOffer, 'studioCtx'>): boolean =>
  cabinetDoors(offer.studioCtx, design, rulesOf(offer, design).widths()).some(d => d.of > 0 && Math.min(d.y1, design.h) - d.y0 > DOOR_LIMITS.height + .01);

/** The loose boards of a bay a shelf board with its underside at `under` meets: one already there, those that are part of
 * it (across one side of an upright), the uprights it cuts, one too near it to build. */
function boardsAt(design: EditorState, offer: Pick<StepOffer, 'studioCtx'>, bay: number, under: number, board: number) {
  const width = rulesOf(offer, design).widths()[bay]!, off = (d: EditorDivider) => Math.abs((d.y ?? 0) - under - board / 2), boards = design.dividers.filter(d => d.i === bay);
  const there = boards.some(d => d.orientation === 'horizontal' && off(d) < SAME && (d.x0 ?? 0) < SAME && (d.x1 ?? width) > width - SAME);
  return { there, near: boards.some(d => d.orientation === 'horizontal' && off(d) >= SAME && off(d) < CLEAR), part: there ? [] : boards.filter(d => d.orientation === 'horizontal' && off(d) < SAME),
    uprights: boards.filter(d => d.orientation === 'vertical' && (d.y0 ?? 0) < under + board && (d.want ?? d.y1 ?? 0) > under + SAME) };
}

interface Line { readonly under: number; readonly blocked: readonly string[] }
/** The heights the line could stand at, its underside above the inside floor, the highest first, each with what is in its way. */
function lines(design: EditorState, offer: Pick<StepOffer, 'studioCtx'>, board: number): { readonly found: readonly Line[]; readonly from: number; readonly to: number } {
  const rules = rulesOf(offer, design), floor = interiorFloorOf(offer.studioCtx, design), bays = Array.from({ length: design.n }, (_, i) => i);
  const inside = Math.min(...bays.map(i => rules.ih(i))), layouts = bays.map(i => rules.computeLayout(i)), boards = design.dividers ?? [];
  // A door reaches from under the inside floor to the middle of the board; the one over it is long enough for two hinges.
  const to = r1(Math.min(DOOR_LIMITS.height - floor - board, inside - board - Math.max(CLEAR, HINGE_LEAST_EDGE))), from = r1(Math.max(inside * LOWEST, design.h - DOOR_LIMITS.height));
  const heights = [...new Set([to, ...layouts.flat().flatMap(q => [r1(q.relY0), r1(q.relY1), r1(q.relY1 - board)]), ...boards.filter(d => d.orientation === 'horizontal').map(d => r1((d.y ?? 0) - board / 2))])];
  const found = heights.filter(v => v >= from && v <= to).sort((a, b) => b - a).map(under => ({ under, blocked: bays.flatMap(i => {
    const at = boardsAt(design, offer, i, under, board);
    if (at.there) return [];
    const through = layouts[i]!.findIndex(q => q.relY0 < under - SAME && q.relY1 > under + board + SAME), stands = layouts[i]![through];
    if (stands) return [`In bay ${i + 1} the ${fitting(design.secs[i]![through]!.k)?.name.toLowerCase() ?? 'fitting'} (fitting ${through + 1}) stands from ${r1(stands.relY0)} to ${r1(stands.relY1)}, through the line.`];
    return !at.near ? [] : [`In bay ${i + 1} a loose board is in the line's way.`];
  }) }));
  return { found, from, to };
}

/** A shelf board across a bay with its underside at `under`: what starts or ends at the line gives up the board's thickness
 * and stays where it is otherwise, and an upright that goes through is cut there, one part under it and one over it. */
function boardAcross({ design, offer }: StepRun, bay: number, under: number, board: number): void {
  const rules = rulesOf(offer, design), over = r1(under + board), width = rules.widths()[bay]!, items = design.secs[bay]!, name = (item: EditorItem) => fitting(item.k)?.name.toLowerCase() ?? 'fitting';
  for (const [j, q] of rules.computeLayout(bay).map(q => ({ ...q })).entries()) {
    const item = items[j]!, h = q.relY0 >= over - .01 ? q.h : q.relY0 >= under - SAME ? q.relY1 - over : Math.min(q.h, under - q.relY0);
    if (h < q.h - SAME && h < rules.effectiveMin(item.k) - .01) {
      refuse(`The ${name(item)} in bay ${bay + 1}, from ${r1(q.relY0)} to ${r1(q.relY1)}, is as low as it goes: it has no ${r1(q.h - h)} cm to give a shelf board at ${r1(under + board / 2)}.`);
    }
    item.h = h;
    // What stands on the line and higher is kept at its height, whatever gives way under it.
    if (q.relY0 >= under - SAME) Object.assign(item, { x: q.x0, y: Math.max(q.relY0, over) });
  }
  const { uprights, part } = boardsAt(design, offer, bay, under, board);
  design.dividers = [...design.dividers.filter(d => !uprights.includes(d) && !part.includes(d)),
    { i: bay, orientation: 'horizontal', x0: 0, x1: width, y: r1(under + board / 2), area: { x0: 0, x1: width, y0: 0, y1: rules.ih(bay) } },
    ...uprights.flatMap(({ want, ...d }) => {
      const { id: _id, ...upper } = d;
      return [...((d.y0 ?? 0) < under - SAME ? [{ ...d, y1: under }] : []), { ...upper, y0: over, ...(want === undefined ? {} : { want }) }];
    })];
  if (!rules.sectionLayoutValid(bay) || !design.dividers.every((d, k) => d.i !== bay || rules.dividerValid(d, k))) refuse(`What stands in bay ${bay + 1} leaves no room for a shelf board at ${r1(under + board / 2)}.`);
}

/** One door over all a bay has under the line, and one over all it has above it, whatever other boards or uprights part them. */
function doorPerHalf({ design, commands, offer }: StepRun, line: number): void {
  const widths = rulesOf(offer, design).widths(), hung = (bay: number) => cabinetDoors(offer.studioCtx, design, widths).filter(d => d.bay === bay && d.of > 0);
  for (let bay = 0; bay < design.n; bay++) {
    for (const upper of [false, true]) {
      const doors = hung(bay), spaces = doors.flatMap(d => [...d.openings]).filter(o => (o.y0 > line) === upper).sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0), first = spaces[0];
      if (!first || doors.some(d => d.openings.length === spaces.length && spaces.every(o => d.openings.some(q => q.row === o.row)))) continue;
      const last = [...spaces].sort((a, b) => b.x1 - a.x1 || b.y1 - a.y1)[0]!;
      commands.doorAcross(leafKey(first.bay, first.row), leafKey(last.bay, last.row));
    }
  }
}

/** Where each bay could take the line, in words ("Bay 1 takes it at 180, bay 2 at 170 or 220 to 226.6."); undefined when a
 * bay takes it nowhere, whose fitting is said instead. */
function takenAt(design: EditorState, offer: Pick<StepOffer, 'studioCtx'>, from: number, to: number, board: number): string | undefined {
  const rules = rulesOf(offer, design), bays = Array.from({ length: design.n }, (_, i) => {
    const layout = rules.computeLayout(i), free = (v: number) => !layout.some(q => q.relY0 < v - SAME && q.relY1 > v + board + SAME), spans: [number, number][] = [];
    for (const v of [...new Set([from, to, ...layout.flatMap(q => [r1(q.relY0), r1(q.relY1)])])].filter(v => v >= from && v <= to && free(v)).sort((a, b) => a - b)) {
      const last = spans.at(-1);
      if (last && free((last[1] + v) / 2)) last[1] = v; else spans.push([v, v]);
    }
    return spans.map(([a, b]) => b - a < 1 ? `${a}` : `${a} to ${b}`).join(' or ');
  });
  return bays.every(Boolean) ? `Bay ${bays.map((at, i) => i ? `bay ${i + 1} at ${at}` : `1 takes it at ${at}`).join(', ')}.` : undefined;
}

/** The piece with the line at one height: its boards, then its two rows of doors; or why not. */
function hungAt(step: StepRun, under: number, board: number): string | undefined {
  const { design, commands, offer } = step;
  try {
    for (let bay = 0; bay < design.n; bay++) if (!boardsAt(design, offer, bay, under, board).there) boardAcross(step, bay, under, board);
  } catch (error) { return (error as Error).message; }
  commands.layOutDoors('bay');
  if (!hasDoors(design, offer)) return doorLayoutRefusals(offer.studioCtx, design, rulesOf(offer, design).widths()).bay ?? 'No doors hang on it.';
  doorPerHalf(step, interiorFloorOf(offer.studioCtx, design) + under);
  return undefined;
}

/** A shelf board at one height in every bay and two rows of doors, or refused with what is in the way: the highest line
 * that closes every bay and loses nothing the piece holds, else the one that comes nearest to it. */
export function hangInRows(step: StepRun): void {
  const { design, offer } = step, { studioCtx } = offer, board = wardrobePanelThickness(studioCtx, design), { found, from, to } = lines(design, offer, board);
  const { countRoom } = createRoomCounter({ studioCtx }), before = structuredClone(design), held = countRoom(before).roomFor ?? {};
  const put = (state: EditorState) => { for (const key of Object.keys(design)) delete (design as unknown as Record<string, unknown>)[key]; Object.assign(design, structuredClone(state)); };
  let best: { state: EditorState; short: number } | undefined, why: string | undefined;
  for (const { under } of found.filter(l => !l.blocked.length)) {
    put(before);
    const refused = hungAt(step, under, board);
    if (refused) { why ??= refused; continue; }
    const holds = countRoom(design).roomFor ?? {}, lost = POSSESSION_KEYS.reduce((sum, key) => sum + Math.max(0, (held[key] ?? 0) - (holds[key] ?? 0)), 0);
    const short = cabinetDoors(studioCtx, design, rulesOf(offer, design).widths()).filter(d => d.of === 0).length * 1000 + lost;
    if (!best || short < best.short) best = { state: structuredClone(design), short };
    if (!short) break;
  }
  put(best?.state ?? before);
  if (best) return;
  const nearest = [...found].sort((a, b) => a.blocked.length - b.blocked.length)[0]?.blocked[0] ?? 'There is no room for one.';
  refuse(`Two rows of doors need a shelf board at one height in every bay, ${from} to ${to} cm above the inside floor. ${why ?? takenAt(design, offer, from, to, board) ?? nearest}`
    + ' Let every bay have two fittings meet at one height there (fitting-height, move-fitting).');
}
