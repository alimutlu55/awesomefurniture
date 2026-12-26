/**
 * A cabinet's doors planned in one go: a layout for the whole piece (no doors, one per bay, top and bottom, lower only,
 * one per space), or one door dragged over a rectangle of spaces. Each returns the fronts as they become, every space
 * left open unless a door is planned over it (`openByDefault`), or why the change cannot be made.
 */
import type { LeafSettings } from '../../design/domain/wardrobe/front-settings';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { doorSpaces, cabinetDoors, doorJoinAcross, type CabinetDoor, type DoorOpening } from '../../furniture/domain/wardrobe/door-layout';
import { autoLeafCount, doorHigh, type DoorArea } from '../../furniture/domain/wardrobe/door-leaf';
import { doorFit } from '../../furniture/domain/wardrobe/door-fit';
import { groupOf, groupOpenings, joinsWithin, neighbourOpening } from '../../furniture/domain/wardrobe/door-groups';
import { coverProblem } from '../../furniture/domain/wardrobe/door-contents';
import { doorsHung, look, noDoorProblem, sagProblem, shortProblem, sizeProblem, type DoorShapeResult } from '../../furniture/domain/wardrobe/door-shaping';
import { leafKey, parseLeafKey, resolveFronts } from '../../furniture/domain/wardrobe/front-styles';
import { doorBuildProblem } from './door-build';
import { partedAtShelves, planOnShelves, withDoors } from './door-shelves';
import { outerPolyline, resolveShape } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { interiorOf } from '../../furniture/domain/interior/interior';
import { hasTrait } from '../../design/domain/wardrobe/fittings';

import type { StudioContext } from '../../catalogue/domain/studio-context';
type Design = EditorDesign;
type Leaves = Record<string, LeafSettings>;
/** One door to hang: the spaces it covers, and when it is an existing door kept as it was, its own settings. */
export interface Block { readonly openings: readonly DoorOpening[]; readonly kept?: LeafSettings }

const first = (a: DoorOpening, b: DoorOpening) => a.bay - b.bay || a.row - b.row;

/** The fronts with exactly these doors. Every space keeps its look (hinge kind, decor); a new door takes its first
 * space's and is hung with the leaves its width needs; a kept door keeps its count, hinge side and leaves' own settings. */
export function hang(studioCtx: StudioContext, design: Design, widths: readonly number[], blocks: readonly Block[], key = ''): DoorShapeResult {
    const before = resolveFronts(studioCtx, design).leaves, leaves: Leaves = {}, reveal = doorFit(studioCtx, design).reveal, across = doorJoinAcross(studioCtx, design);
    const keptLeads = new Set(blocks.filter(b => b.kept).map(b => leafKey([...b.openings].sort(first)[0]!.bay, [...b.openings].sort(first)[0]!.row)));
    for (const [k, set] of Object.entries(before)) {
        const at = parseLeafKey(k);
        if (at?.leaf !== undefined) { if (keptLeads.has(leafKey(at.bay, at.row))) leaves[k] = set; continue; }
        const own = look(set);
        if (Object.keys(own).length) leaves[k] = own;
    }
    for (const block of blocks) {
        const members = [...block.openings].sort(first), lead = members[0]!, k = leafKey(lead.bay, lead.row);
        for (const o of members) {
            const join = joinsWithin(members, o, across);
            if (join.length) leaves[leafKey(o.bay, o.row)] = { ...leaves[leafKey(o.bay, o.row)], join };
        }
        const width = Math.max(...members.map(o => o.x1)) - Math.min(...members.map(o => o.x0));
        leaves[k] = { ...leaves[k], ...block.kept, leaves: block.kept?.leaves ?? autoLeafCount(width, reveal) };
        const join = members.length > 1 ? joinsWithin(members, lead, across) : [];
        if (join.length) leaves[k] = { ...leaves[k]!, join };
    }
    const { sliding: _sliding, ...settings } = design.fronts ?? {};
    const fronts = { ...settings, leaves, openByDefault: true };
    const groups = groupOpenings(doorSpaces(studioCtx, design, widths), leaves, across);
    if (blocks.some(b => groupOf(groups, b.openings[0]!.bay, b.openings[0]!.row)?.openings.length !== b.openings.length))
        return { reason: 'A door covers a rectangle of spaces side by side or one above another.' };
    return { fronts, doors: blocks.length ? doorsHung(studioCtx, design) : 'none', key };
}

