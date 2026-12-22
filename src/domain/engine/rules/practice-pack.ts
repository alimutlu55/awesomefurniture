import { obstacles, thingsInRoom } from '../../drawings/walking-space';
import { practiceFindings, PRACTICE_RULES, toldOnce } from '../../practice/practice-rules';
import type { RoomOutline } from '../../practice/read-room';
import type { BuildModel } from '../build-model';
import { type EngineFinding, type Fix, type Measure, type RulePack, showPiece } from './engine-rules';
import { roomOutline } from './room-outline';
import { moveClear } from './walking-way';

import type { StudioContext } from '../../catalog/studio-context';

/**
 * How the room is planned (domain/practice/practice-rules.ts), as findings of the engine: what can be built and still is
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
      return {
        id: again ? `${key}:${again + 1}` : key, pack: 'practice', severity: f.severity,
        title: names.length ? `${names.join(', ')}: ${f.says}` : f.says, why: `${WHY.get(f.rule)} ${f.fix}`,
        ...(first === undefined ? {} : { piece: first, mark: names[0], ...(pieces.length > 1 ? { pieces } : {}) }),
        ...(f.measured === undefined ? {} : { measured: mm(f.measured) }), ...(f.limit === undefined ? {} : { limit: mm(f.limit) }),
        fixes: first === undefined ? [] : [...(f.rule === 'access' ? roomFor(studioCtx, model, room, pieces) : []), showPiece(first)],
      };
    });
  },
};
