import { createHeightFit, heightRefusal, type HeightStep } from '../../application/commands/height-fit';
import type { EditorScene } from '../../application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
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
 * project's: not after undo, nor in a project opened later.
 */
export function createHeightOffer({ model, studioCtx, history, inspector, shell }: HeightOfferPorts) {
  requireStudioCtx(studioCtx, 'createHeightOffer');
  const { heightSteps, heightStep, fitHeight } = createHeightFit({ studioCtx });
  let set: { readonly person: number; readonly standing: ReadonlySet<number> } | null = null;
  const steps = () => set && set.person === model.scene.personHeight ? heightSteps(model.scene).filter(step => step.pieces.some(id => set!.standing.has(id))) : [];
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
      set = personHeight === undefined ? null : { person: personHeight, standing: new Set(wardrobes.map(piece => piece.id)) };
    },
    offers(): Suggestion[] {
      return steps().map(step => ({ key: ['height', step.what, step.to, ...step.pieces].join(':'), step: 'person-height', tool: 'fit-height', run: () => { take(step); },
        action: `Set the ${step.what} to ${lengthWithUnit(step.to)}`,
        text: Math.abs(step.to - step.suits) < .05 ? `Now at ${lengthWithUnit(step.from)}. For your height:` : `Now at ${lengthWithUnit(step.from)}. Nearest to your height:` }));
    },
  };
}
