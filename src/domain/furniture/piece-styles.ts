import { defineCollection, type OwnItemBuildContext } from '../catalog/collection-registry';
import type { CollectionKey } from '../catalog/collections-section';
import { offeredItems } from '../catalog/offered-item';
import type { StudioContext } from '../catalog/studio-context';
import type { FieldDescriptor } from '../construction/field-descriptors';
import { TOP_EDGE, TOP_EDGE_METHODS } from '../construction/top-edge-methods';
import { FURNITURE_LEG_ENTRY } from '../hardware/furniture-legs-hardware';
import { LEG_FINISHES, type LegFinishKey } from '../hardware/leg-finishes';
import { TOP_CONSTRUCTION_MM } from '../make/make-construction';
import type { AccessoryFinish, HandleFinish } from '../materials/configured-materials';
import { DRAWER_SIZINGS, type DrawerSizing } from '../wardrobe/drawer-stacks';
import type { FrontOverlay, FrontStyle } from '../wardrobe/front-styles';
import { offeredLegs, offersLegs } from './stand-choice';

/**
 * Finished styles: everything a maker decides of how a piece looks, chosen in one tap. A style is plain data, each value a
 * key of the registry that owns it (a board of `materials`, a leg of `furniture-legs`, an edge of `top-edge`...), so a new
 * one is one entry here and nothing reads a style by its key. What it sets is put on a piece, fitted where the piece
 * cannot take it as it is, by the one function every way in uses (application/commands/style-changes.ts).
 *
 * Kept: the piece's outer size and everything in it. Not saved: which style a piece is in is worked out from the piece.
 */
export interface PieceStyle {
  readonly key: string;
  readonly name: string;
  /** What makes it, in a few words: its card's second line. */
  readonly note: string;
  /** Its card: a sideboard in it, rendered by the app's own 3D view (scripts/render-style-previews.cjs). */
  readonly picture?: string | undefined;
  /** The boards (`materials`): the carcass with its top, and the fronts. */
  readonly carcass: string;
  readonly fronts: string;
  readonly frontStyle: FrontStyle;
  readonly overlay: FrontOverlay;
  readonly handle: { readonly kind: string; readonly sizeMm?: number | undefined; readonly finish: HandleFinish };
  /** The metal of the fittings inside. */
  readonly accessories: AccessoryFinish;
  readonly drawers: DrawerSizing;
  /** The legs it stands on, `heightMm` at most, and a wooden one's colour (a metal one takes the handles'). */
  readonly legs: { readonly product: string; readonly heightMm: number; readonly finish?: LegFinishKey | undefined };
  /** The top, millimetres: how thick (null: as thick as the carcass's boards), how far past the fronts (0: level with
   * them) and past the sides, and its edge. */
  readonly top: { readonly thicknessMm: number | null; readonly frontMm: number; readonly sideMm: number; readonly edge: string };
  /** A business's own style: the platform's it is based on. */
  readonly basedOn?: string | undefined;
}

export const PIECE_STYLES = [
  { key: 'calm-modern', name: 'Calm modern', note: 'One colour, no handles', picture: '/assets/picker/styles/calm-modern.webp',
    carcass: 'egger-u727-st9', fronts: 'egger-u727-st9', frontStyle: 'slab', overlay: 'full',
    handle: { kind: 'bar', finish: 'handleless_tip_on' }, accessories: 'matte_black', drawers: 'equal',
    legs: { product: 'metal-frame', heightMm: 150 },
    top: { thicknessMm: null, frontMm: 0, sideMm: 0, edge: 'square' } },
  { key: 'scandinavian', name: 'Scandinavian', note: 'Oak, white and slim legs', picture: '/assets/picker/styles/scandinavian.webp',
    carcass: 'egger-h1180-st37', fronts: 'egger-w1200-st9', frontStyle: 'slab', overlay: 'full',
    handle: { kind: 'bar', sizeMm: 96, finish: 'matte_black' }, accessories: 'matte_black', drawers: 'equal',
    legs: { product: 'tapered-leg', heightMm: 150, finish: 'oak' },
    top: { thicknessMm: 25, frontMm: 10, sideMm: 0, edge: 'rounded' } },
  { key: 'classic', name: 'Classic', note: 'Framed fronts, brass knobs', picture: '/assets/picker/styles/classic.webp',
    carcass: 'egger-u699-st9', fronts: 'egger-u699-st9', frontStyle: 'slim', overlay: 'full',
    handle: { kind: 'knob', finish: 'brushed_brass' }, accessories: 'anodized_champagne', drawers: 'growing',
    legs: { product: 'turned-leg', heightMm: 150, finish: 'walnut' },
    top: { thicknessMm: 38, frontMm: 20, sideMm: 20, edge: 'slanted' } },
] as const satisfies readonly PieceStyle[];

const styles = PIECE_STYLES as readonly PieceStyle[];
const base = 'Absent: as the style it is based on.';
const from = (collection: CollectionKey, slot?: string) => ({ collection, ...(slot ? { slot } : {}) });

