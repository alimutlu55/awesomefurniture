/**
 * Doors shaped by the person: a door covers one door opening (a compartment between structural boards, door-layout.ts
 * `cabinetOpenings`) or several neighbouring ones joined into a rectangle, across a fixed shelf or a partition.
 *
 * A join is saved on the opening below or to the left of the board it crosses (`LeafSettings.join`: 'up', 'right').
 * A door takes the settings (leaves, hinge, hinge kind, decor) of its first opening: the lowest of its leftmost bay.
 * Joins that do not make a rectangle are not hung: each of those openings keeps its own door.
 */
import { DOOR_JOINS, type DoorJoin, type LeafSettings } from '../../../design/domain/wardrobe/front-settings';
import { DEFAULT_BOARD_MM } from '../../../design/domain/make/board-stock';
import { leafKey } from './front-styles';
import type { DoorArea } from './door-leaf';

type Opening = DoorArea & { readonly bay: number; readonly row: number };
export type DoorSide = 'up' | 'down' | 'left' | 'right';
export const DOOR_SIDES: readonly DoorSide[] = ['up', 'down', 'left', 'right'];

/** Default reach across one board and the reveals round it, with room to spare. */
const DEFAULT_ACROSS = DEFAULT_BOARD_MM / 10 + 1;
const same = (a: number, b: number) => a === b || Math.abs(a - b) < .05;

/** The opening on `side` of `o` that a door can be stretched over: across one board, and edge to edge with it (the same
 * width above or below, the same height beside). */
export function neighbourOpening<O extends Opening>(openings: readonly O[], o: Opening, side: DoorSide, across = DEFAULT_ACROSS): O | undefined {
    const vertical = side === 'up' || side === 'down';
    const found = openings.filter(c => {
        if (vertical) {
            if (c.bay !== o.bay || !same(c.x0, o.x0) || !same(c.x1, o.x1)) return false;
            const gap = side === 'up' ? c.y0 - o.y1 : o.y0 - c.y1;
            return gap > 0 && gap <= across;
        }
        if (!same(c.y0, o.y0) || !same(c.y1, o.y1)) return false;
        const gap = side === 'right' ? c.x0 - o.x1 : o.x0 - c.x1;
        return gap > 0 && gap <= across;
    });
    return found.sort((a, b) => side === 'up' ? a.y0 - b.y0 : side === 'down' ? b.y0 - a.y0 : side === 'right' ? a.x0 - b.x0 : b.x0 - a.x0)[0];
}

/** The openings across the board on `side` of `o` that a door over it carries on to: one as wide (as tall, beside it), or
 * those a partition parts over a shelf, or the one a shelf under several stops at. */
export function openingsBeside<O extends Opening>(openings: readonly O[], o: Opening, side: DoorSide, across = DEFAULT_ACROSS): O[] {
    const upright = side === 'up' || side === 'down', least = .05;
    const [from, to] = upright ? [o.x0, o.x1] : [o.y0, o.y1];
    return openings.filter(c => {
        if (upright && c.bay !== o.bay) return false;
        const [low, high] = upright ? [c.x0, c.x1] : [c.y0, c.y1];
        if (!(low >= from - least && high <= to + least) && !(from >= low - least && to <= high + least)) return false;
        const gap = side === 'up' ? c.y0 - o.y1 : side === 'down' ? o.y0 - c.y1 : side === 'right' ? c.x0 - o.x1 : o.x0 - c.x1;
        return gap > 0 && gap <= across;
    });
}

/** The joins saved on opening `o` of one door over `members`: up and to the right, where the door carries on across a
 * board to others of its openings. */
export const joinsWithin = <O extends Opening>(members: readonly O[], o: Opening, across = DEFAULT_ACROSS): DoorJoin[] =>
    DOOR_JOINS.filter(side => openingsBeside(members, o, side, across).length > 0);

/** A door as hung: its first opening (whose key and settings it takes), the openings it covers and its bounds. */
export interface OpeningGroup<O extends Opening> extends DoorArea {
    readonly bay: number;
    readonly row: number;
    readonly openings: readonly O[];
}

/** Whether openings tile one rectangle, with nothing between them but boards (`across` at the most): a grid, or a shelf
 * with a partition over it. */
export function rectangular(members: readonly Opening[], across: number): boolean {
    if (members.length < 2) return true;
    const lines = (at: (m: Opening) => readonly number[]) => [...new Set(members.flatMap(at))].sort((a, b) => a - b);
    const xs = lines(m => [m.x0, m.x1]), ys = lines(m => [m.y0, m.y1]);
    return xs.slice(1).every((x1, i) => x1 - xs[i]! <= across || ys.slice(1).every((y1, j) => {
        if (y1 - ys[j]! <= across) return true;
        const x = (xs[i]! + x1) / 2, y = Number.isFinite(y1) ? (ys[j]! + y1) / 2 : Infinity;
        return members.some(m => m.x0 <= x && m.x1 >= x && m.y0 <= y && m.y1 >= y);
    }));
}

const first = (a: Opening, b: Opening) => a.bay - b.bay || a.row - b.row;

/** The doors over a cabinet's openings: each opening alone, or joined with its neighbours as `settings` say. Ordered by
 * their first opening (bay, then row). */
export function groupOpenings<O extends Opening>(openings: readonly O[], settings: Readonly<Record<string, LeafSettings>>, across = DEFAULT_ACROSS): OpeningGroup<O>[] {
    const parent = openings.map((_, i) => i);
    const root = (i: number): number => parent[i] === i ? i : (parent[i] = root(parent[i]!));
    openings.forEach((o, i) => {
        for (const side of settings[leafKey(o.bay, o.row)]?.join ?? [] as readonly DoorJoin[]) {
            for (const n of openingsBeside(openings, o, side, across)) parent[root(openings.indexOf(n))] = root(i);
        }
    });
    const sets = new Map<number, O[]>();
    openings.forEach((o, i) => sets.set(root(i), [...sets.get(root(i)) ?? [], o]));
    const groups = [...sets.values()].flatMap(members => rectangular(members, across) ? [members] : members.map(m => [m]));
    return groups.map(members => {
        const sorted = [...members].sort(first), lead = sorted[0]!;
        return { bay: lead.bay, row: lead.row, openings: sorted,
            x0: Math.min(...members.map(m => m.x0)), x1: Math.max(...members.map(m => m.x1)),
            y0: Math.min(...members.map(m => m.y0)), y1: Math.max(...members.map(m => m.y1)) };
    }).sort(first);
}

/** The group a door opening (bay.row) belongs to. */
export const groupOf = <G extends { readonly openings: readonly Opening[] }>(groups: readonly G[], bay: number, row: number): G | undefined =>
    groups.find(g => g.openings.some(o => o.bay === bay && o.row === row));
