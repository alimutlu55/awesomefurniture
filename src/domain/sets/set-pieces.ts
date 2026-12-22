import type { SetPiece, SetSlot, SetTop, SetWallSlot } from './furniture-set';
import type { SpecKitchenUnit, SpecStorage, SpecWardrobe } from '../spec/design-spec';

/** Shorthands for writing a set's pieces: data only, each the spec's own terms. */
type KitchenUnit = Omit<SpecKitchenUnit, 'against' | 'from' | 'place' | 'unit'>;

/** A kitchen unit as it starts (open, or with the fronts its own fittings carry: drawers, an appliance's door). */
export const unit = (key: string, more: KitchenUnit = {}): { readonly kitchen: Omit<SpecKitchenUnit, 'against' | 'from' | 'place'> } =>
  ({ kitchen: { unit: key, ...more } });
/** A kitchen cupboard with a door on every space, as a workshop delivers it: a kitchen preset starts open. */
export const closed = (key: string, more: KitchenUnit = {}) => unit(key, { ...more, steps: [{ do: 'doors', layout: 'bay' }, ...(more.steps ?? [])] });
/** A kitchen cupboard closed with doors hung on `side`: a door beside a tall unit or a wall hangs away from it, so it
 * opens clear of it (and its handle is not caught against it). */
export const hung = (key: string, side: 'left' | 'right', more: KitchenUnit = {}) =>
  closed(key, { ...more, steps: [{ do: 'door-hang', side }, ...(more.steps ?? [])] });
/** A kitchen unit's own end panels on `sides` (Size's Left panel, Right panel at the workshop's thickness): where a run
 * ends, against a wall or in the open, and where a tall unit meets the worktop. The set leaves room for them. */
export const ends = (...sides: readonly ('left' | 'right')[]): Pick<KitchenUnit, 'panels'> =>
  ({ panels: Object.fromEntries(sides.map(side => [side, true])) });
/** A floor slot, optionally taking a share of the leg's length. */
export const slot = (piece: SetPiece, flex = false): SetSlot => (flex ? { piece, flex: true } : { piece });
/** A sink or a hob on the worktop of floor slot `on`. */
export const top = (key: 'sink-top' | 'hob-top', on: number, width?: number): SetTop => ({ piece: unit(key, width ? { width } : {}), on });
/** A wall piece over floor slot `over`. */
export const over = (piece: SetPiece, at: number): SetWallSlot => ({ piece, over: at });
type StoragePiece = Omit<SpecStorage, 'against' | 'from' | 'place' | 'piece'>;
/** A storage piece (a platform storage preset), as it is built. */
export const storage = (piece: string, more: StoragePiece = {}): SetPiece => ({ storage: { piece, ...more } });
/** A storage piece with its doors hung on `side`: away from a deeper neighbour or a wall, so they open clear of it. */
export const storageHung = (piece: string, side: 'left' | 'right', more: StoragePiece = {}): SetPiece =>
  storage(piece, { ...more, steps: [{ do: 'door-hang', side }, ...(more.steps ?? [])] });
/** A wardrobe, its inside planned by Auto design for what it is to hold: hinged doors, or open (a walk-in's). */
export const wardrobe = (width: number, holds: NonNullable<SpecWardrobe['for']>, doors: 'hinged' | 'none' = 'hinged', more: Pick<SpecWardrobe, 'usedBy'> = {}): SetPiece =>
  ({ wardrobe: { width, for: holds, doors, ...more } });
