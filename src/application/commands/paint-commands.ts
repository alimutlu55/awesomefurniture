import type { EditorScene } from '../projects/editor-scene';
import type { TargetZone } from '../../domain/materials/decor-catalog';
import type { AccessoryFinish, HandleFinish } from '../../domain/materials/configured-materials';
import { DEFAULT_HANDLE, type HandleSize } from '../../domain/wardrobe/handles';
import { createDesignCommands } from './design-commands';
import type { ItemOffer } from '../../domain/catalog/offered-item';

type PieceCommands = ReturnType<typeof createDesignCommands>;
interface PaintOptions {
  checkpoint(): void; discardCheckpoint(): void; report(message: string): void;
  /** What the studio offers: each piece's appearance commands keep to it (B68). */
  items: ItemOffer;
}

/** One finish a person chose, to put on any piece: a board decor on one part, a designer palette, handles or fittings. */
export type PaintChange =
  | { readonly kind: 'decor'; readonly zone: TargetZone; readonly id: string }
  | { readonly kind: 'palette'; readonly id: string }
  | { readonly kind: 'handleFinish'; readonly finish: HandleFinish }
  | { readonly kind: 'handle'; readonly handle: string; readonly size?: HandleSize | undefined }
  | { readonly kind: 'accessory'; readonly finish: AccessoryFinish }
  /** A handle's finish and style together, as the Handles part shows them. */
  | { readonly kind: 'handles'; readonly finish: HandleFinish; readonly handle: string; readonly size?: HandleSize | undefined };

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
  }
}

/**
 * Paints pieces of furniture with a chosen finish: one piece, or every piece in the scene (wardrobes,
 * kitchen units, other storage), each in one undo step. Each piece takes the change through its own appearance command,
 * so it keeps its own rules: a wardrobe has no worktop, a decor a piece cannot take (glass for a carcass) leaves that
 * piece as it was. Returns how many pieces changed.
 */
export function createPaintCommands(getScene: () => EditorScene, { checkpoint, discardCheckpoint, report, items }: PaintOptions) {
  function paintPieces(pieces: readonly EditorScene['wardrobes'][number][], paint: (piece: PieceCommands) => unknown): number {
    if (!pieces.length) return 0;
    const look = (p: EditorScene['wardrobes'][number]) => JSON.stringify(p.state.materials ?? null) + p.state.doors;
    const before = pieces.map(look);
    checkpoint();
    for (const cabinet of pieces) {
      try { paint(createDesignCommands(() => cabinet.state, {}, { items })); } catch { /* This piece cannot take this decor: it stays as it was. */ }
    }
    const changed = pieces.filter((p, i) => look(p) !== before[i]).length;
    if (!changed) discardCheckpoint();
    return changed;
  }
  const everyPiece = (paint: (piece: PieceCommands) => unknown) => paintPieces(getScene().wardrobes, paint);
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
      return piece ? paintPieces([piece], p => put(p, change)) : 0;
    },
    /** The finish on the pieces a person picked, in one undo step. Returns how many changed. */
    paintSomePieces(ids: readonly number[], change: PaintChange): number {
      const pieces = getScene().wardrobes.filter(w => ids.includes(w.id));
      return paintPieces(pieces, p => put(p, change));
    },
    /** The finish on every piece. */
    paintEveryPiece: (change: PaintChange) => painted(everyPiece(p => put(p, change)), 'Painted'),
    /** One board decor on one part (carcass, fronts, drawers, back panels, worktop, backsplash) of every piece. */
    paintAllDecor: (zone: TargetZone, id: string) => painted(everyPiece(p => p.setDecor(zone, id)), 'Painted'),
    /** A designer palette on every piece (each kitchen takes the palette's kitchen worktop and backsplash). */
    paintAllPalette: (id: string) => painted(everyPiece(p => p.applyDesignerPalette(id)), 'Palette applied'),
    setAllLinkedDecors: (linked: boolean) => everyPiece(p => p.setLinkedDecors(linked)),
    setAllHandleFinish: (finish: HandleFinish) => everyPiece(p => p.setHandleFinish(finish)),
    setAllHandles: (kind: string, size?: HandleSize) => everyPiece(p => p.setHandle(kind, size)),
    setAllAccessoryFinish: (finish: AccessoryFinish) => everyPiece(p => p.setAccessoryFinish(finish)),
    /** Every other piece takes the active piece's boards, handles and fittings' finish: its whole look, in one step. */
    matchAllToActive(): number {
      const scene = getScene(), source = scene.wardrobes.find(w => w.id === scene.activeWardrobe)?.state.materials;
      if (!source) return 0;
      const m = structuredClone(source);
      return painted(everyPiece(p => {
        p.setLinkedDecors(false);
        for (const [zone, id] of [['carcass', m.carcassDecorId], ['fronts', m.frontDecorId], ['drawers', m.drawerDecorId], ['backing', m.backingDecorId],
          ['worktop', m.worktopDecorId], ['backsplash', m.backsplashDecorId]] as const) {
          if (id) try { p.setDecor(zone, id); } catch { /* A part this piece cannot take keeps its own board. */ }
        }
        if (m.linkedDecors) p.setLinkedDecors(true);
        p.setHandleFinish(m.handleFinish); p.setAccessoryFinish(m.internalAccessoryFinish);
        p.setHandle(m.handleKind ?? DEFAULT_HANDLE.kind, m.handleKind ? m.handleSize : DEFAULT_HANDLE.size);
      }), 'Matched');
    },
  };
}
