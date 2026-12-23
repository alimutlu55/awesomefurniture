import { defineCollection } from '../../../catalogue/domain/collection-registry';
import type { FieldDescriptor, FieldProblem } from '../../../catalogue/domain/construction/field-descriptors';
import { SET_PIECE_COLLECTIONS, setLegsShapeProblems } from './set-shape';
import type { FurnitureCategoryId, RoomKey } from '../../../design/domain/furniture/furniture-taxonomy';
import { FURNITURE_SETS } from './furniture-sets';
import { SET_SHAPES, setPieces, type FurnitureSet, type SetLeg, type SetShape } from './furniture-set';

/**
 * A business's own set (B84 own items): based on a platform set, under its own name, filed where it says, and laid out as
 * its own `legs` say (pieces it offers, its own storage pieces and kitchen units included), else as its base's. Each
 * piece is checked in the profile (`setLegsShapeProblems`); a set with a piece the business does not offer is not shown
 * (`setRefusals`), and how it lays out is checked where it is placed, as a platform set's is.
 */
const OWN_SET_FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'name', label: 'Name', maxLength: 60 },
  { kind: 'text', key: 'description', label: 'Description', maxLength: 160, optional: true, help: 'Absent: the description of the set it is based on.' },
  // The platform's sets, read from the registry: a set field cannot point at its own collection (a resolution cycle).
  { kind: 'choice', key: 'basedOn', label: 'Based on', help: 'The platform set it starts from: its legs, where none are given, and its filing.',
    from: { options: FURNITURE_SETS.map(set => ({ value: set.id, label: set.name })) } },
  { kind: 'choice', key: 'category', label: 'Category', optional: true, from: { collection: 'furniture-categories' }, help: 'Absent: its base\'s.' },
  { kind: 'choice', key: 'rooms', label: 'Rooms', multiple: true, optional: true, from: { collection: 'rooms' }, help: 'The room types it suits. Absent: its base\'s.' },
  { kind: 'choice', key: 'shape', label: 'Outline', optional: true, from: { options: SET_SHAPES.map(({ key, label }) => ({ value: key, label })) }, help: 'For its card and filters. Absent: its base\'s.' },
  { kind: 'shaped', problems: setLegsShapeProblems, collections: SET_PIECE_COLLECTIONS, key: 'legs', label: 'Legs', optional: true, help: 'Its rows of pieces, as a set\'s legs are written. Absent: its base\'s.' },
];

const baseSet = (id: unknown) => FURNITURE_SETS.find(set => set.id === id)!;

function buildOwnSet(values: Readonly<Record<string, unknown>>, id: string): FurnitureSet {
  const base = baseSet(values['basedOn']);
  return {
    id, name: values['name'] as string, description: (values['description'] as string | undefined) ?? base.description,
    category: (values['category'] as FurnitureCategoryId | undefined) ?? base.category,
    rooms: (values['rooms'] as readonly RoomKey[] | undefined) ?? base.rooms,
    shape: (values['shape'] as SetShape | undefined) ?? base.shape,
    legs: (values['legs'] as readonly SetLeg[] | undefined) ?? base.legs,
  };
}

/** A set has a piece to stand: open floor alone is no furniture. */
function checkOwnSet(set: FurnitureSet): FieldProblem[] {
  return setPieces(set).length ? [] : [{ path: 'legs', message: 'must hold at least one piece' }];
}

/** The furniture sets a business offers in Add furniture's Ready-made row, and that its room templates may place. A
 * set is shown only where every piece of it is offered too (`furnitureOffer`). Renamable: a business names them its way. */
export const FURNITURE_SETS_COLLECTION = defineCollection<FurnitureSet, 'furniture-sets'>({
  key: 'furniture-sets', label: 'Furniture sets',
  items: () => FURNITURE_SETS,
  idOf: set => set.id, labelOf: set => set.name,
  renamable: true,
  ownItem: { fields: OWN_SET_FIELDS, build: buildOwnSet, check: checkOwnSet },
});

declare module '../../../catalogue/domain/collection-items' {
  interface CollectionItems {
    'furniture-sets': FurnitureSet;
  }
}
