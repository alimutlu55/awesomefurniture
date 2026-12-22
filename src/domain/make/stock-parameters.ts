import { defineParameter } from '../construction/parameter-registry';
import { hasSheetParts } from '../kitchen/kitchen-units';
import { saveField, savedField } from './construction-fields';
import { EDGE_CONSTRUCTION_MM, STOCK_CONSTRUCTION_MM, USUAL_TAPE_MM } from './make-construction';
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
  appliesTo: hasSheetParts,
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
  appliesTo: hasSheetParts,
});

/** The tape on the edges hands reach: doors, drawer fronts and a top within reach (drawings/edge-tape.ts). Saved under
 * `design.construction.edgeTapeMm`; a piece saving none tapes every edge with its material's own, usually 1 mm. */
const EDGE_TAPE = defineParameter({
  key: 'edgeTape', unit: 'mm', platform: EDGE_CONSTRUCTION_MM.edgeTapeMm, levels: ['business', 'piece'], group: 'stockSheet',
  label: 'Tape on the edges people touch', help: 'How thick the plastic edge is on doors, drawer fronts and tops within reach; the other edges keep their material\'s own.', field: false,
  saved: savedField('edgeTapeMm', hasSheetParts),
  fallback: () => USUAL_TAPE_MM,
  unsaved: 'Every edge has its material\'s own tape.',
  assign: saveField('edgeTapeMm', hasSheetParts),
  appliesTo: hasSheetParts,
});

export const STOCK_PARAMETERS = [...STOCK_FIELDS.map(([key, field, axis, label, help]) => stockParameter(key, field, axis, label, help)), EDGE_PRE_MILL, EDGE_TAPE];
