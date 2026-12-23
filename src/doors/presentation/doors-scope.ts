import { designKey } from '../../design/domain/design-settings';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { canHangDoors } from '../domain/door-plans';
import { showsFronts } from '../../furniture/domain/drawings/drawer-fronts';
import { resolveFronts } from '../../furniture/domain/wardrobe/front-styles';
import { resolveHandle } from '../../catalogue/domain/wardrobe/handles';
import { sectionWidths } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { slides } from '../../furniture/domain/wardrobe/sliding-doors';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { createDrawersTab } from './drawers-tab';

export interface DoorsScopePorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  /** The Fronts panel (handles-panel.ts), once it is mounted. */
  panel(): HTMLElement | null;
  /** The pieces a choice goes to when it is not the selected one's alone (editor-tools.ts); null: the selected piece. */
  scope(): readonly number[] | null;
  design(id: number): EditorDesign | undefined;
  readonly lifetime: { cleanup(dispose: () => void): void };
  /** The editor's window, for a pass each frame; none where there is no view (tests). */
  readonly window: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'> | null | undefined;
}

/** Whether a piece has a front at all: doors of its own, or a fitting that closes its space with its own front. */
export const hasFronts = showsFronts;
/** Whether a piece has doors of its own that can change kind (hinged, glass): hung, not sliding. */
export const hasOwnDoors = (design: EditorDesign): boolean => design.doors !== 'none' && !slides(design);
/** Which pieces among several a choice of the doors' kind goes to, under the studio's items. */
export function createDoorKinds({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDoorKinds');
  /** Whether a choice of the doors' kind goes to this piece among several: only one with doors of its own that can be of that kind. */
  const takesDoorKind = (design: EditorDesign, kind: unknown): boolean =>
    hasOwnDoors(design) && ((kind !== 'glass' && kind !== 'hinged') || canHangDoors(studioCtx, design, sectionWidths(studioCtx, design), kind));
  let read = '', taken = { hinged: false, glass: false };
  /** The kinds that any of these pieces can take. It builds a piece to see, so the answer is kept until one of them changes. */
  function kindsTaken(designs: readonly EditorDesign[]) {
    const now = JSON.stringify(designs.map(designKey));
    if (now !== read) { read = now; taken = { hinged: designs.some(d => takesDoorKind(d, 'hinged')), glass: designs.some(d => takesDoorKind(d, 'glass')) }; }
    return taken;
  }
  return { takesDoorKind, kindsTaken };
}

const NONE = 'push-to-open';
/** The one value every piece shares, or undefined where they differ (or there is none). */
const shared = (values: readonly string[]): string | undefined => values.length && values.every(v => v === values[0]) ? values[0] : undefined;

/**
 * Fronts for several pieces at once (every piece with nothing selected, or those picked with Select several).
 * The panel is drawn for one piece; here it is made true to them all: what is one piece's own business (its door
 * layout, drawing doors, the handle's side, opening it) gives way (styled off by `data-scope`), a choice shows as
 * chosen only where every piece it applies to has it, and a row whose pieces differ says Mixed. Runs each frame while the panel is on show, as the door layouts do (door-mode.ts).
 */
export function createDoorsScope({ panel, scope, design, lifetime, window: win, studioCtx }: DoorsScopePorts) {
  requireStudioCtx(studioCtx, 'createDoorsScope');
  const { kindsTaken } = createDoorKinds({ studioCtx }), { sizingShown, seatShown } = createDrawersTab({ studioCtx });
  let frame = 0, on = false, read = '', sizings: string[] = [], seats: string[] = [];
  const mark = (b: HTMLElement, chosen: boolean) => {
    if (b.classList.contains('on') !== chosen) b.classList.toggle('on', chosen);
    if (b.getAttribute('aria-pressed') !== String(chosen)) b.setAttribute('aria-pressed', String(chosen));
  };
  /** Says Mixed beside a row's name while its pieces differ. */
  function tag(heading: Element | null | undefined, mixed: boolean) {
    if (!heading) return;
    let note = heading.querySelector<HTMLElement>('.hp-mixed');
    if (!note && mixed) { note = heading.ownerDocument.createElement('small'); note.className = 'hp-mixed'; note.textContent = 'Mixed'; heading.append(' ', note); }
    if (note) note.hidden = !mixed;
  }
  const show = (el: HTMLElement | null | undefined, shown: boolean) => { if (el && el.hidden === shown) el.hidden = !shown; };
  /** One row of choices: its buttons on where every piece shares the value, Mixed said where they differ. */
  function row(root: HTMLElement, buttons: string, valueOf: (b: HTMLElement) => string | undefined, values: readonly string[], heading: Element | null | undefined) {
    const one = shared(values);
    for (const b of root.querySelectorAll<HTMLElement>(buttons)) mark(b, one !== undefined && valueOf(b) === one);
    tag(heading, values.length > 1 && one === undefined);
    return one;
  }
  function leave(root: HTMLElement) {
    delete root.dataset.scope;
    for (const note of root.querySelectorAll<HTMLElement>('.hp-mixed')) note.hidden = true;
  }
  /** The Drawers tab: how drawer fronts share their height and how they sit, each among the pieces where that is to choose,
   * read anew only when a piece changed. No tab where none has drawers with fronts to set. */
  function drawers(root: HTMLElement, fronted: readonly EditorDesign[]) {
    const tab = root.querySelector<HTMLElement>('[data-drawers-tab]'), pieces = JSON.stringify(fronted.map(designKey));
    if (pieces !== read) {
      read = pieces;
      sizings = fronted.map(sizingShown).flatMap(way => way === undefined ? [] : [way ?? 'own']);
      seats = fronted.map(seatShown).flatMap(form => form ?? []);
    }
    for (const [name, values] of [['drawer-sizing', sizings], ['drawer-fronts', seats]] as const) {
      const rows = root.querySelector<HTMLElement>(`[data-front-row="${name}"]`);
      show(rows, values.length > 0);
      if (rows) row(rows, `[data-${name}]`, b => b.getAttribute(`data-${name}`) ?? undefined, values, rows.querySelector('h4'));
    }
    show(tab, sizings.length + seats.length > 0);
    if (tab?.hidden && tab.getAttribute('aria-selected') === 'true') root.querySelector<HTMLElement>('[role="tab"]:not([hidden])')?.click();
  }
  function apply(root: HTMLElement, ids: readonly number[]) {
    const all = ids.map(design).filter((d): d is EditorDesign => !!d), fronted = all.filter(hasFronts), doored = all.filter(hasOwnDoors);
    root.dataset.scope = 'several';

    // The doors' kind: among the pieces that have doors of their own.
    const takers = kindsTaken(doored), type = root.querySelector<HTMLElement>('[data-door-type]');
    show(type, doored.length > 0);
    if (type) {
      row(type, '[data-d]', b => b.dataset.d, doored.map(d => d.doors), type.querySelector('h4'));
      for (const b of type.querySelectorAll<HTMLButtonElement>('[data-d="hinged"],[data-d="glass"]')) { const off = !takers[b.dataset.d as 'hinged' | 'glass']; if (b.disabled !== off) b.disabled = off; }
    }
    // The fronts' style and the gap round them: among the pieces that have a front.
    const style = root.querySelector<HTMLElement>('[data-door-style]'), fronts = fronted.map(d => resolveFronts(studioCtx, d));
    show(style, fronted.length > 0);
    if (style) {
      row(style, '[data-front-style]', b => b.dataset.frontStyle, fronts.map(f => f.style), style.querySelector('.door-hang:first-child > span'));
      row(style, '[data-front-reveal]', b => b.dataset.frontReveal, fronts.map(f => String(f.reveal)), style.querySelector('[data-front-row="front-reveal"] > span'));
    }
    drawers(root, fronted);
    // The handle, its colour and its size; a handle's colour and size are asked only of the pieces that have a handle.
    const materials = all.map(resolveMaterials), handles = fronted.map(d => resolveHandle(studioCtx, resolveMaterials(d))), gripped = handles.filter(h => !h.none);
    const head = (name: string) => root.querySelector(`[data-row="${name}"] h4`);
    const kind = row(root, '[data-handle-kind],[data-handle-none]', b => b.dataset.handleKind ?? NONE, handles.map(h => h.none ? NONE : h.kind.key), head('style'));
    row(root, '[data-handle-finish]', b => b.dataset.handleFinish, gripped.map(h => String(h.finish)), head('colour'));
    // A size belongs to one handle: with the pieces on different handles there is none to choose.
    show(root.querySelector<HTMLElement>('[data-row="size"]'), kind !== undefined && kind !== NONE && !!root.querySelector('[data-handle-size]'));
    row(root, '[data-handle-size]', b => b.dataset.handleSize, gripped.map(h => String(h.size)), head('size'));
    row(root, '[data-accessory-finish]', b => b.dataset.accessoryFinish, materials.map(m => String(m.internalAccessoryFinish)), head('fittings'));
  }
  function watch() {
    const root = panel(), ids = root?.offsetParent ? scope() : null;
    if (root && ids) { on = true; apply(root, ids); }
    else if (root && on) { on = false; leave(root); }
    frame = win?.requestAnimationFrame(watch) ?? 0;
  }
  frame = win?.requestAnimationFrame(watch) ?? 0;
  lifetime.cleanup(() => { if (frame) win?.cancelAnimationFrame(frame); frame = 0; });
}
