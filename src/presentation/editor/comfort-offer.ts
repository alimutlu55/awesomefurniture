import { designKey } from '../../application/projects/misfit';
import { drawingInputOf } from '../../application/engine/scene-input';
import type { EditorScene } from '../../application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { comfortOfPiece } from '../../domain/engine/rules/comfort-pack';
import type { ComfortNote } from '../../domain/engine/rules/comfort-context';
import type { Fix, FixAction } from '../../domain/engine/rules/engine-rules';
import { lengthWithUnit } from './length-unit-state';
import type { Suggestion } from './toolbar-suggestion';

export interface ComfortOfferPorts {
  readonly model: { readonly scene: EditorScene };
  readonly studioCtx: StudioContext;
  readonly lifetime: { timeout(callback: () => void, delay: number): unknown; cancelTimeout(id: never): void };
  /** A drag is on: what is asked waits for its end. */
  readonly dragging: () => boolean;
  /** What brings the piece's heights is offered already (height-offer.ts). */
  readonly heightOffered: (piece: number) => boolean;
  readonly fix: (action: FixAction) => boolean;
  /** An offer came or went: the toolbar is drawn again. */
  readonly changed: () => void;
}

/** How long after an edit it is asked about (ms): the next one may follow at once. */
const AFTER = 350;
/** What a fix is called where it is offered: the sentence before it names the thing, and a height is in the unit chosen. */
const word = (label: string, action: FixAction) => action.kind === 'lower-fitting' ? action.items.length > 1 ? 'Lower them' : 'Lower it'
  : action.kind === 'fit-height' ? `Set the ${action.what} to ${lengthWithUnit(action.to)}` : label;

/**
 * What an edit left uncomfortable on the chosen piece, offered where it happens: "The drawer is too high to see into." with
 * the comfort check's own fix (engine/rules/comfort-pack.ts), one tap over the toolbar. Only what this edit brought and a
 * tap puts right: a design that is opened, an undo and what was there before are left to Design check. Once closed it is
 * not said again of that piece. Asked after the edit has settled, of that one piece alone.
 */
export function createComfortOffer({ model, studioCtx, lifetime, dragging, heightOffered, fix, changed }: ComfortOfferPorts) {
  requireStudioCtx(studioCtx, 'createComfortOffer');
  let before: EditorScene | null = null, timer: unknown;
  /** What was found, one of each rule: the toolbar shows the first that was not closed. */
  let offer: { readonly piece: number; readonly rules: ReadonlySet<string>; readonly stands: string; readonly suggestions: readonly Suggestion[] } | null = null;
  /** How often a rule's fix was taken on a piece: taken once, it may be offered again. */
  const taken = new Map<string, number>();
  const pieceOf = (scene: EditorScene, id: number) => scene.wardrobes.find(piece => piece.id === id);
  const stands = (scene: EditorScene, id: number) => { const piece = pieceOf(scene, id); return piece ? [piece.x, piece.y, piece.z, piece.angle, scene.personHeight, scene.maxReach].join() + designKey(piece) : ''; };
  const notes = (scene: EditorScene, id: number) => comfortOfPiece(studioCtx, drawingInputOf(scene), id);

  /** The rules this edit broke, each with the place it broke: one there before is not this edit's. */
  function found(was: EditorScene, scene: EditorScene, id: number, waiting: ReadonlySet<string>): Suggestion[] {
    const now = notes(scene, id), then = now.length ? notes(was, id) : now;
    return [...new Set(now.map(({ rule }) => rule))].flatMap(rule => {
      const all = now.filter(one => one.rule === rule), old = then.filter(one => one.rule === rule), places = new Set(old.map(({ note }) => note.at));
      if (all.length <= old.length && !waiting.has(rule)) return [];
      // The place this edit broke first, and no further than the first that can be put right: trying a fix takes the longest.
      const ordered = [...all.filter(({ note }) => !places.has(note.at)), ...all.filter(({ note }) => places.has(note.at))];
      let best: Fix | undefined, note: ComfortNote | undefined;
      for (const one of ordered) {
        best = one.note.help()?.fixes[0];
        if (best) { note = one.note; break; }
      }
      if (!best || !note || best.action.kind === 'fit-height' && heightOffered(id)) return [];
      const { label, action } = best, key = ['comfort', id, rule].join(':'), times = taken.get(key) ?? 0;
      return [{ key: key + ':' + times, step: 'comfort-' + rule, tool: action.kind, text: note.said, action: word(label, action), run: () => { taken.set(key, times + 1); fix(action); } }];
    });
  }
  function ask() {
    timer = undefined;
    if (dragging()) { timer = lifetime.timeout(ask, AFTER); return; }
    const { scene } = model, was = before, id = scene.activeWardrobe, last = offer;
    before = offer = null;
    // The next one waits while the first is put right: it is this edit's still.
    const suggestions = was && pieceOf(scene, id) ? found(was, scene, id, last?.piece === id ? last.rules : new Set()) : [];
    if (suggestions.length) offer = { piece: id, rules: new Set(suggestions.map(({ step }) => step.slice('comfort-'.length))), stands: stands(scene, id), suggestions };
    if (offer || last) changed();
  }
  return {
    /** An edit was kept (reporting-history.ts), with the design before it. */
    edited(was: EditorScene): void {
      before ??= was;
      lifetime.cancelTimeout(timer as never);
      timer = lifetime.timeout(ask, AFTER);
    },
    /** What is offered for the chosen piece as it stands: nothing once it was changed again or taken back. */
    offers: (): readonly Suggestion[] => offer && model.scene.activeWardrobe === offer.piece && stands(model.scene, offer.piece) === offer.stands ? offer.suggestions : [],
  };
}
