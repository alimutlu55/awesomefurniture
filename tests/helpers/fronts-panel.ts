import type { StudioContext } from '../../src/catalogue/domain/studio-context';
import { createHandlesPanel } from '../../src/furniture/presentation/handles-panel';
import { page } from './browser-page';

/** The Fronts panel of a business, on a page of its own. */
export const frontsPanel = (studioCtx: StudioContext) => createHandlesPanel(page.window.document as unknown as Document,
  { studioCtx, handleFinish() {}, handle() {}, accessory() {}, pieces: () => 1 });

/** The metals of a row, in order: the key of each, the name it is read out by, its look, and whether it is the chosen one. */
export const metals = (panel: ParentNode, row: 'colour' | 'fittings') => [...panel.querySelectorAll<HTMLElement>(`[data-row="${row}"] .hp-dot`)].map(dot => ({
  key: dot.dataset.handleFinish ?? dot.dataset.accessoryFinish, name: dot.getAttribute('aria-label'),
  look: dot.querySelector('i')!.getAttribute('style'), on: dot.getAttribute('aria-pressed') === 'true',
}));
