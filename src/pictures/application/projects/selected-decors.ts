import type { DesignFronts } from '../../../design/domain/wardrobe/front-settings';
import type { ConfigurationForImage } from './configuration-summary';
import { getDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { parseLeafKey } from '../../../furniture/domain/wardrobe/front-styles';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

/** Door openings and leaves that carry their own front decor (a mirror leaf among wood ones), by decor id. Bays count
 * from 1 on the left and openings from 1 at the bottom, as the module breakdown counts them. */
export function leafDecorPlaces(fronts: DesignFronts | undefined): Map<string, string[]> {
  const places = new Map<string, string[]>();
  for (const [key, leaf] of Object.entries(fronts?.leaves ?? {})) {
    const at = parseLeafKey(key);
    if (!leaf.decor || !at) continue;
    const place = `bay ${at.bay + 1}, door opening ${at.row + 1} from the bottom`
      + (at.leaf === undefined ? '' : `, leaf ${at.leaf + 1} from the left`);
    places.set(leaf.decor, [...places.get(leaf.decor) ?? [], place]);
  }
  return places;
}

/** The decors a design uses, under the studio's items. */
export function createSelectedDecors({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSelectedDecors');

  /** The decors a design selects, with the zones each covers. `known` is a server request's catalog (B90); without it the
   * installed catalog's (the browser). */
  function selectedDecors(specification: ConfigurationForImage) {
    const selected = new Map<string, { sku: ReturnType<typeof getDecor>; zones: string[] }>();
    const add = (id: string, zone: string) => {
      let entry = selected.get(id);
      if (!entry) { entry = { sku: getDecor(studioCtx, id), zones: [] }; selected.set(id, entry); }
      entry.zones.push(zone);
    };
    specification.design.furniture.forEach((piece, i) => {
      const materials = resolveMaterials(piece);
      for (const [zone, id] of [['carcass, open shelves and exposed sides', materials.carcassDecorId],
        ['exterior door panels', materials.frontDecorId], ['worktop', materials.worktopDecorId], ['backsplash', materials.backsplashDecorId],
        ['drawer interiors and drawer boxes', materials.drawerDecorId], ['back panels', materials.backingDecorId]] as const) {
        if (id) add(id, `Wing/module ${i + 1}: ${zone}`);
      }
      for (const [id, places] of leafDecorPlaces(piece.fronts)) add(id, `Wing/module ${i + 1}: the door leaves at ${places.join('; ')}`);
    });
    return [...selected.values()];
  }
  return { selectedDecors };
}
