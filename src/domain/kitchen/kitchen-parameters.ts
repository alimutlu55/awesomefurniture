import { defineParameter, type ParameterDesign } from '../construction/parameter-registry';
import { plinthOf } from '../wardrobe/carcass';
import { cornerStripWidth } from './corner-widths';
import { endPanelThickness, sidePanelThickness } from './end-panels';
import { kitchenFrontThickness } from './installation-parts';
import { worktopThickness } from '../materials/configured-materials';
import { installationKind, isFixture, kitchenUnit } from './kitchen-units';

/**
 * The kitchen construction settings as parameters, in centimetres, saved on the unit's own state. Each says what the
 * setting can physically be (`platform`), how a unit narrows it (`range`), whether the unit has it (`appliesTo`), and
 * how today's readers find the value (`saved`, then `fallback`). The Size panel's fields, the command that changes a
 * setting and the saved-project format all read these entries.
 */
const CM = .1;
const round = (v: number) => Math.round(v * 10) / 10;
/** The unit is a cabinet: a sink or hob stands on its own and has none of these settings. */
const cabinet = (d: ParameterDesign) => d.product === 'kitchen' && !isFixture(d);
const hasFridge = (d: ParameterDesign) => d.secs.flat().some(i => i.k === 'fridge');

export const PLINTH_HEIGHT = defineParameter({
  key: 'plinthHeight', unit: 'cm', levels: ['business', 'piece'], group: 'kitchen', label: 'Plinth height', belowMin: 'raise',
  /** 0 is no plinth (legs or a wall unit); kitchen plinths are 10–15 cm, adjustable legs reach 30 cm. */
  platform: { min: 0, max: 30, step: CM },
  saved: d => d.product === 'kitchen' && kitchenUnit(d.unit).plinth ? d.plinthHeight : undefined,
  fallback: plinthOf,
  assign: (design, plinthHeight) => {
    if (!kitchenUnit(design.unit).plinth) return null;
    const delta = plinthHeight - plinthOf(design);
    // Keep carcass and fitting heights, moving only the plinth and the top it supports.
    const { shape } = design;
    return {
      ...design, plinthHeight, h: design.h + delta,
      ...(shape ? { shape: { ...shape, top: shape.top.map(p => ({ ...p, y: p.y + delta })),
        ...(shape.back ? { back: shape.back.map(y => y + delta) } : {}) } } : {}),
    };
  },
  // The plinth is part of the unit's height, so it may only change as far as keeps the unit a height it is made in.
  range: (d, platform) => {
    const [lowest, tallest] = kitchenUnit(d.unit).sizes.h, plinth = plinthOf(d);
    return { min: Math.max(platform.min, round(plinth - (d.h - lowest))), max: Math.min(platform.max, round(plinth + (tallest - d.h))) };
  },
  appliesTo: d => cabinet(d) && kitchenUnit(d.unit).plinth,
});

export const CORNER_STRIP = defineParameter({
  key: 'cornerStrip', unit: 'cm', levels: ['business', 'piece'], group: 'kitchen', label: 'Corner allowance', belowMin: 'raise', zeroMeansUnset: true,
  /** The corner allowance: at least a millimetre of strip, at most a 30 cm blind corner. A saved 0 is "not set". */
  platform: { min: .1, max: 30, step: CM },
  assign: (design, cornerStrip) => ({ ...design, cornerStrip }),
  saved: d => d.cornerStrip && d.cornerStrip > 0 ? d.cornerStrip : undefined,
  fallback: () => cornerStripWidth({}),
  appliesTo: d => cabinet(d) && !installationKind(d),
});

/** End panels: 0 is none; 10 cm is a thick decorative or mitred panel. */
const END_PANEL = { min: 0, max: 10, step: CM } as const;

export const LEFT_PANEL_THICKNESS = defineParameter({
  key: 'leftPanelThickness', unit: 'cm', levels: ['piece'], group: 'kitchen', label: 'Left panel', belowMin: 'raise', platform: END_PANEL,
  saved: d => d.leftPanelThickness,
  fallback: d => sidePanelThickness({ ...d, leftPanelThickness: undefined }, -1),
  appliesTo: d => cabinet(d) && !installationKind(d),
});

