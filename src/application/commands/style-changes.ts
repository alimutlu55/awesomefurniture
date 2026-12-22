import type { EditorState } from '../projects/editor-scene';
import { createEditorState } from '../projects/editor-state';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { familyDefault } from '../../domain/construction/method-registry';
import { TOP_EDGE } from '../../domain/construction/top-edge-methods';
import { placePieces } from '../../domain/drawings/room-pieces';
import { buildPiece } from '../../domain/engine/build-model';
import { NEAR } from '../../domain/engine/physics/structure';
import { TOP_LOAD_HEIGHT, topLoadKg } from '../../domain/engine/physics/top-loads';
import { withStrongTop } from '../../domain/engine/physics/thicker-top';
import { furnitureModule } from '../../domain/furniture/furniture';
import { furnitureOffer } from '../../domain/furniture/furniture-offer';
import { builtOf, hasGlassDoors, lookOf, plainFronts, savedPlain } from '../../domain/furniture/piece-look';
import { offeredPieceStyles, type PieceStyle } from '../../domain/furniture/piece-styles';
import { hangsOnWall } from '../../domain/furniture/piece-stand';
import { offeredLegs, onFurnitureLegs, standChoices } from '../../domain/furniture/stand-choice';
import { legForm } from '../../domain/hardware/furniture-legs-hardware';
import type { HardwareVariantSpec } from '../../domain/hardware/hardware-types';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { findDecor } from '../../domain/materials/decor-catalog';
import { frontStacks } from '../../domain/wardrobe/drawer-stacks';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { legHeights, withLegs, withoutLegs } from '../../domain/wardrobe/legs-change';
import { plinthOf } from '../../domain/wardrobe/plinth-values';
import { topStocks } from '../../domain/wardrobe/top-stocks';
import { hasOwnTop, savedTop, topThicknessMm } from '../../domain/wardrobe/top-values';
import { wallStripsOf } from '../../domain/wardrobe/wall-strips';
import { createDesignCommands } from './design-commands';
import { createTopChanges, type TopEdit } from './top-commands';

/** What of a style a piece took otherwise, or not at all: why, with the number it took instead. */
export type StyleNote =
  | { readonly kind: 'tall' | 'hung' | 'hung-high' | 'no-legs' | 'weak-legs' | 'other-legs' | 'top-level' | 'top-covered' | 'top-as-is' | 'glass' | 'drawers' | 'boards' }
  | { readonly kind: 'shorter-legs' | 'thinner-top' | 'stronger-top'; readonly mm: number };
/** Each in one short sentence, true of one piece and of several. */
export function styleNoteText(note: StyleNote): string {
  switch (note.kind) {
    case 'tall': return 'A tall piece keeps its base and top.';
    case 'hung': return 'On the wall it takes no legs.';
    case 'hung-high': return 'On the wall it takes no legs, and its top stays.';
    case 'weak-legs': return 'Legs would not carry what stands on it: the base stays.';
    case 'other-legs': return 'Stronger legs: they carry what stands on it.';
    case 'no-legs': return 'Legs do not fit here: the base stays.';
    case 'shorter-legs': return `Legs ${note.mm / 10} cm tall: the inside gives no more.`;
    case 'thinner-top': return `Top ${note.mm} mm: the thickest that fits.`;
    case 'stronger-top': return `Top ${note.mm} mm: it holds what stands on it.`;
    case 'top-level': return 'Top level with the sides: something stands beside it.';
    case 'top-covered': return 'The top stays behind the fronts.';
    case 'top-as-is': return 'The top stays as it is.';
    case 'glass': return 'Glass and mirror doors stay.';
    case 'drawers': return 'The drawers keep their heights.';
    case 'boards': return 'Some boards keep their finish.';
  }
}

/** Where the piece stands, as far as a style asks. */
export interface StyledWhere {
  /** How high it is over the floor, cm. */
  readonly y?: number | undefined;
  /** Whether it can be so where it stands: a top past its sides may run into what is beside it. Absent: nothing is. */
  readonly fits?: ((design: EditorDesign) => boolean) | undefined;
}
/** What stands on a top from which its legs are looked at, kg: a tank, people. A television and everyday things are lighter. */
const HEAVY_TOP_KG = 60;

