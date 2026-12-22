import type { StudioContext } from '../catalog/studio-context';
import { pieceBoards } from '../drawings/unit-detail';
import { placePieces } from '../drawings/room-pieces';
import { furnitureModule } from '../furniture/furniture';
import { runnerGeometry, runnerProduct } from '../hardware/piece-runner';
import { INSERT_BOARD } from '../materials/decor-library';
import { DRAWER_INSERTS, drawerInsert, insertGrid, insertIn, takesInsert, type DrawerInsertDef, type DrawerInsertKey, type DrawerInside } from '../wardrobe/drawer-inserts';
import type { EditorDesign, EditorItem } from '../wardrobe/editor-design';
import { drawerBoxes, drawerGroups } from './drawer-box';
import { boxInside, insideMm } from './drawer-insert-boards';

/**
 * Which inserts go in a drawer of a design, and what an edit leaves of the one it holds: always from the room inside the
 * drawer's own box as Make builds it (drawer-box.ts), whatever runner it has and board it is cut from.
 */
export interface DrawerAt { readonly bay: number; readonly item: number }

/** The room inside a drawer's box; undefined for a fitting that takes no insert, and for a drawer Make builds no box for. */
export function drawerInside(studioCtx: StudioContext, design: EditorDesign, { bay, item }: DrawerAt): DrawerInside | undefined {
  if (!takesInsert(design.secs[bay]?.[item]?.k)) return undefined;
  // Told among the piece's fronts by holding an insert, alone.
  const only = design.secs.map((items, i) => items.map((it, j): EditorItem => { const { insert: _held, ...rest } = it; return i === bay && j === item ? { ...rest, insert: DRAWER_INSERTS[0].key } : rest; }));
  const alone = { ...design, secs: only }, [piece] = placePieces(studioCtx, { pieces: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design: alone }] });
  const cut = pieceBoards(studioCtx, piece!, [piece!]), boards = [...cut, ...drawerBoxes(studioCtx, piece!, cut)];
  const drawer = drawerGroups(runnerGeometry(runnerProduct(studioCtx, alone)), boards).find(d => boards[d.applied ?? d.front]!.insert);
  return drawer && insideMm(boxInside(boards, drawer));
}

const NO_BOX = 'This drawer has no box for it';
/** Why an insert does not go in a drawer; undefined where it does. */
export function insertRefusal(def: DrawerInsertDef, inside: DrawerInside | undefined): string | undefined {
  const fit = inside && insertGrid(def, inside);
  return !fit ? NO_BOX : fit.ok === false ? fit.reason : undefined;
}

/** One insert the business offers, for a drawer: whether it suits it, and why it does not go in where it does not. */
export interface InsertChoice { readonly key: DrawerInsertKey; readonly name: string; readonly holds: string; readonly suits: boolean; readonly refused?: string }

/** The inserts offered for a drawer, the best first: for what the drawer stores, then for the kind of furniture it is in,
 * then the rest. None for a fitting that is no drawer, or where the business does not offer the board they are cut from. */
export function insertChoices(studioCtx: StudioContext, design: EditorDesign, at: DrawerAt): readonly InsertChoice[] {
  const it = design.secs[at.bay]?.[at.item];
  if (!takesInsert(it?.k) || !studioCtx.offered('materials').some(entry => entry.id === INSERT_BOARD.id)) return [];
  const offered = studioCtx.offered('drawer-inserts').flatMap(entry => drawerInsert(entry.id) ?? []);
  if (!offered.length) return [];
  const inside = drawerInside(studioCtx, design, at), kind = furnitureModule(design).key;
  const rank = (def: DrawerInsertDef) => it?.purpose && def.stores.includes(it.purpose) ? 0 : def.stands.includes(kind) ? 1 : 2;
  return offered.map((def, k) => ({ def, k, rank: rank(def) })).sort((a, b) => a.rank - b.rank || a.k - b.k).map(({ def, rank }) => {
    const refused = insertRefusal(def, inside);
    return { key: def.key, name: def.name, holds: def.holds, suits: rank < 2, ...(refused ? { refused } : {}) };
  });
}

/** An insert a design's drawer is too small for now, and why. */
export interface LostInsert extends DrawerAt { readonly name: string; readonly reason: string }
/** The inserts of a design that no longer go in their drawers (a drawer made smaller, put on another runner, cut from
 * thicker boards). One that still goes in is only set out anew: it has fewer compartments, or more. */
export const lostInserts = (studioCtx: StudioContext, design: EditorDesign): readonly LostInsert[] => design.secs.flatMap((items, bay) => items.flatMap((it, item) => {
  const def = drawerInsert(insertIn(it)), reason = def && insertRefusal(def, drawerInside(studioCtx, design, { bay, item }));
  return def && reason ? [{ bay, item, name: def.name, reason }] : [];
}));
