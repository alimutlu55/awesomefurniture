import type { EditorScene } from '../projects/editor-scene';
import type { TargetZone } from '../../domain/materials/decor-catalog';
import type { AccessoryFinish, HandleFinish } from '../../domain/materials/configured-materials';
import { DEFAULT_HANDLE, type HandleKind, type HandleSize } from '../../domain/wardrobe/handles';
import { createDesignCommands } from './design-commands';

type PieceCommands = ReturnType<typeof createDesignCommands>;
interface PaintOptions { checkpoint(): void; discardCheckpoint(): void; report(message: string): void }

/**
 * Paints every piece of furniture in the scene at once: wardrobes, kitchen units and other storage, in one undo step.
 * Each piece takes the change through its own appearance command, so it keeps its own rules: a wardrobe has no worktop
 * and keeps its own, a kitchen keeps its worktop when wardrobe boards are chosen, a decor a piece cannot take (glass for a
 * carcass) leaves that piece as it was. Returns how many pieces changed.
 */
export function createPaintCommands(getScene: () => EditorScene, { checkpoint, discardCheckpoint, report }: PaintOptions) {
  function everyPiece(paint: (piece: PieceCommands) => unknown): number {
    const pieces = getScene().wardrobes;
    if (!pieces.length) return 0;
    const before = pieces.map(p => JSON.stringify(p.state.materials ?? null) + p.state.doors);
    checkpoint();
    for (const cabinet of pieces) {
      try { paint(createDesignCommands(() => cabinet.state)); } catch { /* This piece cannot take this decor: it stays as it was. */ }
    }
    const changed = pieces.filter((p, i) => JSON.stringify(p.state.materials ?? null) + p.state.doors !== before[i]).length;
    if (!changed) discardCheckpoint();
    return changed;
  }
  /** Says when some pieces could not take the change, so a person knows why they look different. */
  function painted(changed: number, what: string) {
    const total = getScene().wardrobes.length, unchanged = total - changed;
    if (changed && unchanged) report(`${what} on ${changed} of ${total} pieces; the others already had it or cannot take it.`);
    return changed;
  }
  return {
    /** One board decor on one part (carcass, fronts, drawers, back panels, worktop, backsplash) of every piece. */
    paintAllDecor: (zone: TargetZone, id: string) => painted(everyPiece(p => p.setDecor(zone, id)), 'Painted'),
    /** A designer palette on every piece (each kitchen takes the palette's kitchen worktop and backsplash). */
    paintAllPalette: (id: string) => painted(everyPiece(p => p.applyDesignerPalette(id)), 'Palette applied'),
    setAllLinkedDecors: (linked: boolean) => everyPiece(p => p.setLinkedDecors(linked)),
    setAllHandleFinish: (finish: HandleFinish) => everyPiece(p => p.setHandleFinish(finish)),
    setAllHandles: (kind: HandleKind, size?: HandleSize) => everyPiece(p => p.setHandle(kind, size)),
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
