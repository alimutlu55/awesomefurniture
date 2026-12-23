import { hangingHeight, startingElevation } from '../../../furniture/domain/catalog/starting-values';
import { hungAt } from '../../../furniture/domain/catalog/suited-height';
import { DRAWER_LIMIT, overLimit, SHOULDER, USUAL_REACH } from '../../../furniture/domain/ergonomics/comfort';
import { WORKING_HEIGHTS, type WorkingHeightKey } from '../../../design/domain/ergonomics/working-heights';
import { createCabinetGeometry } from '../../../layout/domain/geometry/cabinet-geometry.js';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { loweredFittings, pullDownRail, railHeight } from '../../../furniture/domain/geometry/wardrobe-rules/lowered-fitting';
import { WardrobePlanner } from '../../../furniture/domain/planner/wardrobe-planner.js';
import { studioObstacles } from '../../../room/domain/studio-obstacles';
import { interiorFloorOf } from '../../../furniture/domain/wardrobe/carcass';
import { fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { railDropOf } from '../../../furniture/domain/wardrobe/interior-values';
import type { BuiltPiece } from '../build-model';
import { cmText, type ComfortContext, type ComfortNote, type ComfortRule } from './comfort-context';

/** What is too high to see into, to reach or to lift something hot out of: a drawer, a rail, an oven, a whole cabinet on the
 * wall. High shelves are for what is seldom used, and are never named. The limits suit most people, the reach is the project's where it was set (ergonomics/comfort.ts). */
const reason = (key: WorkingHeightKey) => WORKING_HEIGHTS.find(rule => rule.key === key)!.reason;
const tenth = (cm: number) => Math.round(cm * 10) / 10;
/** The limit, and for whom: a reach set by itself is the project's, whoever it is. */
const upTo = (limit: number, whose = 'for most people') => `That is up to ${cmText(limit)} ${whose}.`;
/** The highest that is reached, and whose reach that is: the project's where it was set. */
const reachIn = ({ input: { maxReach } }: ComfortContext) => maxReach === undefined ? { limit: USUAL_REACH } : { limit: maxReach, whose: 'in this project' };

/** The fittings of a piece's bays that `wanted` says yes to, with their top and rail over the room's floor. */
function standing({ studioCtx }: ComfortContext, { piece: { design, y } }: BuiltPiece, wanted: (kind: string) => boolean) {
  const geometry = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));
  return design.secs.slice(0, design.n).map((items, bay) => {
    if (!items.some(item => wanted(item.k))) return [];
    const places = geometry.computeLayout(bay) as { y0: number; y1: number }[];
    return items.flatMap((item, j) => wanted(item.k) ? [{ item, bay, j, foot: places[j]!.y0, top: tenth(y + places[j]!.y1) }] : []);
  });
}
/** A height over the room's floor, over the piece's inside floor. */
const inside = ({ studioCtx }: ComfortContext, { piece }: BuiltPiece, height: number) => tenth(height - piece.y - interiorFloorOf(studioCtx, piece.design));

const drawerHigh: ComfortRule = {
  key: 'drawer-high', measures: 'The top edge of each drawer against the highest most people see into',
  evaluate: context => context.model.pieces.flatMap(piece => standing(context, piece, kind => hasTrait(kind, 'drawerBox')).flatMap((drawers, bay): ComfortNote[] => {
    const limit = DRAWER_LIMIT, high = drawers.filter(drawer => overLimit(drawer.top, limit));
    if (!high.length) return [];
    const { piece: { id, mark, design } } = piece, measured = Math.max(...high.map(drawer => drawer.top)), items = [...high].sort((a, b) => a.top - b.top).map(drawer => drawer.j), top = inside(context, piece, limit);
    const many = high.length > 1, help: ComfortNote['help'] = () => {
      const next = loweredFittings(context.studioCtx, design, bay, items, top);
      return { fixes: next && context.builds(piece, next) ? [{ label: many ? 'Lower the drawers' : 'Lower the drawer', action: { kind: 'lower-fitting', piece: id, bay, items, top } }] : [] };
    };
    return [{ piece, at: bay, measured, limit, help,
      title: many ? `${mark}: ${high.length} drawers, up to ${cmText(measured)}, are too high to see into.` : `${mark}: the drawer at ${cmText(measured)} is too high to see into.`,
      why: `${reason('drawer')} ${upTo(limit)}` }];
  })),
};

