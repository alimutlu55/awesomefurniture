import * as THREE from 'three';
import { wallFace, wallLine } from '../../domain/studio/studio';
import { openingNoun, type OpeningKind } from '../../domain/studio/wall-utilities';
import { createStudioEditor } from './studio-editor';
import { createRoomPieceEditor, hitPieceKey } from './room-piece-editor';
import { pieceWall, roomPieceKey, selectedPiece } from '../../domain/pieces/pieces';
import { createFurnishingPanel } from './furnishing-panel';
import { createStudioFields } from './studio-fields';
import { createStudioResizePanel } from './studio-resize-panel';
import { createStudioPaintPanel } from './studio-paint-panel';
import { createFixturePanel } from './fixture-panel';
import { createWallWidthsFields } from './wall-widths-fields';
import { createSurfaceShapeEditor } from './surface-shape-editor';
import { addCeiling } from '../../domain/studio/studio-ceiling';
import { roomPartAction } from './room-part-actions';
import { surfaceProfile } from '../../domain/studio/surface-profile';
import type { StudioEditorPorts } from './studio-editor.ports';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

type Listenable = { addEventListener(event: string, handler: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void };
interface RoomWiringPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
    readonly dom: ReturnType<typeof import('./editor-dom.js').createEditorDom>;
    readonly model: StudioEditorPorts['model'];
    readonly sceneCommands: StudioEditorPorts['sceneCommands'] & import('./room-piece-editor').RoomPieceEditorPorts['sceneCommands']
        & Parameters<typeof createFixturePanel>[0]['sceneCommands']
        & Parameters<typeof createFurnishingPanel>[0]['sceneCommands']
        & Pick<ReturnType<typeof import('../../application/commands/scene-commands').createSceneCommands>, 'resizeWallLength' | 'measureWall' | 'addPiece' | 'previewPiece' | 'commitPiece'>;
    readonly history: { checkpoint(snapshot: string): void };
    readonly picking: {
        groundPoint(e: PointerEvent, height?: number): THREE.Vector3 | null; screenPoint(p: THREE.Vector3): { x: number; y: number };
        cast(e: PointerEvent, objects: THREE.Object3D[]): THREE.Intersection | undefined;
    };
    readonly selectionState: StudioEditorPorts['selectionState'] & {
        viewMode?: 'studio' | 'furniture'; studioView?: '2d' | '3d'; pendingStudioAction?: string | null;
    };
    /** Late-bound editor parts: called only after the editor is mounted. */
    readonly late: {
        rendering(): { redrawStudio(): void; studioPickables(): THREE.Object3D[]; build(): void };
        inspector(): { update(keep?: boolean): void; clearFocus(): void; histUI(): void };
        report(message: string): void;
        /** The wall the view looks at, and where along it, for something added with nothing selected. */
        viewed(): { placementWall?: string; placementAlong?: number };
        camera(): {
            camRelease(): void;
            frameScene(): void;
            frameBox(bounds: { x: number; z: number; w: number; d: number; h: number }, az: number, el: number, padding: number): void;
            camNow(): { az: number; el: number; dist: number; x: number; y: number; z: number };
        };
    };
    readonly listen: (target: Listenable, type: string, handler: (e: Event) => void, options?: boolean | AddEventListenerOptions) => void;
}

