import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import type { Edits } from '../../editing/application/redraws';
import type { SettingsPanel } from '../../kit/presentation/settings-panel';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { equalDoors } from '../domain/wardrobe/equal-doors';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';

/** Puts the button last in Fronts' Doors, under the doors' row (door-panel.ts): what it does, and what the doors come to.
 * Hidden until there is something to offer. */
export function appendEqualDoors(root: HTMLElement, commands: { makeDoorsEqual(): boolean }) {
  const button = root.ownerDocument.createElement('button');
  button.type = 'button'; button.className = 'dm-equal bar-wide'; button.dataset.doorsEqual = ''; button.hidden = true;
  button.innerHTML = '<span>Make doors equal</span><small></small>';
  button.onclick = () => commands.makeDoorsEqual();
  root.append(button);
}

export interface EqualDoorsOfferPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  /** The Fronts panel (handles-panel.ts), once it is mounted. */
  panel(): HTMLElement | null;
  /** The pieces the panel's choices go to now: the selected one, or several (editor-tools.ts). */
  designs(): readonly EditorDesign[];
  readonly settings: SettingsPanel;
  readonly edits: Edits;
  readonly lifetime: { cleanup(dispose: () => void): void };
}

/**
 * Offers equal doors (wardrobe/equal-doors.ts) where they differ and can be made equal, with the width each comes to; a
 * piece whose fittings stop it, or whose doors are equal, is offered nothing. Worked out while the panel is on show: when it
 * opens, and at every change.
 */
export function createEqualDoorsOffer({ studioCtx, panel, designs, settings, edits, lifetime }: EqualDoorsOfferPorts) {
  requireStudioCtx(studioCtx, 'createEqualDoorsOffer');
  /** What the button says under its name, or undefined with nothing to offer. */
  function offered(pieces: readonly EditorDesign[]): string | undefined {
    const made = pieces.flatMap(design => { const result = equalDoors(studioCtx, design); return result && 'placed' in result ? [result] : []; });
    return made.length > 1 ? `${made.length} pieces` : made[0] && `${made[0].leaves} doors, ${lengthWithUnit(made[0].width)} each`;
  }
  function show() {
    const button = settings.shows('handles') ? panel()?.querySelector<HTMLElement>('[data-doors-equal]') : null;
    if (!button) return;
    const says = offered(designs());
    button.hidden = says === undefined;
    if (says !== undefined) button.querySelector('small')!.textContent = says;
  }
  settings.listen(show);
  lifetime.cleanup(edits.listen(show));
  return { offered };
}
