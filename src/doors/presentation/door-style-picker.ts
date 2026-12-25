import type { FrontOverlay } from '../../design/domain/wardrobe/front-settings';
import { furnitureTraits } from '../../design/domain/furniture/furniture-traits';
import { frontsMeetCarcass, shownFronts } from '../../furniture/domain/drawings/drawer-fronts';
import { frontStyle, madeStyle, resolveFronts, styleOverlays } from '../../furniture/domain/wardrobe/front-styles';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { styleBlockReason, styleCard } from '../../furniture/presentation/front-style-cards';
import { madeFrontLeaf } from '../../furniture/domain/wardrobe/made-fronts';
import { itemFrontTools } from '../../furniture/domain/drawings/fronts';
import { styleFits } from '../../furniture/domain/wardrobe/front-geometries';
import { foldCards } from '../../kit/presentation/folded-cards';
import { madeIn } from '../../catalogue/domain/wardrobe/front-style-items';
import { esc } from '../../furniture/presentation/leaf-popover-cards';
import { frontRevealSteps } from '../../furniture/domain/wardrobe/front-values';
import { frontRevealChoices } from '../../catalogue/domain/construction/front-reveal-choices';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { getDecor } from '../../catalogue/domain/materials/decor-catalog';
import { slides } from '../../furniture/domain/wardrobe/sliding-doors';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { DoorCommands } from '../application/commands/door-commands';
import type { ParameterLimits } from '../../catalogue/domain/parameter-limits-port';

type Commands = Pick<DoorCommands, 'setFrontStyle' | 'setFrontOverlay' | 'setFrontReveal'>;

/** How the doors sit on the frame, in a line and drawn from above. A business's own way of seating them says nothing here. */
const SEATS: Readonly<Record<string, { readonly text: string; readonly door: readonly [x: number, y: number, width: number] }>> = {
  full: { text: 'The doors cover the front edges of the frame.', door: [6, 21, 52] },
  half: { text: 'The doors cover half of the frame’s front edges.', door: [9, 21, 46] },
  inset: { text: 'The doors stand inside the frame, level with its front edges.', door: [13, 14, 38] },
};
const seatArt = ([x, y, width]: readonly [number, number, number]) => '<svg viewBox="0 0 64 30" aria-hidden="true"><path d="M6 2h6v18H6zM52 2h6v18h-6z"/>'
  + `<rect class="door" x="${x}" y="${y}" width="${width}" height="6" rx="1"/></svg>`;

/** The gap's choices: one button for each reveal the piece's range offers. Mm. */
const revealChoices = (reveals: readonly number[]) => reveals.map(mm => ({ value: String(mm), text: mm + ' mm', title: 'The gap round each front' }));

/** The section's markup: the offered styles' cards, the gap's, and the offered overlays' buttons. Each row
 * is found by what it sets (`data-front-row`): its label is translated. */
export function doorStyleHtml(catalog: Pick<StudioContext, 'offered'>): string {
  const seg = (label: string, name: string, values: readonly { value: string; text: string; title?: string }[]) =>
    `<div class="door-hang" data-front-row="${name}" role="group" aria-label="${label}"><span>${label}</span><div class="door-hang-seg">`
    + values.map(v => `<button type="button" data-${name}="${esc(v.value)}"${v.title ? ` title="${esc(v.title)}"` : ''}>${esc(v.text)}</button>`).join('') + '</div></div>';
  // Its tab names it: the heading is there for Mixed, said of several pieces (doors-scope.ts).
  return '<div class="door-hang door-style-title bar-head"><span>Style</span></div>'
    + `<div class="door-grid door-styles bar-cards" role="group" aria-label="Style">${catalog.offered('front-styles').map(s => styleCard(s.item, s.label, 'front-style')).join('')}</div>`
    + '<p class="door-style-note" hidden></p>'
    + seg('Gap', 'front-reveal', revealChoices(frontRevealSteps()))
    + '<p class="door-style-note" data-gap-note>The space left round each closed door.</p>'
    // An overlay's button reads the first word of its name (Full, Half, Inset).
    + seg('Overlay', 'front-overlay', catalog.offered('front-overlays').map(o => ({ value: o.id, text: o.label.split(' ')[0]!, title: o.label })))
    + '<p class="door-style-note front-seat" data-seat-note hidden></p>';
}

/**
 * The cabinet's door style in the Fronts panel: a card for each style the business offers (`catalog`, each drawn
 * from its geometry and numbers), then the gap round each door and how the doors sit on the carcass (the offered overlays
 * the style can hang), as the panel's own segmented controls. Each choice is one undo step. A style made only in some decors says so when the fronts' decor is not one of them,
 * and its card then shows those (`finishesFor`).
 */