export const RIGHT_PANEL_THICKNESS = defineParameter({
  key: 'rightPanelThickness', unit: 'cm', levels: ['piece'], group: 'kitchen', label: 'Right panel', belowMin: 'raise', platform: END_PANEL,
  saved: d => d.rightPanelThickness,
  fallback: d => sidePanelThickness({ ...d, rightPanelThickness: undefined }, 1),
  appliesTo: d => cabinet(d) && !installationKind(d),
});

/** The older "both sides" panel: still saved, loaded and accepted by the command, but the Size panel has no field for it. */
export const END_PANEL_THICKNESS = defineParameter({
  key: 'endPanelThickness', unit: 'cm', levels: ['piece'], group: 'kitchen', label: 'End panels', belowMin: 'raise', platform: END_PANEL, field: false,
  saved: d => d.endPanelThickness,
  fallback: d => endPanelThickness({ ...d, endPanelThickness: undefined }),
  appliesTo: d => cabinet(d) && !installationKind(d),
});

export const FRONT_THICKNESS = defineParameter({
  key: 'frontThickness', unit: 'cm', levels: ['business', 'piece'], group: 'kitchen', label: 'Front thickness', belowMin: 'raise',
  /** The thinnest front is 4 mm glass; 5 cm is a framed or solid-wood door. */
  platform: { min: .4, max: 5, step: CM },
  boards: ['front', 'door'],
  assign: (design, frontThickness) => ({ ...design, frontThickness }),
  saved: d => d.frontThickness,
  fallback: d => kitchenFrontThickness({ ...d, frontThickness: undefined }),
  appliesTo: d => cabinet(d) && installationKind(d) !== 'end-panel',
});

export const WORKTOP_THICKNESS = defineParameter({
  key: 'worktopThickness', unit: 'cm', levels: ['business', 'piece'], group: 'kitchen', label: 'Worktop thickness', belowMin: 'raise',
  /** The thinnest worktop is 10 mm compact laminate; 15 cm is a mitred stone apron. */
  platform: { min: 1, max: 15, step: CM },
  assign: (design, worktopThickness) => ({ ...design, worktopThickness }),
  saved: d => d.worktopThickness,
  fallback: d => worktopThickness({ ...d, worktopThickness: undefined }),
  appliesTo: d => cabinet(d) && kitchenUnit(d.unit).worktop,
});

export const VENTILATION_WIDTH = defineParameter({
  key: 'ventilationWidth', unit: 'cm', levels: ['piece'], group: 'kitchen', label: 'Vent grille width', belowMin: 'raise',
  /** A grille no wider than the unit. */
  platform: { min: 0, max: 150, step: CM },
  saved: d => d.ventilationWidth,
  fallback: () => 0,
  range: (d, platform) => ({ min: platform.min, max: Math.min(platform.max, d.w) }),
  appliesTo: d => cabinet(d) && hasFridge(d),
});

export const VENTILATION_HEIGHT = defineParameter({
  key: 'ventilationHeight', unit: 'cm', levels: ['piece'], group: 'kitchen', label: 'Vent grille height', belowMin: 'raise',
  /** A grille no taller than the plinth it sits in. */
  platform: { min: 0, max: 30, step: CM },
  saved: d => d.ventilationHeight,
  fallback: () => 0,
  range: (d, platform) => ({ min: platform.min, max: Math.min(platform.max, plinthOf(d)) }),
  appliesTo: d => cabinet(d) && hasFridge(d),
});

export const FRIDGE_SPLIT = defineParameter({
  key: 'fridgeSplit', unit: 'cm', levels: ['piece'], group: 'kitchen', label: 'Lower fridge door height', belowMin: 'raise',
  /** The lower fridge door: 0 is one door; never taller than the unit. */
  platform: { min: 0, max: 270, step: CM },
  saved: d => d.fridgeSplit,
  fallback: () => 0,
  range: (d, platform) => ({ min: platform.min, max: Math.min(platform.max, d.h) }),
  appliesTo: d => cabinet(d) && hasFridge(d),
});

/** In the order the Size panel lists them. */
export const KITCHEN_PARAMETERS = [PLINTH_HEIGHT, CORNER_STRIP, LEFT_PANEL_THICKNESS, RIGHT_PANEL_THICKNESS, END_PANEL_THICKNESS,
  FRONT_THICKNESS, WORKTOP_THICKNESS, VENTILATION_WIDTH, VENTILATION_HEIGHT, FRIDGE_SPLIT] as const;
export type KitchenConstructionKey = typeof KITCHEN_PARAMETERS[number]['key'];
