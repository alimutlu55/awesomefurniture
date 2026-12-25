import { mountMobileSheet } from '../../../kit/presentation/mobile-sheet.js';
import { createPageHead, pageTop } from '../../../kit/presentation/page-head';
import type { MakeViewPorts } from './make-view.ports';

const SVG = 'http://www.w3.org/2000/svg';
type SheetOptions = Parameters<typeof mountMobileSheet>[0];

/**
 * What Make puts round the editor's view: the overlay its measurements are written on, over the view, and its panel in
 * the editor's own panel style: beside the room a page over Make's own (page-head.ts), and on a phone a bottom sheet (Parts,
 * with a way back to all parts).
 */
export function mountMakeChrome({ doc, lifetime, app, panels, view, desktop, back, close }: {
  readonly doc: MakeViewPorts['dom']['document']; readonly lifetime: SheetOptions['lifetime']; readonly app: HTMLElement;
  /** What the editor's panels stand in. */
  readonly panels: HTMLElement; readonly view: HTMLElement;
  readonly desktop: NonNullable<SheetOptions['docked']>; readonly close: () => void;
  /** One step back, beside the room. */
  readonly back: () => void;
}) {
  const overlay = doc.createElementNS(SVG, 'svg') as SVGSVGElement;
  for (const [name, value] of [['class', 'make-overlay'], ['aria-hidden', 'true'], ['translate', 'no']] as const) overlay.setAttribute(name, value);
  view.append(overlay);
  const panel = doc.createElement('div');
  panel.className = 'pop editor-panel make-panel';
  panel.dataset.contextSection = 'make-parts';
  panel.dataset.fixedUnit = '';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Parts');
  panel.innerHTML = '<div class="ph"><b class="make-title" data-i18n-sense="board">Parts</b><span class="pbtns"><button type="button" class="make-back" aria-label="All parts" title="All parts">‹</button>'
    + '<button type="button" class="make-close" aria-label="Close" title="Close">×</button></span></div><div class="make-body"></div>';
  const page = createPageHead(doc, back);
  // A page is called after its part: "Back" is a board there.
  page.host.querySelector<HTMLElement>('.page-title')!.dataset.i18nSense = 'board';
  panel.prepend(pageTop(doc, page.host));
  panels.append(panel);
  mountMobileSheet({ document: doc, lifetime, panel, name: 'Parts', close, bottom: true, scene: app, docked: desktop });
  return { overlay, panel, page };
}