/** The spaces of one column (a bay, or part of one between partitions), bottom to top, split where two do not meet
 * across a single board. */
export function columns(openings: readonly DoorOpening[], across?: number): DoorOpening[][] {
    const result: DoorOpening[][] = [];
    for (const o of [...openings].sort((a, b) => a.bay - b.bay || a.x0 - b.x0 || a.y0 - b.y0)) {
        const run = result.find(r => r[r.length - 1] === neighbourOpening(openings, o, 'down', across));
        if (run) run.push(o);
        else result.push([o]);
    }
    return result;
}
/** Partition only at real boards. Maximise covered height, then minimise the
 * number of doors, then their squared heights (equal heights win a tie). */
export function chunks(studioCtx: StudioContext, design: Design, run: readonly DoorOpening[]): DoorOpening[][] {
    type Plan = { covered: number; square: number; blocks: DoorOpening[][] };
    const best: Plan[] = [{ covered: 0, square: 0, blocks: [] }];
    for (let end = 1; end <= run.length; end++) {
        let winner = best[end - 1]!, clear = 0;
        const top = doorHigh(studioCtx, design, run[end - 1]!);
        for (let start = end - 1; start >= 0; start--) {
            const bottom = run[start]!, edges = [bottom, run[end - 1]!];
            if (sagProblem(studioCtx, design, edges)) break;
            clear += doorHigh(studioCtx, design, bottom) - bottom.y0;
            if (shortProblem(studioCtx, design, edges)) continue;
            const prev = best[start]!, covered = prev.covered + clear, square = prev.square + (top - bottom.y0) ** 2;
            const fewer = prev.blocks.length + 1 - winner.blocks.length;
            if (covered > winner.covered + 1e-6 || (Math.abs(covered - winner.covered) < 1e-6
                && (fewer < 0 || (fewer === 0 && square < winner.square)))) {
                winner = { covered, square, blocks: [...prev.blocks, run.slice(start, end)] };
            }
        }
        best.push(winner);
    }
    return best[run.length]!.blocks;
}
/** A column split in two at the board nearest its middle: the spaces below it and above it. */
export function halves(studioCtx: StudioContext, design: Design, run: readonly DoorOpening[]): [DoorOpening[], DoorOpening[]] {
    if (run.length < 2) return (run[0]!.y0 + doorHigh(studioCtx, design, run[0]!)) / 2 <= design.h / 2 ? [[...run], []] : [[], [...run]];
    const mid = (run[0]!.y0 + doorHigh(studioCtx, design, run[run.length - 1]!)) / 2;
    let at = 1;
    for (let i = 2; i < run.length; i++) if (Math.abs(run[i]!.y0 - mid) < Math.abs(run[at]!.y0 - mid)) at = i;
    return [run.slice(0, at), run.slice(at)];
}

export type DoorLayoutId = 'none' | 'bay' | 'split' | 'lower' | 'space';
const LAYOUTS: readonly { readonly id: DoorLayoutId; readonly name: string; readonly means: string; readonly plan: (studioCtx: StudioContext, design: Design, runs: DoorOpening[][]) => DoorOpening[][] }[] = [
    { id: 'none', name: 'No doors', means: 'No doors: every space is open.', plan: () => [] },
    { id: 'bay', name: '1 per bay', means: 'One door (or a pair) over each bay from bottom to top, its shelves behind it.', plan: (_studioCtx, _design, runs) => runs },
    { id: 'split', name: 'Top & bottom', means: 'An upper and a lower door on each bay, meeting at the board nearest its middle.', plan: (studioCtx, design, runs) => runs.flatMap(run => halves(studioCtx, design, run).filter(h => h.length)) },
    { id: 'lower', name: 'Lower only', means: 'A door on the lower part of each bay, up to the board nearest its middle; the upper part stays open.', plan: (studioCtx, design, runs) => runs.map(run => halves(studioCtx, design, run)[0]) },
    { id: 'space', name: '1 per space', means: 'A door of its own on every space between two boards.', plan: (_studioCtx, _design, runs) => runs.flat().map(o => [o]) },
];

