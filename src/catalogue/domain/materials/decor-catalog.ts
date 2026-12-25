import { baseDecors } from './decor-base';
import { drawerDecors, libraryDecors, glassDecors } from './decor-library';
import { collectionDecors } from './decor-collection';
import type { BoardDecorSKU } from './decor-types';
import type { StudioContext } from '../studio-context';
export * from './decor-types';

// Decor identity and stock assembly are separate: the same facing can cover 18mm
// furniture boards, a 25mm shelf, a 6mm backing or a 38mm laminate worktop.
const panels = [...baseDecors.filter(s => !s.allowedZones.includes('worktop')), ...libraryDecors, ...collectionDecors, ...glassDecors]
  .map(s => ({
    ...s,
    allowedZones: s.allowedZones.includes('carcass') && !s.allowedZones.includes('drawers') ? [...s.allowedZones, 'drawers'] as const : s.allowedZones,
  }));

/**
 * The makers whose melamine-faced board is sold 25 mm thick too, with the page that says so (looked up in December 2026).
 * Each says it of its range, not decor by decor, and some decors are made to order: to confirm with the supplier.
 * Lacquered MDF and a laminate on MDF would need a page of their own, so those have no 25 mm stock.
 */
const THICK_BOARD_MM = 25;
const THICK_BOARD_MAKERS: Readonly<Record<string, string>> = {
  Egger: 'https://kattangroup.jo/sites/default/files/2021-12/low_JOB-8285_MASTER_OS-EN_Availability_Guide.pdf',
  Kronospan: 'https://lawcris.co.uk/media/product-files/file/Kronospan_Melamine_Faced_Chipboard_Technical_Data_Sheet.pdf',
  'Swiss Krono': 'https://www.swisskrono.com/pl-en/products/furniture-products/melamine-faced-boards/technical-data/',
  Cleaf: 'https://www.cleaf.it/en/pannello/fa45penelope',
};
/** Melamine on chipboard: PerfectSense (PM) is a lacquered board, also where its entry names no construction. */
const melamineFaced = (s: BoardDecorSKU) => (s.construction ?? 'melamine') === 'melamine' && s.surfaceStructure !== 'PM';
const soldThicker = (s: BoardDecorSKU) => s.allowedZones.includes('carcass') && melamineFaced(s) && Object.hasOwn(THICK_BOARD_MAKERS, s.manufacturer);

export const decorCatalog: readonly BoardDecorSKU[] = [
  ...panels,
  ...baseDecors.filter(s => s.allowedZones.includes('worktop')),
  ...panels.filter(s => s.category === 'stone_mineral').map(s => ({ ...s, id: `${s.id}-worktop-38`,
    allowedZones: ['worktop'] as const, thicknessMm: 38, grainDirection: 'horizontal' as const,
    edgeBand: { thicknessMm: 1, matching: true },
    edgeBandingSpec: 'Matching laminate on 38mm worktop substrate; sealed exposed cut ends' })),
  ...panels.filter(soldThicker).map(s => ({ ...s, id: `${s.id}-board-${THICK_BOARD_MM}`, stockOf: s.id,
    allowedZones: ['carcass'] as const, thicknessMm: THICK_BOARD_MM,
    edgeBandingSpec: `${s.edgeBandingSpec}, wide enough for the ${THICK_BOARD_MM}mm edge` })),
  ...panels.filter(s => s.category === 'textile_leather' || s.allowedZones.includes('carcass')).map(s => ({ ...s,
    id: `${s.id}-backing-6`, allowedZones: ['backing'] as const, thicknessMm: 6,
    edgeBand: { thicknessMm: 0, matching: true },
    edgeBandingSpec: 'Matching facing on 6mm backing; concealed cut edges' })),
  ...panels.filter(s => s.category === 'stone_mineral').map(s => ({ ...s, id: `${s.id}-backsplash-12`,
    allowedZones: ['backsplash'] as const, thicknessMm: 12,
    edgeBand: { thicknessMm: 0, matching: true },
    edgeBandingSpec: 'Matching laminate on 12mm panel; sealed exposed edges' })),
  ...panels.filter(s => s.manufacturer === 'Fenix').map(s => ({ ...s, id: `${s.id}-compact-12`, allowedZones: ['worktop'] as const,
    thicknessMm: 12, construction: 'compact_hpl' as const,
    edgeBand: { thicknessMm: 0, matching: false },
    edgeBandingSpec: 'Exposed black compact HPL core; eased and polished edges' })),
  ...drawerDecors,
];

/** Every decor `known` knows (a server request's catalog, B90), else the installed catalog's. */
export function knownDecors(studioCtx: StudioContext): readonly BoardDecorSKU[] {
  return studioCtx.all('materials').map(entry => entry.item);
}

/** A decor by id: from `known` when given (a server request's catalog, B90), else the installed catalog's (B87: no
 * platform fallback). */
export function findDecor(studioCtx: StudioContext, id: string): BoardDecorSKU | undefined {
  return studioCtx.get('materials', id)?.item;
}

/** A decor nobody knows, or one that is not for the part it was asked for. */
export class DecorRefused extends Error {}

export function getDecor(studioCtx: StudioContext, id: string): BoardDecorSKU {
  const decor = findDecor(studioCtx, id);
  if (!decor) throw new DecorRefused(`Unknown board decor SKU: ${id}`);
  return decor;
}
export const decorBadge = (sku: BoardDecorSKU) =>
  `${sku.manufacturer} · ${sku.code}${sku.surfaceStructure ? ` ${sku.surfaceStructure}` : ''} · ${sku.thicknessMm}mm`;
/** How a plain colour's surface looks, in a word: what tells apart one colour made in two finishes, whose codes say it only to
 * the trade (Egger PerfectSense and Fenix are the super-matte ones). */
export const finishWord = (sku: Pick<BoardDecorSKU, 'category' | 'surfaceStructure'>): string | undefined =>
  sku.category === 'high_gloss' ? 'High gloss' : sku.category !== 'unicolor_matte' ? undefined : /^(PM|NTM)$/.test(sku.surfaceStructure) ? 'Super-matte' : 'Matte';
/** The picture of a board's sample, where it has one. */
export const swatchPicture = (sku: Pick<BoardDecorSKU, 'pbr'>) => sku.pbr.swatchUrl ?? sku.pbr.textureUrl;
export const decorCode = (sku: BoardDecorSKU) =>
  sku.surfaceStructure ? `${sku.manufacturer} ${sku.code} ${sku.surfaceStructure}` : `${sku.manufacturer} ${sku.code}`;
