import { furnitureModule } from '../../domain/furniture/furniture';
import { frontsMeetCarcass, shownFronts } from '../../domain/drawings/drawer-fronts';
import { frontStyle, madeStyle, resolveFronts, styleOverlays, type FrontOverlay } from '../../domain/wardrobe/front-styles';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { styleBlockReason, styleCard } from './front-style-cards';
import { madeFrontLeaf } from '../../domain/wardrobe/made-fronts';
import { itemFrontTools } from '../../domain/drawings/fronts';
import { styleFits } from '../../domain/wardrobe/front-geometries';
import { esc } from './leaf-popover-cards';
import { frontRevealSteps } from '../../domain/wardrobe/front-values';
import { frontRevealChoices } from '../../domain/construction/front-reveal-choices';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { getDecor } from '../../domain/materials/decor-catalog';
import { slides } from '../../domain/wardrobe/sliding-doors';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { createDesignCommands } from '../../application/commands/design-commands';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import type { DrawerSizing } from '../../domain/wardrobe/drawer-stacks';
import { createDrawerSizingReader, DRAWER_SIZING_ROW, drawerSizingChoices, showDrawerSizing } from './drawer-sizing-row';

type Commands = Pick<ReturnType<typeof createDesignCommands>, 'setFrontStyle' | 'setFrontOverlay' | 'setFrontReveal' | 'setDrawerSizing'>;

/** The gap's choices: one button for each reveal the piece's range offers. Mm. */
const revealChoices = (reveals: readonly number[]) => reveals.map(mm => ({ value: String(mm), text: mm + ' mm', title: 'The gap round each front' }));

/** The section's markup: the offered styles' cards, the gap's, the offered overlays' and the drawer fronts' buttons. Each row
 * is found by what it sets (`data-front-row`): its label is translated. */
export function doorStyleHtml(catalog: Pick<StudioContext, 'offered'>): string {
  const seg = (label: string, name: string, values: readonly { value: string; text: string; title?: string }[]) =>
    `<div class="door-hang" data-front-row="${name}" role="group" aria-label="${label}"><span>${label}</span><div class="door-hang-seg">`
    + values.map(v => `<button type="button" data-${name}="${esc(v.value)}"${v.title ? ` title="${esc(v.title)}"` : ''}>${esc(v.text)}</button>`).join('') + '</div></div>';
  // Its tab names it: the heading is there for Mixed, said of several pieces (doors-scope.ts).
  return '<div class="door-hang door-style-title"><span>Style</span></div>'
    + `<div class="door-grid door-styles" role="group" aria-label="Style">${catalog.offered('front-styles').map(s => styleCard(s.item, s.label, 'front-style')).join('')}</div>`
    + '<p class="door-style-note" hidden></p>'
    + seg('Gap', 'front-reveal', revealChoices(frontRevealSteps()))
    // An overlay's button reads the first word of its name (Full, Half, Inset).
    + seg('Overlay', 'front-overlay', catalog.offered('front-overlays').map(o => ({ value: o.id, text: o.label.split(' ')[0]!, title: o.label })))
    + seg(DRAWER_SIZING_ROW, 'drawer-sizing', drawerSizingChoices);
}

/**
 * The cabinet's door style in the Fronts panel: a card for each style the business offers (`catalog`, each drawn
 * from its geometry and numbers), then the gap round each door and how the doors sit on the carcass (the offered overlays
 * the style can hang), and how the fronts of its drawer stacks share their height, as the panel's own segmented controls.
 * Each choice is one undo step. A style made only in some decors says so when the fronts' decor is not one of them.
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
  for (const b of section.querySelectorAll<HTMLButtonElement>('[data-drawer-sizing]')) b.onclick = () => commands.setDrawerSizing(b.dataset.drawerSizing as DrawerSizing);
  root.appendChild(section);
}

/** The door style and gap choices the studio offers. */
export function createDoorStylePicker({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDoorStylePicker');
  const { sizingShown } = createDrawerSizingReader({ studioCtx });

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
    // With no doors yet, a style is what the next ones get: the faint doors on the piece show it (viewport/ghost-doors.ts).
    section.hidden = slides(design);
    // Inset drawer fronts with no doors stand in their own room: no gap or overlay to set.
    const seated = frontsMeetCarcass(design), gapRow = section.querySelector<HTMLElement>('[data-front-row="front-reveal"]');
    if (gapRow) gapRow.hidden = !seated;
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
      b.hidden = !seated || furnitureModule(design).doorFit.onEdge || !styleOverlays(style).some(o => o.key === b.dataset.frontOverlay);
    }
    const overlays = section.querySelector<HTMLElement>('[data-front-row="front-overlay"]');
    if (overlays) overlays.hidden = ![...overlays.querySelectorAll<HTMLElement>('[data-front-overlay]')].some(b => !b.hidden);
    showDrawerSizing(section.querySelector<HTMLElement>('[data-front-row="drawer-sizing"]'), sizingShown(design));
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
      b.disabled = !!reason;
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