export function appendDoorStyle(root: HTMLElement, commands: Commands, catalog: Pick<StudioContext, 'offered'>, finishesFor: (style: string) => void) {
  const document = root.ownerDocument, section = document.createElement('div');
  section.className = 'door-style bar-group'; section.dataset.doorStyle = '';
  section.innerHTML = doorStyleHtml(catalog);
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-front-style]')) b.onclick = () => (b.dataset.needsFinish === undefined ? commands.setFrontStyle : finishesFor)(b.dataset.frontStyle!);
  // The gap's buttons are redrawn by syncDoorStyle when the piece's range differs, so one click handler serves them all.
  const gap = section.querySelector<HTMLElement>('[data-front-reveal]')!.parentElement!;
  gap.onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-front-reveal]');
    if (b) commands.setFrontReveal(Number(b.dataset.frontReveal));
  };
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-front-overlay]')) b.onclick = () => commands.setFrontOverlay(b.dataset.frontOverlay as FrontOverlay);
  foldCards(section.querySelector('.door-style-title')!, section.querySelector('.door-styles')!, 'Style');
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

  /** Shows the cabinet's style, gap and overlay as chosen; hidden when it shows no front. `limits`: what the business
   * allows the gap to be on this piece (B69). */
  function syncDoorStyle(root: HTMLElement, design: EditorDesign, limits: Pick<ParameterLimits, 'limitFor'>) {
    const section = root.querySelector<HTMLElement>('[data-door-style]');
    if (!section) return;
    // Sliding leaves have their own settings (sliding-doors-panel.ts): no style, gap or overlay.
    // With no doors yet, a style is what the next ones get.
    section.hidden = slides(design);
    // Inset drawer fronts with no doors stand in their own room: no gap or overlay to set.
    const seated = frontsMeetCarcass(design), gapRow = section.querySelector<HTMLElement>('[data-front-row="front-reveal"]');
    if (gapRow) gapRow.hidden = !seated;
    section.querySelector<HTMLElement>('[data-gap-note]')!.hidden = !seated;
    const fronts = resolveFronts(studioCtx, design), style = frontStyle(studioCtx, fronts.style) ?? madeStyle(studioCtx, design);
    const reveals = gapChoices(design, limits);
    const gap = section.querySelector<HTMLElement>('[data-front-reveal]')?.parentElement;
    if (gap && [...gap.querySelectorAll<HTMLElement>('[data-front-reveal]')].map(b => b.dataset.frontReveal).join() !== reveals.join()) {
      gap.innerHTML = revealChoices(reveals).map(v => `<button type="button" data-front-reveal="${v.value}" title="${v.title}">${v.text}</button>`).join('');
    }
    const mark = (b: HTMLElement, on: boolean) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };
    for (const b of section.querySelectorAll<HTMLElement>('[data-front-reveal]')) mark(b, Number(b.dataset.frontReveal) === fronts.reveal);
    for (const b of section.querySelectorAll<HTMLButtonElement>('[data-front-overlay]')) {
      mark(b, b.dataset.frontOverlay === fronts.overlay);
      // A kitchen unit's doors sit on its carcass edge as its fittings' fronts do (FurnitureModule.doorFit): no overlay to choose.
      b.hidden = !seated || furnitureTraits(design).doorFit.onEdge || !styleOverlays(style).some(o => o.key === b.dataset.frontOverlay);
    }
    const overlays = section.querySelector<HTMLElement>('[data-front-row="front-overlay"]');
    if (overlays) overlays.hidden = ![...overlays.querySelectorAll<HTMLElement>('[data-front-overlay]')].some(b => !b.hidden);
    const seat = section.querySelector<HTMLElement>('[data-seat-note]')!, how = overlays?.hidden === false ? SEATS[fronts.overlay] : undefined;
    seat.hidden = !how;
    if (how && seat.dataset.seat !== fronts.overlay) { seat.dataset.seat = fronts.overlay; seat.innerHTML = `${seatArt(how.door)}<span>${how.text}</span>`; }
    const current = getDecor(studioCtx, resolveMaterials(design).frontDecorId), note = section.querySelector<HTMLElement>('.door-style-note')!;
    const grid = section.querySelector<HTMLElement>('.door-styles')!;
    grid.hidden = design.doors === 'glass' || current.category === 'glass_mirror';
    section.querySelector<HTMLElement>('.door-hang')!.hidden = grid.hidden;
    note.hidden = true;
    if (grid.hidden) return;
    const shapes = shownFronts(studioCtx, design).filter(f => !f.style).map(madeFrontLeaf);
    const context = { current, shapes };
    for (const b of grid.querySelectorAll<HTMLButtonElement>('[data-front-style]')) {
      const def = frontStyle(studioCtx, b.dataset.frontStyle);
      if (!def) continue;
      const reason = styleBlockReason(def, context);
      // It fits, and only the finish is another: the card stays to press, and shows the finishes it is made in.
      const finish = !!reason && !madeIn(def, current) && !(shapes.length && !shapes.some(leaf => styleFits(def, leaf)));
      b.disabled = !!reason && !finish;
      b.toggleAttribute('data-needs-finish', finish);
      const hint = b.querySelector('small')!;
      if (hint.textContent !== (reason ?? '')) hint.textContent = reason ?? '';
      mark(b, b.dataset.frontStyle === fronts.style && !reason);
    }
    note.textContent = styleBlockReason(style, context) ? 'Showing flat fronts. Choose a style and finish that fit.'
      : shapes.some(leaf => !styleFits(style, leaf)) ? 'Fronts that are too small or shaped differently stay flat.'
      : [...Object.values(fronts.leaves), ...design.secs.flat().filter(it => itemFrontTools(design, it).ownDecor)].some(l => l.style || l.decor) ? 'Fronts with their own style or finish keep those settings.' : '';
    note.hidden = !note.textContent;
  }

  return { gapChoices, syncDoorStyle };
}
