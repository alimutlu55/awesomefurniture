/**
 * How heavy what is stored is, as the engine's physics reads it (domain/engine/physics): kilograms per square metre of
 * the surface it stands on (folded clothes, shoes, plates), or per metre of rail it hangs from (shirts, coats).
 *
 * These are design loads, not averages: a well-filled shelf or rail, as a person keeps it over years, including hangers
 * and boxes. They come from weighing typical contents over the area they cover (a stack of ten jumpers, about 5 kg on
 * 35 × 30 cm, is 48 kg/m²; with the gaps a shelf keeps, about 30 kg/m²). They are estimates, stated with every result
 * that uses them, and never a manufacturer's rating.
 *
 * What is stacked (clothes, linen, plates, tins) fills the height it is given: `stackCm` is the height of the stack the
 * figure was weighed at, and a space lower or higher than that holds less or more in proportion, up to `STACK_MOST` times
 * the figure (nobody stacks jumpers 60 cm high). What stands in one layer (shoes, bags, bottles) has no `stackCm` and
 * weighs the same whatever the room over it.
 */
export type StorageLoad = { readonly kgPerM2: number; readonly stackCm?: number } | { readonly kgPerMetre: number };

/** The most a higher space adds to a stacked load, as a multiple of its figure. */
export const STACK_MOST = 1.5;

/** How much of a stacked load's figure a space `clearCm` high holds; 1 for a load in one layer or an unknown height. */
export function stackShare(load: StorageLoad, clearCm: number | undefined): number {
  if (!('kgPerM2' in load) || load.stackCm === undefined || clearCm === undefined) return 1;
  return Math.max(0, Math.min(STACK_MOST, clearCm / load.stackCm));
}

/** Kilograms on `areaM2` of surface `clearCm` high, or `metres` of rail, whichever the load is given in. */
export function storedMass(load: StorageLoad, areaM2: number, metres: number, clearCm?: number): number {
  return 'kgPerM2' in load ? load.kgPerM2 * areaM2 * stackShare(load, clearCm) : load.kgPerMetre * metres;
}
