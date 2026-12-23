import type { DrawingInput } from '../../furniture/domain/placed-piece';
import { drawingInputOf } from '../../layout/application/scene-input';
import type { EditorScene } from '../../editing/application/projects/editor-scene';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
import { derivingOnce } from '../../kit/domain/drawings/derive-once';
import { outlineRoom, readPieces, renumberWall, renumberWork, type RoomOutline } from '../../checks/domain/practice/read-room';
import type { PieceDress } from './describe-piece';
import { createFittingLoads } from './fitting-loads';
import { createSceneDescriber } from './describe-scene';
import { type DesignPiece, dressedPiece, inTheWhole, sharedDress } from './read-design';
import { createRoomCounter } from './room-for';

/**
 * What a change changed, as text: the pieces, walls and work places that read differently now, on any wall and of any
 * piece, and nothing of what stayed as it was. Two states are told apart by what each piece is made from
 * (read-room.ts `outlineRoom`), so only what differs is read: an answer after a change costs less than the whole design.
 */
export interface DesignLook { readonly scene: EditorScene; readonly input: DrawingInput; readonly outline: RoomOutline; readonly studio: string }
/** A field that is no longer there: an empty list where it was a list, else null. */
const emptied = (was: unknown) => Array.isArray(was) ? [] : null;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The fields of `now` that are not as in `was`, and the ones that went. */
function differing(was: Readonly<Record<string, unknown>>, now: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries([...new Set([...Object.keys(now), ...Object.keys(was)])].filter(k => !same(was[k], now[k])).map(k => [k, k in now ? now[k] : emptied(was[k])]));
}

export function createChangeReader({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createChangeReader');
  const { describePiece, describeRoom } = createSceneDescriber({ studioCtx });
  /** A state of the design, read as far as telling it from another needs. */
  function look(scene: EditorScene): DesignLook {
    const input = drawingInputOf(scene);
    return { scene, input, outline: outlineRoom(studioCtx, input), studio: JSON.stringify(scene.studio ?? null) };
  }
  const read = (at: DesignLook, ids: readonly number[]): Map<number, DesignPiece> => {
    const numbers = new Map(at.input.pieces.map((p, i) => [p.id, i + 1])), wanted = new Set(ids.flatMap(id => numbers.get(id) ?? []));
    return new Map(readPieces(studioCtx, at.input, at.outline, wanted).map(p => [at.input.pieces[p.piece - 1]!.id, dressedPiece(p, describePiece(at.scene, at.scene.wardrobes[p.piece - 1]!, p.piece - 1))]));
  };

  const { countRoom } = createRoomCounter({ studioCtx }), loadsOf = createFittingLoads({ studioCtx });
  /** The fittings of a piece whose contents weigh more than they are made to carry. */
  const overloaded = (at: DesignLook, p: DesignPiece, id: number) => {
    const loads = loadsOf(at.input, id);
    return p.inside.flatMap(({ bay, fitting }) => { const load = loads.get(`${bay}.${fitting}`); return load && load.kg > load.limitKg ? [{ bay, fitting, ...load }] : []; });
  };
  const changeBetween = (before: DesignLook, after: DesignLook) => derivingOnce(() => whatChanged(before, after));
  function whatChanged(before: DesignLook, after: DesignLook) {
    const was = before.input.pieces.map(p => p.id), is = after.input.pieces.map(p => p.id);
    const number = new Map(is.map((id, i) => [id, i + 1])), old = new Map(was.map((id, i) => [id, i + 1]));
    const moved = is.filter(id => before.outline.keys.get(id) !== after.outline.keys.get(id)), then = read(before, moved.filter(id => old.has(id))), now = read(after, moved);
    const parts = new Set<keyof PieceDress>(), dressed: DesignPiece[] = [];
    const told = moved.flatMap(id => {
      const p = now.get(id)!, q = then.get(id), { dress: _, ...whole } = inTheWhole(p) as DesignPiece;
      /** What a wardrobe has room for as it stands in one of the two designs. */
      const holds = (at: DesignLook) => ({ ...countRoom(at.scene.wardrobes.find(c => c.id === id)!.state) });
      const over = p.inside.length && !same(p.inside, q?.inside) ? overloaded(after, p, id) : [], heavy = over.length ? { overloaded: over } : {};
      if (!q) { dressed.push(p); for (const k of Object.keys(p.dress)) parts.add(k as keyof PieceDress); return [{ id, text: { ...whole, ...holds(after), ...heavy } as Record<string, unknown> }]; }
      const { dress: __, ...wasWhole } = inTheWhole(q) as DesignPiece, text = differing(wasWhole as never, whole as never), dress = Object.keys(differing(q.dress as never, p.dress as never));
      delete text.piece;
      // What a wardrobe has room for, told again whole when what is in it changed: nobody has to look at the piece again for it.
      if ('inside' in text || 'bays' in text) Object.assign(text, differing(holds(before), holds(after)));
      Object.assign(text, heavy);
      if (dress.length) { dressed.push(p); for (const k of dress) parts.add(k as keyof PieceDress); }
      return Object.keys(text).length || dress.length ? [{ id, text: { piece: p.piece, kind: p.kind, ...text } as Record<string, unknown> }] : [];
    });
    const names = [...parts], one = dressed.length === 1 ? dressed[0]! : null;
    const pieces = told.map(({ id, text }) => one && number.get(id) === one.piece ? { ...text, dress: Object.fromEntries(names.map(k => [k, one.dress[k]])) } : text)
      .filter(p => Object.keys(p).length > 2);
    // Walls and work places name pieces by number: told apart as if nothing had been renumbered.
    const nowAs = (n: number) => number.get(was[n - 1]!) ?? -1, wallsWas = before.outline.walls.map(w => renumberWall(w, nowAs));
    const walls = after.outline.walls.filter(w => !wallsWas.some(q => same(q, w)));
    const gone = was.filter(id => !number.has(id)).map(id => old.get(id)!), renumbered = is.filter(id => old.has(id) && old.get(id) !== number.get(id)).map(id => ({ was: old.get(id)!, now: number.get(id)! }));
    const work = after.outline.work;
    const workWas = before.outline.work && renumberWork(before.outline.work, nowAs);
    return {
      ...(before.studio === after.studio ? {} : describeRoom(after.scene)), ...(gone.length ? { gone } : {}), ...(renumbered.length ? { renumbered } : {}),
      ...(pieces.length ? { pieces } : {}), ...(!one && dressed.length ? { dress: sharedDress(dressed, names, is.length) } : {}), ...(walls.length ? { walls } : {}), ...(same(workWas, work) ? {} : { work }),
    };
  }
  return { look, changeBetween };
}
