import { defineCollection, everyKind } from '../catalog/collection-registry';
import { resolveMaterials, withHandle } from '../materials/configured-materials';
import { FITTINGS } from './fittings';
import { FRONT_OVERLAYS, FRONT_STYLES, resolveFronts, withFrontHinge, withFrontOverlay, withFrontStyle } from './front-styles';
import { HANDLES, resolveHandle } from './handles';
import { HINGES, HINGE_RULES, type HingeDef } from './hinges';
import { SLIDING_SYSTEMS } from './sliding-doors';

/** The libraries of a piece's fronts and fittings, each reading the registry that owns it. */
export const FRONT_STYLES_COLLECTION = defineCollection({
  key: 'front-styles', label: 'Front styles',
  items: () => FRONT_STYLES,
  idOf: style => style.key, labelOf: style => style.name,
  slots: [{ key: 'fronts', label: 'Fronts', kinds: everyKind, platformDefault: design => resolveFronts(design).style, assign: withFrontStyle }],
});

export const FRONT_OVERLAYS_COLLECTION = defineCollection({
  key: 'front-overlays', label: 'Front overlays',
  items: () => FRONT_OVERLAYS,
  idOf: overlay => overlay.key, labelOf: overlay => overlay.name,
  slots: [{ key: 'fronts', label: 'Fronts', kinds: everyKind, platformDefault: design => resolveFronts(design).overlay, assign: withFrontOverlay }],
});

export const HANDLES_COLLECTION = defineCollection({
  key: 'handles', label: 'Handles',
  items: () => HANDLES,
  idOf: handle => handle.key, labelOf: handle => handle.name,
  slots: [{ key: 'fronts', label: 'Fronts', kinds: everyKind, platformDefault: design => resolveHandle(resolveMaterials(design)).kind.key,
    assign: (design, id) => resolveHandle(resolveMaterials(design)).kind.key === id ? design : withHandle(design, id) ?? design }],
});

export const HINGES_COLLECTION = defineCollection<HingeDef, 'hinges'>({
  key: 'hinges', label: 'Hinges',
  items: () => HINGES,
  idOf: hinge => hinge.key, labelOf: hinge => hinge.name,
  slots: HINGE_RULES.map(rule => ({
    key: rule.slot,
    label: rule.label,
    kinds: rule.kinds,
    accepts: hinge => hinge.role === rule.role,
    platformDefault: () => rule.role,
    assign: (design, id) => withFrontHinge(design, rule.role, id),
  })),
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
