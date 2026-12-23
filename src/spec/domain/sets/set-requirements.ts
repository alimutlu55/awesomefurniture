import { POSSESSIONS } from '../../../design/domain/wardrobe/possessions';
import { FITTINGS } from '../../../design/domain/wardrobe/fittings';
import { SHAPE_TEMPLATES } from '../../../furniture/domain/wardrobe/shape/shape-templates';
import { FURNITURE } from '../../../furniture/domain/furniture';
import type { FurnitureSet, SetPiece } from './furniture-set';
import { setPieces } from './furniture-set';
import type { DesignSpec } from '../design-spec';

/**
 * What a set's piece needs a business to offer before it can be built: the one list both the offer (furniture-offer.ts,
 * which shows a set only where nothing in it is refused) and the build (build-spec-sets.ts, which names what is missing at
 * the piece's path) read, so the two never drift apart. Read from the piece as the spec writes it: its kind, its preset,
 * its wardrobe shape, the fittings its steps add, and something to keep each thing it is planned for (`for`).
 */
export interface SetRequirement {
  readonly collection: 'furniture-kinds' | 'kitchen-presets' | 'piece-presets' | 'wardrobe-shapes' | 'fittings';
  /** Any one of these is enough (a possession is kept by any fitting with its purpose). */
  readonly anyOf: readonly string[];
  /** Why it is refused, said where it is missing. */
  readonly missing: string;
}

/** What a business offers that a requirement is checked against (`FurnitureOffer`'s own answers). */
export interface SetOffers {
  offersKind(kind: string): boolean;
  offersKitchenPreset(key: string): boolean;
  offersPreset(id: string): boolean;
  offersShape(id: string): boolean;
  offersFitting(kind: string): boolean;
}

/** A furniture kind's name for a sentence, from its module (`noun`): "Kitchen cabinets". */
const KIND_NAME = (key: string) => {
  const noun = FURNITURE.find(module => module.key === key)?.noun ?? key;
  return noun[0]!.toUpperCase() + noun.slice(1) + 's';
};

/** The fittings a step adds or changes a fitting to: a step's `kind` is a fitting kind (spec-steps.ts `add`, `change`). */
const stepFittings = (steps: readonly { readonly [field: string]: unknown }[] | undefined) =>
  (steps ?? []).flatMap(step => typeof step['kind'] === 'string' ? [step['kind']] : []);

export function pieceRequirements(piece: SetPiece): SetRequirement[] {
  const fittings = (steps: Parameters<typeof stepFittings>[0]): SetRequirement[] => stepFittings(steps).map(kind =>
    ({ collection: 'fittings', anyOf: [kind], missing: `${FITTINGS.find(f => f.key === kind)?.name ?? kind} is not offered here.` }));
  if ('kitchen' in piece) return [
    { collection: 'furniture-kinds', anyOf: ['kitchen'], missing: `${KIND_NAME('kitchen')} are not offered here.` },
    { collection: 'kitchen-presets', anyOf: [piece.kitchen.unit], missing: `There is no kitchen unit "${piece.kitchen.unit}" here.` },
    ...fittings(piece.kitchen.steps),
  ];
  if ('storage' in piece) return [
    { collection: 'piece-presets', anyOf: [piece.storage.piece], missing: `There is no storage piece "${piece.storage.piece}" here.` },
    ...fittings(piece.storage.steps),
  ];
  const w = piece.wardrobe;
  return [
    { collection: 'furniture-kinds', anyOf: ['wardrobe'], missing: `${KIND_NAME('wardrobe')} are not offered here.` },
    ...(w.shape !== undefined ? [{ collection: 'wardrobe-shapes' as const, anyOf: [w.shape], missing: `The ${SHAPE_TEMPLATES.find(t => t.id === w.shape)?.name ?? w.shape} shape is not offered here.` }] : []),
    // Auto design plans for what it is to hold with the offered fittings: each thing needs one that keeps it.
    ...Object.entries(w.for ?? {}).filter(([, count]) => (count ?? 0) > 0).map(([key]): SetRequirement => ({
      collection: 'fittings', anyOf: FITTINGS.filter(f => (f.purposes as readonly string[]).includes(key)).map(f => f.key),
      missing: `Nothing to keep ${POSSESSIONS.find(p => p.key === key)?.label.toLowerCase() ?? key} in is offered here.`,
    })),
    ...fittings(w.steps),
  ];
}

const MET: Readonly<Record<SetRequirement['collection'], (offers: SetOffers, id: string) => boolean>> = {
  'furniture-kinds': (offers, id) => offers.offersKind(id),
  'kitchen-presets': (offers, id) => offers.offersKitchenPreset(id),
  'piece-presets': (offers, id) => offers.offersPreset(id),
  'wardrobe-shapes': (offers, id) => offers.offersShape(id),
  'fittings': (offers, id) => offers.offersFitting(id),
};

/** Why a piece cannot be built under a business (the first requirement it does not meet), or undefined. */
export function pieceRefusal(piece: SetPiece, offers: SetOffers): string | undefined {
  return pieceRequirements(piece).find(req => !req.anyOf.some(id => MET[req.collection](offers, id)))?.missing;
}

/** Every piece of a set a business cannot build, with where it is in the set and why. */
export function setRefusals(set: FurnitureSet, offers: SetOffers): { readonly path: string; readonly message: string }[] {
  return setPieces(set).flatMap(({ path, piece }) => {
    const message = pieceRefusal(piece, offers);
    return message ? [{ path, message }] : [];
  });
}

/** Whether Auto design plans any of a set's wardrobes: one written with what it is to hold (`for`). Such a set is offered
 * only where the business has Auto design on. */
export function setIsPlanned(set: FurnitureSet): boolean {
  return setPieces(set).some(({ piece }) => 'wardrobe' in piece && Object.values(piece.wardrobe.for ?? {}).some(count => (count ?? 0) > 0));
}

/** Whether Auto design plans anything in a ready-made room: a wardrobe of its own written with `for`, or a set that is
 * planned (`setIsPlanned`), looked up by `setOf`. */
export function roomIsPlanned(spec: Pick<DesignSpec, 'wardrobes' | 'sets'>, setOf: (id: string) => FurnitureSet | undefined): boolean {
  return (spec.wardrobes ?? []).some(w => Object.values(w.for ?? {}).some(count => (count ?? 0) > 0))
    || (spec.sets ?? []).some(placement => { const set = setOf(placement.set); return !!set && setIsPlanned(set); });
}

/** Whether the editor refuses a set or room link because Auto design would plan it and is off (`starterDesignFromUrl`). */
export function plannedRefused(offer: { readonly furnitureSets: readonly { readonly id: string; readonly item: FurnitureSet }[];
  readonly roomTemplates: readonly { readonly id: string; readonly item: { readonly spec: Pick<DesignSpec, 'wardrobes' | 'sets'> } }[] }, autoDesign: boolean) {
  const setOf = (id: string) => offer.furnitureSets.find(entry => entry.id === id)?.item;
  return (kind: 'set' | 'room', id: string): boolean => {
    if (autoDesign) return false;
    if (kind === 'set') { const set = setOf(id); return !!set && setIsPlanned(set); }
    const room = offer.roomTemplates.find(entry => entry.id === id)?.item;
    return !!room && roomIsPlanned(room.spec, setOf);
  };
}
