import { practiceFindings, PRACTICE_RULES, toldOnce } from '../../practice/practice-rules';
import { outlineRoom } from '../../practice/read-room';
import { type EngineFinding, type Measure, type RulePack, showPiece } from './engine-rules';

/**
 * How the room is planned (domain/practice/practice-rules.ts), as findings of the engine: what can be built and still is
 * no good to live with. Never blocking: the drawings of a kitchen someone wants so are issued all the same.
 */
const mm = (cm: number): Measure => ({ value: Math.round(cm * 10), unit: 'mm' });
const WHY = new Map(PRACTICE_RULES.map(rule => [rule.key, rule.why]));

export const practicePack: RulePack = {
  key: 'practice',
  label: 'Planning',
  evaluate: (model, studioCtx) => {
    const room = outlineRoom(studioCtx, model.input), ids = new Map(room.pieces.map(p => [p.piece, p.id]));
    const marks = new Map(model.pieces.map(p => [p.piece.id, p.piece.mark])), seen = new Map<string, number>();
    return toldOnce(practiceFindings(room)).map((f): EngineFinding => {
      const pieces = f.pieces.flatMap(n => ids.get(n) ?? []), names = pieces.map(id => marks.get(id) ?? ''), [first] = pieces;
      const key = ['practice', f.rule, ...(f.wall === undefined ? [] : ['wall-' + f.wall]), ...names].join(':'), again = seen.get(key) ?? 0;
      seen.set(key, again + 1);
      return {
        id: again ? `${key}:${again + 1}` : key, pack: 'practice', severity: f.severity,
        title: names.length ? `${names.join(', ')}: ${f.says}` : f.says, why: `${WHY.get(f.rule)} ${f.fix}`,
        ...(first === undefined ? {} : { piece: first, mark: names[0], ...(pieces.length > 1 ? { pieces } : {}) }),
        ...(f.measured === undefined ? {} : { measured: mm(f.measured) }), ...(f.limit === undefined ? {} : { limit: mm(f.limit) }),
        fixes: first === undefined ? [] : [showPiece(first)],
      };
    });
  },
};
