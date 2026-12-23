import { defineParameter, type ParameterAssignContext, type ParameterDesign } from './parameter-registry';
import { resolveBoardStock } from '../make/stock-match';
import { withFrontStock, withoutFrontStock } from '../boards/front-stock';
import { hasFronts, hasLegacyWholePieceStock, isKitchenCarcass } from '../../../catalogue/domain/make/board-values';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { findDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { FRONT_THICKNESS_CM, frontThicknessFallback, savedFrontThickness } from '../wardrobe/front-values';
import { hasPlinth, plinthOf, savedPlinthHeight } from '../wardrobe/plinth-values';
import { hasPlinthSetback, plinthSetbackOf, savedPlinthSetback } from '../wardrobe/plinth-setback';
import { resizeHeightMinimum } from '../wardrobe/cabinet-size-limits';
import { MAX_OUTER_HEIGHT } from '../wardrobe/shape/wardrobe-shape';
import { cornerStripWidth } from '../kitchen/corner-widths';
import { endPanelThickness, sidePanelThickness } from '../kitchen/panel-values';
import { wardrobePanelThickness } from '../wardrobe/carcass';
import { worktopThickness } from '../../../catalogue/domain/materials/configured-materials';
import { HOB_KINDS, type HobKind, hasHob } from '../../../design/domain/kitchen/hob-kinds';
import { installationKind, isFixture, kitchenUnit, WORKTOP } from '../../../design/domain/kitchen/kitchen-units';
import { saveField, savedField } from './construction-fields';
import { KITCHEN_CONSTRUCTION_MM, VENT_GRILLE_WIDTH_MM } from '../../../design/domain/make/make-construction';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * The kitchen construction settings as parameters, in centimetres, saved on the unit's own state. Each says what the
 * setting can physically be (`platform`), how a unit narrows it (`range`), whether the unit has it (`appliesTo`), and
 * how today's readers find the value (`saved`, then `fallback`). The Size panel's fields, the command that changes a
 * setting and the saved-project format all read these entries.
 */
const CM = .1;
const round = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;
/** The unit is a cabinet: a sink or hob stands on its own and has none of these settings. */
const cabinet = (d: ParameterDesign) => d.product === 'kitchen' && !isFixture(d);
/** A cabinet whose unit carries the worktop: its thickness and its overhang. */
const hasWorktop = (d: ParameterDesign) => cabinet(d) && kitchenUnit(d.unit).worktop;
const hasFridge = (d: ParameterDesign) => d.secs.flat().some(i => i.k === 'fridge');

/** The heights a piece with a plinth is made in, plinth included: a kitchen unit's own sizes; a wardrobe or storage
 * piece from its resize minimum (or its carcass alone, for a piece already shorter) up to the tallest outer height. */
const plinthHeights = (d: ParameterDesign): readonly [number, number] => d.product === 'kitchen'
  ? kitchenUnit(d.unit).sizes.h
  : [Math.min(d.h - plinthOf(d), resizeHeightMinimum(d)), MAX_OUTER_HEIGHT];

export const PLINTH_HEIGHT = defineParameter({
  key: 'plinthHeight', unit: 'cm', levels: ['business', 'piece'], group: 'base', label: 'Plinth height', belowMin: 'raise',
  help: 'How tall the plinth under a floor-standing piece is, from the floor to the underside of the carcass.',
  /** 0 is no plinth (legs or a wall unit); kitchen plinths are 10–15 cm, adjustable legs reach 30 cm. */
  platform: { min: 0, max: 30, step: CM },
  /** No plinth: buildable on every piece with one, whatever its base method's lowest height (B28). */
  off: 0,
  saved: savedPlinthHeight,
  fallback: (d) => plinthOf({ ...d, plinthHeight: undefined }),
  assign: (design, plinthHeight) => {
    if (!hasPlinth(design)) return null;
    const h = round2(design.h + plinthHeight - plinthOf(design)), [lowest, tallest] = plinthHeights(design);
    if (h < lowest - 1e-6 || h > tallest + 1e-6) return null;
    // Keep carcass and fitting heights, moving only the plinth and the top it supports: the height and a shaped top
    // move by the same rounded rise, so the top's highest point stays the piece's height.
    const rise = round2(h - design.h), { shape } = design;
    return {
      ...design, plinthHeight, h,
      ...(shape ? { shape: { ...shape, top: shape.top.map(p => ({ ...p, y: p.y + rise })),
        ...(shape.back ? { back: shape.back.map(y => y + rise) } : {}) } } : {}),
    };
  },
  // The plinth is part of the piece's height, so it may only change as far as keeps the piece a height it is made in.
  range: (d, platform) => {
    const [lowest, tallest] = plinthHeights(d), plinth = plinthOf(d);
    return { min: Math.max(platform.min, round(plinth - (d.h - lowest))), max: Math.min(platform.max, round(plinth + (tallest - d.h))) };
  },
  appliesTo: hasPlinth,
});

export const PLINTH_SETBACK = defineParameter({
  key: 'plinthSetback', unit: 'cm', levels: ['business', 'piece'], group: 'base', label: 'Plinth setback', belowMin: 'raise', field: false,
  help: 'How far the plinth\'s front board stands back from the front of the unit.',
  /** 0 is a plinth flush with the fronts; 15 cm is a deep toe-kick. Never past half the unit's depth. */
  platform: { min: 0, max: 15, step: CM },
  saved: savedPlinthSetback,
  fallback: (d) => plinthSetbackOf({ ...d, plinthSetback: undefined }),
  assign: (design, plinthSetback) => hasPlinthSetback(design) ? { ...design, plinthSetback } : null,
  range: (d, platform) => ({ min: platform.min, max: Math.min(platform.max, round(d.d / 2)) }),
  // The legs method's own parameter (base-methods.ts): `gateByMethods` makes it apply only on legs.
  appliesTo: hasPlinth,
});

export const CORNER_STRIP = defineParameter({
  key: 'cornerStrip', unit: 'cm', levels: ['business', 'piece'], group: 'kitchenUnits', label: 'Corner allowance', belowMin: 'raise', zeroMeansUnset: true,
  help: 'The extra width left at a kitchen corner so the doors and drawers of both runs open past each other.',
  /** The corner allowance: at least a millimetre of strip, at most a 30 cm blind corner. A saved 0 is "not set". A corner is
   * never built narrower than its fronts and handles need, whatever is set (cornerLeast). */
  platform: { min: .1, max: 30, step: CM },
  assign: (design, cornerStrip) => ({ ...design, cornerStrip }),
  saved: (d) => d.cornerStrip && d.cornerStrip > 0 ? d.cornerStrip : undefined,
  fallback: (_design, studioCtx: StudioContext) => cornerStripWidth(studioCtx, {}),
  appliesTo: isKitchenCarcass,
});

/** End panels: 0 is none; 10 cm is a thick decorative or mitred panel. */
const END_PANEL = { min: 0, max: 10, step: CM } as const;

export const LEFT_PANEL_THICKNESS = defineParameter({
  key: 'leftPanelThickness', unit: 'cm', levels: ['piece'], group: 'kitchenUnits', label: 'Left panel', belowMin: 'raise', platform: END_PANEL,
  help: 'How thick the end panel on the unit\'s left side is; 0 means no panel.',
  saved: (d) => d.leftPanelThickness,
  fallback: (d, studioCtx: StudioContext) => sidePanelThickness(studioCtx, { ...d, leftPanelThickness: undefined }, -1),
  appliesTo: isKitchenCarcass,
});

export const RIGHT_PANEL_THICKNESS = defineParameter({
  key: 'rightPanelThickness', unit: 'cm', levels: ['piece'], group: 'kitchenUnits', label: 'Right panel', belowMin: 'raise', platform: END_PANEL,
  help: 'How thick the end panel on the unit\'s right side is; 0 means no panel.',
  saved: (d) => d.rightPanelThickness,
  fallback: (d, studioCtx: StudioContext) => sidePanelThickness(studioCtx, { ...d, rightPanelThickness: undefined }, 1),
  appliesTo: isKitchenCarcass,
});

/** The older "both sides" panel: still saved, loaded and accepted by the command, but the Size panel has no field for it. */
export const END_PANEL_THICKNESS = defineParameter({
  key: 'endPanelThickness', unit: 'cm', levels: ['piece'], group: 'kitchenUnits', label: 'End panels', belowMin: 'raise', platform: END_PANEL, field: false,
  help: 'The older setting for the end panels on both sides of the unit at once; 0 means none.',
  saved: (d) => d.endPanelThickness,
  fallback: (d) => endPanelThickness({ ...d, endPanelThickness: undefined }),
  appliesTo: isKitchenCarcass,
});

/** A unit whose end panels take a default thickness: a kitchen carcass, or an End/Separator pane itself. */
const isEndPane = (d: ParameterDesign) => installationKind(d) === 'end-panel';
const hasEndPanels = (d: ParameterDesign) => isKitchenCarcass(d) || isEndPane(d);
const saveEndPanelMm = saveField('endPanelThicknessMm', isKitchenCarcass);
const savedEndPanelMm = savedField('endPanelThicknessMm', isKitchenCarcass);

/** How thick an end panel is when it is added with no thickness of its own (B54), in whole mm. No editor field: a
 * business sets it and new units are stamped with it. It has two meanings by unit:
 * - on a kitchen carcass it is saved as `construction.endPanelThicknessMm`, the thickness of a panel added beside the unit
 *   (panel-values.ts `endPanelWidthOf` reads it);
 * - on an End/Separator pane unit it is the pane's own width `w`: a pane's thickness is its width.
 * A typed side width (`leftPanelThickness`, `rightPanelThickness`) still wins. The range is END_PANEL's without 0: a
 * default of "no panel" means nothing. */
export const END_PANEL_DEFAULT_THICKNESS = defineParameter({
  key: 'endPanelDefaultThickness', unit: 'mm', platform: KITCHEN_CONSTRUCTION_MM.endPanelThicknessMm, levels: ['business', 'piece'],
  help: 'How thick an end panel is when it is added to a kitchen unit without a thickness of its own.',
  group: 'kitchenUnits', label: 'End panel thickness', field: false,
  /** Board stock, shown in whole mm (D4), but not yet checked against its material's stocks: it names no stock role. */
  measure: 'stock',
  saved: (d) => isEndPane(d) ? Math.round(d.w * 10) : savedEndPanelMm(d),
  unsaved: 'The unit\'s own carcass board.',
  fallback: (d, studioCtx: StudioContext) => Math.round(wardrobePanelThickness(studioCtx, d) * 10),
  assign: (design, mm) => isEndPane(design) ? { ...structuredClone(design), w: mm / 10 } : saveEndPanelMm(design, mm),
  appliesTo: hasEndPanels,
});


/** The fronts' thickness is the front material's stock (D4). With offered materials (stamping, a business's choice) it
 * picks the front material of the same board at that thickness and marks the fronts stock-backed; without them (the
 * kitchen Size field) it sets the thickness alone, and fronts whose material is no longer that thickness stop being
 * stock-backed. The hinges narrow it (`boards`): a door at least as thick as the thick-door hinge takes hangs on it. */
export const FRONT_THICKNESS = defineParameter({
  key: 'frontThickness', unit: 'cm', levels: ['business', 'piece'], group: 'fronts', label: 'Front thickness', belowMin: 'raise',
  help: 'How thick doors, drawer fronts and flaps are; glass keeps its own thickness.',
  /** The thinnest front is 4 mm glass; 5 cm is a framed or solid-wood door. */
  platform: FRONT_THICKNESS_CM,
  boards: ['front', 'door'], stock: 'front',
  assign: (design, frontThickness, studioCtx: StudioContext, context?: ParameterAssignContext) => {
    if (hasLegacyWholePieceStock(studioCtx, design)) {
      context?.onReject?.('does-not-fit', 'frontThickness follows the carcass stock on this piece');
      return null;
    }
    const mm = Math.round(frontThickness * 10);
    if (context?.materials) {
      const stock = resolveBoardStock(context.materials, resolveMaterials(design).frontDecorId, mm, 'fronts');
      if (stock.ok === false) {
        context.onReject?.(stock.reason, stock.message);
        return null;
      }
      return withFrontStock(structuredClone(design), stock.value);
    }
    const matches = findDecor(studioCtx, resolveMaterials(design).frontDecorId)?.thicknessMm === mm;
    const next = { ...structuredClone(design), frontThickness };
    return matches ? next : withoutFrontStock(next);
  },
  saved: (d, studioCtx) => savedFrontThickness(studioCtx, d),
  unsaved: 'The front material\'s stock thickness.',
  fallback: (d, studioCtx) => frontThicknessFallback(studioCtx, d),
  // Every piece with fronts (board-values.ts hasFronts), not an old whole-piece stock, whose doors follow its carcass.
  appliesTo: (d, studioCtx) => hasFronts(studioCtx, d, { legacy: false }),
});

export const WORKTOP_THICKNESS = defineParameter({
  key: 'worktopThickness', unit: 'cm', levels: ['business', 'piece'], group: 'worktop', label: 'Worktop thickness', belowMin: 'raise',
  help: 'How thick the worktop over the base units is.',
  /** The thinnest worktop is 10 mm compact laminate; 15 cm is a mitred stone apron. */
  platform: { min: 1, max: 15, step: CM },
  assign: (design, worktopThickness) => ({ ...design, worktopThickness }),
  saved: (d) => d.worktopThickness,
  unsaved: 'The worktop material\'s thickness.',
  fallback: (d, studioCtx: StudioContext) => worktopThickness(studioCtx, { ...d, worktopThickness: undefined }),
  appliesTo: hasWorktop,
});

/** How far the worktop stands out past the carcass front (B52), saved on the unit in whole mm (worktop-values.ts reads
 * it). No editor field: a business sets it (B42's admin) and new units are stamped with it. */
export const WORKTOP_OVERHANG = defineParameter({
  key: 'worktopOverhang', unit: 'mm', platform: KITCHEN_CONSTRUCTION_MM.worktopOverhangMm, levels: ['business', 'piece'],
  help: 'How far the worktop stands out past the front of the carcass.',
  group: 'worktop', label: 'Worktop overhang', field: false,
  saved: savedField('worktopOverhangMm', hasWorktop),
  fallback: () => WORKTOP.overhang * 10,
  assign: saveField('worktopOverhangMm', hasWorktop),
  appliesTo: hasWorktop,
});

export const VENTILATION_WIDTH = defineParameter({
  key: 'ventilationWidth', unit: 'cm', levels: ['piece'], group: 'kitchenUnits', label: 'Vent grille width', belowMin: 'raise',
  help: 'How wide the vent grille in a fridge unit\'s plinth is; 0 means none.',
  /** A grille no wider than the unit. */
  platform: { min: 0, max: 150, step: CM },
  saved: (d) => d.ventilationWidth,
  fallback: () => 0,
  range: (d, platform) => ({ min: platform.min, max: Math.min(platform.max, d.w) }),
  appliesTo: (d) => cabinet(d) && hasFridge(d),
});

export const VENTILATION_HEIGHT = defineParameter({
  key: 'ventilationHeight', unit: 'cm', levels: ['piece'], group: 'kitchenUnits', label: 'Vent grille height', belowMin: 'raise',
  help: 'How tall the vent grille in a fridge unit\'s plinth is; 0 means none.',
  /** A grille no taller than the plinth it sits in. */
  platform: { min: 0, max: 30, step: CM },
  saved: (d) => d.ventilationHeight,
  fallback: () => 0,
  range: (d, platform) => ({ min: platform.min, max: Math.min(platform.max, plinthOf(d)) }),
  appliesTo: (d) => cabinet(d) && hasFridge(d),
});

/** The size a vent grille takes when a person switches it on (B54), in whole mm: saved on every kitchen carcass, so a unit
 * given a fridge later has it too. No editor field, and nothing applies the fallbacks: a grille is switched on by typing one
 * size, and only then does the other take the unit's saved value, fitted to the unit (ventilation.ts `grilleSwitchedOn`).
 * The width's range is the grille entry's sizes (D5); the entry gives no height. */
export const VENT_GRILLE_WIDTH = defineParameter({
  key: 'ventGrilleWidth', unit: 'mm', platform: VENT_GRILLE_WIDTH_MM, levels: ['business', 'piece'],
  help: 'How wide a kitchen unit\'s vent grille is when someone switches it on.',
  group: 'kitchenUnits', label: 'Vent grille width when switched on', field: false,
  saved: savedField('ventGrilleWidthMm', isKitchenCarcass),
  unsaved: 'No size: auto-sizing stays off, and a grille switched on takes the size typed.',
  fallback: () => VENT_GRILLE_WIDTH_MM.max,
  assign: saveField('ventGrilleWidthMm', isKitchenCarcass),
  appliesTo: isKitchenCarcass,
});

export const VENT_GRILLE_HEIGHT = defineParameter({
  key: 'ventGrilleHeight', unit: 'mm', platform: KITCHEN_CONSTRUCTION_MM.ventGrilleHeightMm, levels: ['business', 'piece'],
  help: 'How tall a kitchen unit\'s vent grille is when someone switches it on.',
  group: 'kitchenUnits', label: 'Vent grille height when switched on', field: false,
  saved: savedField('ventGrilleHeightMm', isKitchenCarcass),
  unsaved: 'No size: auto-sizing stays off, and a grille switched on takes the size typed.',
  /** A 10 cm slot: a common plinth grille's height. */
  fallback: () => 100,
  assign: saveField('ventGrilleHeightMm', isKitchenCarcass),
  appliesTo: isKitchenCarcass,
});

export const FRIDGE_SPLIT = defineParameter({
  key: 'fridgeSplit', unit: 'cm', levels: ['piece'], group: 'kitchenUnits', label: 'Lower fridge door height', belowMin: 'raise',
  help: 'How tall the lower door of a two-door fridge unit is; 0 means one door.',
  /** The lower fridge door: 0 is one door; never taller than the unit. */
  platform: { min: 0, max: 270, step: CM },
  saved: (d) => d.fridgeSplit,
  fallback: () => 0,
  range: (d, platform) => ({ min: platform.min, max: Math.min(platform.max, d.h) }),
  appliesTo: (d) => cabinet(d) && hasFridge(d),
});

/** How far over each kind of hob a cooker hood hangs at the least (hob-kinds.ts): one for each kind, read by the hood's rules
 * (hood-over-hob.ts leastHoodGap). A business's own, nothing saved on a piece: a hood is held to it wherever it hangs. It may
 * set 45 cm to 1 m: to confirm with a workshop. */
const HOOD_GAP_MM = { min: 450, max: 1000, step: 1 } as const;
export const hobHoodGapKey = <const Kind extends HobKind>(kind: Kind) => `${kind}HoodGap` as const;
const hoodGapParameter = (kind: typeof HOB_KINDS[number]) => defineParameter({
  key: hobHoodGapKey(kind.key), unit: 'mm', platform: HOOD_GAP_MM, levels: ['business'], group: 'kitchenUnits', field: false, readAtCreation: true,
  label: `Hood over a hob: ${kind.label.toLowerCase()}`,
  help: `The least clear height between the worktop and a cooker hood over a hob of this kind (${kind.label.toLowerCase()}).`,
  saved: () => undefined, fallback: () => kind.hood * 10, appliesTo: d => hasHob(d),
});
export const HOOD_GAP_PARAMETERS = HOB_KINDS.map(hoodGapParameter);

/** In the order the Size panel lists them. */
export const KITCHEN_PARAMETERS = [PLINTH_HEIGHT, PLINTH_SETBACK, CORNER_STRIP, LEFT_PANEL_THICKNESS, RIGHT_PANEL_THICKNESS, END_PANEL_THICKNESS,
  END_PANEL_DEFAULT_THICKNESS, FRONT_THICKNESS, WORKTOP_THICKNESS, WORKTOP_OVERHANG, VENTILATION_WIDTH, VENTILATION_HEIGHT,
  VENT_GRILLE_WIDTH, VENT_GRILLE_HEIGHT, FRIDGE_SPLIT] as const;
/** The settings the Size panel changes on the unit's own state, in cm (setKitchenConstruction). The worktop overhang, the
 * end panels' default thickness and the vent grille's size have no field: they are set by a business, in mm. */
export type KitchenConstructionKey = Exclude<typeof KITCHEN_PARAMETERS[number]['key'],
  typeof WORKTOP_OVERHANG.key | typeof END_PANEL_DEFAULT_THICKNESS.key | typeof VENT_GRILLE_WIDTH.key | typeof VENT_GRILLE_HEIGHT.key>;