/** What each layout hangs, in words. */
export const DOOR_LAYOUT_MEANS = Object.fromEntries(LAYOUTS.map(l => [l.id, l.means])) as Readonly<Record<DoorLayoutId, string>>;

/** A layout offered for a cabinet: its doors' outlines, and whether the cabinet has these doors now. */
export interface DoorLayoutOption { readonly id: DoorLayoutId; readonly name: string; readonly doors: readonly DoorArea[]; readonly current: boolean }
export const areaOf = (studioCtx: StudioContext, design: Design, members: readonly DoorOpening[]): DoorArea => ({ x0: Math.min(...members.map(o => o.x0)),
    x1: Math.max(...members.map(o => o.x1)), y0: Math.min(...members.map(o => o.y0)), y1: Math.max(...members.map(o => doorHigh(studioCtx, design, o))) });
/** The upper edge of a front, left to right: level, or the piece's own top where that slopes or steps down into it. */
export type TopEdge = readonly { readonly x: number; readonly y: number }[];
/** The upper edge of `area`, never over the piece's own top. */
export function topOver(studioCtx: StudioContext, design: Design, { x0, x1, y1 }: DoorArea): TopEdge {
  const line = outerPolyline(resolveShape(studioCtx, design), x0, x1, wardrobePanelThickness(studioCtx, design));
  return line.flatMap((p, i) => {
    const q = line[i + 1], at = { x: p.x, y: Math.min(p.y, y1) };
    // Where the piece's top passes the area's own upper edge, the edge turns.
    return q && (p.y - y1) * (q.y - y1) < 0 ? [at, { x: p.x + (q.x - p.x) * (y1 - p.y) / (q.y - p.y), y: y1 }] : [at];
  });
}
const signature = (blocks: readonly (readonly DoorOpening[])[]) => blocks.map(b => b.map(o => leafKey(o.bay, o.row)).sort().join('+')).sort().join(' ');

/** A layout's doors on this cabinet: the doors it plans, less any over spaces that take no door (a drawer's own front
 * closes them, or a door there would be too short for its hinges: door-shaping.ts noDoorProblem). Those are left open. */
function planned(studioCtx: StudioContext, design: Design, widths: readonly number[], layout: typeof LAYOUTS[number]): DoorOpening[][] {
    if (layout.id === 'none') return [];
    const built = interiorOf(studioCtx, design), across = doorJoinAcross(studioCtx, design);
    // Pick the lower half on the original column. Removing drawer faces first
    // would move the split up the cabinet and close the wrong compartment.
    const runs = layout.plan(studioCtx, design, columns(doorSpaces(studioCtx, design, widths), across));
    return runs.flatMap(run => {
        const spaces = run.filter(o => !coverProblem(studioCtx, design, widths, [o], built));
        return columns(spaces, across).flatMap(part => chunks(studioCtx, design, part));
    });
}

function trial(studioCtx: StudioContext, design: Design, widths: readonly number[], blocks: DoorOpening[][]): DoorShapeResult {
    const result = hang(studioCtx, design, widths, blocks.map(openings => ({ openings })));
    if ('reason' in result || !blocks.length) return result;
    const reason = doorBuildProblem(studioCtx, { ...design, doors: result.doors, fronts: result.fronts });
    return reason ? { reason } : result;
}

