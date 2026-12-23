import type { EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { edgeStopText, type EdgeStop } from '../../domain/geometry/wardrobe-rules/edge-resize';
import { itemName } from '../../domain/wardrobe/catalog.js';
import type { ItemResizeSession, ItemResizeTarget } from './command-types';

type EdgeRules = Pick<ReturnType<typeof import('../../domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>,
    'itemGeom' | 'resizeObstacles' | 'itemEdgeSize' | 'itemMinW' | 'effectiveMin' | 'effectiveMax'>;

/** What to tell someone whose edge was stopped, naming the fitting they size and the one in its way. */
export const edgeStopMessage = (stop: EdgeStop, sec: readonly EditorItem[], index: number): string =>
    edgeStopText(stop, itemName(sec[index]!), stop.why === 'neighbour' && sec[stop.index] ? itemName(sec[stop.index]!) : undefined);

/** One edge of fitting `j` of bay `i` moved by `delta` cm (up and to the right are positive) by the one edge rule, as a
 * session and a target for `applyItemEdgeSize`, with what to say when it was stopped short. Null when there is no such
 * fitting. A hand on a handle, a typed height and an agent's step all make their edit here. */
export function edgeEdit(rules: EdgeRules, sec: EditorItem[], i: number, j: number, edge: 'top' | 'bottom' | 'left' | 'right', delta: number) {
    const it = sec[j], g = it && rules.itemGeom(i, j);
    if (!it || !g) return null;
    const layout = rules.resizeObstacles(i);
    const target = rules.itemEdgeSize(g, edge, delta, layout, j, rules.itemMinW(it), rules.effectiveMin(it.k), rules.effectiveMax(it.k)) as ItemResizeTarget;
    const stop = 'h' in target ? target.stop : undefined;
    return { session: { edge, g: { ...g, bw: g.bw ?? 0 }, section: i, index: j, original: sec, layout } satisfies ItemResizeSession, target,
        stopped: stop ? edgeStopMessage(stop, sec, j) : undefined };
}

/** A height typed or stepped for fitting `j` of bay `i`: its top edge moved there. */
export const heightEdit = (rules: EdgeRules, sec: EditorItem[], i: number, j: number, h: number) =>
    sec[j] ? edgeEdit(rules, sec, i, j, 'top', h - sec[j]!.h) : null;

/** The section as it would be once an edge of one fitting has moved to `target`, or null when the target does not fit
 * that edge. The top edge changes the height (what is above it follows); the bottom edge pins every fitting where it
 * stands and gives this one its new bottom and height; a side edge pins them and gives it its new width and place. An
 * edge between two fittings moves both (`target.others`, edge-resize.ts): every fitting is then pinned where it stands
 * and the ones the edge moved take their new height and bottom. */
export function sectionAfterEdgeResize(a: ItemResizeSession, target: ItemResizeTarget): EditorItem[] | null {
    const sec = structuredClone(a.original), it = sec[a.index];
    if (!it) return null;
    const pin = () => sec.forEach((o, j) => o.y = a.layout[j]!.relY0);
    if (a.edge === 'top' || a.edge === 'bottom') {
        if (!('h' in target) || (a.edge === 'bottom' && target.y === undefined)) return null;
        if (a.edge === 'bottom' || target.others?.length) pin();
        if (a.edge === 'bottom') it.y = target.y!;
        it.h = target.h;
        for (const moved of target.others ?? []) {
            const other = sec[moved.index];
            if (!other) return null;
            other.h = moved.h;
            if (moved.y !== undefined) other.y = moved.y;
        }
        return sec;
    }
    if (!('w' in target)) return null;
    pin();
    it.w = target.w;
    it.x = target.x;
    delete it.ax;
    if (target.w >= a.g.bw - .05) { delete it.w; delete it.x; }
    return sec;
}
