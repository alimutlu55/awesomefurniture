import { defineParameter } from '../construction/parameter-registry';
import { hasSheetParts } from '../kitchen/kitchen-units';
import { saveField, savedField } from './construction-fields';
import { EDGE_CONSTRUCTION_MM, STOCK_CONSTRUCTION_MM } from './make-construction';
import { PLATFORM_SHEET, type StockSheetSize } from './stock-sheet';

/**
 * The stock sheet a piece's boards are cut from as parameters (B16): its length (the grain direction), width, the saw kerf
 * between parts and the trim off each edge. Saved under `design.construction` in millimetres (`stockSheetOf` in
 * stock-sheet.ts reads them) on every piece with boards, so not on a sink or hob. None has an editor field: a business
 * sets them (B42's admin) and new pieces are stamped with them. A piece that saves none reads the platform sheet.
 */
const STOCK_FIELDS = [
  ['stockLength', 'stockLengthMm', 'length', 'Stock sheet length', 'The length of the sheet the boards are cut from, along its grain.'],
  ['stockWidth', 'stockWidthMm', 'width', 'Stock sheet width', 'The width of the sheet the boards are cut from.'],
  ['sawKerf', 'sawKerfMm', 'kerf', 'Saw kerf', 'The width the saw blade takes out between two parts.'],
  ['stockTrim', 'stockTrimMm', 'trim', 'Sheet trim (each edge)', 'How much is trimmed off each edge of the sheet before the parts are cut.'],
] as const satisfies readonly (readonly [string, keyof typeof STOCK_CONSTRUCTION_MM, keyof StockSheetSize, string, string])[];

const stockParameter = <const Key extends typeof STOCK_FIELDS[number][0]>(
  key: Key, field: keyof typeof STOCK_CONSTRUCTION_MM, axis: keyof StockSheetSize, label: string, help: string,
) => defineParameter({
  key, unit: 'mm', platform: STOCK_CONSTRUCTION_MM[field], levels: ['business', 'piece'], group: 'stockSheet', label, help, field: false,
  saved: savedField(field, hasSheetParts),
  fallback: () => PLATFORM_SHEET[axis],
  assign: saveField(field, hasSheetParts),
  appliesTo: (_studioCtx, ...args) => hasSheetParts(...args),
});

/** What the edgebander mills off each straight edge before it glues the tape on (pre-milling): the saw cuts each banded
 * edge that much over, so the finished part keeps its size (`edgeDeductionsMm`, factory/part-edges.ts). Saved under
 * `design.construction.edgePreMillMm`; a piece saving none takes none. A part with rounded corners takes none whatever it
 * is set to: it goes on a contour edgebander. */
const EDGE_PRE_MILL = defineParameter({
  key: 'edgePreMill', unit: 'mm', platform: EDGE_CONSTRUCTION_MM.edgePreMillMm, levels: ['business', 'piece'], group: 'stockSheet',
  label: 'Edgebander pre-mill', help: 'How much the edgebander mills off each banded edge before it glues the tape on.', field: false,
  saved: savedField('edgePreMillMm', hasSheetParts),
  fallback: () => 0,
  assign: saveField('edgePreMillMm', hasSheetParts),
  appliesTo: (_studioCtx, ...args) => hasSheetParts(...args),
});

export const STOCK_PARAMETERS = [...STOCK_FIELDS.map(([key, field, axis, label, help]) => stockParameter(key, field, axis, label, help)), EDGE_PRE_MILL];