/** Whether the piece has no space a door could close: its fittings' own fronts (drawers, appliances) close it all. */
export const takesNoDoors = (studioCtx: StudioContext, design: Design, widths: readonly number[]): boolean => doorSpaces(studioCtx, design, widths).length === 0;

/** Whether the piece has hinged or glass doors to show: hung now, or kept under its sliding ones from before them. */
const hasHungDoors = ({ doors, fronts }: Design) => doors !== 'none' && (!fronts?.sliding || !!fronts.openByDefault
    || Object.values(fronts.leaves ?? {}).some(l => l?.leaves !== undefined || l?.join !== undefined));

/**
 * What the Hinged and Glass buttons make of the piece's fronts: the doors it has stay as they are hung; one without any,
 * or with sliding doors alone, gets them over each opening. Why, when none goes on.
 */
export function doorsOfKind(studioCtx: StudioContext, design: Design, widths: readonly number[], kind: 'glass' | 'hinged'): DoorShapeResult {
    if (!hasHungDoors(design)) return doorsEverywhere(studioCtx, design, widths, kind);
    const { sliding: _tracks, ...fronts } = design.fronts ?? {};
    return { fronts, doors: kind, key: '' };
}

/**
 * The doors of `kind` the Hinged and Glass buttons put on a piece without any: one over each opening with all the shelves in
 * it, as the "1 per bay" layout and the plus on the piece hang them, never one for each room between two shelves. Spaces
 * that take no door (a drawer's own front, too wide, too short to hinge) stay open. Why, when none takes one.
 */
export function doorsEverywhere(studioCtx: StudioContext, design: Design, widths: readonly number[], kind: 'glass' | 'hinged'): DoorShapeResult {
    const { sliding: _tracks, ...settings } = design.fronts ?? {}, base: Design = { ...design, doors: 'none', fronts: settings };
    return planOnShelves(studioCtx, base, widths, piece => {
        const blocks = planned(studioCtx, piece, widths, LAYOUTS.find(l => l.id === 'bay')!);
        if (!blocks.length) return { reason: noDoorProblem(studioCtx, piece, widths, doorSpaces(studioCtx, piece, widths)) ?? 'No space here takes a door.' };
        const made = hang(studioCtx, piece, widths, blocks.map(openings => ({ openings })));
        return 'reason' in made ? made : { ...made, doors: kind };
    });
}

/**
 * Why hinged or glass doors cannot be hung on the piece, in words for the person; nothing when they can. The Hinged
 * and Glass buttons keep existing groups and replace sliding tracks. Glass is not hung over a built-in appliance: its
 * door is the appliance's own panel.
 */
export function hangDoorsProblem(studioCtx: StudioContext, design: Design, widths: readonly number[], doors: 'glass' | 'hinged'): string | undefined {
    if (takesNoDoors(studioCtx, design, widths)) return 'Its drawers and appliances close this piece with their own fronts.';
    if (doors === 'glass' && design.secs.some(bay => bay.some(it => hasTrait(it.k, 'appliance')))) return 'A piece with a built-in appliance takes no glass doors.';
    const { sliding: _tracks, ...settings } = design.fronts ?? {};
    const base = { ...design, fronts: settings }, made = doorsOfKind(studioCtx, design, widths, doors);
    if ('reason' in made) return made.reason;
    const candidate = { ...withDoors(base, made), doors };
    if (!cabinetDoors(studioCtx, candidate, widths).some(d => d.of > 0)) return noDoorProblem(studioCtx, base, widths, doorSpaces(studioCtx, base, widths)) ?? 'No space here takes a door.';
    // What the build check finds is a workshop's word for it: said after the plain one.
    const built = doorBuildProblem(studioCtx, candidate);
    return built ? 'These doors cannot be built on this piece as it is (' + built.replace(/\.$/, '') + ').' : undefined;
}
export const canHangDoors = (studioCtx: StudioContext, design: Design, widths: readonly number[], doors: 'glass' | 'hinged'): boolean => !hangDoorsProblem(studioCtx, design, widths, doors);

