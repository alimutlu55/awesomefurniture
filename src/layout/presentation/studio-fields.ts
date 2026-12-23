import { esc } from '../../kit/presentation/editor-format.js';
import { SERVICE_STATUSES } from '../../design/domain/studio/service-status';
import { surfaceBoundary, boundaryControlHeight, setBoundaryControlHeight } from '../../room/domain/surface-boundary';
import { STUDIO_LIMITS as L, roomHeight, wallFace, wallLine } from '../../design/domain/studio/studio';
import type { Studio } from '../../design/domain/studio/studio';
import { setDoorOperation, moveOpening, moveOpening2D, setInsideLength, setOpeningSize, setWallSize } from '../../room/domain/studio-edit';
import { DEFAULT_SKIRTING, SKIRTING_LIMITS, setSkirting, skirtingOf } from '../../room/domain/skirting';
import { rectangleRoom, setRoomHeight } from '../../room/domain/room-part-tools';
import { isWallUtility, openingLimits } from '../../design/domain/studio/wall-utilities';
import { wallTopOver } from '../../room/domain/opening-fit';
import { edgeHeight, outerEdgeHeight, setOuterEdgeHeight } from '../../room/domain/ceiling-edge';
import { ceilingFrame, moveCeilingPoint, setCeilingDepth } from '../../room/domain/studio-ceiling';
import { measureNumber, unitSuffix } from '../../kit/presentation/editor-format.js';
import type { RoomSelection } from '../../view-3d/presentation/studio-renderer';
import { mountResizeFields } from './resize-fields.js';
import type { StudioEditorPorts } from '../../room/presentation/studio-editor.ports';
import { choiceRow, syncChoiceRow } from '../../kit/presentation/choice-row';
import { sizeControlMarkup, bindSizeNumber, syncResizeFields } from '../../kit/presentation/size-control';
import { fixtureKind } from '../../design/domain/studio/fixtures/fixture-kinds';
import { fixturePlace } from '../../room/domain/fixtures/fixture-place';
import { fixtureFromEnd } from '../domain/studio/fixtures/fixture-edit';
import { placeFromEnd } from '../domain/studio/fixtures/fixture-setup';
import { furnishingKind } from '../../design/domain/studio/furnishings/furnishing-kinds';
import { pieceOf, selectedPiece } from '../domain/pieces/pieces';
import { sizeAxes } from '../domain/pieces/piece';
import type { PieceKey, Size } from '../domain/pieces/piece-model';
import type { PieceEdit } from '../application/commands/piece-commands';
import { alignRoomField } from '../../room/presentation/room-field-alignment';
import { AUTO_ALIGN_CM, resolveAlignment } from '../../basics/domain/geometry/alignment';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

interface StudioFieldsPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
    readonly document: { createElement: Document['createElement']; activeElement?: Element | null };
    readonly getStudio: () => Studio | undefined;
    readonly getSelection: () => RoomSelection;
    readonly editStudio: (edit: (room: Studio) => Studio | null) => boolean;
    readonly editPiece: (key: PieceKey, edit: PieceEdit, preview: boolean) => boolean;
    readonly resizeWallLength: (id: string, length: number, preview: boolean) => boolean;
    readonly refresh: () => void;
    readonly listen: (target: EventTarget, type: string, handler: (e: Event) => void) => void;
    readonly resize?: { model: StudioEditorPorts['model']; history: { checkpoint(snapshot: string): void };
        preview(edit: (room: Studio) => Studio | null): boolean; commit(): void; active(): boolean };
    readonly rendered?: () => void;
    readonly valid?: (room: Studio) => boolean;
}
type Field = { key: string; label: string; value: number; min: number; max: number; hint?: string };

const SKIRTING_LABELS = { board: 'On the walls', none: 'None' } as const;
const round = (v: number) => Math.round(v * 10) / 10;

