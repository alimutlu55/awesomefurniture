import { frontCapabilities } from '../domain/front-capabilities';
import type { FrontTypeKey } from '../../design/domain/wardrobe/front-settings';
import { panelPhoto } from '../../furniture/presentation/front-style-cards';
import { hungFrontAt } from '../../furniture/domain/drawings/fronts';
import { FRONT_TYPES, frontHangsOn } from '../../furniture/domain/wardrobe/front-types';
import { HUNG_FRONT_TYPES } from '../../furniture/domain/wardrobe/front-type-fit';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { esc } from '../../furniture/presentation/leaf-popover-cards';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

/** How each way of opening is drawn on its card: a door on hinges with its handle by the far edge, a flap that lifts with
 * its handle along the bottom, a panel screwed on with no handle. */
const ART: Partial<Record<FrontTypeKey, string>> = {
  hinged: '<rect x="11" y="3" width="24" height="38" fill="#c7b9a4" stroke="#77736c"/><path d="M12.5 9v4M12.5 31v4" stroke="#5d5850" stroke-width="1.6"/>'
    + '<path d="M31 19v6" stroke="#5d5850" stroke-width="1.4"/>',
  'lift-up': '<path d="M11 9 35 5" stroke="#77736c" stroke-dasharray="2 2"/><path d="M23 11V3m-3 3 3-3 3 3" stroke="#5d5850" stroke-width="1.2"/>'
    + '<rect x="11" y="15" width="24" height="26" fill="#c7b9a4" stroke="#77736c"/><path d="M20 37h6" stroke="#5d5850" stroke-width="1.4"/>',
  fixed: '<rect x="11" y="3" width="24" height="38" fill="#c7b9a4" stroke="#77736c"/>'
    + '<g fill="#5d5850"><circle cx="14.5" cy="6.5" r="1"/><circle cx="31.5" cy="6.5" r="1"/><circle cx="14.5" cy="37.5" r="1"/><circle cx="31.5" cy="37.5" r="1"/></g>',
};

/** A way the chosen door could open: its type, whether it is the door's now, and why it cannot be, where it cannot. */
export interface LeafFrontType { readonly key: FrontTypeKey; readonly name: string; readonly on: boolean; readonly blocked?: string }

/** How a chosen door may open, under the studio's hardware. */
export function createLeafFrontTypes({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createLeafFrontTypes');

  /**
   * The ways a chosen door can open, for its Style panel (C4, front-type-fit.ts): each type hung on the carcass that the
   * carcass's own hardware hangs (a drop-down door hangs only on an appliance's kit, so it is not offered), the one it is
   * now, and the reason the others cannot be where its opening does not fit their hardware. None for a front a fitting
   * hangs (a fridge's door keeps its fitting's type) or a front that takes no type (a sliding leaf).
   */
  function leafFrontTypes(design: EditorDesign, key: string): LeafFrontType[] {
    const front = hungFrontAt(studioCtx, design, key), can = frontCapabilities(studioCtx, design, key);
    if (!front?.type || front.item || !can.type) return [];
    return HUNG_FRONT_TYPES.filter(type => frontHangsOn(type, false)).flatMap(type => {
      const fits = can[`type-${type}`];
      if (!fits) return [];
      return [{ key: type, name: FRONT_TYPES[type].name, on: front.type === type, ...(fits === true ? {} : { blocked: fits.blocked }) }];
    });
  }
  return { leafFrontTypes };
}

/** The Opens section: one card per way, the door's own pressed, one that does not fit shown disabled with its reason
 * written under the cards (a phone shows no title). Empty when the door has no choice to make. */
export function leafFrontTypeSection(types: readonly LeafFrontType[]): string {
  if (types.length < 2) return '';
  const cards = types.map(t => `<button type="button" class="bar-card${t.on ? ' on' : ''}" data-front-type="${t.key}" aria-pressed="${t.on}"`
    + `${t.blocked ? ` disabled title="${esc(t.blocked)}"` : ''}><span class="door-art bar-pic"><svg viewBox="0 0 46 44" fill="none" stroke-width="1">`
    + `${ART[t.key] ?? ''}</svg>${panelPhoto(t.key)}</span><span>${esc(t.name)}</span></button>`).join('');
  const why = types.filter(t => t.blocked).map(t => `<p class="door-style-note small-note" data-front-type-why="${t.key}">${esc(t.blocked!)}</p>`).join('');
  return `<div class="door-hang bar-head"><span>Opens</span></div><div class="door-grid door-opens bar-cards" role="group" aria-label="Opens">${cards}</div>${why}`;
}