const doorsNow = (studioCtx: StudioContext, design: Design, widths: readonly number[]) =>
    signature(cabinetDoors(studioCtx, design, widths).filter(d => d.of > 0).map(d => [...d.openings]));
const option = (studioCtx: StudioContext, design: Design, layout: typeof LAYOUTS[number], blocks: readonly DoorOpening[][], current: boolean): DoorLayoutOption =>
    ({ id: layout.id, name: layout.name, doors: blocks.map(b => areaOf(studioCtx, design, b)), current });

/** The layouts that give this cabinet different doors, in order, each listed once (the first of any that match). */
export function doorLayouts(studioCtx: StudioContext, piece: Design, widths: readonly number[]): DoorLayoutOption[] {
    const { design } = partedAtShelves(studioCtx, piece, widths), seen = new Set<string>(), now = doorsNow(studioCtx, design, widths);
    return LAYOUTS.flatMap(layout => {
        const blocks = planned(studioCtx, design, widths, layout), sig = signature(blocks);
        if (seen.has(sig)) return [];
        if ('reason' in trial(studioCtx, design, widths, blocks)) return [];
        seen.add(sig);
        return [option(studioCtx, design, layout, blocks, sig === now)];
    });
}
/** The one of `doorLayouts` with this id, if it is among them. Only it is proved, and those before it that give the same
 * doors: a proof takes the whole of Make, and whoever asks for one layout has no use for the others'. */
export function doorLayout(studioCtx: StudioContext, piece: Design, widths: readonly number[], id: string): DoorLayoutOption | undefined {
    const at = LAYOUTS.findIndex(l => l.id === id);
    if (at < 0) return undefined;
    const { design } = partedAtShelves(studioCtx, piece, widths);
    const plans = LAYOUTS.slice(0, at + 1).map(layout => planned(studioCtx, design, widths, layout)), blocks = plans[at]!, sig = signature(blocks);
    const offered = plans.find(plan => signature(plan) === sig && !('reason' in trial(studioCtx, design, widths, plan)));
    return offered === blocks ? option(studioCtx, design, LAYOUTS[at]!, blocks, sig === doorsNow(studioCtx, design, widths)) : undefined;
}

/** Why each layout `doorLayouts` does not offer is not offered: what stops its doors (the first space's own reason where
 * no space takes one), or the layout that gives the same doors here. */
export function doorLayoutRefusals(studioCtx: StudioContext, piece: Design, widths: readonly number[]): Partial<Record<DoorLayoutId, string>> {
    const { design } = partedAtShelves(studioCtx, piece, widths);
    const seen = new Map<string, DoorLayoutId>(), out: Partial<Record<DoorLayoutId, string>> = {};
    const spaces = doorSpaces(studioCtx, design, widths);
    for (const layout of LAYOUTS) {
        const blocks = planned(studioCtx, design, widths, layout), sig = signature(blocks), same = seen.get(sig);
        if (layout.id !== 'none' && !blocks.length) {
            out[layout.id] = spaces.map(o => noDoorProblem(studioCtx, design, widths, [o])).find(Boolean)
                ?? (spaces.length ? 'No space fits this door layout.' : 'Its fittings\' own fronts close it: there is no space a door goes on.');
        } else if (same) out[layout.id] = `It gives the same doors as "${same}" on this piece.`;
        else {
            const result = trial(studioCtx, design, widths, blocks);
            if ('reason' in result) out[layout.id] = result.reason;
            else seen.set(sig, layout.id);
        }
    }
    return out;
}

/** The cabinet's doors laid out as `id` says, every other space open. */
export function layDoors(studioCtx: StudioContext, design: Design, widths: readonly number[], id: DoorLayoutId): DoorShapeResult {
    const layout = LAYOUTS.find(l => l.id === id);
    if (!layout) return { reason: 'There is no such door layout.' };
    return planOnShelves(studioCtx, design, widths, piece => {
        const blocks = planned(studioCtx, piece, widths, layout);
        return id !== 'none' && !blocks.length ? { reason: 'No space fits this door layout.' } : trial(studioCtx, piece, widths, blocks);
    });
}

