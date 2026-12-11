import { defineCollection, everyKind } from '../catalog/collection-registry';
import { HANDLE_ENTRY } from '../hardware/handles-hardware';
import { HINGE_ENTRY } from '../hardware/hinges-hardware';
import { OWN_PRODUCT_FIELDS } from '../hardware/own-product-fields';
import { resolveMaterials, withHandle } from '../materials/configured-materials';
import { FITTINGS } from './fittings';
import { FRONT_OVERLAYS, FRONT_STYLES, resolveFronts, withFrontHinge, withFrontOverlay, withFrontStyle, type FrontStyleDef } from './front-styles';
import { buildFrontStyle, frontStyleProblems, ownFrontStyleFields } from './front-style-items';
import { HANDLES, handleFromVariant, resolveHandle, variantFromHandle, type HandleDef } from './handles';
import { HINGES, HINGE_RULES, hingeFromVariant, variantFromHinge, type HingeDef } from './hinges';
import { SLIDING_SYSTEMS } from './sliding-doors';

/** The libraries of a piece's fronts and fittings, each reading the registry that owns it. */
export const FRONT_STYLES_COLLECTION = defineCollection<FrontStyleDef, 'front-styles'>({
  key: 'front-styles', label: 'Front styles',
  items: () => FRONT_STYLES,
  idOf: style => style.key, labelOf: style => style.name,
  pictureOf: style => style.picture ? { image: style.picture } : undefined,
  slots: [{ key: 'fronts', label: 'Fronts', kinds: everyKind, platformDefault: design => resolveFronts(design).style, assign: withFrontStyle }],
  // A business's own style: a geometry and its numbers within the platform's limits (front-style-items.ts).
  ownItem: { fields: ownFrontStyleFields(), build: buildFrontStyle, check: frontStyleProblems },
});

export const FRONT_OVERLAYS_COLLECTION = defineCollection({
  key: 'front-overlays', label: 'Front overlays',
  items: () => FRONT_OVERLAYS,
  idOf: overlay => overlay.key, labelOf: overlay => overlay.name,
  slots: [{ key: 'fronts', label: 'Fronts', kinds: everyKind, platformDefault: design => resolveFronts(design).overlay, assign: withFrontOverlay }],
});

export const HANDLES_COLLECTION = defineCollection<HandleDef, 'handles'>({
  key: 'handles', label: 'Handles',
  items: () => HANDLES,
  idOf: handle => handle.key, labelOf: handle => handle.name,
  pictureOf: handle => handle.picture ? { image: handle.picture } : undefined,
  slots: [{ key: 'fronts', label: 'Fronts', kinds: everyKind, platformDefault: design => resolveHandle(resolveMaterials(design)).kind.key,
    assign: (design, id) => resolveHandle(resolveMaterials(design)).kind.key === id ? design : withHandle(design, id) ?? design }],
  ...(HANDLE_ENTRY.ownVariant ? {
    ownItem: {
      fields: [...OWN_PRODUCT_FIELDS, ...HANDLE_ENTRY.ownVariant.fields],
      build: (values, id, context) => handleFromVariant(HANDLE_ENTRY.ownVariant!.build(values, id, context)),
      check: item => HANDLE_ENTRY.ownVariant!.check(variantFromHandle(item)),
    },
  } : {}),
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
    platformDefault: design => design.fronts?.hinges?.[rule.role] ?? rule.role,
    assign: (design, id) => (design.fronts?.hinges?.[rule.role] ?? rule.role) === id ? design : withFrontHinge(design, rule.role, id),
  })),
  ...(HINGE_ENTRY.ownVariant ? {
    ownItem: {
      fields: [...OWN_PRODUCT_FIELDS, ...HINGE_ENTRY.ownVariant.fields],
      build: (values, id, context) => hingeFromVariant(HINGE_ENTRY.ownVariant!.build(values, id, context)),
      check: item => HINGE_ENTRY.ownVariant!.check(variantFromHinge(item)),
    },
  } : {}),
});

/** Chosen by carriage and track count today (`slidingSystem`), not by key: no slot until B21 decides. */
export const SLIDING_SYSTEMS_COLLECTION = defineCollection({
  key: 'sliding-systems', label: 'Sliding systems',
  items: () => SLIDING_SYSTEMS,
  idOf: system => system.key, labelOf: system => system.name,
});

export const FITTINGS_COLLECTION = defineCollection({
  key: 'fittings', label: 'Interior fittings',
  items: () => FITTINGS,
  idOf: fitting => fitting.key, labelOf: fitting => fitting.name,
});
