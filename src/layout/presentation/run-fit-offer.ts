import type { StudioContext } from '../../catalogue/domain/studio-context';
import type { DesignHistory } from '../../editing/application/history/design-edits';
import type { EditorScene } from '../../editing/application/projects/editor-scene';
import { createRunFit, type FittedRun } from '../application/commands/run-fit';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';

export interface RunFitOfferPorts {
  readonly dom: { $(selector: string): HTMLElement };
  readonly model: { readonly scene: EditorScene };
  readonly history: Pick<DesignHistory, 'replaceWith'>;
  readonly studioCtx: StudioContext;
  readonly lifetime: { listen(target: EventTarget, type: string, handler: (event: Event) => void): unknown };
  /** Furniture is what is being edited: not the room, nor a part of it; `focusOn`: one piece is selected. */
  readonly selectionState: { readonly viewMode: string; readonly room: unknown; readonly focusOn: boolean };
  readonly shell: { toast(message: string): void };
  track(event: 'kitchen_fitted_to_wall', properties: { from: 'suggestion' | 'size'; cabinets_resized: number; cabinets_added: number }): void;
  track(event: 'kitchen_length_set', properties: { cabinets_resized: number }): void;
}

/**
 * A kitchen sized as one item, in the Size panel (run-fit.ts). Under a unit's sliders: Fit the kitchen to the wall, where
 * it stops short of its wall. With no unit selected, the kitchen's own Size (the toolbar's `run-size`, which marks the
 * panel `data-run-size`): one typed width for the whole kitchen, and the same button. One tap or one number: the cabinets
 * share the change in one undo step, and nothing is chosen. The suggestion over the toolbar (next-steps.ts) presses the
 * same button. Drawn with the kitchen's panel, on every update of the editor.
 */
export function withRunFitOffer<P extends { render(): void }>(panel: P, ports: RunFitOfferPorts): P {
  const { dom, model, history, studioCtx, lifetime, selectionState, shell, track } = ports;
  const { fitRunToWall, fitRunToLength, runLength, fittableGap } = createRunFit({ studioCtx });
  const listen = (target: EventTarget, type: string, handler: (event: Event) => void) => void lifetime.listen(target, type, handler);
  const doc = dom.$('#view').ownerDocument;
  const button = doc.createElement('button');
  button.type = 'button'; button.id = 'fit-run'; button.className = 'fill-gap run-fit'; button.hidden = true;
  button.textContent = 'Fit to wall';
  const width = doc.createElement('div');
  width.className = 'size-control resize-field-control run-size';
  width.innerHTML = '<label for="run-width">Width</label><div class="run-size-row"><span class="run-size-field"><input type="number" inputmode="decimal" step="0.1" min="1" id="run-width"><small>cm</small></span>'
    + '<button type="button" data-run-step="-1" aria-label="Narrower">−</button><button type="button" data-run-step="1" aria-label="Wider">+</button></div>';
  const note = doc.createElement('p');
  note.className = 'run-size-note small-note'; note.textContent = 'The cabinets share the width.';
  const field = width.querySelector<HTMLInputElement>('#run-width')!;

  /** Puts a fitted kitchen in as one undo step; false with the reason said where it cannot be. */
  function apply(result: FittedRun): result is Extract<FittedRun, { ok: true }> {
    if (!result.ok) { shell.toast(result.message); return false; }
    history.replaceWith(result.scene);
    return true;
  }
  listen(button, 'click', () => {
    // The suggestion over the toolbar presses this button too, and says so first.
    const from = button.dataset.from === 'suggestion' ? 'suggestion' : 'size', result = fitRunToWall(model.scene);
    delete button.dataset.from;
    if (!apply(result)) return;
    track('kitchen_fitted_to_wall', { from, cabinets_resized: result.resized, cabinets_added: result.added });
    shell.toast(result.added ? (result.added === 1 ? 'Fitted to the wall. 1 cabinet added.' : 'Fitted to the wall. ' + result.added + ' cabinets added.') : 'Fitted to the wall.');
  });
  /** The whole kitchen made `length` long: its cabinets share the change. */
  function setLength(length: number) {
    const result = Number.isFinite(length) ? fitRunToLength(model.scene, length) : null;
    if (result && apply(result)) track('kitchen_length_set', { cabinets_resized: result.resized });
    render();
  }
  listen(field, 'change', () => setLength(field.valueAsNumber));
  // − and +: a centimetre at a time.
  for (const step of width.querySelectorAll<HTMLElement>('[data-run-step]')) listen(step, 'click', () => { const run = runLength(model.scene); if (run) setLength(Math.round(run.length + Number(step.dataset.runStep))); });
  listen(field, 'keydown', event => { if ((event as KeyboardEvent).key === 'Enter') field.blur(); });

  function render() {
    const sliders = dom.$('#sliders'), left = dom.$('#left'), fill = sliders.querySelector<HTMLElement>('.fill-gap:not(.run-fit)');
    // Beside the sliders, not among them: every field there is one of the selected piece's own sizes.
    if (!width.isConnected) sliders.before(width);
    if (!button.isConnected && fill) { fill.after(button); button.after(note); }
    const furniture = selectionState.viewMode !== 'studio' && !selectionState.room, run = furniture ? runLength(model.scene) : null;
    // The panel is the kitchen's while no unit is selected; a unit selected, it is that unit's Size again.
    if (left.dataset.runSize !== undefined && (!run || selectionState.focusOn || left.dataset.contextSection !== 'resize')) delete left.dataset.runSize;
    const trial = globalThis as unknown as { __trial?: { step?: boolean }; __sliding?: boolean };
    // TRIAL: what the run could take waits until the hand lets go of a slider.
    const gap = furniture && !(trial.__sliding && trial.__trial?.step !== false) ? fittableGap(model.scene) : null;
    button.hidden = !gap;
    if (gap && run?.wall) button.textContent = 'Fit to wall · ' + lengthWithUnit(run.wall);
    // The app decides: where the whole kitchen can be fitted, that is the one thing offered, not widening this one unit.
    if (gap && fill) fill.hidden = true;
    if (!run || left.dataset.runSize === undefined) return;
    if (doc.activeElement !== field && field.getRootNode() instanceof Node && (field.getRootNode() as Document | ShadowRoot).activeElement !== field) field.value = String(run.length);
  }
  return { ...panel, render() { panel.render(); render(); } };
}
