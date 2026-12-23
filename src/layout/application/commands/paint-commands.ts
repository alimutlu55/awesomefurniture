import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import type { TargetZone } from '../../../catalogue/domain/materials/decor-catalog';
import type { AccessoryFinish, HandleFinish } from '../../../catalogue/domain/materials/configured-materials';
import { DEFAULT_HANDLE, type HandleSize } from '../../../catalogue/domain/wardrobe/handles';
import { createDesignCommands } from '../../../furniture/application/commands/design-commands';
import { offeredItem, offeredItems, type ItemOffer } from '../../../catalogue/domain/offered-item';
import type { ParameterLimits } from '../../../catalogue/domain/parameter-limits-port';
import { materialItemIds, paletteMaterials } from '../../../catalogue/domain/material-items';
import { designerPalettes } from '../../../catalogue/domain/materials/designer-palettes';
import type { CollectionKey } from '../../../setup/domain/collections-section';
import { unlistedThickness } from '../../../furniture/domain/boards/unlisted-thickness';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

type PieceCommands = ReturnType<typeof createDesignCommands>;
type PaintPiece = (piece: PieceCommands, design: EditorScene['wardrobes'][number]['state']) => unknown;
interface PaintOptions {
  checkpoint(): void; discardCheckpoint(): void; report(message: string): void;
  /** What a person has to know of a finish that was taken (`CommandEffects.announce`). */
  announce(message: string): void;
  /** What the studio offers: each piece's appearance commands keep to it (B68). */
  items: ItemOffer;
  /** The fittings the studio offers (`FurnitureOffer.fittingLimit`, B23): each piece's design commands keep to them (B78). */
  fittings: readonly import('../../../design/domain/wardrobe/fittings').FittingKind[] | undefined;
  /** What the studio allows each setting to be: every piece's design commands keep to it (B69). */
  limits: ParameterLimits;
}

/** One finish a person chose, to put on any piece: a board decor on one part, a designer palette, handles or fittings. */
export type PaintChange =
  | { readonly kind: 'decor'; readonly zone: TargetZone; readonly id: string }
  | { readonly kind: 'palette'; readonly id: string }
  | { readonly kind: 'handleFinish'; readonly finish: HandleFinish }
  | { readonly kind: 'handle'; readonly handle: string; readonly size?: HandleSize | undefined }
  | { readonly kind: 'accessory'; readonly finish: AccessoryFinish }
  /** A handle's finish and style together, as the Handles part shows them. */
  | { readonly kind: 'handles'; readonly finish: HandleFinish; readonly handle: string; readonly size?: HandleSize | undefined }
  /** The whole look of another piece (Copy finish): its boards, handles and fittings' finish. */
  | { readonly kind: 'match'; readonly from: number };

/** Puts the change on one piece through its own appearance command, so the piece keeps its own rules. */
function put(piece: PieceCommands, change: PaintChange) {
  switch (change.kind) {
    // One part only: a piece whose fronts follow its carcass keeps its carcass when its fronts are painted.
    case 'decor': return piece.setOwnDecor(change.zone, change.id);
    case 'palette': return piece.applyDesignerPalette(change.id);
    case 'handleFinish': return piece.setHandleFinish(change.finish);
    case 'handle': return piece.setHandle(change.handle, change.size);
    case 'accessory': return piece.setAccessoryFinish(change.finish);
    case 'handles': piece.setHandleFinish(change.finish); return piece.setHandle(change.handle, change.size);
    // Read from the scene, not from the change: paintSomePieces puts it on.
    case 'match': return undefined;
  }
}

/**
 * Paints pieces of furniture with a chosen finish: one piece, or every piece in the scene (wardrobes,
 * kitchen units, other storage), each in one undo step. Each piece takes the change through its own appearance command,
 * so it keeps its own rules: a wardrobe has no worktop, a decor a piece cannot take (glass for a carcass) leaves that
 * piece as it was. Returns how many pieces changed.
 */