/** The room editor, its Size fields and its keys, connected to the rest of the editor. */
export function createRoomWiring({ dom, model, sceneCommands, history, picking, selectionState, late, listen, studioCtx }: RoomWiringPorts) {
    requireStudioCtx(studioCtx, 'createRoomWiring');
    let fields: ReturnType<typeof createStudioFields> | null = null;
    let resizePanel: ReturnType<typeof createStudioResizePanel> | null = null;
    let paintPanel: ReturnType<typeof createStudioPaintPanel> | null = null;
    let fixturePanel: ReturnType<typeof createFixturePanel> | null = null;
    let furnishingPanel: ReturnType<typeof createFurnishingPanel> | null = null;
    const refresh = () => { late.inspector().update(true); fields?.render(); paintPanel?.render(); fixturePanel?.render(); furnishingPanel?.render(); shape.render(); };
    /** The Shape editor: the selected wall or ceiling shape face on, in the room panel. */
    const underWall = createWallWidthsFields({ document: dom.document as Document, getStudio: () => model.scene.studio, measureWall: sceneCommands.measureWall, listen,
        refresh: () => { refresh(); late.inspector().histUI(); } });
    const shape = createSurfaceShapeEditor({ studioCtx, document: dom.document as Document, model, sceneCommands, history, listen, underWall, callbacks: {
        redraw: () => late.rendering().redrawStudio(),
        rebuild: () => { late.rendering().build(); late.rendering().redrawStudio(); },
        refresh: () => { refresh(); late.inspector().histUI(); },
        report: m => late.report(m),
        history: step => dom.$(step === 'undo' ? '#undo2' : '#redo2').click(),
        viewChanged: () => frameShape(),
    } });
    const room = createStudioEditor({ studioCtx,
        model, sceneCommands, history, selectionState,
        picking: { groundPoint: (e, h) => picking.groundPoint(e, h), screenPoint: p => picking.screenPoint(new THREE.Vector3(p.x, p.y, p.z)) },
        callbacks: {
            // Selecting a room part leaves the wardrobe that was selected.
            selectionChanged: () => {
                late.camera().camRelease();
                if (selectionState.viewMode) selectionState.viewMode = 'studio';
                if (selectionState.focusOn) late.inspector().clearFocus(); else late.inspector().update(true);
                fields?.render();
                paintPanel?.render();
                // A fixture's Type or Finish stays open from one fixture to the next, and closes with anything else.
                if (resizePanel?.showing('fixture') && !['fixture', 'furnishing'].includes(room.selection()?.kind ?? '')) resizePanel.close();
                fixturePanel?.render();
                furnishingPanel?.render();
                // Size follows the selection, with a drawing for walls and ceilings and fields for other parts.
                if (resizePanel?.showing('surface-shape') || resizePanel?.showing('resize')) {
                    if (shapeTarget()) openShape(false);
                    else { shape.close(); if (room.selection()) resizePanel.open(); else resizePanel.close(); }
                }
                // The room's own Paint gives way to a chosen part; a wall's keeps to walls.
                if (resizePanel?.showing('wall-paint') && room.selection() && (resizePanel.whole() || room.selection()?.kind !== 'wall')) resizePanel.close();
            },
            redraw: () => { late.rendering().redrawStudio(); fields?.render(); if (shape.active() && !shape.dragging()) shape.render(); },
            rebuild: () => { late.rendering().build(); late.rendering().redrawStudio(); fields?.render(); },
            openFields,
            refresh, histUI: () => late.inspector().histUI(), report: m => late.report(m),
        },
    });
    const pieces = createRoomPieceEditor({ studioCtx, model, sceneCommands, history, selection: room.selection,
        picking: { groundPoint: e => picking.groundPoint(e), screenPoint: p => picking.screenPoint(new THREE.Vector3(p.x, p.y, p.z)) },
        callbacks: { select: next => room.select(next), redraw: () => { late.rendering().redrawStudio(); fields?.render(); }, refresh, histUI: () => late.inspector().histUI() } });
    const onPiece = () => roomPieceKey(room.selection()) !== null;
    /** The room editor with the room-piece tool: a selected toilet's or bed's measures, guides, handles, drags and commands are its own. */
    const editor: typeof room = { ...room,
        measures: () => onPiece() || pieces.dragging() ? pieces.measures() : room.measures(),
        // A turnable piece's turn handle is drawn and driven like every other room handle.
        handles: () => onPiece() ? pieces.handles() : room.handles(),
        begin: (e, h, el) => { if (h.kind === 'turn') pieces.beginTurn(e, el); else room.begin(e, h, el); },
        nudge: (h, key, shift) => h.kind === 'turn' ? pieces.turnBy(key, shift) : room.nudge(h, key, shift),
        click: h => { if (h.kind !== 'turn') room.click(h); },
        guides: () => pieces.dragging() ? pieces.guides() : room.guides(),
        reason: () => pieces.reason() ?? room.reason(),
        dragging: () => pieces.dragging() || room.dragging(),
        dragKey: () => pieces.dragKey() ?? room.dragKey(),
        move: e => pieces.dragging() ? pieces.move(e) : room.move(e),
        end: cancel => pieces.dragging() ? pieces.end(cancel) : room.end(cancel),
        act: key => { if (!pieces.act(key) && !partAct(key)) room.act(key); },
        editMeasure: m => { if (onPiece()) { if (m.edit) openFields('fixture-size', m.edit); } else room.editMeasure(m); },
    };
    const partAct = (key: string) => roomPartAction(key, { studio: () => model.scene.studio, selection: room.selection, select: room.select,
        editStudio: edit => sceneCommands.editStudio(edit), pending: action => { selectionState.pendingStudioAction = action; }, report: m => late.report(m), refresh });
    /** Tap to type: opens the toolbar's fields for the selection and puts one in focus. */
    function openFields(action: string, field: string) {
        if (action === 'surface-shape') action = editor.selection()?.kind === 'wall' ? 'wall-size' : 'ceiling-size';
        const toolbar = dom.$('#toolbar'), selector = '[data-action="' + action + '"]';
        const button = toolbar.querySelector<HTMLButtonElement>(selector);
        const section = action === 'wall-size' || action === 'ceiling-size' ? 'surface-shape' : 'resize';
        if (button && !resizePanel?.showing(section)) button.click();
        // Kept in More: open More, then the fields from it.
        if (!button) {
            toolbar.querySelector<HTMLButtonElement>('[data-action="more"]')?.click();
            (toolbar.getRootNode() as ParentNode).querySelector<HTMLButtonElement>('.contextual-popover ' + selector)?.click();
        }
        // A wall's length is its own field in the drawing's Size (shape-editor-backend.ts); a ceiling's heights are typed as its Height.
        const drawingField = /^(p|b)\d+$/.test(field) ? 'height' : field;
        const input = section === 'surface-shape' ? shape.root.querySelector<HTMLInputElement>('[data-shape-field="' + drawingField + '"]')
            : fields?.root.querySelector<HTMLInputElement>('[data-room-field="' + field + '"]');
        input?.focus({ preventScroll: true });
        input?.select();
    }
    fields = createStudioFields({ studioCtx,
        document: dom.document as Document, getStudio: () => model.scene.studio, getSelection: editor.selection,
        editStudio: edit => sceneCommands.editStudio(edit), refresh, listen,
        editPiece: (key, edit, preview) => preview ? sceneCommands.previewPiece(key, edit) : sceneCommands.commitPiece(key, edit),
        valid: r => !sceneCommands.studioProblem(r),
        resizeWallLength: (id, length, preview) => sceneCommands.resizeWallLength(id, length, !preview, preview),
        resize: { model, history, preview: edit => sceneCommands.editStudio(edit, false, true), commit: () => sceneCommands.followCeilings(true),
            active: () => dom.$('#left').dataset.roomResize !== undefined && dom.$('#left').dataset.contextSection === 'resize' },
        rendered: () => resizePanel?.sync(),
    });
    paintPanel = createStudioPaintPanel({ document: dom.document as Document, getStudio: () => model.scene.studio,
        getSelection: editor.selection, editStudio: edit => sceneCommands.editStudio(edit), refresh, listen, whole: () => !!resizePanel?.whole() });
    fixturePanel = createFixturePanel({ studioCtx, document: dom.document as Document, getStudio: () => model.scene.studio, getSelection: editor.selection,
        sceneCommands, refresh: () => { refresh(); late.rendering().redrawStudio(); }, listen });
    furnishingPanel = createFurnishingPanel({ studioCtx, document: dom.document as Document, getStudio: () => model.scene.studio, getSelection: editor.selection,
        sceneCommands, refresh: () => { refresh(); late.rendering().redrawStudio(); }, listen });
    // Toilets and beds share the Type and Finish section; each panel draws only for its own selection.
    const typeAndFinish = { root: dom.document.createElement('div'), show(view: 'fixture-type' | 'fixture-finish') { fixturePanel!.show(view); furnishingPanel!.show(view); } };
    typeAndFinish.root.append(fixturePanel.root, furnishingPanel.root);
    resizePanel = createStudioResizePanel({ dom, fields, selection: editor.selection, paint: paintPanel, shape, fixture: typeAndFinish,
        prepare: () => { dom.$('#px').click(); late.camera().camRelease(); } });

    /** Escape leaves the room part; Delete removes it. Other keys are not meant for the wardrobes then. */
    listen(dom.window, 'keydown', e => {
        // The editor lives in a shadow root, which hides its elements from window listeners: ask the root what has focus.
        const root = dom.$('#app').getRootNode() as Document | ShadowRoot, k = e as KeyboardEvent;
        const target = (root.activeElement ?? k.target) as HTMLElement | null;
        if (dom.$('#app').dataset.scrubbing !== undefined || target?.closest?.('[data-measurement-badge]')) return;
        if (k.key === 'Escape' && selectionState.pendingStudioAction && !target?.closest?.('.contextual-popover')) {
            selectionState.pendingStudioAction = null;
            k.preventDefault();
            k.stopImmediatePropagation();
            return;
        }
        if (!editor.selection() || k.metaKey || k.ctrlKey || k.altKey) return;
        // Typing, and keys inside the toolbar's popover (Escape closes it first), are not for the room.
        if (target && (['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName) || target.closest?.('.contextual-popover,.surface-shape'))) return;
        // The plan owns Escape while a pointer edit is active, including cancellation of its preview.
        if (k.key === 'Escape' && selectionState.viewMode === 'studio' && selectionState.studioView === '2d') return;
        if (k.key === 'Escape') editor.select(null);
        else if (k.key === 'Delete' || k.key === 'Backspace') editor.act('remove');
        else if (onPiece() && k.key.startsWith('Arrow')) {
            const by = k.shiftKey ? 10 : 1;
            pieces.nudge(k.key === 'ArrowRight' ? by : k.key === 'ArrowLeft' ? -by : 0, k.key === 'ArrowDown' ? by : k.key === 'ArrowUp' ? -by : 0);
        } else if ((k.key === 'r' || k.key === 'R') && onPiece() && pieces.act('turn')) { /* turned a quarter */ }
        else if (!k.key.startsWith('Arrow')) return;
        k.preventDefault();
        k.stopImmediatePropagation();
    }, true);

    /** The selected wall or ceiling shape, as the Shape editor names it. */
    function shapeTarget() {
        const s = editor.selection();
        return s?.kind === 'wall' || s?.kind === 'ceiling' ? { kind: s.kind, id: s.id } : null;
    }
    /** Opens the Shape editor on the selection. `fresh` starts its panel at the top (not from one shape to the next). */
    function openShape(fresh = true) {
        const target = shapeTarget(), room = model.scene.studio;
        if (!target || !room) return;
        shape.open(target);
        resizePanel!.openShape(fresh);
    }
    /** The user chose the editor's other side (Front, Side): the view turns to face the shape from it: the wall face on, or along the wall. */
    function frameShape() {
        const target = shapeTarget(), room = model.scene.studio;
        if (!target || !room) return;
        const s = surfaceProfile(room, target, shape.view() ?? undefined), line = s && wallLine(room, s.wall), face = s && wallFace(room, s.wall);
        if (!s || !line || !face) return;
        const mid = (face.start + face.end) / 2, reach = s.view === 'side' ? s.context.to : Math.max(60, s.depth), off = s.wall.thickness / 2 + reach / 2;
        const at = { x: line.a.x + line.ux * mid + line.nx * off, z: line.a.z + line.uz * mid + line.nz * off };
        if (s.view === 'front') late.camera().frameBox({ ...at, w: Math.max(150, face.length), d: reach, h: s.context.top }, Math.atan2(line.nx, line.nz), .16, 1.12);
        else late.camera().frameBox({ ...at, w: Math.max(150, reach), d: face.length, h: s.context.top }, Math.atan2(-line.ux, -line.uz), .16, 1.12);
    }
    /** A shape on a wall: the selected one (or the selected shape's or opening's wall), else the wall in view,
     * centred where the view looks. It is selected and opened in the Shape editor. */
    function addShape(shapeId: string) {
        const room = model.scene.studio, s = editor.selection(), view = late.viewed();
        if (!room?.walls.length) { late.report('Add walls first, then a shape on one of them.'); return; }
        const own = s?.kind === 'wall' ? s.id : s?.kind === 'ceiling' ? room.ceilings?.find(c => c.id === s.id)?.wall
            : s?.kind === 'opening' ? room.openings.find(o => o.id === s.id)?.wall : undefined;
        const wallId = own ?? view.placementWall ?? room.walls[0]!.id, centre = wallId === view.placementWall ? view.placementAlong : undefined;
        if (!sceneCommands.editStudio(r => addCeiling(r, wallId, shapeId, centre))) { late.report('This wall is too short for that shape.'); return; }
        sceneCommands.followCeilings(true);
        editor.select({ kind: 'ceiling', id: model.scene.studio!.ceilings!.at(-1)!.id });
        refresh();
        openShape();
    }

    /** A fixture on the selected part's wall, else on the wall in view, near where the view looks; it is selected. */
    function addFixture(kind: string) {
        const room = model.scene.studio, s = editor.selection(), view = late.viewed();
        if (!room?.walls.length) { late.report('Add walls first, then a toilet or a basin against one of them.'); return; }
        const own = s?.kind === 'wall' ? s.id : s?.kind === 'ceiling' ? room.ceilings?.find(c => c.id === s.id)?.wall
            : s?.kind === 'opening' ? room.openings.find(o => o.id === s.id)?.wall : pieceWall(selectedPiece(studioCtx, room, s), room) ?? undefined;
        const wallId = own ?? view.placementWall, near = wallId && wallId === view.placementWall && !own ? view.placementAlong : undefined;
        const id = sceneCommands.addPiece({ family: 'fixture', id: kind }, { wallId, near })?.id;
        if (!id) { refresh(); return; }
        editor.select({ kind: 'fixture', id });
        refresh();
        late.rendering().redrawStudio();
    }

    /** A bed, a rug or other furnishing where its kind goes, near the wall in view (or the selected wall); it is selected. */
    function addFurnishing(kind: string) {
        const room = model.scene.studio, s = editor.selection(), view = late.viewed();
        if (!room?.walls.length) { late.report('Add a room first, then furniture in it.'); return; }
        const own = s?.kind === 'wall' ? s.id : undefined, wallId = own ?? view.placementWall;
        const id = sceneCommands.addPiece({ family: 'furnishing', id: kind }, { wallId, near: !own && wallId === view.placementWall ? view.placementAlong : undefined })?.id;
        if (!id) { refresh(); return; }
        editor.select({ kind: 'furnishing', id });
        refresh();
        late.rendering().redrawStudio();
    }

    /** Room-level opening, utility and ceiling tools first ask for their supporting wall. */
    function actOnWall(key: string) {
        if (key.startsWith('ceiling:')) { addShape(key.slice(8)); return; }
        const label = openingNoun(key as OpeningKind);
        if (!model.scene.studio?.walls.length) {
            late.report('Add walls first, then choose a wall for this ' + label + '.');
            return;
        }
        if (editor.selection()) { editor.act(key); return; }
        selectionState.pendingStudioAction = key;
        late.report('Select a wall for the ' + label + '.');
    }

    return {
        editor, fields, resizePanel, actOnWall, addFixture, addFurnishing, paintPanel, shape, openShape,
        /** Dragging the selected wall, opening or ceiling by its surface on the canvas. */
        surface: {
            grab(e: PointerEvent, wardrobe: THREE.Intersection | undefined) {
                const sel = editor.selection();
                if (!sel) return false;
                const hit = picking.cast(e, late.rendering().studioPickables());
                const ghosted = sel.kind === 'wall' || sel.kind === 'opening';
                if (!hit || (!ghosted && wardrobe && wardrobe.distance < hit.distance)) return false;
                if (hitPieceKey(hit.object.userData)) return pieces.grab(e, hit as never, e.target as HTMLElement);
                return editor.grab(e, hit as never, e.target as HTMLElement);
            },
            move: (e: PointerEvent) => editor.move(e), end: (cancel?: boolean) => editor.end(cancel), dragging: () => editor.dragging(),
        },
        /** For picking: the room's walls and openings, and what a hit selects. */
        room: { pickables: () => late.rendering().studioPickables(), pick: (hit: THREE.Intersection | undefined) => {
            const picked = editor.pick(hit);
            if (picked && editor.selection()?.kind !== 'opening') late.camera().camRelease();
            if (picked && editor.selection()?.kind === 'wall' && selectionState.pendingStudioAction) {
                const action = selectionState.pendingStudioAction;
                selectionState.pendingStudioAction = null;
                editor.act(action);
            }
            return picked;
        } },
    };
}
