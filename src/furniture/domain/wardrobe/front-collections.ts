import { FRONT_STYLES, type FrontStyleDef } from '../../../catalogue/domain/wardrobe/front-style-items';
import { FRONT_OVERLAYS } from '../../../design/domain/wardrobe/front-settings';
import type { ItemOf } from '../../../catalogue/domain/collection-items';
import { defineCollection, everyKind } from '../../../catalogue/domain/collection-registry';
import { HANDLE_ENTRY } from '../../../catalogue/domain/hardware/handles-hardware';
import { HINGE_ENTRY } from '../../../catalogue/domain/hardware/hinges-hardware';
import { ownProductItem } from '../../../catalogue/domain/hardware/hardware-collections';
import { resolveMaterials, withHandle } from '../../../catalogue/domain/materials/configured-materials';
import { FITTINGS, type FittingDef } from '../../../design/domain/wardrobe/fittings';
import { resolveFronts, withFrontHinge, withFrontOverlay, withFrontStyle } from './front-styles';
import { buildFrontStyle, frontStyleProblems, ownFrontStyleFields } from './front-style-items';
import { HANDLES, handleFromVariant, resolveHandle, variantFromHandle, type HandleDef } from '../../../catalogue/domain/wardrobe/handles';
import { HINGES, HINGE_RULES, hingeFromVariant, variantFromHinge, type HingeDef } from './hinge-rules';
import { PANEL_LAYOUTS, SLIDING_LEAF_BUILDS, SLIDING_SYSTEMS, panelLayoutProblems, type PanelLayoutDef } from './sliding-doors';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
/** The libraries of a piece's fronts and fittings, each reading the registry that owns it. */
export const FRONT_STYLES_COLLECTION = defineCollection<FrontStyleDef, 'front-styles'>({
  key: 'front-styles', label: 'Front styles',
  items: () => FRONT_STYLES,
  idOf: style => style.key, labelOf: style => style.name,
  pictureOf: style => style.picture ? { image: style.picture } : undefined,
  slots: [{ key: 'fronts', label: 'Fronts', kinds: everyKind, platformDefault: (design, studioCtx) => resolveFronts(studioCtx, design).style, assign: (design, id, studioCtx) => withFrontStyle(studioCtx, design, id) }],
  // A business's own style: a geometry and its numbers within the platform's limits (front-style-items.ts).
  ownItem: { fields: ownFrontStyleFields(), build: buildFrontStyle, check: frontStyleProblems },
});

export const FRONT_OVERLAYS_COLLECTION = defineCollection({
  key: 'front-overlays', label: 'Front overlays',
  items: () => FRONT_OVERLAYS,
  idOf: overlay => overlay.key, labelOf: overlay => overlay.name,
  slots: [{ key: 'fronts', label: 'Fronts', kinds: everyKind, platformDefault: (design, studioCtx) => resolveFronts(studioCtx, design).overlay, assign: (design, id, studioCtx) => withFrontOverlay(studioCtx, design, id) }],
});

export const HANDLES_COLLECTION = defineCollection<HandleDef, 'handles'>({
  key: 'handles', label: 'Handles',
  items: () => HANDLES,
  idOf: handle => handle.key, labelOf: handle => handle.name,
  pictureOf: handle => handle.picture ? { image: handle.picture } : undefined,
  slots: [{ key: 'fronts', label: 'Fronts', kinds: everyKind, platformDefault: (design, studioCtx) => resolveHandle(studioCtx, resolveMaterials(design)).kind.key,
    assign: (design, id, studioCtx: StudioContext) => resolveHandle(studioCtx, resolveMaterials(design)).kind.key === id ? design : withHandle(studioCtx, design, id) ?? design }],
  ownItem: ownProductItem(HANDLE_ENTRY, handleFromVariant, variantFromHandle),
});