/** Shared sizing rows for walls, ceilings and openings. Lengths are inside the room. */
export function createStudioFields({ document, getStudio, getSelection, editStudio, editPiece, resizeWallLength, refresh, listen, resize, rendered,
    valid = () => true, studioCtx }: StudioFieldsPorts) {
    requireStudioCtx(studioCtx, 'createStudioFields');
    const root = document.createElement('div');
    root.className = 'room-fields';
    /** What the panel shows: the chosen part's sizes, how a chosen door opens, or the whole room's size. */
    let view: 'size' | 'opens' | 'room' = 'size';
    const HANDING = [['hinge', 'Hinges', [['left', 'Left'], ['right', 'Right']]], ['swing', 'Opens', [['in', 'Into the room'], ['out', 'Out of the room']]]] as const;

    function boundaryFields(studio: Studio, kind: 'wall' | 'ceiling', id: string): Field[] {
        const s = surfaceBoundary(studio, kind, id);
        return s?.part.outline ? s.controls.map((_, k) => ({ key: 'b' + k, label: 'Point ' + (k + 1) + ' height',
            value: boundaryControlHeight(studio, kind, id, k)!, min: kind === 'wall' ? 0 : L.minCeilingHeight,
            max: kind === 'wall' ? s.wall.height : roomHeight(studio) })) : [];
    }
    function fields(): Field[] {
        const studio = getStudio(), s = getSelection();
        if (studio && view === 'room') {
            const plan = rectangleRoom(studio), skirting = skirtingOf(studio);
            return [
                ...(plan ? [{ key: 'room-length', label: 'Length', value: plan.length, min: L.minWallLength, max: L.maxWallLength },
                    { key: 'room-width', label: 'Width', value: plan.width, min: L.minWallLength, max: L.maxWallLength }] : []),
                { key: 'room-height', label: 'Ceiling height', value: roomHeight(studio), min: L.minHeight, max: L.maxHeight },
                ...(skirting ? [{ key: 'room-skirting-height', label: 'Skirting height', value: skirting.height, min: SKIRTING_LIMITS.minHeight, max: SKIRTING_LIMITS.maxHeight },
                    { key: 'room-skirting-thickness', label: 'Skirting thickness', value: skirting.thickness, min: SKIRTING_LIMITS.minThickness, max: SKIRTING_LIMITS.maxThickness }] : []),
            ];
        }
        if (!studio || !s || view === 'opens') return [];
        if (s.kind === 'ceiling') {
            const c = studio.ceilings?.find(x => x.id === s.id), fr = c && ceilingFrame(studio, c);
            if (!c || !fr) return [];
            // Each point's height, named by where it is: from the wall's start, or from the wall for a sloped roof.
            const where = (t: number) => measureNumber(Math.round(c.run === 'along' ? t - fr.face.start : t)) + unitSuffix() + ' ' + (c.run === 'along' ? 'along' : 'out');
            return [
                ...(c.outline ? boundaryFields(studio, 'ceiling', c.id) : c.profile.map((p, k) => ({ key: 'p' + k, label: 'Height ' + (k + 1),
                    value: Math.min(roomHeight(studio), edgeHeight(c, p.y)), min: L.minCeilingHeight, max: roomHeight(studio),
                    hint: where(p.t) }))),
                { key: 'outer', label: 'Outer edge height', value: outerEdgeHeight(c), min: L.minCeilingHeight, max: roomHeight(studio), hint: 'Wall edge stays fixed' },
                { key: 'depth', label: 'Into the room', value: c.depth, min: L.minCeilingDepth, max: L.maxWallLength },
            ];
        }
        if (s.kind === 'fixture') {
            const f = studio.fixtures?.find(x => x.id === s.id), k = f && fixtureKind(f.kind), place = f && fixturePlace(studio, f);
            if (!f || !k || !place) return [];
            const face = place.face, limits = pieceOf(studioCtx, f).limits();
            return [
                { key: 'width', label: 'Width', value: f.width, min: limits.width[0], max: limits.width[1] },
                { key: 'depth', label: 'Depth', value: f.depth, min: limits.depth[0], max: limits.depth[1], hint: place.back > 0 ? 'From the boxing' : 'From the wall' },
                { key: 'height', label: k.height.label, value: f.height, min: limits.height[0], max: limits.height[1], hint: k.height.hint },
                { key: 'left', label: 'From left end', value: fixtureFromEnd(studio, f, 'left') ?? 0, min: 0, max: face.length },
                { key: 'right', label: 'From right end', value: fixtureFromEnd(studio, f, 'right') ?? 0, min: 0, max: face.length },
            ];
        }
        if (s.kind === 'furnishing') {
            const f = studio.furnishings?.find(x => x.id === s.id), k = f && furnishingKind(f.kind);
            if (!f || !k) return [];
            const limits = pieceOf(studioCtx, f).limits();
            return [
                ...sizeAxes.map(key => ({ key, label: k.labels[key], value: f[key], min: limits[key][0], max: limits[key][1] })),
                { key: 'angle', label: 'Turn', value: f.angle, min: 0, max: 359 },
            ];
        }
        if (s.kind === 'wall') {
            const w = studio.walls.find(x => x.id === s.id), face = w && wallFace(studio, w);
            if (!w || !face) return [];
            return [
                { key: 'length', label: 'Length', value: face.length, min: L.minWallLength, max: L.maxWallLength, hint: 'Inside the room' },
                { key: 'height', label: 'Height', value: w.height, min: L.minHeight, max: L.maxHeight },
                { key: 'thickness', label: 'Thickness', value: w.thickness, min: L.minThickness, max: L.maxThickness },
                ...boundaryFields(studio, 'wall', w.id),
            ];
        }
        const o = studio.openings.find(x => x.id === s.id), w = o && studio.walls.find(x => x.id === o.wall), face = w && wallFace(studio, w);
        if (!o || !w || !face) return [];
        const lim = openingLimits(o.kind), util = isWallUtility(o.kind), hasSill = o.kind === 'window' || util;
        return [
            { key: 'width', label: 'Width', value: o.width, min: lim.minWidth, max: Math.max(lim.minWidth, face.length) },
            { key: 'height', label: 'Height', value: o.height, min: util ? lim.minHeight : 30, max: w.height },
            { key: 'left', label: 'From the left', value: o.offset - o.width / 2 - face.start, min: 0, max: face.length },
            ...(hasSill ? [{ key: 'sill', label: util ? 'From the floor' : 'Sill height', value: o.sill, min: 0, max: w.height }] : []),
        ];
    }

    listen(root, 'change', event => {
        const select = event.target as HTMLSelectElement, selection = getSelection();
        if (select.dataset.roomServiceLabel !== undefined && selection?.kind === 'opening') {
            const label = select.value.trim().slice(0, 80);
            editStudio(r => ({ ...r, openings: r.openings.map(o => o.id === selection.id ? { ...o, label } : o) }));
            refresh(); render(); return;
        }
        if (select.dataset.roomService !== undefined && selection?.kind === 'opening') {
            const status = SERVICE_STATUSES.find(s => s.key === select.value)?.key;
            editStudio(r => ({ ...r, openings: r.openings.map(o => o.id === selection.id ? { ...o, status } : o) }));
            refresh(); render(); return;
        }
    });
    // The room's skirting: on the walls, or none.
    listen(root, 'click', event => {
        const to = (event.target as Element).closest<HTMLElement>('[data-room-skirting]')?.dataset.roomSkirting;
        if (!to || (to === 'none') === !skirtingOf(getStudio())) return;
        editStudio(r => setSkirting(r, to === 'none' ? to : DEFAULT_SKIRTING));
        refresh(); render();
    });
    // How a door opens: one tap on a side or a direction.
    listen(root, 'click', event => {
        const button = (event.target as Element).closest<HTMLElement>('[data-room-door]'), selection = getSelection();
        const key = button?.dataset.roomDoor, value = button?.dataset.value;
        if (!button || selection?.kind !== 'opening') return;
        if (key === 'hinge' && (value === 'left' || value === 'right')) editStudio(r => setDoorOperation(studioCtx, r, selection.id, { hinge: value }));
        if (key === 'swing' && (value === 'in' || value === 'out')) editStudio(r => setDoorOperation(studioCtx, r, selection.id, { swing: value }));
        refresh(); render();
    });
    function render() {
        const list = resize?.active() ? fields() : [];
        const selection = getSelection(), opening = selection?.kind === 'opening' ? getStudio()?.openings.find(o => o.id === selection.id) : undefined;
        const door = opening?.kind === 'door' && view === 'opens' && resize?.active() ? opening : undefined;
        const service = opening && isWallUtility(opening.kind) && view === 'size' ? opening : undefined;
        const wholeRoom = view === 'room' && list.length > 0;
        const shape = JSON.stringify([getSelection(), view, list.map(x => x.key), !!door, !!service]);
        if (root.dataset.shape !== shape) {
            root.dataset.shape = shape;
            root.innerHTML = list.map(x => sizeControlMarkup({ label: x.label, min: x.min, max: x.max, hint: x.hint, hintKey: x.key,
                inputAttributes: { 'data-room-field': x.key, 'aria-label': x.label } })).join('');
            if (service) root.innerHTML += '<label>Installation status<select data-room-service aria-label="Installation status"><option value="">Unconfirmed</option>'
                + SERVICE_STATUSES.map(s => '<option value="' + s.key + '">' + s.label + '</option>').join('') + '</select></label>';
            if (service) root.innerHTML += '<label>Service label<input type="text" maxlength="80" data-room-service-label aria-label="Service label" value="' + esc(service.label ?? '') + '"></label>';
            if (door) root.innerHTML = HANDING.map(([key, label, options]) => '<div class="door-hang" role="group" aria-label="' + label + '"><span>' + label
                + '</span><div class="door-hang-seg">' + options.map(([value, name]) => '<button type="button" data-room-door="' + key + '" data-value="' + value + '">' + name + '</button>').join('')
                + '</div></div>').join('');
            // Over its two sizes, which go when there is none.
            if (wholeRoom) {
                const row = choiceRow('room-skirting', 'Skirting board'), sizes = root.querySelector('[data-room-field="room-skirting-height"]')?.closest('.size-control');
                if (sizes) sizes.insertAdjacentHTML('beforebegin', row); else root.insertAdjacentHTML('beforeend', row);
            }
            if (resize && list.length) {
                mountResizeFields({ dom: { document }, lifetime: { listen }, model: resize.model, history: resize.history, commit: resize.commit,
                    fields: list.map(x => ({ input: root.querySelector<HTMLInputElement>('[data-room-field="' + x.key + '"]')!, axis: x.key })),
                    preview: (input: HTMLInputElement, value: number) => apply(input.dataset.roomField!, value, true), refresh: () => { refresh(); render(); } });
                for (const x of list) bindSizeNumber({ input: root.querySelector<HTMLInputElement>('[data-room-field="' + x.key + '"]')!,
                    lifetime: { listen }, commit: value => apply(x.key, value), finished: render });
            }
        }
        for (const x of list) {
            const input = root.querySelector<HTMLInputElement>('[data-room-field="' + x.key + '"]');
            if (input) { input.min = String(x.min); input.max = String(x.max); if (document.activeElement !== input) input.value = String(round(x.value)); }
            const hint = root.querySelector('[data-room-hint="' + x.key + '"]');
            if (hint) hint.textContent = x.hint ?? '';
        }
        const serviceSelect = root.querySelector<HTMLSelectElement>('[data-room-service]');
        if (serviceSelect) serviceSelect.value = service?.status ?? '';
        if (door) for (const button of root.querySelectorAll<HTMLElement>('[data-room-door]'))
            button.setAttribute('aria-pressed', String(door[button.dataset.roomDoor as 'hinge' | 'swing'] === button.dataset.value));
        if (wholeRoom) syncChoiceRow(root.querySelector<HTMLElement>('[data-room-skirting-row]')!, 'room-skirting', ['board', 'none'], SKIRTING_LABELS, skirtingOf(getStudio()) ? 'board' : 'none');
        if (list.length) syncResizeFields(root);
        rendered?.();
    }

    /** Applies one field; the edit functions validate nothing, editStudio refuses with the reason. */
    function apply(key: string, value: number, preview = false) {
        const s = getSelection();
        if (!Number.isFinite(value)) return;
        const write = preview && resize ? resize.preview : editStudio;
        if (key.startsWith('room-')) {
            const skirting = key === 'room-skirting-height' ? { height: value } : key === 'room-skirting-thickness' ? { thickness: value } : null;
            write(r => {
                if (skirting) return setSkirting(r, skirting);
                const plan = rectangleRoom(r);
                return key === 'room-height' ? setRoomHeight(studioCtx, r, value) : plan ? setInsideLength(studioCtx, r, key === 'room-length' ? plan.along : plan.across, value) : null;
            });
            if (!preview) { refresh(); render(); }
            return;
        }
        if (!s) return;
        const update = (edit: (r: Studio, v: number) => Studio | null) => write(r => alignRoomField(r, s, key, value, edit, valid));
        const piece = selectedPiece(studioCtx, getStudio(), s);
        if (piece) {
            // Any piece: its size; a turnable one, its angle; one along a wall, where it stands from either end.
            const axis = sizeAxes.find(axis => axis === key) as keyof Size | undefined;
            if (axis) editPiece(piece.key, { action: 'size', axis, value }, preview);
            else if (key === 'angle' && piece.capabilities.turnable) editPiece(piece.key, { action: 'turn', angle: value, free: true }, preview);
            else if ((key === 'left' || key === 'right') && piece.mobility === 'along-wall') update((r, v) => placeFromEnd(r, s.id, key, v));
        }
        else if (key.startsWith('b') && (s.kind === 'wall' || s.kind === 'ceiling')) {
            update((r, v) => setBoundaryControlHeight(r, s.kind === 'wall' ? 'wall' : 'ceiling', s.id, Number(key.slice(1)), v));
        }
        else if (s.kind === 'ceiling') {
            if (key === 'outer') update((r, v) => setOuterEdgeHeight(r, s.id, v));
            else if (key === 'depth') update((r, v) => setCeilingDepth(r, s.id, v));
            else update((r, v) => { const k = Number(key.slice(1)), p = r.ceilings?.find(x => x.id === s.id)?.profile[k];
                return p ? moveCeilingPoint(r, s.id, k, p.t, v - (r.ceilings?.find(c => c.id === s.id)?.edgeRise ?? 0)) : null; });
        } else if (s.kind === 'wall') {
            if (key === 'length') {
                const room = getStudio(), targets = room?.walls.filter(w => w.id !== s.id).map(w => ({ v: wallFace(room, w)?.length ?? NaN, label: '' })) ?? [];
                resizeWallLength(s.id, resolveAlignment(value, targets, { tolerance: AUTO_ALIGN_CM })?.v ?? value, preview);
            } else update((r, v) => setWallSize(studioCtx, r, s.id, { [key]: v }));
        } else if (key === 'left' || key === 'right') {
            update((r, v) => {
                const o = r.openings.find(x => x.id === s.id)!, w = r.walls.find(x => x.id === o.wall)!, face = wallFace(r, w);
                if (!face || !wallLine(r, w)) return null;
                return moveOpening(studioCtx, r, s.id, key === 'left' ? face.start + v + o.width / 2 : face.end - v - o.width / 2);
            });
        } else if (key === 'sill' || key === 'top') {
            update((r, v) => {
                const o = r.openings.find(x => x.id === s.id)!, w = r.walls.find(x => x.id === o.wall)!;
                // From the wall's top over the opening: its height on a plain wall, its outline above it on a shaped one.
                return o && w ? moveOpening2D(studioCtx, r, s.id, o.offset, key === 'sill' ? v : wallTopOver(w, { ...o, sill: 0 }) - o.height - v) : null;
            });
        } else update((r, v) => setOpeningSize(studioCtx, r, s.id, { [key]: v }));
        if (!preview) { refresh(); render(); }
    }

    return { root, render, /** Which of the panel's views shows next. */ show: (next: typeof view) => { view = next; } };
}