/** The spaces of the rectangle from one space to another (bay.row keys), when they tile it edge to edge. */
export function spacesBetween(studioCtx: StudioContext, design: Design, widths: readonly number[], from: string, to: string): DoorOpening[] | undefined {
    const openings = doorSpaces(studioCtx, design, widths), a = parseLeafKey(from), b = parseLeafKey(to);
    const pick = (at: typeof a) => at && openings.find(o => o.bay === at.bay && o.row === at.row);
    const p = pick(a), q = pick(b);
    if (!p || !q) return undefined;
    const box = { x0: Math.min(p.x0, q.x0), x1: Math.max(p.x1, q.x1), y0: Math.min(p.y0, q.y0), y1: Math.max(doorHigh(studioCtx, design, p), doorHigh(studioCtx, design, q)) };
    const touching = openings.filter(o => o.x0 < box.x1 - .05 && o.x1 > box.x0 + .05 && o.y0 < box.y1 - .05 && doorHigh(studioCtx, design, o) > box.y0 + .05);
    const inside = (o: DoorOpening) => o.x0 >= box.x0 - .05 && o.x1 <= box.x1 + .05 && o.y0 >= box.y0 - .05 && doorHigh(studioCtx, design, o) <= box.y1 + .05;
    return touching.every(inside) ? touching : undefined;
}

/** A door the piece has, to hang again as it is: its leaves, hinge side, style, handle and decor. */
export const keptDoor = (settings: Leaves, door: CabinetDoor): Block => {
    const { join: _join, ...own } = settings[leafKey(door.bay, door.row)] ?? {};
    return { openings: door.openings, kept: { ...own, leaves: door.of } };
};

/** One door over the rectangle of spaces from `from` to `to` (bay.row keys). Doors it overlaps are taken off those
 * spaces; the rest of each such door stays, one door per space. A single space already the whole of a door stays. */
export function doorOver(studioCtx: StudioContext, design: Design, widths: readonly number[], from: string, to: string): DoorShapeResult {
    const spaces = spacesBetween(studioCtx, design, widths, from, to);
    if (!spaces?.length) return { reason: 'A door covers a rectangle of spaces side by side or one above another.' };
    const problem = sizeProblem(studioCtx, design, spaces) ?? coverProblem(studioCtx, design, widths, spaces);
    if (problem) return { reason: problem };
    const inBlock = (o: DoorOpening) => spaces.some(s => s.bay === o.bay && s.row === o.row), before = resolveFronts(studioCtx, design).leaves;
    const blocks: Block[] = [], built = interiorOf(studioCtx, design);
    for (const door of cabinetDoors(studioCtx, design, widths).filter(d => d.of > 0)) {
        if (!door.openings.some(inBlock)) {
            blocks.push(keptDoor(before, door));
            // What is left of a door it crosses: one door per space, on the spaces that take one of their own.
        } else blocks.push(...door.openings.filter(o => !inBlock(o) && !noDoorProblem(studioCtx, design, widths, [o], built)).map(o => ({ openings: [o] })));
    }
    blocks.push({ openings: spaces });
    const lead = [...spaces].sort(first)[0]!;
    return hang(studioCtx, design, widths, blocks, leafKey(lead.bay, lead.row, 0));
}

/** The outline of the rectangle of spaces from one space to another, as a drag shows it. */
export const spaceArea = (studioCtx: StudioContext, design: Design, widths: readonly number[], keys: readonly [string, string]): DoorArea | undefined => {
    const spaces = spacesBetween(studioCtx, design, widths, keys[0], keys[1]);
    return spaces?.length ? areaOf(studioCtx, design, spaces) : undefined;
};
