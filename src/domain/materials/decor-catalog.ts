import { baseDecors } from './decor-base';
import { libraryDecors, glassDecors } from './decor-library';
import { collectionDecors } from './decor-collection';
import type { BoardDecorSKU } from './decor-types';
import { installedItems } from '../catalog/installed-items';
import type { KnownItems } from '../catalog/known-items';
export * from './decor-types';

// Decor identity and stock assembly are separate: the same facing can cover 18mm
// furniture boards, a 6mm backing or a 38mm laminate worktop.
const panels = [...baseDecors.filter(s => !s.allowedZones.includes('worktop')), ...libraryDecors, ...collectionDecors, ...glassDecors]
  .map(s => ({
    ...s,
    allowedZones: s.allowedZones.includes('carcass') && !s.allowedZones.includes('drawers') ? [...s.allowedZones, 'drawers'] as const : s.allowedZones,
  }));
export const decorCatalog: readonly BoardDecorSKU[] = [
  ...panels,
  ...baseDecors.filter(s => s.allowedZones.includes('worktop')),
  ...panels.filter(s => s.category === 'stone_mineral').map(s => ({ ...s, id: `${s.id}-worktop-38`,
    allowedZones: ['worktop'] as const, thicknessMm: 38, grainDirection: 'horizontal' as const,
    edgeBand: { thicknessMm: 1, matching: true },
    edgeBandingSpec: 'Matching laminate on 38mm worktop substrate; sealed exposed cut ends' })),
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
];

/** Every decor `known` knows (a server request's catalog, B90), else the installed catalog's, else the platform's. */
export function knownDecors(known?: KnownItems): readonly BoardDecorSKU[] {
  if (known) return known.all('materials').map(entry => entry.item);
  return installedItems()?.all('materials').map(entry => entry.item) ?? decorCatalog;
}

/** A decor by id: from `known` when given (a server request's catalog, B90, which never falls back to the platform's),
 * else the installed catalog's, else the platform's. */
export function findDecor(id: string, known?: KnownItems): BoardDecorSKU | undefined {
  if (known) return known.get('materials', id)?.item;
  return installedItems()?.get('materials', id)?.item ?? decorCatalog.find(sku => sku.id === id);
}

export function getDecor(id: string, known?: KnownItems): BoardDecorSKU {
  const decor = findDecor(id, known);
  if (!decor) throw new Error(`Unknown board decor SKU: ${id}`);
  return decor;
}
export const decorBadge = (sku: BoardDecorSKU) =>
  `${sku.manufacturer} · ${sku.code}${sku.surfaceStructure ? ` ${sku.surfaceStructure}` : ''} · ${sku.thicknessMm}mm`;
export const decorCode = (sku: BoardDecorSKU) =>
  sku.surfaceStructure ? `${sku.manufacturer} ${sku.code} ${sku.surfaceStructure}` : `${sku.manufacturer} ${sku.code}`;
