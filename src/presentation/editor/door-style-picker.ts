import { fittingsShowFronts, furnitureModule } from '../../domain/furniture/furniture';
import { ownsFront } from '../../domain/wardrobe/fittings';
import { frontStyle, madeIn, madeStyle, resolveFronts, styleOverlays, type FrontOverlay } from '../../domain/wardrobe/front-styles';
import { frontStyleArt } from './front-style-art';
import { esc } from './leaf-popover-cards';
import { frontRevealSteps } from '../../domain/wardrobe/front-values';
import { frontRevealChoices } from '../../domain/construction/front-reveal-choices';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { getDecor } from '../../domain/materials/decor-catalog';
import { slides } from '../../domain/wardrobe/sliding-doors';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { createDesignCommands } from '../../application/commands/design-commands';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

type Commands = Pick<ReturnType<typeof createDesignCommands>, 'setFrontStyle' | 'setFrontOverlay' | 'setFrontReveal'>;

/** The gap's choices: one button for each reveal the piece's range offers. Mm. */
const revealChoices = (reveals: readonly number[]) => reveals.map(mm => ({ value: String(mm), text: mm + ' mm', title: 'The gap round each door' }));

/** The section's markup: the offered styles' cards, the gap's and the offered overlays' buttons. */
export function doorStyleHtml(catalog: Pick<StudioContext, 'offered'>): string {
  const seg = (label: string, name: string, values: readonly { value: string; text: string; title?: string }[]) =>
    `<div class="door-hang" role="group" aria-label="${label}"><span>${label}</span><div class="door-hang-seg">`
    + values.map(v => `<button type="button" data-${name}="${esc(v.value)}"${v.title ? ` title="${esc(v.title)}"` : ''}>${esc(v.text)}</button>`).join('') + '</div></div>';
  return '<div class="door-hang"><span>Door style</span></div>'
    + `<div class="door-grid door-styles" role="group" aria-label="Door style">${catalog.offered('front-styles').map(s => `<button type="button" data-front-style="${esc(s.id)}">`
      + `<span class="door-art"><svg viewBox="0 0 46 44" fill="none" stroke="#77736c" stroke-width="1">${frontStyleArt(s.item)}</svg></span><span>${esc(s.label)}</span></button>`).join('')}</div>`
    + '<p class="door-style-note" hidden></p>'
    + seg('Gap', 'front-reveal', revealChoices(frontRevealSteps()))
    // An overlay's button reads the first word of its name (Full, Half, Inset).
    + seg('Overlay', 'front-overlay', catalog.offered('front-overlays').map(o => ({ value: o.id, text: o.label.split(' ')[0]!, title: o.label })));
}

/**
 * The cabinet's door style in the Doors & handles panel: a card for each style the business offers (`catalog`, each drawn
 * from its geometry and numbers), then the gap round each door and how the doors sit on the carcass (the offered overlays
 * the style can hang), as the panel's own segmented controls. Each choice is one undo step. A style made only in some
 * decors says so when the fronts' decor is not one of them.
 */
export function appendDoorStyle(root: HTMLElement, commands: Commands, catalog: Pick<StudioContext, 'offered'>) {
  const document = root.ownerDocument, section = document.createElement('div');
  section.className = 'door-style'; section.dataset.doorStyle = '';
  section.innerHTML = doorStyleHtml(catalog);
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-front-style]')) b.onclick = () => commands.setFrontStyle(b.dataset.frontStyle!);
  // The gap's buttons are redrawn by syncDoorStyle when the piece's range differs, so one click handler serves them all.
  const gap = section.querySelector<HTMLElement>('[data-front-reveal]')!.parentElement!;
  gap.onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-front-reveal]');
    if (b) commands.setFrontReveal(Number(b.dataset.frontReveal));
  };
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-front-overlay]')) b.onclick = () => commands.setFrontOverlay(b.dataset.frontOverlay as FrontOverlay);
  root.appendChild(section);
}

/** The door style and gap choices the studio offers. */
export function createDoorStylePicker({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDoorStylePicker');

  /** The gap's buttons on this piece, smallest first: the reveals the business allows it (2, 3, 4 mm on the platform), and a
   * saved reveal it no longer allows (D3), so the piece's own gap still shows as chosen. Mm. */
  function gapChoices(design: EditorDesign, limits: Pick<ParameterLimits, 'limitFor'>): number[] {
    const allowed = frontRevealChoices(studioCtx, design, limits), saved = design.fronts?.reveal;
    return saved === undefined || allowed.includes(saved) ? allowed : [...allowed, saved].sort((a, b) => a - b);
  }

  /** Shows the cabinet's style, gap and overlay as chosen; hidden when it has no hinged doors. `limits`: what the business
   * allows the gap to be on this piece (B69). */
  function syncDoorStyle(root: HTMLElement, design: EditorDesign, limits: Pick<ParameterLimits, 'limitFor'>) {
    const section = root.querySelector<HTMLElement>('[data-door-style]');
    if (!section) return;
    // Sliding leaves have their own settings (sliding-doors-panel.ts): no style, gap or overlay.
    // A piece with no doors still has fronts to style where its fittings show their own (a kitchen drawer unit).
    section.hidden = slides(design) || (design.doors === 'none' && !(fittingsShowFronts(design) && design.secs.some(bay => bay.some(it => ownsFront(it.k)))));
    const fronts = resolveFronts(studioCtx, design), style = frontStyle(studioCtx, fronts.style) ?? madeStyle(studioCtx, design);
    const reveals = gapChoices(design, limits);
    const gap = section.querySelector<HTMLElement>('[data-front-reveal]')?.parentElement;
    if (gap && [...gap.querySelectorAll<HTMLElement>('[data-front-reveal]')].map(b => b.dataset.frontReveal).join() !== reveals.join()) {
      gap.innerHTML = revealChoices(reveals).map(v => `<button type="button" data-front-reveal="${v.value}" title="${v.title}">${v.text}</button>`).join('');
    }
    const mark = (b: HTMLElement, on: boolean) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };
    for (const b of section.querySelectorAll<HTMLElement>('[data-front-style]')) mark(b, b.dataset.frontStyle === fronts.style);
    for (const b of section.querySelectorAll<HTMLElement>('[data-front-reveal]')) mark(b, Number(b.dataset.frontReveal) === fronts.reveal);
    for (const b of section.querySelectorAll<HTMLButtonElement>('[data-front-overlay]')) {
      mark(b, b.dataset.frontOverlay === fronts.overlay);
      // A kitchen unit's doors sit on its carcass edge as its fittings' fronts do (FurnitureModule.doorFit): no overlay to choose.
      b.hidden = furnitureModule(design).doorFit.onEdge || !styleOverlays(style).some(o => o.key === b.dataset.frontOverlay);
    }
    const overlays = section.querySelector<HTMLElement>('[aria-label="Overlay"]');
    if (overlays) overlays.hidden = ![...overlays.querySelectorAll<HTMLElement>('[data-front-overlay]')].some(b => !b.hidden);
    // A frame and panel, or a routed edge, is machined: only in the decors the style is made in.
    const decor = getDecor(studioCtx, resolveMaterials(design).frontDecorId), note = section.querySelector<HTMLElement>('.door-style-note')!;
    note.hidden = madeIn(style, decor);
    note.textContent = note.hidden ? '' : 'Change Finish › Fronts for this style. Showing flat doors.';
  }
  return { gapChoices, syncDoorStyle };
}
