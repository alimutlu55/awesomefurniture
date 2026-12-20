import type { CatalogPort } from '../../domain/catalog/catalog-port';
import type { EditorScene } from '../../application/projects/editor-scene';
import { fitRunToWall, runGap } from '../../application/commands/run-fit';
import { lengthWithUnit } from './length-unit-state';

const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

export interface RunFitOfferPorts {
  readonly dom: { $(selector: string): HTMLElement };
  readonly model: { readonly scene: EditorScene; snapshot(): string; restore(raw: string): void };
  readonly history: { checkpoint(snapshot: string): void };
  readonly catalog: CatalogPort;
  readonly lifetime: { listen(target: EventTarget, type: string, handler: (event: Event) => void): unknown };
  /** Furniture is what is being edited: not the room, nor a part of it. */
  readonly selectionState: { readonly viewMode: string; readonly room: unknown };
  readonly inspector: { update(keep?: boolean): void; histUI(): void };
  readonly shell: { toast(message: string, action?: undefined, hold?: number, always?: boolean): void };
  track(event: 'kitchen_fitted_to_wall', properties: { from: 'suggestion' | 'size'; cabinets_resized: number; cabinets_added: number }): void;
}

/**
 * Fit to wall, offered where a kitchen stops short of its wall (run-fit.ts): a quiet button under the Size sliders, and a
 * suggestion over the room, the piece picker's bar with a close button. One tap fits the whole kitchen in one undo step;
 * nothing is chosen. A suggestion closed stays closed for that gap, and it gives way to an open panel. It is drawn with
 * the kitchen's panel, on every update of the editor.
 */
export function withRunFitOffer<P extends { render(): void }>(panel: P, { dom, model, history, catalog, lifetime, selectionState, inspector, shell, track }: RunFitOfferPorts): P {
  const listen = (target: EventTarget, type: string, handler: (event: Event) => void) => void lifetime.listen(target, type, handler);
  const toast = (message: string) => shell.toast(message, undefined, 4000, true);
  const view = dom.$('#view'), doc = view.ownerDocument;
  const button = doc.createElement('button');
  button.type = 'button'; button.id = 'fit-run'; button.className = 'fill-gap'; button.hidden = true;
  button.textContent = 'Fit the kitchen to the wall';
  const bar = doc.createElement('div');
  bar.className = 'piece-picker next-step'; bar.hidden = true; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Suggestion');
  bar.innerHTML = `<button type="button" class="pp-close" data-fit-close aria-label="Close">${CROSS}</button>`
    + '<span class="pp-count" aria-live="polite"></span><button type="button" class="pp-apply" data-fit-apply>Fit to wall</button>';
  view.append(bar);
  const text = bar.querySelector<HTMLElement>('.pp-count')!;
  const closed = new Set<string>();
  // Whether the kitchen as it stands can be fitted, found once for each state of it: nothing is offered that would be refused.
  let key = '', known = '', can = false;

  function fit(from: 'suggestion' | 'size') {
    const result = fitRunToWall(model.scene, catalog);
    if (!result.ok) { toast(result.message); return; }
    history.checkpoint(model.snapshot());
    model.restore(JSON.stringify(result.scene));
    track('kitchen_fitted_to_wall', { from, cabinets_resized: result.resized, cabinets_added: result.added });
    toast(result.added ? (result.added === 1 ? 'Fitted to the wall. 1 cabinet added.' : 'Fitted to the wall. ' + result.added + ' cabinets added.') : 'Fitted to the wall.');
    inspector.update(true); inspector.histUI();
  }
  listen(button, 'click', () => fit('size'));
  listen(bar.querySelector('[data-fit-apply]')!, 'click', () => fit('suggestion'));
  listen(bar.querySelector('[data-fit-close]')!, 'click', () => { closed.add(key); bar.hidden = true; });

  function render() {
    const sliders = dom.$('#sliders'), fill = sliders.querySelector<HTMLElement>('.fill-gap:not(#fit-run)');
    if (!button.isConnected && fill) fill.after(button);
    const open = selectionState.viewMode !== 'studio' && !selectionState.room ? runGap(model.scene) : null, app = dom.$('#app'), toolbar = dom.$('#toolbar');
    key = open ? [open.left, open.right, ...model.scene.wardrobes.map(piece => [piece.id, piece.state.w, Math.round(piece.x * 10), Math.round(piece.z * 10), piece.angle].join('/'))].join(':') : '';
    if (open && key !== known) { known = key; can = fitRunToWall(model.scene, catalog).ok; }
    const gap = open && can ? open : null;
    button.hidden = !gap;
    // The app decides: where the whole kitchen can be fitted, that is the one thing offered, not widening this one unit.
    if (gap && fill) fill.hidden = true;
    const busy = /(^|\s)(inspecting|[a-z-]+-open)(\s|$)/.test(app.className) || !!app.querySelector('.picking') || toolbar.querySelector('.toolbar-handle')?.getAttribute('aria-expanded') === 'true';
    bar.hidden = !gap || busy || closed.has(key);
    if (bar.hidden || !gap) return;
    text.textContent = lengthWithUnit(gap.left + gap.right) + ' free between the kitchen and the wall.';
    // Over a toolbar at the bottom of the screen; where the toolbar is at the top, at the bottom as the piece picker is.
    const box = view.getBoundingClientRect(), tools = toolbar.getBoundingClientRect();
    bar.style.bottom = tools.height && tools.top > box.top + box.height / 2 ? Math.round(box.bottom - tools.top + 8) + 'px' : '';
  }
  return { ...panel, render() { panel.render(); render(); } };
}
