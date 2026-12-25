import type { SectionId } from '../../layout/domain/pieces/left-bar-sections';
import { selectedPiece } from '../../layout/domain/pieces/pieces';
import { type StudioContext, requireStudioCtx } from '../../catalogue/domain/studio-context';
import { findDecor } from '../../catalogue/domain/materials/decor-catalog';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { frontStyle, resolveFronts } from '../../furniture/domain/wardrobe/front-styles';
import { standChoiceOf } from '../../furniture/domain/stand-choice';
import { fitting } from '../../design/domain/wardrobe/fittings';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { EditorModel } from '../../editing/application/projects/editor-model';
import type { Selection } from '../../editing/application/selection';
import { hasFronts } from '../../doors/presentation/doors-scope';
import { lengthText } from '../../kit/presentation/length-unit-state';
import { STANDS } from './legs-top-panel';

/** What a section says is chosen in it, in a word or a number; `asWritten`: a maker's name, the same in every language. */
export interface SectionValue { readonly text: string; readonly asWritten?: boolean }

export interface LeftBarValuesPorts {
  readonly studioCtx: StudioContext;
  readonly model: Pick<EditorModel, 'scene' | 'activeCabinet'>;
  readonly selectionState: Selection;
  /** The pieces picked with Select several; null while it is off. */
  several(): readonly number[] | null;
  /** The sizes of what is chosen, in centimetres (selection-title.ts). */
  size(): readonly number[];
  /** The colour of the chosen wall, or with none chosen of the walls together. */
  paint(): SectionValue | undefined;
  /** What the design check counts: the things that must be put right, and the boards of a piece. Nothing: it has not looked yet, or is off. */
  toFix(): number | undefined;
  parts(piece: number): number | undefined;
}

/** What each section of the left bar says of what is chosen: the one thing that is chosen in it now, or that pieces differ. */
export function createLeftBarValues({ studioCtx, model, selectionState, several, size, paint, toFix, parts }: LeftBarValuesPorts) {
  requireStudioCtx(studioCtx, 'createLeftBarValues');
  /** The pieces a change goes to: the chosen one, those picked, or all of them. */
  function designs(): readonly EditorDesign[] {
    const picked = several(), all = model.scene.wardrobes;
    if (picked) return all.filter(({ id }) => picked.includes(id)).map(({ state }) => state);
    return selectionState.focusOn && all.length ? [model.activeCabinet().state] : all.map(({ state }) => state);
  }
  /** What they have in common, or that they differ. */
  function shared(of: (design: EditorDesign) => string | undefined, among = designs()): string | undefined {
    const [first, ...others] = new Set(among.map(of));
    return others.length ? 'Mixed' : first;
  }
  /** The style and the decor of the chosen door where it has its own. */
  const leaf = (design: EditorDesign) => selectionState.leaf ? design.fronts?.leaves?.[selectionState.leaf.key] : undefined;
  const styleName = (design: EditorDesign) => frontStyle(studioCtx, leaf(design)?.style ?? resolveFronts(studioCtx, design).style)?.name;
  const decorName = (design: EditorDesign) => {
    const { chosen } = model.activeCabinet(), item = selectionState.focusOn ? design.secs[chosen.bay]?.[chosen.item] : undefined;
    return findDecor(studioCtx, leaf(design)?.decor ?? item?.decor ?? resolveMaterials(design).frontDecorId)?.name;
  };
  function fronts() {
    const with_ = designs().filter(hasFronts);
    return with_.length ? shared(styleName, with_) : 'No doors';
  }
  function fittings(): string {
    // Space that is kept free is no fitting; a fixed shelf and a divider are boards of the piece.
    const { secs, dividers } = model.activeCabinet().state, items = secs.flat().filter(({ k }) => k !== 'void'), count = items.length + dividers.length;
    if (count !== 1) return count ? count + ' fittings' : 'Empty';
    const only = items[0]?.k ?? (dividers[0]!.orientation === 'horizontal' ? 'shelf' : undefined), kind = only && fitting(only);
    return kind ? kind.menu?.label ?? kind.name : 'Divider';
  }
  /** A piece of the room (a basin, a bed) by its type and its first finish. */
  function roomPiece(section: 'type' | 'finish'): string | undefined {
    const { studio } = model.scene, chosen = selectionState.room, piece = selectedPiece(studioCtx, studio, chosen);
    const data = (chosen?.kind === 'fixture' ? studio?.fixtures : studio?.furnishings)?.find(({ id }) => id === chosen?.id);
    if (!piece || !data) return undefined;
    if (section === 'type') return piece.types().find(({ id }) => id === data.type)?.name;
    const group = piece.finishGroups()[0], now = group && (data as unknown as Record<string, unknown>)[group.id];
    return (group?.choices.find(({ id }) => id === now) ?? group?.choices[0])?.name;
  }
  function make(): string | undefined {
    const count = parts(model.activeCabinet().id);
    return count === undefined ? undefined : count + ' parts';
  }
  function drawings(): string | undefined {
    const count = toFix();
    return count === undefined ? undefined : count ? count + ' to fix' : 'Ready';
  }
  const TEXTS: Readonly<Partial<Record<SectionId, () => string | undefined>>> = {
    size: () => size().map(lengthText).join('×'), type: () => roomPiece('type'), fittings, fronts, make, drawings,
    finish: () => selectionState.room ? roomPiece('finish') : shared(decorName), legs: () => shared(design => STANDS[standChoiceOf(design)]),
  };
  return (section: SectionId): SectionValue | undefined => {
    if (section === 'paint') return paint();
    const text = TEXTS[section]?.();
    return text ? { text } : undefined;
  };
}
