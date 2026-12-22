import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { equalDoors } from '../../domain/wardrobe/equal-doors';
import { currentLengthUnit, lengthWithUnit } from './length-unit-state';

/** Puts the button in Fronts, under the doors' layouts (door-mode.ts puts those straight after the title): what it does,
 * and what the doors come to. Hidden until there is something to offer. */
export function appendEqualDoors(root: HTMLElement, commands: { makeDoorsEqual(): boolean }) {
  const button = root.ownerDocument.createElement('button');
  button.type = 'button'; button.className = 'dm-draw dm-equal'; button.dataset.doorsEqual = ''; button.hidden = true;
  button.innerHTML = '<span>Make doors equal</span><small></small>';
  button.onclick = () => commands.makeDoorsEqual();
  root.querySelector('[data-doors-title]')?.after(button);
}

export interface EqualDoorsOfferPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  /** The Fronts panel (handles-panel.ts), once it is mounted. */
  panel(): HTMLElement | null;
  /** The pieces the panel's choices go to now: the selected one, or several (editor-tools.ts). */
  designs(): readonly EditorDesign[];
  readonly lifetime: { cleanup(dispose: () => void): void };
  /** The editor's window, for a pass each frame; none where there is no view (tests). */
  readonly window: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'> | null | undefined;
}

/**
 * Offers equal doors (wardrobe/equal-doors.ts) where they differ and can be made equal, with the width each comes to; a
 * piece whose fittings stop it, or whose doors are equal, is offered nothing. Runs each frame while the panel is on show,
 * as the door layouts do (door-mode.ts), and works the doors out again only when a piece changed.
 */
export function createEqualDoorsOffer({ studioCtx, panel, designs, lifetime, window: win }: EqualDoorsOfferPorts) {
  requireStudioCtx(studioCtx, 'createEqualDoorsOffer');
  let frame = 0, seen = '';
  /** What the button says under its name, or undefined with nothing to offer. */
  function offered(pieces: readonly EditorDesign[]): string | undefined {
    const made = pieces.flatMap(design => { const result = equalDoors(studioCtx, design); return result && 'placed' in result ? [result] : []; });
    return made.length > 1 ? `${made.length} pieces` : made[0] && `${made[0].leaves} doors, ${lengthWithUnit(made[0].width)} each`;
  }
  function watch() {
    const root = panel(), button = root?.offsetParent ? root.querySelector<HTMLElement>('[data-doors-equal]') : null;
    if (button) {
      const pieces = designs(), now = currentLengthUnit() + JSON.stringify(pieces);
      if (now !== seen) {
        seen = now;
        const says = offered(pieces);
        button.hidden = says === undefined;
        if (says !== undefined) button.querySelector('small')!.textContent = says;
      }
    }
    frame = win?.requestAnimationFrame(watch) ?? 0;
  }
  frame = win?.requestAnimationFrame(watch) ?? 0;
  lifetime.cleanup(() => { if (frame) win?.cancelAnimationFrame(frame); frame = 0; });
  return { offered };
}