export interface Styled { readonly design: EditorDesign; readonly notes: readonly StyleNote[] }

/**
 * A finished style (furniture/piece-styles.ts) on a piece: the one function the cards, several pieces, an agent's step and
 * the mark on a card use. Each part is set by what already sets it (the finishes and fronts by the piece's own commands,
 * the top by `topChange`, the legs by `withLegs`), first back to plain and then as the style has it. So a style on a piece
 * that has it changes nothing, and one after another is as the last alone. It never refuses: what the piece cannot take
 * is fitted to it or left, and `notes` says which.
 */
export function createStyleChanges({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createStyleChanges');
  const { topChange } = createTopChanges({ studioCtx }), fittings = furnitureOffer(studioCtx).fittingLimit;
  const isGlass = (decor: string | null | undefined) => !!decor && findDecor(studioCtx, decor)?.category === 'glass_mirror';

  /** The styles a piece may be put in here: none for a kind that has no legs and top of its own (a kitchen unit). */
  const stylesFor = (design: EditorDesign): PieceStyle[] => furnitureModule(design).sharedPlinth ? [] : offeredPieceStyles(studioCtx);

  /** The piece's boards, fronts, handles and fittings as the style has them. What a front had of its own goes, but for a
   * glass or mirror door, which was chosen for what is behind it. */
  function dressed(design: EditorDesign, style: PieceStyle, notes: StyleNote[]): EditorState {
    const next = structuredClone(design) as EditorState, commands = commandsOn(next);
    const { frontProfile: _legacy, ...materials } = resolveMaterials(next);
    next.materials = { ...materials, linkedDecors: false };
    // The colour of the wooden legs it had, or would have had.
    if (next.construction) next.construction = { ...next.construction, legFinish: undefined };
    if (next.fronts) next.fronts = plainFronts(next.fronts, isGlass);
    for (const bay of next.secs) for (const it of bay) {
      delete it.style; delete it.handle;
      if (!isGlass(it.decor)) delete it.decor;
      if (it.f) it.f = null;
    }
    const glass = isGlass(next.materials.frontDecorId);
    if (!commands.finishCabinet(style.carcass, glass ? null : style.fronts)) notes.push({ kind: 'boards' });
    commands.setFrontStyle(style.frontStyle);
    commands.setFrontOverlay(style.overlay);
    commands.setHandle(style.handle.kind, style.handle.sizeMm, style.handle.finish);
    commands.setAccessoryFinish(style.accessories);
    if (glass || hasGlassDoors(next, isGlass)) notes.push({ kind: 'glass' });
    return next;
  }
  const commandsOn = (state: EditorState) => createDesignCommands(studioCtx, () => state, {}, { fittings, items: studioCtx, limits: studioCtx.limits });

  /** The legs a style may stand a piece on, its own first: where those cannot carry what is on the piece, the others of the
   * same material, the strongest first. */
  function legsOf({ legs }: PieceStyle): readonly HardwareVariantSpec[] {
    const offered = offeredLegs(studioCtx), own = offered.find(leg => leg.key === legs.product);
    return own ? [own, ...offered.filter(leg => leg !== own && legForm(leg).material === legForm(own).material).sort((a, b) => (b.loadKg ?? 0) - (a.loadKg ?? 0))] : [];
  }
  /** Whether its legs carry the piece with what is in it and on it, well inside what they are made for. Worked out only
   * under a heavy top: anything lighter they always do. */
  function legsCarry(design: EditorDesign, y: number): boolean {
    if (topLoadKg(studioCtx, design, y) < HEAVY_TOP_KG) return true;
    const placed = placePieces(studioCtx, { pieces: [{ id: 1, name: '', x: 0, y, z: 0, angle: 0, design }] });
    return !buildPiece(studioCtx, placed[0]!, placed)?.loads.some(load => load.kind === 'leg-load' && load.utilisation > NEAR);
  }
  /** The piece on legs of `product` at each height its inside gives, the style's own or the tallest under it first. */
  function* onLegs(design: EditorDesign, { legs }: PieceStyle, product: HardwareVariantSpec): Generator<{ readonly design: EditorDesign; readonly notes: readonly StyleNote[] }> {
    const colour = legForm(product).material === 'wood' && legs.finish ? { finish: legs.finish } : {};
    for (const heightMm of legHeights(studioCtx, design, product).filter(mm => mm <= legs.heightMm).sort((a, b) => b - a)) {
      // From its plinth, whichever legs it stands on now: what they took from the inside is given back first.
      const plinth = onFurnitureLegs(design) && Math.round(plinthOf(design) * 10) !== heightMm ? withoutLegs(studioCtx, design, 'plinth') : { design };
      const stood = withLegs(studioCtx, 'design' in plinth ? plinth.design : design, { style: product.key, heightMm, ...colour });
      if ('design' in stood) yield { design: stood.design, notes: heightMm < legs.heightMm ? [{ kind: 'shorter-legs', mm: heightMm }] : [] };
    }
  }

  /** The first of `changes` the piece's top takes where it stands; null: none. */
  function topTaking(design: EditorDesign, changes: readonly TopEdit[], fits: StyledWhere['fits'] = () => true): EditorDesign | null {
    for (const change of changes) {
      const next = topChange(design, change);
      if ('design' in next && fits(next.design)) return next.design;
    }
    return null;
  }
  const ownTop = (design: EditorDesign) => hasOwnTop(design) && (['topThicknessMm', 'topFrontReachMm', 'topSideReachMm'] as const).some(field => savedTop(design, field) !== undefined);
  const plainTop = (design: EditorDesign): EditorDesign => !ownTop(design) ? design
    : topTaking(design, [{ thicknessMm: null, frontMm: null, sideMm: 0, edge: familyDefault(TOP_EDGE, furnitureModule(design).key) }]) ?? design;
  /** The style's top on a piece whose top is plain: as far out and as thick as it goes, and thick enough for what is on it. */
  function topped(design: EditorDesign, { top }: PieceStyle, { y = 0, fits }: StyledWhere, notes: StyleNote[]): EditorDesign {
    const strips = wallStripsOf(design), beside = !!top.sideMm && !!(strips.left || strips.right);
    const strong = (next: EditorDesign) => topThicknessMm(studioCtx, withStrongTop(studioCtx, next, y));
    const whole = beside ? null : topTaking(design, [top], fits);
    if (whole && strong(whole) === topThicknessMm(studioCtx, whole)) return whole;
    // Part by part: each as near to the style's as the piece takes it.
    const forward = topTaking(design, [top.frontMm, 0].map(frontMm => ({ frontMm })));
    // Behind the fronts nothing of it is seen: only as thick as what stands on it asks for.
    if (!forward) {
      const needed = strong(design), held = needed > topThicknessMm(studioCtx, design) ? topTaking(design, [{ thicknessMm: needed }]) : null;
      notes.push({ kind: 'top-covered' }, ...(held ? [{ kind: 'stronger-top', mm: needed } as const] : []));
      return held ?? design;
    }
    let next = forward;
    if (top.sideMm) {
      const wider = beside ? null : topTaking(next, [{ sideMm: top.sideMm }]);
      if (wider && (!fits || fits(wider))) next = wider; else if (beside || wider) notes.push({ kind: 'top-level' });
    }
    const carcass = topThicknessMm(studioCtx, next), wanted = top.thicknessMm ?? carcass;
    const thinner = topStocks(studioCtx, next).filter(mm => mm < wanted && mm > carcass).reverse();
    const taken = wanted === carcass ? next : topTaking(next, [wanted, ...thinner].map(thicknessMm => ({ thicknessMm }))) ?? next, mm = topThicknessMm(studioCtx, taken), needed = strong(taken);
    // Set from the plain top in one go, so taking it off again gives back the inside as it was.
    const held = needed > mm ? topTaking(next, [{ thicknessMm: needed }]) : null;
    if (held) notes.push({ kind: 'stronger-top', mm: needed }); else if (mm < wanted) notes.push({ kind: 'thinner-top', mm });
    return topTaking(held ?? taken, [{ edge: top.edge }]) ?? held ?? taken;
  }

  /** The piece in the style. `design` is not touched. */
  function withStyle(design: EditorDesign, style: PieceStyle, where: StyledWhere = {}): Styled {
    const y = where.y ?? 0, tall = y + design.h > TOP_LOAD_HEIGHT, dressing: StyleNote[] = [], put = dressed(design, style, dressing);
    // Drawers set out equally and a plain top first: how they are now sets nothing of how the style ends.
    sizeDrawers(put, 'equal');
    const plain = tall && !ownTop(put) ? put : plainTop(put), hung = hangsOnWall(plain), legged = onFurnitureLegs(plain), own = ownTop(put);
    /** The rest of the style with the piece standing as `stood`. */
    const standing = ({ design: stood, notes: first }: Styled = { design: plain, notes: [] }): Styled => {
      const notes = [...first];
      const next = hasOwnTop(stood) && (!tall || own) ? topped(stood, style, where, notes) : stood;
      if (!tall && !hasOwnTop(stood)) notes.push({ kind: 'top-as-is' });
      if (!sizeDrawers(next, style.drawers)) notes.push({ kind: 'drawers' });
      return { design: next, notes };
    };
    const done = (styled: Styled, ...first: StyleNote[]): Styled => ({ design: savedPlain(studioCtx, styled.design), notes: [...first, ...styled.notes, ...dressing] });
    // A tall piece stands as built in: only the legs or the top of its own it already had follow the style.
    if (hung) return done(standing(), { kind: tall && !own ? 'hung-high' : 'hung' });
    if (tall && !legged) return done(standing(), ...(own ? [] : [{ kind: 'tall' } as const]));
    const legs = standChoices(studioCtx, plain).includes('legs') && !Object.keys(wallStripsOf(plain)).length ? legsOf(style) : [];
    let stood = false;
    for (const product of legs) {
      let styled: Styled | undefined;
      // The tallest legs, or lower ones where only they leave the drawers the room for a top that is seen.
      for (const on of onLegs(plain, style, product)) {
        const next = standing(on), seen = !next.notes.some(note => note.kind === 'top-covered');
        if (seen || !styled) styled = next;
        if (seen) break;
      }
      if (!styled) continue;
      stood = true;
      if (legsCarry(styled.design, y)) return done(styled, ...(product === legs[0] ? [] : [{ kind: 'other-legs' } as const]));
    }
    return done(standing(), { kind: stood ? 'weak-legs' : 'no-legs' });
  }
  /** The piece's drawers set out as `way` in place; false where they stand one over another and cannot be. */
  function sizeDrawers(design: EditorDesign, way: PieceStyle['drawers']): boolean {
    if (!frontStacks(studioCtx, design).length) return true;
    let refused = false;
    createDesignCommands(studioCtx, () => design as EditorState, { report: () => { refused = true; } }, { fittings, items: studioCtx, limits: studioCtx.limits }).setDrawerSizing(way);
    return !refused;
  }

  /** The style a piece is in: the one that would change nothing of it. */
  function styleOf(design: EditorDesign, where: StyledWhere = {}, styles: readonly PieceStyle[] = stylesFor(design)): (Styled & { readonly style: PieceStyle }) | null {
    const now = builtOf(studioCtx, design), look = lookOf(studioCtx, design);
    for (const style of styles) {
      // Its finishes and fronts are read first: working out legs and a top is far more work, and most pieces are in no style.
      if (lookOf(studioCtx, dressed(design, style, [])) !== look) continue;
      const styled = withStyle(design, style, where);
      if (builtOf(studioCtx, styled.design) === now) return { ...styled, style };
    }
    return null;
  }
  /** Whether the piece still looks as a new one of its kind does here: nobody has chosen how it looks yet. */
  function looksNew(design: EditorDesign): boolean {
    const key = design.piecePreset ?? '';
    if (!newLooks.has(key)) newLooks.set(key, lookOf(studioCtx, createEditorState(studioCtx, design.piecePreset)));
    return newLooks.get(key) === lookOf(studioCtx, design);
  }
  const newLooks = new Map<string, string>();
  return { stylesFor, withStyle, styleOf, looksNew };
}