const railHigh: ComfortRule = {
  key: 'rail-high', measures: 'Each hanging rail that does not pull down against the person\'s reach',
  evaluate: context => context.model.pieces.flatMap(piece => standing(context, piece, kind => hasTrait(kind, 'fixedRail')).flat().flatMap(({ item, bay, j, foot }): ComfortNote[] => {
    const { piece: { id, mark, design, y } } = piece, { studioCtx } = context, { limit, whose } = reachIn(context), rail = tenth(y + railHeight(studioCtx, design, bay, j));
    // What is put away for the season may hang high: the planner's own reading of what is used every day.
    if (!overLimit(rail, limit) || WardrobePlanner.accessInfo(item as never, foot, design.profile as never).type === 'occasional') return [];
    const help: ComfortNote['help'] = () => {
      const top = inside(context, piece, limit + railDropOf(design)), lower = loweredFittings(studioCtx, design, bay, [j], top), pull = pullDownRail(studioCtx, design, bay, j, limit - y);
      return { fixes: [
        ...lower && context.builds(piece, lower) ? [{ label: 'Lower the rail', action: { kind: 'lower-fitting' as const, piece: id, bay, items: [j], top } }] : [],
        ...pull && context.builds(piece, pull) ? [{ label: 'Pull-down rail', action: { kind: 'pull-down-rail' as const, piece: id, bay, item: j, reach: tenth(limit - y) } }] : [],
      ] };
    };
    return [{ piece, at: bay * 100 + j, measured: rail, limit, help, title: `${mark}: the rail at ${cmText(rail)} is out of reach.`,
      why: `${reason('reach')} ${upTo(limit, whose)}` }];
  })),
};

/** The height over the floor a piece on the wall hangs at within `most`: the usual one of its kind, else the free place
 * nearest to it; nothing where there is none. */
function lowerHang({ studioCtx, input }: ComfortContext, { piece: { id, design, y } }: BuiltPiece, most: number): number | null {
  const { stamp: { parameters } } = studioCtx, usual = hangingHeight(studioCtx, design, parameters) ?? (design.unit ? startingElevation(studioCtx, design.unit as never, parameters) : undefined) ?? 0;
  const all = input.pieces.map(piece => ({ ...piece, state: piece.design })), piece = all.find(p => p.id === id);
  if (!piece) return null;
  const { cabinetCollides } = createCabinetGeometry(studioCtx, () => all, () => studioObstacles(input.studio));
  const from = Math.max(0, Math.min(usual, most)), places = Array.from({ length: Math.ceil(y) + 1 }, (_, k) => k ? [from - k, from + k] : [from]).flat();
  return places.map(tenth).find(at => at >= 0 && at <= most && at < y && Math.abs(hungAt(studioCtx, design, at) - at) < .05 && !cabinetCollides({ ...piece, y: at })) ?? null;
}

const cabinetHigh: ComfortRule = {
  key: 'cabinet-high', measures: 'Where the inside of a piece on the wall starts against the person\'s reach',
  evaluate: context => context.model.pieces.flatMap((piece): ComfortNote[] => {
    const { piece: { id, mark, design, y, hung, fixture } } = piece, floor = interiorFloorOf(context.studioCtx, design), { limit, whose } = reachIn(context), lowest = tenth(y + floor);
    if (!hung || fixture || !overLimit(lowest, limit)) return [];
    const help: ComfortNote['help'] = () => {
      const to = lowerHang(context, piece, Math.floor((limit - floor) * 10 + 1e-6) / 10);
      return { fixes: to === null ? [] : [{ label: 'Hang it lower', action: { kind: 'hang-at', piece: id, y: to } }] };
    };
    return [{ piece, measured: lowest, limit, title: `${mark}: hung at ${cmText(y)}, even its lowest shelf is out of reach.`,
      why: `${reason('reach')} ${upTo(limit, whose)}`, help }];
  }),
};

const applianceHigh: ComfortRule = {
  key: 'appliance-high', measures: 'The bottom of each oven and microwave against the usual shoulder height',
  evaluate: context => context.model.pieces.flatMap(piece => standing(context, piece, kind => fitting(kind)?.works === 'hot').flat().flatMap(({ item, bay, j, foot, top }): ComfortNote[] => {
    const { piece: { id, mark, design, y, hung } } = piece, limit = SHOULDER, bottom = tenth(y + foot);
    if (!overLimit(bottom, limit)) return [];
    const what = fitting(item.k)!.zone.label!.toLowerCase(), help: ComfortNote['help'] = () => {
      if (hung) { const to = lowerHang(context, piece, tenth(limit - foot)); return { fixes: to === null ? [] : [{ label: 'Hang it lower', action: { kind: 'hang-at', piece: id, y: to } }] }; }
      const under = inside(context, piece, limit + top - bottom), next = loweredFittings(context.studioCtx, design, bay, [j], under);
      return { fixes: next && context.builds(piece, next) ? [{ label: `Lower the ${what}`, action: { kind: 'lower-fitting', piece: id, bay, items: [j], top: under } }] : [] };
    };
    return [{ piece, at: bay * 100 + j, measured: bottom, limit, help, title: `${mark}: the ${what} at ${cmText(bottom)} is over the shoulder.`,
      why: `${reason('shoulder')} ${upTo(limit)}` }];
  })),
};

export const REACH_RULES: readonly ComfortRule[] = [drawerHigh, railHigh, cabinetHigh, applianceHigh];
