import { type StudioContext, requireStudioCtx } from '../../domain/catalog/studio-context';
import type { EditorScene } from '../../application/projects/editor-scene';
import type { PickLoad } from './piece-picker.ports';
import { KITCHEN_USER, takesUser } from '../../application/commands/piece-user-commands';
import { createSeveralCommands, type SeveralResult } from '../../application/commands/several-commands';
import { TOOL_ACTIONS } from '../../domain/wardrobe/contextual-actions.js';
import { frontStyle, madeIn } from '../../domain/wardrobe/front-styles';
import { slides } from '../../domain/wardrobe/sliding-doors';
import { choosesQuality } from '../../domain/quality/offered-levels';
import { getDecor } from '../../domain/materials/decor-catalog';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { createMeasureTool, type MeasureToolPorts } from './measure-tool';
import { createPieceMarks } from './piece-marks';
import { createEqualDoorsOffer } from './equal-doors-offer';
import { createDoorKinds, createDoorsScope, hasFronts } from './doors-scope';

export interface EditorToolsPorts {
  readonly dom: { $(selector: string): HTMLElement; readonly window: MeasureToolPorts['keys'] };
  /** A short tap felt in the hand, where the device gives one (Measure: a corner took the point). */
  readonly feel?: (() => void) | undefined;
  readonly model: { readonly scene: EditorScene; snapshot(): string; restore(raw: string): void };
  readonly history: { checkpoint(snapshot: string): void };
  readonly studioCtx: StudioContext;
  readonly lifetime: MeasureToolPorts['lifetime'] & { cleanup(dispose: () => void): void };
  readonly picking: MeasureToolPorts['picking'] & { pieceAt(event: PointerEvent): number | undefined; pieceScreen(id: number): { x: number; y: number } | null };
  readonly selectionState: { viewMode: string; focusOn: boolean };
  readonly inspector: { update(keep?: boolean): void; histUI(): void; clearFocus(): void };
  readonly shell: { toast(message: string): void };
  /** The panels' Select: the pieces that take a finish (piece-picker.ts). */
  readonly finishPicker: { start(load: PickLoad): void; active(): boolean; tap(event: PointerEvent): boolean };
  /** One appearance command on each of some pieces, in one undo step (paint-commands.ts). */
  paintWith(ids: readonly number[], paint: (piece: Record<string, (...args: unknown[]) => unknown>, design: EditorScene['wardrobes'][number]['state']) => unknown): number;
  /** Opens a section of the settings panel (Finish is `fronts`, Fronts `handles`, Size `resize`, Quality `quality`) under `title`. */
  openPanel(section: 'fronts' | 'handles' | 'resize' | 'quality', title: string): void;
  /** Opens the furniture to add. */
  openAdd(): void;
  /** Opens Share. */
  share(): void;
}

/** The panels opened for every piece, or for those picked, each with its title. */
const ALL_PANELS = { 'all-finish': ['fronts', 'Finish'], 'all-doors': ['handles', 'Fronts'], 'all-quality': ['quality', 'Quality'] } as const;
/** What the Finish and Fronts panels choose: each goes to every piece in scope, by that piece's own command. */
const PANEL_CHOICES = ['setDecor', 'finishCabinet', 'setOwnDecor', 'setLinkedDecors', 'setHandleFinish', 'setHandle', 'setAccessoryFinish', 'applyDesignerPalette',
  'setFrontStyle', 'setFrontOverlay', 'setFrontReveal', 'setDrawerSizing', 'makeDoorsEqual', 'setDrawerRunner', 'setDoors'];
/** Those that are about a piece's fronts: among several pieces they go only to the ones that have a front (not a sink or a hob top). */
const FRONT_CHOICES: ReadonlySet<string> = new Set(['setHandleFinish', 'setHandle', 'setFrontStyle', 'setFrontOverlay', 'setFrontReveal', 'setDrawerSizing', 'makeDoorsEqual']);

/**
 * The tools of More and what is done to several pieces at once. A tool changes what a tap on the furniture does until
 * it is done (contextual-actions.js TOOL_ACTIONS): Measure is a tape drawn between two points (measure-tool.ts), Copy finish is
 * the panels' Select starting from the selected piece's whole look, Select several picks pieces (a tick on each) whose bar
 * lines them up, copies them, or opens Finish and Doors for them. With nothing selected the same two panels are for every
 * piece: `scope` says whose a panel's choice is.
 */
