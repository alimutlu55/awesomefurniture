import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { canHangDoors } from '../../domain/wardrobe/door-plans';
import { ownsFront } from '../../domain/wardrobe/fittings';
import { resolveFronts } from '../../domain/wardrobe/front-styles';
import { resolveHandle } from '../../domain/wardrobe/handles';
import { sectionWidths } from '../../domain/wardrobe/shape/wardrobe-shape';
import { slides } from '../../domain/wardrobe/sliding-doors';

export interface DoorsScopePorts {
  /** The Doors & handles panel (handles-panel.ts), once it is mounted. */
  panel(): HTMLElement | null;
  /** The pieces a choice goes to when it is not the selected one's alone (editor-tools.ts); null: the selected piece. */
  scope(): readonly number[] | null;
  /** Whether those pieces were picked with Select several, rather than being every piece. */
  picked(): boolean;
  design(id: number): EditorDesign | undefined;
  readonly lifetime: { cleanup(dispose: () => void): void };
  /** The editor's window, for a pass each frame; none where there is no view (tests). */
  readonly window: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'> | null | undefined;
}

/** Whether a piece has a front at all: doors of its own, or a fitting that closes its space with its own front. */
export const hasFronts = (design: EditorDesign): boolean => design.doors !== 'none' || design.secs.some(bay => bay.some(it => ownsFront(it.k)));
/** Whether a piece has doors of its own that can change kind (hinged, glass): hung, not sliding. */
export const hasOwnDoors = (design: EditorDesign): boolean => design.doors !== 'none' && !slides(design);
/** Whether a choice of the doors' kind goes to this piece among several: only one with doors of its own that can be of that kind. */
export const takesDoorKind = (design: EditorDesign, kind: unknown): boolean =>
  hasOwnDoors(design) && ((kind !== 'glass' && kind !== 'hinged') || canHangDoors(design, sectionWidths(design), kind));

const NONE = 'push-to-open';
/** The one value every piece shares, or undefined where they differ (or there is none). */
const shared = (values: readonly string[]): string | undefined => values.length && values.every(v => v === values[0]) ? values[0] : undefined;

/**
 * Doors & handles for several pieces at once (every piece with nothing selected, or those picked with Select several).
 * The panel is drawn for one piece; here it is made true to them all: what is one piece's own business (its door
 * layout, drawing doors, the handle's side, opening it) gives way (styled off by `data-scope`), a choice shows as
 * chosen only where every piece it applies to has it, and a row whose pieces differ says Mixed. A line under the title
 * says whose the choices are. Runs each frame while the panel is on show, as the door layouts do (door-mode.ts).
 */
export function createDoorsScope({ panel, scope, picked, design, lifetime, window: win }: DoorsScopePorts) {
  let frame = 0, on = false, kinds = '', takers: Record<string, boolean> = {};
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
    show(root.querySelector<HTMLElement>('.hp-scope'), false);
  }
  function apply(root: HTMLElement, ids: readonly number[]) {
    const all = ids.map(design).filter((d): d is EditorDesign => !!d), fronted = all.filter(hasFronts), doored = all.filter(hasOwnDoors);
    root.dataset.scope = 'several';
    let line = root.querySelector<HTMLElement>('.hp-scope');
    if (!line) { line = root.ownerDocument.createElement('p'); line.className = 'hp-scope'; root.querySelector('.hp-head')?.after(line); }
    const whose = picked() ? 'For the ' + all.length + ' pieces picked' : 'For all ' + all.length + ' pieces';
    if (line.textContent !== whose) line.textContent = whose;
    show(line, true);

    // The doors' kind: among the pieces that have doors of their own. Which can take each kind is worked out anew only
    // when a piece's doors changed, since it builds the piece to see.
    const now = all.map(d => d.doors + JSON.stringify(d.fronts ?? 0) + d.w + 'x' + d.h + 'x' + d.secs.length).join('|');
    if (now !== kinds) { kinds = now; takers = { hinged: doored.some(d => takesDoorKind(d, 'hinged')), glass: doored.some(d => takesDoorKind(d, 'glass')) }; }
    const type = root.querySelector<HTMLElement>('[data-door-type]');
    show(type, doored.length > 0);
    if (type) {
      row(type, '[data-d]', b => b.dataset.d, doored.map(d => d.doors), type.querySelector(':scope > span'));
      for (const b of type.querySelectorAll<HTMLButtonElement>('[data-d="hinged"],[data-d="glass"]')) { const off = !takers[b.dataset.d!]; if (b.disabled !== off) b.disabled = off; }
    }
    // The fronts' style and the gap round them: among the pieces that have a front.
    const style = root.querySelector<HTMLElement>('[data-door-style]'), fronts = fronted.map(d => resolveFronts(d));
    show(style, fronted.length > 0);
    if (style) {
      row(style, '[data-front-style]', b => b.dataset.frontStyle, fronts.map(f => f.style), style.querySelector('.door-hang:first-child > span'));
      row(style, '[data-front-reveal]', b => b.dataset.frontReveal, fronts.map(f => String(f.reveal)), style.querySelector('[aria-label="Gap"] > span'));
    }
    // The handle, its colour and its size; a handle's colour and size are asked only of the pieces that have a handle.
    const materials = all.map(resolveMaterials), handles = fronted.map(d => resolveHandle(resolveMaterials(d))), gripped = handles.filter(h => !h.none);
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
    else if (root && on) { on = false; kinds = ''; leave(root); }
    frame = win?.requestAnimationFrame(watch) ?? 0;
  }
  frame = win?.requestAnimationFrame(watch) ?? 0;
  lifetime.cleanup(() => { if (frame) win?.cancelAnimationFrame(frame); frame = 0; });
}
