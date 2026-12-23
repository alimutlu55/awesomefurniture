import { obstacles } from '../../../layout/domain/drawings/obstacles';
import { thingsInRoom } from '../drawings/walking-space';
import { type PracticeFinding, practiceFindings, PRACTICE_RULES, toldOnce } from '../practice/practice-rules';
import { outlineRoom, type RoomOutline } from '../practice/read-room';
import { hobPlacesAlong } from '../../../layout/domain/kitchen/hob-along';
import type { HoodUnit } from '../../../layout/domain/kitchen/hood-over-hob';
import { isWorktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import { worktopsOf } from '../../../layout/domain/kitchen/on-worktop';
import type { BuildModel } from '../../../build/domain/build-model';
import { type EngineFinding, type Fix, type Measure, type RulePack, showPiece } from './engine-rules';
import { roomOutline } from './room-outline';
import { moveClear } from './walking-way';

import type { StudioContext } from '../../../catalogue/domain/studio-context';

/**
 * How the room is planned (checks/domain/practice/practice-rules.ts), as findings of the engine: what can be built and still is
 * no good to live with. Never blocking: the drawings of a kitchen someone wants so are issued all the same.
 */
const mm = (cm: number): Measure => ({ value: Math.round(cm * 10), unit: 'mm' });
const WHY = new Map(PRACTICE_RULES.map(rule => [rule.key, rule.why]));

/** What makes room for a front that has none: the piece, or the one facing it, moved back where it stands free. */
function roomFor(studioCtx: StudioContext, model: BuildModel, room: RoomOutline, pieces: readonly number[]): Fix[] {
  const solids = [...obstacles(studioCtx, model.input.studio, model.placed), ...thingsInRoom(model.input.studio)];
  for (const id of pieces) {
    const facts = room.pieces.find(p => p.id === id), piece = model.placed.find(p => p.id === id), by = facts?.stopped?.by ?? facts?.inFrontBy;
    const fix = piece && by !== undefined && moveClear(studioCtx, model, solids, piece, by);
    if (fix) return [fix];
  }
  return [];
}

/** A hob moved along its worktop to where it has room on both sides, its hood with it (kitchen/hob-along.ts): the nearest
 * such place that leaves nothing else said of the room that was not. */
function alongWorktop(studioCtx: StudioContext, model: BuildModel, room: RoomOutline, id: number): Fix[] {
  const units: HoodUnit[] = model.placed.map(p => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design })), hob = units.find(unit => unit.id === id);
  if (!hob || !isWorktopFixture(hob.state)) return [];
  const cm = (value: number) => Math.round(value * 10) / 10, key = (f: PracticeFinding) => [f.rule, f.wall ?? '', ...f.pieces].join('|');
  const now = new Map(practiceFindings(room).map(f => [key(f), f.measured ?? 0])), own = 'beside-hob||' + room.pieces.find(p => p.id === id)!.piece;
  for (const place of hobPlacesAlong(studioCtx, { units, studio: model.input.studio }, worktopsOf(studioCtx, units, true), hob)) {
    const to = new Map([[id, place.hob], ...(place.hood ? [[Number(place.hood.id), place.hood.pose] as const] : [])]);
    const then = practiceFindings(outlineRoom(studioCtx, { ...model.input, pieces: model.input.pieces.map(p => ({ ...p, ...to.get(p.id) })) }));
    if (then.some(f => key(f) === own || !now.has(key(f)) || f.rule === 'worktop' && f.measured! < now.get(key(f))! - .1)) continue;
    const { x, z, angle } = place.hob;
    return [{ label: 'Move the hob along', action: { kind: 'move-pieces', piece: id, to: [{ piece: id, x: cm(x), z: cm(z), angle }] } }];
  }
  return [];
}

export const practicePack: RulePack = {
  key: 'practice',
  label: 'Planning',
  evaluate: (model, studioCtx) => {
    const room = roomOutline(studioCtx, model), ids = new Map(room.pieces.map(p => [p.piece, p.id]));
    const marks = new Map(model.placed.filter(p => p.attachedTo === undefined).map(p => [p.id, p.mark])), seen = new Map<string, number>();
    return toldOnce(practiceFindings(room).filter(f => !f.toldBy)).map((f): EngineFinding => {
      const pieces = f.pieces.flatMap(n => ids.get(n) ?? []), names = pieces.map(id => marks.get(id) ?? ''), [first] = pieces;
      const key = ['practice', f.rule, ...(f.wall === undefined ? [] : ['wall-' + f.wall]), ...names].join(':'), again = seen.get(key) ?? 0;
      seen.set(key, again + 1);
      const mends = first === undefined ? [] : f.rule === 'access' ? roomFor(studioCtx, model, room, pieces) : f.rule === 'beside-hob' ? alongWorktop(studioCtx, model, room, first) : [];
      return {
        id: again ? `${key}:${again + 1}` : key, pack: 'practice', severity: f.severity,
        title: names.length ? `${names.join(', ')}: ${f.says}` : f.says, why: `${WHY.get(f.rule)} ${mends.length ? f.fix : f.else ?? f.fix}`,
        ...(first === undefined ? {} : { piece: first, mark: names[0], ...(pieces.length > 1 ? { pieces } : {}) }),
        ...(f.measured === undefined ? {} : { measured: mm(f.measured) }), ...(f.limit === undefined ? {} : { limit: mm(f.limit) }),
        fixes: first === undefined ? [] : [...mends, showPiece(first)],
      };
    });
  },
};
