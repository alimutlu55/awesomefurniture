import { createHeightFit, heightRefusal, type HeightStep } from '../../application/commands/height-fit';
import type { EditorScene } from '../../application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { pieceUser, userText } from '../../domain/ergonomics/piece-users';
import { lengthWithUnit } from './length-unit-state';
import type { Suggestion } from './toolbar-suggestion';

export interface HeightOfferPorts {
  readonly model: { readonly scene: EditorScene; snapshot(): string; restore(raw: string): void };
  readonly studioCtx: StudioContext;
  readonly history: { checkpoint(snapshot: string): void };
  readonly inspector: { update(keep?: boolean): void; histUI(): void };
  readonly shell: { toast(message: string, action?: undefined, hold?: number, always?: boolean): void };
}

/**
 * What stands in the project at another height, offered the person's once they have set how tall they are
 * (height-fit.ts): nothing there moves by itself. One tap over the toolbar for each kitchen, for the desks and for the
 * benches, each one undo step. Offered only for what stood there when the height was set, while that height is the
 * project's: not after undo, nor in a project opened later. So is a desk or a bench whose own user was just said
 * (piece-user-field.ts), at a height that suits them.
 */
export function createHeightOffer({ model, studioCtx, history, inspector, shell }: HeightOfferPorts) {
  requireStudioCtx(studioCtx, 'createHeightOffer');
  const { heightSteps, heightStep, fitHeight } = createHeightFit({ studioCtx });
  let set: { readonly person: number; readonly standing: ReadonlySet<number> } | null = null;
  /** The pieces whose own user was said, and who that was. */
  const users = new Map<number, string>();
  const userOf = (id: number) => { const piece = model.scene.wardrobes.find(p => p.id === id), user = piece && pieceUser(piece.state); return user ? userText(user) : ''; };
  const asked = (id: number) => users.has(id) ? users.get(id) === userOf(id) : !!set && set.person === model.scene.personHeight && set.standing.has(id);
  const steps = () => set || users.size ? heightSteps(model.scene).filter(step => step.pieces.some(asked)) : [];
  function take(step: HeightStep): boolean {
    const fit = fitHeight(model.scene, step);
    if (fit.ok === false) { shell.toast(heightRefusal(fit, step.what, lengthWithUnit), undefined, 8000, true); return false; }
    history.checkpoint(model.snapshot());
    model.restore(JSON.stringify(fit.scene));
    inspector.update(true); inspector.histUI();
    shell.toast(`Set to ${lengthWithUnit(step.to)}.`, undefined, 4000, true);
    return true;
  }
  return {
    /** Brings the kitchen, the desk or the bench piece `id` belongs to to `to`: the Comfort check's button. */
    fit(id: number, to: number): boolean {
      const step = heightStep(model.scene, id, to);
      return !!step && take(step);
    },
    /** The person's height was set, or cleared. */
    heightSet(): void {
      const { personHeight, wardrobes } = model.scene;
      set = personHeight === undefined ? null : { person: personHeight, standing: new Set(wardrobes.filter(piece => !pieceUser(piece.state)).map(piece => piece.id)) };
    },
    /** Who uses these pieces was said. */
    userSet(ids: readonly number[]): void { for (const id of ids) users.set(id, userOf(id)); },
    /** Whether the heights of piece `id` are this offer's to speak of: they are not said twice (comfort-offer.ts). */
    speaksOf: (id: number): boolean => steps().some(step => step.pieces.includes(id)),
    /** What is offered, the chosen piece's own first; `only`: what is offered for these pieces. */
    offers(only?: readonly number[]): Suggestion[] {
      const chosen = (step: HeightStep) => Number(step.pieces.includes(model.scene.activeWardrobe));
      return steps().filter(step => !only || step.pieces.some(id => only.includes(id))).sort((a, b) => chosen(b) - chosen(a)).map(step => ({
        key: ['height', step.what, step.to, ...step.pieces].join(':'), step: 'person-height', tool: 'fit-height', run: () => { take(step); },
        action: `Set the ${step.what} to ${lengthWithUnit(step.to)}`,
        text: `Now at ${lengthWithUnit(step.from)}. ` + (!step.user ? Math.abs(step.to - step.suits) < .05 ? 'For your height:' : 'Nearest to your height:'
          : `${Math.abs(step.to - step.suits) < .05 ? 'For' : 'Nearest for'} ${userText(step.user, lengthWithUnit)}:`) }));
    },
  };
}