export const HINGES_COLLECTION = defineCollection<HingeDef, 'hinges'>({
  key: 'hinges', label: 'Hinges',
  items: () => HINGES,
  idOf: hinge => hinge.key, labelOf: hinge => hinge.name,
  pictureOf: hinge => hinge.picture ? { image: hinge.picture } : undefined,
  slots: HINGE_RULES.map(rule => ({
    key: rule.slot,
    label: rule.label,
    kinds: rule.kinds,
    accepts: hinge => hinge.role === rule.role,
    platformDefault: (design: EditorDesign) => design.fronts?.hinges?.[rule.role] ?? rule.role,
    assign: (design: EditorDesign, id: string) => (design.fronts?.hinges?.[rule.role] ?? rule.role) === id ? design : withFrontHinge(design, rule.role, id),
  })),
  ownItem: ownProductItem(HINGE_ENTRY, hingeFromVariant, variantFromHinge),
});

/** Chosen by carriage and track count (`slidingSystem`); a business narrows both through this collection (B83). */
export const SLIDING_SYSTEMS_COLLECTION = defineCollection({
  key: 'sliding-systems', label: 'Sliding systems',
  items: () => SLIDING_SYSTEMS,
  idOf: system => system.key, labelOf: system => system.name,
});

export const FITTINGS_COLLECTION = defineCollection({
  key: 'fittings', label: 'Interior fittings',
  items: () => FITTINGS,
  idOf: fitting => fitting.key, labelOf: fitting => fitting.name,
  mergedIdsOf: fitting => (fitting as FittingDef).mergedKeys ?? [],
});

/** How a sliding leaf is made (B83): a geometry in code (frame depth, infill, mass), so no own items; a piece starts on
 * board leaves where they are offered (`slidingStart`), so no slot. A business narrows it with `allow`. */
export const SLIDING_LEAF_BUILDS_COLLECTION = defineCollection({
  key: 'sliding-leaf-builds', label: 'Sliding leaf builds',
  items: () => SLIDING_LEAF_BUILDS,
  idOf: build => build.key, labelOf: build => build.name,
});

/** The split-panel layouts an aluminium leaf is offered in (B83). A business's own: a name and its transom heights. A
 * layout is how the panel picks heights: a design saves the heights, never the layout. */
export const PANEL_LAYOUTS_COLLECTION = defineCollection<PanelLayoutDef, 'panel-layouts'>({
  key: 'panel-layouts', label: 'Sliding panel layouts',
  items: () => PANEL_LAYOUTS,
  idOf: layout => layout.key, labelOf: layout => layout.name,
  ownItem: {
    fields: [
      { kind: 'text', key: 'name', label: 'Name', maxLength: 40 },
      {
        kind: 'list', key: 'transoms', label: 'Transoms', minRows: 1, unique: 'heightPercent',
        fields: [{ kind: 'number', key: 'heightPercent', label: 'Height', unit: '%', min: 10, max: 90, step: 1,
          help: 'Transom height, as a share of the leaf\'s height from its bottom edge' }],
      },
    ],
    build: (values, id) => ({
      key: id, name: values.name as string,
      shares: (values.transoms as readonly { heightPercent: number }[]).map(row => row.heightPercent / 100).sort((a, b) => a - b),
    }),
    check: panelLayoutProblems,
  },
});

declare module '../../../catalogue/domain/collection-items' {
  interface CollectionItems {
    'front-styles': FrontStyleDef;
    'front-overlays': ItemOf<typeof FRONT_OVERLAYS_COLLECTION>;
    handles: HandleDef;
    hinges: HingeDef;
    'sliding-systems': ItemOf<typeof SLIDING_SYSTEMS_COLLECTION>;
    'fittings': ItemOf<typeof FITTINGS_COLLECTION>;
    'sliding-leaf-builds': ItemOf<typeof SLIDING_LEAF_BUILDS_COLLECTION>;
    'panel-layouts': PanelLayoutDef;
  }
}