export function createEditorTools({ dom, model, history, studioCtx, lifetime, picking, selectionState, inspector, shell, finishPicker, paintWith, openPanel, openAdd, share, feel }: EditorToolsPorts) {
  requireStudioCtx(studioCtx, 'createEditorTools');
  const { lineUpPieces, duplicatePieces } = createSeveralCommands({ studioCtx });
  const { takesDoorKind } = createDoorKinds({ studioCtx });
  const view = dom.$('#view'), toast = (message: string) => shell.toast(message);
  const measure = createMeasureTool({ view, keys: dom.window, lifetime, picking, closePanel: () => dom.$('#left-close')?.click(), feel });
  const marks = createPieceMarks(view, id => picking.pieceScreen(id));
  lifetime.cleanup(() => { measure.dispose(); marks.dispose(); });
  /** The pieces picked with Select several, in the order picked; null while it is off. Never saved. */
  let picked: number[] | null = null;
  const pieces = () => model.scene.wardrobes;
  const furniture = () => selectionState.viewMode !== 'studio';
  /** The picked pieces still in the room. */
  function several(): number[] | null {
    if (!picked) return null;
    picked = picked.filter(id => pieces().some(piece => piece.id === id));
    return furniture() ? picked : null;
  }
  function show() { marks.show(several() ?? []); inspector.update(true); }
  function leave() { picked = null; show(); }
  /** Puts in what was worked out on a copy of the scene, as one undo step, and says what was done. */
  function apply(result: SeveralResult, done: (changed: number) => string) {
    if (result.ok === false) { toast(result.message); return; }
    history.checkpoint(model.snapshot());
    model.restore(JSON.stringify(result.scene));
    toast(done(result.changed));
    show(); inspector.histUI();
  }
  /** The selected piece's whole look, for the finish picker's bar: its fronts' board, else its carcass's. */
  function look(): PickLoad | null {
    const piece = pieces().find(p => p.id === model.scene.activeWardrobe);
    if (!piece) return null;
    const materials = resolveMaterials(piece.state), decor = getDecor(studioCtx, materials.frontDecorId ?? materials.carcassDecorId);
    return { change: { kind: 'match', from: piece.id }, source: piece.id, colour: decor.pbr.baseHex, image: decor.pbr.swatchUrl ?? decor.pbr.textureUrl, name: 'the finish of ' + piece.name };
  }
  /** The pieces a panel's choice goes to when it is not the selected one's alone: those picked, or, with nothing
   * selected, every piece. Null: the selected piece. */
  const scope = (): number[] | null => several() ?? (furniture() && !selectionState.focusOn && pieces().length > 1 ? pieces().map(piece => piece.id) : null);
  const fronts = { studioCtx, panel: () => dom.$('#hnds')?.querySelector<HTMLElement>('.hp') ?? null, lifetime, window: view.ownerDocument.defaultView };
  createDoorsScope({ ...fronts, scope, design: id => pieces().find(piece => piece.id === id)?.state });
  createEqualDoorsOffer({ ...fronts, designs: () => { const ids = scope() ?? [model.scene.activeWardrobe]; return pieces().filter(piece => ids.includes(piece.id)).map(piece => piece.state); } });
  return {
    /** The piece's commands as the panels call them: a choice made while several pieces are in scope goes to each. */
    scoped<C extends object>(commands: C): C {
      return new Proxy(commands, { get(target, name, receiver) {
        const own = Reflect.get(target, name, receiver) as unknown;
        if (typeof name !== 'string' || !PANEL_CHOICES.includes(name) || typeof own !== 'function') return own;
        return (...args: unknown[]) => {
          const ids = scope();
          if (!ids) return (own as (...a: unknown[]) => unknown).apply(target, args);
          // The doors' kind goes only to the pieces with doors of their own that can be of it: never onto a drawer unit or over an appliance.
          const state = (id: number) => pieces().find(p => p.id === id)?.state;
          const takers = name === 'setDoors' ? ids.filter(id => { const s = state(id); return !!s && takesDoorKind(s, args[0]); })
            : FRONT_CHOICES.has(name) ? ids.filter(id => { const s = state(id); return !!s && hasFronts(s); }) : ids;
          // Each cabinet keeps its own finish, including when several pieces are selected.
          const style = name === 'setFrontStyle' ? frontStyle(studioCtx, String(args[0])) : undefined;
          const changed = takers.length ? paintWith(takers, (piece, design) => {
            if (!style) return piece[name]!(...args);
            const board = getDecor(studioCtx, resolveMaterials(design).frontDecorId);
            if (slides(design) || design.doors === 'glass' || board.category === 'glass_mirror') return false;
            return madeIn(style, board) && piece[name]!(style.key);
          }) : 0;
          inspector.update(true); inspector.histUI();
          return changed > 0;
        };
      } });
    },
    /** More's tools as things stand: Measure in Furniture; the two that need another piece where there is one. */
    // Copy finish copies from the selected piece: with none selected there is nothing to copy from, and Finish there is every piece's.
    tools: (): string[][] => furniture() && pieces().length
      ? TOOL_ACTIONS.filter(([key]) => key === 'measure' || pieces().length > 1 && (key !== 'copy-finish' || !!selectionState.focusOn)) : [],
    several,
    scope,
    /** The pieces a panel's choice goes to now. */
    pieces: (): readonly number[] => scope() ?? (pieces().length ? [model.scene.activeWardrobe] : []),
    /** Whether a tool on several pieces is there at all: Quality where the business offers more than one level. */
    offers: (key: string): boolean => key !== 'all-quality' || choosesQuality(studioCtx),
    leave,
    /** Runs a tool or an action on several pieces; false when `key` is neither. */
    act(key: string): boolean {
      const ids = several() ?? [];
      if (key === 'measure') { picked = null; marks.show([]); measure.start(); }
      else if (key === 'copy-finish') { const load = look(); if (load) { picked = null; marks.show([]); finishPicker.start(load); } }
      else if (key === 'select-several') { picked = selectionState.focusOn ? [model.scene.activeWardrobe] : []; inspector.clearFocus(); show(); }
      else if ((key === 'line-up' || key === 'several-duplicate') && !ids.length) toast('Tap the pieces first.');
      else if (key === 'line-up') apply(lineUpPieces(model.scene, ids), n => n === 1 ? '1 piece lined up.' : n + ' pieces lined up.');
      else if (key === 'several-duplicate') apply(duplicatePieces(model.scene, ids), n => n === 1 ? '1 copy made.' : n + ' copies made.');
      else if (key in ALL_PANELS) {
        if (picked && !ids.length) { toast('Tap the pieces to change first.'); return true; }
        const [section, title] = ALL_PANELS[key as keyof typeof ALL_PANELS];
        openPanel(section, title);
      }
      // Who uses them: the Size panel's row alone (piece-user-field.ts), for every piece picked.
      else if (key === 'all-user') {
        if (!pieces().some(piece => ids.includes(piece.id) && takesUser(piece))) { toast(ids.length ? KITCHEN_USER : 'Tap the pieces first.'); return true; }
        dom.$('#left').dataset.usedBy = '';
        openPanel('resize', 'Used by');
      }
      // Fit to wall and Fit between walls, from the suggestion over the bar: the Size panel's own buttons (run-fit-offer.ts,
      // wall-strip-fields.ts).
      else if (key === 'fit-run' || key === 'fit-walls') { const fit = dom.$('#' + key); fit.dataset.from = 'suggestion'; fit.click(); }
      else if (key === 'add') openAdd();
      else if (key === 'share') share();
      else return false;
      return true;
    },
    /** Measure's press, drag and release on the view (bindings/canvas.js), as the door drawing's are. */
    measuring: { stop: measure.stop, grab: measure.grab, dragging: measure.dragging, move: measure.move, end: measure.end, cancel: measure.cancel },
    /** Taps while a tool is on are the tool's: the finish picker's, Measure's, or picking another piece. */
    picker: {
      active: () => finishPicker.active() || measure.active() || !!several(),
      tap(event: PointerEvent): boolean {
        // A tap while measuring that met no surface is still the tool's: nothing is selected under it.
        if (finishPicker.tap(event) || measure.active()) return true;
        const ids = several();
        if (!ids) return false;
        const id = picking.pieceAt(event);
        if (id === undefined) return true;
        picked = ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id];
        show();
        return true;
      },
    },
  };
}