export function createPaintCommands(studioCtx: StudioContext, getScene: () => EditorScene, { checkpoint, discardCheckpoint, report, announce, items, limits, fittings }: PaintOptions) {
  /** Whether the studio does not offer `id` (offeredItem), said once for all the pieces rather than by each. */
  const refuses = (collection: CollectionKey, id: string) => {
    const offer = offeredItem(items, collection, id);
    if (offer.ok === false) report(offer.message);
    return !offer.ok;
  };
  /** A palette with an item the studio does not offer on any of `pieces` (its decors, handle, finishes and the front
   * style it means there: `materialItemIds`), said once. */
  const refusesPalette = (id: string, pieces: readonly EditorScene['wardrobes'][number][]) => {
    const palette = designerPalettes.find(p => p.id === id);
    if (!palette) return false;
    const offer = offeredItems(items, pieces.flatMap(p => materialItemIds(paletteMaterials(palette, p.state), p.state)));
    if (offer.ok === false) report(offer.message);
    return !offer.ok;
  };
  /** A change whose decor, handle, finish or palette the studio does not offer on `pieces`. */
  const refusedChange = (change: PaintChange, pieces: readonly EditorScene['wardrobes'][number][]) => {
    switch (change.kind) {
      case 'decor': return refuses('materials', change.id);
      case 'palette': return refusesPalette(change.id, pieces);
      case 'handleFinish': return refuses('handle-finishes', change.finish);
      case 'handle': return refuses('handles', change.handle);
      case 'accessory': return refuses('accessory-finishes', change.finish);
      case 'handles': return refuses('handle-finishes', change.finish) || refuses('handles', change.handle);
      // What a piece of this design already has is offered.
      case 'match': return false;
    }
  };
  function paintPieces(pieces: readonly EditorScene['wardrobes'][number][], paint: PaintPiece): number {
    if (!pieces.length) return 0;
    // The whole piece: a door style or the gap round a door is a change too, kept outside its materials.
    const look = (p: EditorScene['wardrobes'][number]) => JSON.stringify(p.state);
    const before = pieces.map(look);
    checkpoint();
    for (const cabinet of pieces) {
      try { paint(createDesignCommands(studioCtx, () => cabinet.state, {}, { fittings, items, limits }), cabinet.state); } catch { /* This piece cannot take this decor: it stays as it was. */ }
    }
    const changed = pieces.flatMap((p, i) => look(p) === before[i] ? [] : [{ was: JSON.parse(before[i]!) as typeof p.state, now: p.state }]);
    if (!changed.length) discardCheckpoint();
    // Said once, however many of the pieces have boards the finish is not listed for.
    for (const text of new Set(changed.map(({ was, now }) => unlistedThickness(studioCtx, was, now)))) if (text) announce(text);
    return changed.length;
  }
  const everyPiece = (paint: PaintPiece) => paintPieces(getScene().wardrobes, paint);
  /** Puts the whole look of piece `id` on another: its boards, handles and fittings' finish. Undefined: no such piece. */
  function lookOf(id: number) {
    const source = getScene().wardrobes.find(w => w.id === id)?.state.materials;
    if (!source) return undefined;
    const m = structuredClone(source);
    return (p: PieceCommands) => {
      p.setLinkedDecors(false);
      for (const [zone, decor] of [['carcass', m.carcassDecorId], ['fronts', m.frontDecorId], ['drawers', m.drawerDecorId], ['backing', m.backingDecorId],
        ['worktop', m.worktopDecorId], ['backsplash', m.backsplashDecorId]] as const) {
        if (decor) try { p.setDecor(zone, decor); } catch { /* A part this piece cannot take keeps its own board. */ }
      }
      if (m.linkedDecors) p.setLinkedDecors(true);
      p.setHandleFinish(m.handleFinish); p.setAccessoryFinish(m.internalAccessoryFinish);
      p.setHandle(m.handleKind ?? DEFAULT_HANDLE.kind, m.handleKind ? m.handleSize : DEFAULT_HANDLE.size);
    };
  }
  /** Says when some pieces could not take the change, so a person knows why they look different. */
  function painted(changed: number, what: string) {
    const total = getScene().wardrobes.length, unchanged = total - changed;
    if (changed && unchanged) report(`${what} on ${changed} of ${total} pieces; the others already had it or cannot take it.`);
    return changed;
  }
  return {
    /** The finish on one piece. 0 when the piece cannot take it or already has it. */
    paintPiece(id: number, change: PaintChange): number {
      const piece = getScene().wardrobes.find(w => w.id === id);
      return piece && !refusedChange(change, [piece]) ? paintPieces([piece], p => put(p, change)) : 0;
    },
    /** The finish on the pieces a person picked, in one undo step. Returns how many changed. */
    paintSomePieces(ids: readonly number[], change: PaintChange): number {
      const pieces = getScene().wardrobes.filter(w => ids.includes(w.id));
      if (change.kind === 'match') {
        const look = lookOf(change.from);
        return look ? paintPieces(pieces.filter(p => p.id !== change.from), look) : 0;
      }
      return refusedChange(change, pieces) ? 0 : paintPieces(pieces, p => put(p, change));
    },
    /** One appearance command on each of the picked pieces, in one undo step: what the Finish and Doors panels choose
     * while several pieces are theirs (nothing selected, or Select several). Each piece keeps its own rules, and one
     * that cannot take the change stays as it was. Returns how many changed. */
    paintWith: (ids: readonly number[], paint: PaintPiece): number => paintPieces(getScene().wardrobes.filter(w => ids.includes(w.id)), paint),
    /** The finish on every piece. */
    paintEveryPiece: (change: PaintChange) => refusedChange(change, getScene().wardrobes) ? 0 : painted(everyPiece(p => put(p, change)), 'Painted'),
    /** One board decor on one part (carcass, fronts, drawers, back panels, worktop, backsplash) of every piece. */
    paintAllDecor: (zone: TargetZone, id: string) => refuses('materials', id) ? 0 : painted(everyPiece(p => p.setDecor(zone, id)), 'Painted'),
    /** A designer palette on every piece (each kitchen takes the palette's kitchen worktop and backsplash). */
    paintAllPalette: (id: string) => refusesPalette(id, getScene().wardrobes) ? 0 : painted(everyPiece(p => p.applyDesignerPalette(id)), 'Palette applied'),
    setAllLinkedDecors: (linked: boolean) => everyPiece(p => p.setLinkedDecors(linked)),
    setAllHandleFinish: (finish: HandleFinish) => refuses('handle-finishes', finish) ? 0 : everyPiece(p => p.setHandleFinish(finish)),
    setAllHandles: (kind: string, size?: HandleSize) => refuses('handles', kind) ? 0 : everyPiece(p => p.setHandle(kind, size)),
    setAllAccessoryFinish: (finish: AccessoryFinish) => refuses('accessory-finishes', finish) ? 0 : everyPiece(p => p.setAccessoryFinish(finish)),
    /** Every other piece takes the active piece's boards, handles and fittings' finish: its whole look, in one step. */
    matchAllToActive(): number {
      const look = lookOf(getScene().activeWardrobe);
      return look ? painted(everyPiece(look), 'Matched') : 0;
    },
  };
}