/** What a business's own style is entered with: a platform style under its own name, any of its settings changed. */
const OWN_STYLE_FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'name', label: 'Name', maxLength: 24 },
  { kind: 'text', key: 'note', label: 'In a few words', maxLength: 32, optional: true, help: base },
  { kind: 'asset', key: 'picture', label: 'Picture', optional: true, help: 'A piece in this style, 3 wide by 2 high. Absent: its colours.' },
  { kind: 'choice', key: 'basedOn', label: 'Based on', from: { options: styles.map(style => ({ value: style.key, label: style.name })) } },
  { kind: 'choice', key: 'carcass', label: 'Body and top', optional: true, help: base, from: from('materials', 'carcass') },
  { kind: 'choice', key: 'fronts', label: 'Fronts', optional: true, help: base, from: from('materials', 'fronts') },
  { kind: 'choice', key: 'frontStyle', label: 'Front style', optional: true, help: base, from: from('front-styles') },
  { kind: 'choice', key: 'overlay', label: 'Fronts hung', optional: true, help: base, from: from('front-overlays') },
  { kind: 'choice', key: 'handle', label: 'Handle', optional: true, help: base, from: from('handles') },
  { kind: 'number', key: 'handleSizeMm', label: 'Handle size', unit: 'mm', min: 32, max: 1200, step: 1, optional: true, help: 'A size the handle comes in. Absent: its usual one.' },
  { kind: 'choice', key: 'handleFinish', label: 'Handle colour', optional: true, help: base, from: from('handle-finishes') },
  { kind: 'choice', key: 'accessories', label: 'Fittings', optional: true, help: base, from: from('accessory-finishes') },
  { kind: 'choice', key: 'drawers', label: 'Drawer fronts', optional: true, help: base, from: { options: Object.entries(DRAWER_SIZINGS).map(([value, label]) => ({ value, label })) } },
  { kind: 'choice', key: 'legs', label: 'Legs', optional: true, help: base, from: from(FURNITURE_LEG_ENTRY.collection!.key as CollectionKey) },
  { kind: 'number', key: 'legHeightMm', label: 'Leg height', unit: 'mm', min: 50, max: 300, step: 5, optional: true, help: base },
  { kind: 'choice', key: 'legFinish', label: 'Leg colour', optional: true, help: base, from: { options: LEG_FINISHES.map(finish => ({ value: finish.key, label: finish.label })) } },
  { kind: 'number', key: 'topThicknessMm', label: 'Top thickness', unit: 'mm', ...TOP_CONSTRUCTION_MM.topThicknessMm, optional: true, help: base },
  { kind: 'number', key: 'topFrontMm', label: 'Top past the fronts', unit: 'mm', ...TOP_CONSTRUCTION_MM.topFrontReachMm, optional: true, help: base },
  { kind: 'number', key: 'topSideMm', label: 'Top past the sides', unit: 'mm', ...TOP_CONSTRUCTION_MM.topSideReachMm, optional: true, help: base },
  { kind: 'choice', key: 'topEdge', label: 'Top edge', optional: true, help: base, from: { options: TOP_EDGE_METHODS.map(method => ({ value: method.key, label: method.label })) } },
];

function buildOwnStyle(values: Readonly<Record<string, unknown>>, id: string, context: OwnItemBuildContext): PieceStyle {
  const based = styles.find(style => style.key === values['basedOn'])!;
  const own = <T>(key: string, fallback: T): T => values[key] === undefined ? fallback : values[key] as T;
  const { picture: _platform, ...rest } = based;
  return {
    ...rest, key: id, name: values['name'] as string, note: own('note', based.note), basedOn: based.key,
    ...(values['picture'] === undefined ? {} : { picture: context.asset(values['picture'] as string) }),
    carcass: own('carcass', based.carcass), fronts: own('fronts', based.fronts), frontStyle: own('frontStyle', based.frontStyle), overlay: own('overlay', based.overlay),
    // A size belongs to its handle: another handle comes in its own usual one.
    handle: { kind: own('handle', based.handle.kind), sizeMm: own('handleSizeMm', values['handle'] === undefined ? based.handle.sizeMm : undefined), finish: own('handleFinish', based.handle.finish) },
    accessories: own('accessories', based.accessories), drawers: own('drawers', based.drawers),
    legs: { product: own('legs', based.legs.product), heightMm: own('legHeightMm', based.legs.heightMm), finish: own('legFinish', based.legs.finish) },
    top: { thicknessMm: own('topThicknessMm', based.top.thicknessMm), frontMm: own('topFrontMm', based.top.frontMm), sideMm: own('topSideMm', based.top.sideMm), edge: own('topEdge', based.top.edge) },
  };
}

export const PIECE_STYLES_COLLECTION = defineCollection<PieceStyle, 'piece-styles'>({
  key: 'piece-styles', label: 'Styles',
  items: () => styles,
  idOf: style => style.key, labelOf: style => style.name,
  pictureOf: style => style.picture ? { image: style.picture } : undefined,
  ownItem: { fields: OWN_STYLE_FIELDS, build: buildOwnStyle },
});

/** The studio's styles it can make in full: every board, front, handle, leg and edge a style names is offered too. How
 * thick the top and how tall the legs may be is not asked: those are fitted to what the studio allows, as to the piece. */
export function offeredPieceStyles(studioCtx: StudioContext): PieceStyle[] {
  if (!offersLegs(studioCtx)) return [];
  const legs = new Set(offeredLegs(studioCtx).map(leg => leg.key)), edges = new Set(studioCtx.offeredMethods(TOP_EDGE.key).map(method => method.key));
  return studioCtx.offered('piece-styles').map(entry => entry.item).filter(style => legs.has(style.legs.product) && edges.has(style.top.edge)
    && offeredItems(studioCtx, [['materials', style.carcass], ['materials', style.fronts], ['front-styles', style.frontStyle], ['front-overlays', style.overlay],
      ['handles', style.handle.kind], ['handle-finishes', style.handle.finish], ['accessory-finishes', style.accessories]]).ok);
}
