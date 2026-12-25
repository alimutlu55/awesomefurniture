import type { ConfiguredMaterialsState } from '../../../design/domain/wardrobe/material-choices';
import type { BoardDecorSKU } from './decor-types';

export interface DesignerPalette {
  readonly id: string; readonly name: string; readonly materials: ConfiguredMaterialsState;
  readonly kitchen?: Partial<ConfiguredMaterialsState>;
}

/** Its fronts, its body (the back is its 6 mm board, and the drawers follow it) and the stone of a kitchen's worktop and backsplash. */
interface PaletteBoards { readonly fronts: string; readonly body: string; readonly stone: string }

const palette = (id: string, name: string, { fronts, body, stone }: PaletteBoards, handleFinish: string, internalAccessoryFinish: string): DesignerPalette => ({
  id, name,
  materials: { carcassDecorId: body, frontDecorId: fronts, backingDecorId: `${body}-backing-6`, handleFinish, internalAccessoryFinish, linkedDecors: false, frontProfile: 'slab', integratedLed: false },
  kitchen: { worktopDecorId: `${stone}-worktop-38`, backsplashDecorId: `${stone}-backsplash-12` },
});

/**
 * Named by the fronts first, then the body; from light to dark, colours last. Egger names each pair of fronts and body as
 * matching on the decors' own pages ("Our recommendations for matching decors", read in December 2026), and each stone
 * with one of the two, except the stone of Thermo Oak & Cashmere, which was chosen by eye.
 */
export const designerPalettes: readonly DesignerPalette[] = [
  palette('porcelain-oak', 'Porcelain & Oak', { fronts: 'egger-w1200-st9', body: 'egger-h3157-st12', stone: 'egger-f637-st10' }, 'anodized_champagne', 'anodized_champagne'),
  palette('light-oak-angora', 'Light Oak & Angora', { fronts: 'egger-h3157-st12', body: 'egger-u705-st9', stone: 'egger-f800-st9' }, 'matte_black', 'matte_black'),
  palette('cashmere-sand-oak', 'Cashmere & Sand Oak', { fronts: 'egger-u702-pm', body: 'egger-h3309-st28', stone: 'egger-f237-st76' }, 'dark_bronze', 'matte_black'),
  palette('angora-walnut', 'Angora & Walnut', { fronts: 'egger-u705-st9', body: 'egger-h1714-st19', stone: 'egger-f800-st9' }, 'brushed_brass', 'anodized_champagne'),
  palette('taupe-dark-oak', 'Taupe & Dark Oak', { fronts: 'egger-u750-pm', body: 'egger-h2033-st10', stone: 'egger-f235-st76' }, 'dark_bronze', 'matte_black'),
  palette('mushroom-white-oak', 'Mushroom & White Oak', { fronts: 'egger-u767-pm', body: 'egger-h1384-st40', stone: 'egger-f800-st9' }, 'anodized_champagne', 'anodized_champagne'),
  palette('walnut-light-grey', 'Walnut & Light Grey', { fronts: 'egger-h3710-st12', body: 'egger-u708-st9', stone: 'egger-f229-st75' }, 'dark_bronze', 'matte_black'),
  palette('thermo-oak-cashmere', 'Thermo Oak & Cashmere', { fronts: 'egger-h1199-st12', body: 'egger-u702-pm', stone: 'egger-f229-st75' }, 'brushed_brass', 'anodized_champagne'),
  palette('soft-black-brown-oak', 'Soft Black & Brown Oak', { fronts: 'egger-u899-st9', body: 'egger-h1303-st12', stone: 'egger-f206-st9' }, 'handleless_tip_on', 'matte_black'),
  palette('reed-green-oak', 'Reed Green & Oak', { fronts: 'egger-u604-st9', body: 'egger-h3170-st12', stone: 'egger-f206-st9' }, 'matte_black', 'matte_black'),
  palette('fir-green-walnut', 'Fir Green & Walnut', { fronts: 'egger-u699-st9', body: 'egger-h1714-st19', stone: 'egger-f121-st87' }, 'brushed_brass', 'anodized_champagne'),
  palette('garnet-light-walnut', 'Garnet & Light Walnut', { fronts: 'egger-u399-pm', body: 'egger-h1715-st12', stone: 'egger-f237-st76' }, 'brushed_brass', 'anodized_champagne'),
];

const PALETTE_DECOR_FIELDS = ['carcassDecorId', 'frontDecorId', 'worktopDecorId', 'backingDecorId', 'drawerDecorId', 'backsplashDecorId'] as const;

/** Palettes whose every named material (wardrobe and kitchen overrides) is present in `offered`. */
export function offeredPalettes(offered: readonly BoardDecorSKU[]): DesignerPalette[] {
  const ids = new Set(offered.map(item => item.id));
  return designerPalettes.filter(entry =>
    [entry.materials, entry.kitchen].every(group =>
      !group || PALETTE_DECOR_FIELDS.every(field => !group[field] || ids.has(group[field]!)),
    ),
  );
}
