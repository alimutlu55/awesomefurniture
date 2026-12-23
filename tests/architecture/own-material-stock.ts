import { MATERIALS } from '../../src/catalogue/domain/materials/material-collections';

/**
 * One stock of a profile's own materials as an entry of its own, with one `thicknessMm`: the values the materials
 * collection builds that stock from (B84: joinery's oak is one entry with four thicknesses). For tests that add a
 * variant of one stock (a 30 mm oak, a 10 mm backing) as a separate own material.
 */
export function ownMaterialStock(own: readonly Readonly<Record<string, unknown>>[], id: string): Record<string, unknown> {
  for (const entry of own) {
    const expanded = MATERIALS.ownItem!.expand!(entry);
    if (!expanded.ok) continue;
    const part = expanded.parts.find(part => part.id === id);
    if (part) return { ...part.values, id };
  }
  throw new Error(`No own material stock ${id}`);
}
