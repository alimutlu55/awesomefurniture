import { getDecor } from './decor-catalog';
import type { BoardDecorSKU } from './decor-types';

import type { StudioContext } from '../catalog/studio-context';
/**
 * What a board is made of underneath its decor, as the engine's physics, the weight rules and prices read it: how heavy
 * it is, how stiff, and how much it goes on bending under a load that stays. A decor names its construction (melamine on
 * chipboard, lacquered MDF, glass...); the substrate follows from it. One function weighs every board (`boardMass`), so
 * the engine, the sliding leaf rule and the passport agree.
 *
 * Values are typical published figures for the board types, used as design values:
 * - chipboard (EN 312 P2, melamine faced): about 650 kg/m³, bending modulus about 2,500 MPa;
 * - MDF (EN 622-5): about 750 kg/m³, about 3,000 MPa; HDF backs: about 850 kg/m³, about 4,000 MPa;
 * - birch plywood (EN 636, Handbook of Finnish Plywood / UPM WISA & Metsä Wood 18 mm 13-ply datasheets): mean density
 *   680 kg/m³, bending modulus 7,450 MPa (conservative perpendicular-to-face-grain value E_m,perp ≈ 7,452 MPa; parallel
 *   E_m,par ≈ 10,000 MPa);
 * - compact laminate: about 1,400 kg/m³, about 9,000 MPa; float glass and mirror: 2,500 kg/m³, 70,000 MPa.
 *
 * `kDef` is the deformation factor of Eurocode 5 (EN 1995-1-1, table 3.2, service class 1: a dry, heated room): under a
 * load that stays for years a deflection ends at (1 + kDef) times the one seen on the first day. Particleboard and MDF
 * 2.25, hardboard 2.25, plywood 0.80; compact laminate creeps little (0.2, a design value, not from the code) and glass
 * not at all. These are the code's figures as recalled when written (December 2026). A search for the table that month
 * found no open copy of it to check them against, so they stay recalled: check them against the code's text or the
 * board maker's declaration before relying on a result near a limit.
 */
export interface Substrate {
  readonly key: SubstrateKey;
  readonly label: string;
  readonly densityKgM3: number;
  readonly bendingModulusMpa: number;
  /** How much further a deflection grows under a load that stays, as a share of the first day's (Eurocode 5 k_def). */
  readonly kDef: number;
}

export const SUBSTRATES = {
  chipboard: { key: 'chipboard', label: 'Melamine-faced chipboard', densityKgM3: 650, bendingModulusMpa: 2500, kDef: 2.25 },
  mdf: { key: 'mdf', label: 'MDF', densityKgM3: 750, bendingModulusMpa: 3000, kDef: 2.25 },
  hdf: { key: 'hdf', label: 'HDF', densityKgM3: 850, bendingModulusMpa: 4000, kDef: 2.25 },
  plywood: { key: 'plywood', label: 'Birch plywood', densityKgM3: 680, bendingModulusMpa: 7450, kDef: .8 },
  compact: { key: 'compact', label: 'Compact laminate', densityKgM3: 1400, bendingModulusMpa: 9000, kDef: .2 },
  glass: { key: 'glass', label: 'Glass', densityKgM3: 2500, bendingModulusMpa: 70000, kDef: 0 },
} as const satisfies Record<string, { key: string } & Omit<Substrate, 'key'>>;
/** A plain substrate, or a mirror bonded to a carrier board (`mirrorOnCarrier`). */
export type SubstrateKey = keyof typeof SUBSTRATES | 'mirror';

/** The substrate a decor's construction is made on. A thin board (a back, a drawer bottom) of a chipboard/MDF decor is HDF. */
const BY_CONSTRUCTION: Readonly<Record<NonNullable<BoardDecorSKU['construction']>, keyof typeof SUBSTRATES>> = {
  melamine: 'chipboard', lacquered_mdf: 'mdf', laminate_on_mdf: 'mdf', veneered_mdf: 'mdf', compact_hpl: 'compact', plywood: 'plywood', glass: 'glass', mirror: 'glass',
};

/** Thinner than this (centimetres), a chipboard or MDF board is HDF whatever its decor. */
const THIN = 1;
/** The glass of a mirror: 4 mm silvered float glass. Centimetres. */
export const MIRROR_GLASS = .4;
/** Up to this thick (centimetres) a mirror is glass alone (a pane in an aluminium frame is 4 mm; 6 mm is the thickest sold). */
const MIRROR_PANE = .6;

/**
 * A mirror thicker than a pane of glass is not that much glass: it is 4 mm of mirror bonded to a carrier board that
 * makes up the rest (an 18 mm mirror door is the mirror on 14 mm of board). It weighs as the two together and bends as
 * the board that carries it.
 */
function mirrorOnCarrier(thicknessCm: number): Substrate {
  const glass = SUBSTRATES.glass, carrier = SUBSTRATES.chipboard, share = MIRROR_GLASS / thicknessCm;
  return {
    key: 'mirror', label: 'Mirror on a carrier board', densityKgM3: glass.densityKgM3 * share + carrier.densityKgM3 * (1 - share),
    bendingModulusMpa: carrier.bendingModulusMpa, kDef: carrier.kDef,
  };
}

/** The substrate of a board of `decorId`, `thicknessCm` thick. An unknown decor is taken as melamine-faced chipboard. */
export function substrateOf(studioCtx: StudioContext, decorId: string, thicknessCm: number): Substrate {
  let key: keyof typeof SUBSTRATES = 'chipboard', mirror = false;
  try {
    const construction = getDecor(studioCtx, decorId).construction ?? 'melamine';
    key = BY_CONSTRUCTION[construction];
    mirror = construction === 'mirror';
  } catch { /* unknown decor: chipboard */ }
  if (mirror && thicknessCm > MIRROR_PANE + 1e-9) return mirrorOnCarrier(thicknessCm);
  if (key !== 'glass' && key !== 'compact' && key !== 'plywood' && thicknessCm < THIN) key = 'hdf';
  return SUBSTRATES[key];
}

/**
 * Whether a front of `decorId` is glass through and through: a pane of glass, or a mirror no thicker than a pane. It is
 * clamped at its edge and never bored. A mirror on a carrier board is a board door (its hinge cups are bored in the
 * carrier), and so is every other decor.
 */
export function isPane(studioCtx: StudioContext, decorId: string): boolean {
  try {
    const decor = getDecor(studioCtx, decorId);
    return decor.category === 'glass_mirror' && substrateOf(studioCtx, decorId, decor.thicknessMm / 10).key !== 'mirror';
  } catch { return false; }
}

/** How much of a board of `decorId`, `thicknessCm` thick, a blind hole in its back may be bored in, centimetres: all of
 * it, or the carrier board behind a mirror's glass (the mirror itself is never bored). */
export const boreableCm = (studioCtx: StudioContext, decorId: string, thicknessCm: number) =>
  substrateOf(studioCtx, decorId, thicknessCm).key === 'mirror' ? thicknessCm - MIRROR_GLASS : thicknessCm;

/** Kilograms of a board of `volumeCm3` cubic centimetres. */
export const boardMass = (s: Substrate, volumeCm3: number) => s.densityKgM3 * volumeCm3 / 1e6;
/** Kilograms of a square metre of a board of `decorId`, `thicknessCm` thick. */
export const boardKgM2 = (studioCtx: StudioContext, decorId: string, thicknessCm: number) => substrateOf(studioCtx, decorId, thicknessCm).densityKgM3 * thicknessCm / 100;
