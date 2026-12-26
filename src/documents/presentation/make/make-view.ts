import { inTheWay } from '../../../layout/domain/drawings/obstacles';
import { placePieces } from '../../../layout/domain/room-pieces';
import { drawingInputOf } from '../../../layout/application/scene-input';
import * as THREE from 'three';
import { getDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { pieceCutLayout, type CutLayout } from '../../../build/domain/make-cut-layout';
import { makePiece, type MakePiece } from '../../../build/domain/make-parts';
import { findingHoles } from '../../../build/domain/make-assembly';
import { withDecimalSign } from '../../../kit/presentation/figures';
import { lengthText, lengthWithUnit, onLengthUnitChange } from '../../../kit/presentation/length-unit-state';
import { onLanguageChange } from '../../../kit/presentation/i18n/language';
import { animateMobileSheetClose } from '../../../kit/presentation/mobile-sheet-motion.js';
import { createMake3d, MAKE_LAYER, type MakeLook } from './make-3d';
import { createMakeMarks, type Projector } from './make-marks';
import { mountMakeChrome } from './make-view-chrome';
import { partDetail, pieceTabs } from './make-panel';
import { createMakeGate } from './make-gate';
import { buildsLying } from './assembly-plan-text';
import { type PanelTab } from './make-panel-tabs';
import { createMakePlayer } from './make-player';
import { createStudioController, noopStudioController } from './assembly-studio-controller';
import { bindMakeInput } from './make-input';
import { paxReference, paxShots } from './pax-assembly-studio';
import { planShots, type Pose } from './make-director';
import type { MakeViewPorts } from './make-view.ports';
import type { MakeExit } from '../../../usage/domain/analytics-events';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { picturesFor } from './make-pictures'; // the saved drawings' step pictures, photographed from the film
import { WIDE_VIEW } from '../../../kit/presentation/panel-over-room';

const GLIDE = .9, BAND_KEY = 'furnidraw.make.band';
/** What the page of all parts is called beside the room, as the line in Make that opens it. */
const ALL_PARTS = 'Parts and cutting list';
/** How far round from the front the camera turns to face a hole in a side face: most of a quarter turn (radians). */
const FACE_TURN = 1.2;
/** How much of the part shows round a finding's holes when it is framed: centimetres either way. */
const RING_ROOM = 20;
type View = 'iso' | 'front' | 'side' | 'top';

/**
 * Make: the selected wardrobe or cabinet taken down to its parts, inside the editor. Its boards replace the room in
 * the editor's own view (the editor's camera, gestures and light), measurements are written over them, the bottom
 * toolbar holds Make's tools, and a part's sizes and drawing open in the editor's own panel.
 */
export function createMakeView(studioCtx: StudioContext, ports: MakeViewPorts) {
  requireStudioCtx(studioCtx, 'createMakeView');
  const material = (id: string) => { try { return getDecor(studioCtx, id).name; } catch { return ''; } };
  const { dom, lifetime, resources } = ports, doc = dom.document;
  const { marksSvg } = createMakeMarks({ studioCtx });
  type Target = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  const listen = lifetime.listen as (target: Target, event: string, handler: (e: Event) => void, options?: boolean | AddEventListenerOptions) => void;
  const app = dom.$('#app'), view = dom.$('#view');
  const desktop = dom.matchMedia(WIDE_VIEW), reducedMotion = dom.matchMedia('(prefers-reduced-motion: reduce)');
  const make3d = createMake3d(studioCtx, resources, resources.scene);
  const { overlay, panel, page } = mountMakeChrome({ doc, lifetime, app, panels: dom.$('#left-panel'), view, desktop, back: () => back(), close: () => hidePanel() });

  const st = { piece: null as MakePiece | null, pose: { x: 0, y: 0, z: 0, angle: 0 }, look: 'lines' as MakeLook, apartOn: false, apart: 0, openOn: false, open: 0,
    solidFronts: false, measures: true, numbers: false, from: 'iso' as View, selected: null as number | null, panel: 'closed' as 'closed' | 'list' | 'part', marks: '',
    id: -1, tab: 'parts' as PanelTab, cut: null as CutLayout | null, building: null as ReadonlySet<number> | null, filming: false, studio: false, explore: false,
    // The film's camera: following the director's shots, and gliding back to them after the person has looked around.
    follow: true, shots: null as ((t: number) => Pose) | null, shotsFor: '', glide: null as { from: Pose; left: number } | null };
  /** What the panel shows: all parts, or a page of one part or of what to fix. `list`: how far all parts were scrolled where such
   * a page came over them; null: it came over Make itself. */
  let showing: 'list' | 'page' | null = null, list: number | null = null;
  const player = createMakePlayer();
  let makeTime = 0;
  function useReference(kit?: number) {
    const original = st.piece!, reference = kit === undefined ? null : paxReference(original, kit);
    if (reference) makeTime = player.time;
    const displayed = reference ?? original;
    player.load(displayed, -st.pose.y, !reference && buildsLying(original, ports.scene()));
    player.seek(reference ? 0 : makeTime); make3d.show(displayed, st.pose, roomSolids(drawingInputOf(ports.scene())));
  }
  const allowAssembly = ports.assembly !== false, allowDrawings = ports.drawings !== false, allowDesignCheck = ports.designCheck !== false;
  const { studio, enterStudio, leaveStudio, inspect, stageForPart, studioAction, historyChanged, fittedCamera: studioCamera, filmFacts } = allowAssembly
    ? createStudioController(studioCtx, { st, player, make3d, app, view, ports, reducedMotion, hidePanel, showPanel, filming, paper, showFilm, followFrom,
      length: cm => length(cm), material: id => material(id), mayAssemble: () => gate.passes('assembly'), useReference })
    : noopStudioController(ports.camera.fittedCamera);
  // What leaves Make passes the gate: Assembly and the paper only for a piece that can be built (make-gate.ts).
  const gate = createMakeGate(studioCtx, { ports, piece: () => st.piece ? { piece: st.piece, id: st.id } : null, rebuild: () => rebuild(), assemble: () => enterStudio(undefined, true, 'gate_retry'),
    showList: () => { make3d.ring(null); st.selected = null; make3d.setSelected(null); showPanel('list'); pressed(); } });
  let band: number | 'catalog' = (() => {
    try {
      const saved = globalThis.localStorage?.getItem(BAND_KEY);
      if (saved === null || saved === undefined || saved === 'catalog') return 'catalog';
      const parsed = Number(saved);
      return Number.isFinite(parsed) ? parsed : 'catalog';
    } catch { return 'catalog'; }
  })();
  const length = (cm: number) => withDecimalSign(lengthText(cm));
  const raycaster = new THREE.Raycaster(), local = new THREE.Vector3();

  /** A point of the piece (centimetres from its left face, floor and back) where the editor's camera shows it. */
  function projector(): Projector {
    const piece = st.piece!, w = view.clientWidth, h = view.clientHeight;
    // The camera in the piece's frame, to tell which way each measured plane faces it.
    const eye = make3d.group.worldToLocal(resources.cam.position.clone()).add(new THREE.Vector3(piece.size.w / 2, 0, piece.size.d / 2));
    const pr: Projector = p => {
      local.set(p[0] - piece.size.w / 2, p[1], p[2] - piece.size.d / 2).applyMatrix4(make3d.group.matrixWorld).project(resources.cam);
      return local.z > 1 || local.z < -1 ? false : [(local.x + 1) / 2 * w, (1 - local.y) / 2 * h];
    };
    pr.facing = (at, n) => {
      const dx = eye.x - at[0], dy = eye.y - at[1], dz = eye.z - at[2], l = Math.hypot(dx, dy, dz) || 1;
      return (dx * n[0] + dy * n[1] + dz * n[2]) / l;
    };
    return pr;
  }
  /** Runs every frame while Make is open, after the camera has moved: eases the piece apart, and rewrites the marks
   * when the view, the size or what is shown has changed. Answers whether any of it goes on moving. */
  function frame(camera: THREE.PerspectiveCamera, dt: number) { if (!st.piece) return false;
    const reduce = reducedMotion.matches;
    const ease = (now: number, goal: number, rate: number) => reduce || Math.abs(goal - now) < .01 ? goal : now + (goal - now) * (1 - Math.exp(-dt * rate));
    if (st.apart !== (st.apartOn ? 1 : 0)) { st.apart = ease(st.apart, st.apartOn ? 1 : 0, 9); make3d.setApart(st.apart); }
    if (st.open !== (st.openOn ? 1 : 0)) { st.open = ease(st.open, st.openOn ? 1 : 0, 6); make3d.setOpen(st.open); }
    if (st.filming) {
      const size = `${view.clientWidth}x${view.clientHeight}x${panel.classList.contains('show')}`;
      if (size !== st.shotsFor) { plan(); st.shotsFor = size; if (st.follow) followFrom(ports.camera.camNow()); }
      if (st.glide) st.glide.left -= reduce ? GLIDE : dt;
      if (player.advance(dt) || st.glide) showFilm();
      if (st.glide && st.glide.left <= 0) st.glide = null;
      studio.update(player.piece!, player, st.explore);
    }
    camera.updateMatrixWorld(); make3d.updateVisibility(camera);
    const w = view.clientWidth, h = view.clientHeight;
    make3d.setResolution(w, h);
    const key = camera.matrixWorld.elements.map(v => v.toFixed(2)).join() + camera.projectionMatrix.elements.slice(8, 10).map(v => v.toFixed(4)).join()
      + [w, h, st.apart.toFixed(3), st.open.toFixed(3), st.selected, st.measures, st.numbers, st.solidFronts, length(100.5), [...st.building ?? []].join(':'), st.filming ? player.time.toFixed(2) : ''].join();
    if (key === st.marks) return false;
    st.marks = key;
    overlay.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const shown = { ...st, open: st.open > .02 ? st.open : 0, fixing: st.filming ? player.fixing() : null, adjusting: st.filming ? player.adjusting()?.gaps ?? null : null };
    overlay.innerHTML = marksSvg(st.piece, shown, projector(), b => make3d.offsetOf(b), length, { w, h }, undefined, lengthWithUnit);
    return true;
  }

  function renderPanel() {
    if (!st.piece || st.panel === 'closed') return;
    const part = st.piece.parts.find(p => p.n === st.selected), showPart = st.panel === 'part' && !!part, gated = !showPart && !!gate.shut;
    const title = showPart ? `${part!.n} · ${part!.name}` : gated ? 'Fix first' : null, body = panel.querySelector('.make-body')!;
    panel.querySelector('.make-title')!.textContent = title ?? 'Parts';
    panel.querySelector<HTMLElement>('.make-back')!.hidden = title === null;
    const next = title === null ? 'list' : 'page', turned = desktop.matches && next !== showing;
    if (turned && next === 'page') list = showing === 'list' ? panel.scrollTop : null;
    showing = next;
    page.show(title ?? ALL_PARTS, title !== null && list !== null ? ALL_PARTS : undefined);
    const fill = (markup: string) => { body.innerHTML = markup; if (turned) panel.scrollTop = next === 'list' ? list ?? 0 : 0; };
    if (gated) { fill(gate.markup(st.piece, allowDesignCheck)); filming(); return; }
    const piece = st.piece, shown = { piece, studioCtx, selected: st.selected, band, length, material: (id: string) => material(id), tab: st.tab, player,
      cut: () => st.cut ??= pieceCutLayout(studioCtx, piece, band), estimate: () => ports.estimate?.(st.id) ?? [],
      assembly: allowAssembly, drawings: allowDrawings, designCheck: allowDesignCheck, ...(ports.offeredMethods ? { methods: ports.offeredMethods } : {}) };
    fill(showPart ? partDetail(shown) : pieceTabs(shown));
    filming();
  }
  /** Studio presents the existing assembly film; leaving it restores the technical view. */
  function filming() {
    const on = !!st.piece && st.studio;
    if (on === st.filming) { if (on) showFilm(); return; }
    st.filming = on;
    if (on) {
      Object.assign(st, { apartOn: false, apart: 0, openOn: false, open: 0, follow: true, shotsFor: '' });
      make3d.setApart(0); make3d.setOpen(0);
      plan();
      followFrom(ports.camera.camNow());
      showFilm();
    } else {
      player.pause();
      make3d.setFilm(null); make3d.ring(null);
      st.building = null; st.marks = '';
    }
    pressed();
  }
  /** Shows the film at the player's time: the piece, the part numbers it puts in, the director's shot (gliding into
   * it from where the person left the camera), and the player's controls. */
  function showFilm() {
    if (!st.piece || !st.filming) return;
    make3d.setFilm(player.film()); make3d.ring(player.fixing()?.holes ?? null);
    resources.R.shadowMap.needsUpdate = true;
    st.building = player.building();
    if (st.follow && st.shots) {
      const pose = st.shots(player.time); // the film the user plays is directed: its shots keep their distance
      ports.camera.cameraTransition(st.glide ? ports.camera.cameraSample(st.glide.from, pose, 1 - Math.max(0, st.glide.left) / GLIDE) : pose, 0, true);
    }
    studio.update(player.piece!, player, st.explore);
  }
  /** The director's shots for the piece where it stands, fitted to the view as it is now. */
  function plan() {
    const tl = player.timeline;
    if (!st.piece || !tl) return;
    make3d.group.updateMatrixWorld(true);
    const camera = {
      cameraSample: ports.camera.cameraSample,
      fittedCamera(az: number, el: number, padding: number, box: Parameters<typeof ports.camera.fittedCamera>[3]) {
        return st.studio && box ? studioCamera(az, el, padding, box) : ports.camera.fittedCamera(az, el, padding, box);
      },
    };
    const angle = st.pose.angle * Math.PI / 180, world = (p: THREE.Vector3) => make3d.group.localToWorld(p), pax = player.piece?.pax;
    st.shots = pax ? paxShots(camera, pax, tl, world, angle) : planShots(camera, st.piece, tl, player.staged, world, angle);
  }
  function followFrom(from: Pose) { st.follow = true; st.glide = { from: { ...from }, left: GLIDE }; }
  function showPanel(mode: 'list' | 'part') {
    if (st.panel === 'closed') { showing = null; list = null; }
    st.panel = mode; ports.note?.({ kind: 'panel', mode, tab: st.tab });
    renderPanel();
    panel.dataset.sheetPosition = 'expanded';
    if (!panel.classList.contains('show')) panel.classList.add('show');
  }
  function hidePanel() {
    if (panel.classList.contains('show')) { animateMobileSheetClose(panel); panel.classList.remove('show'); }
    st.panel = 'closed'; gate.clear();
    filming();
    pressed();
  }
  /** From a part or from what to fix to the list of all parts. */
  function toList() { st.selected = null; gate.clear(); make3d.ring(null); make3d.setSelected(null); showPanel('list'); }
  /** One step back, beside the room: to all parts where one came from there, else to Make. */
  function back() {
    const part = st.selected;
    if (showing === 'page' && list !== null) { toList(); panel.querySelector<HTMLElement>(`[data-n="${part}"]`)?.focus({ preventScroll: true }); }
    else select(null);
  }
  function select(n: number | null, via?: 'canvas' | 'list' | 'step' | 'finding') {
    if (n !== null && via) ports.note?.(st.studio ? { kind: 'studio', action: 'part', value: n } : { kind: 'pick', part: n, via });
    if (st.studio) { inspect(n); return; }
    make3d.ring(null);
    st.selected = n;
    make3d.setSelected(n);
    if (n === null) hidePanel(); else showPanel('part');
    pressed();
  }
  /** A drilling finding: its part picked, the holes it is about ringed, and framed close round them from their side. */
  function showFinding(k: number) {
    const piece = st.piece, f = piece?.findings[k], part = f && piece.parts.find(p => p.ids.includes(f.board));
    if (!piece || !f || !part) return;
    ports.note?.({ kind: 'finding' });
    select(part.n, 'finding');
    const rings = findingHoles(piece.boards, piece.holes, f), hole = piece.holes[rings[0] ?? -1];
    make3d.ring(rings);
    const box = make3d.ringExtent(RING_ROOM) ?? make3d.currentExtent(part.n), centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), now = ports.camera.camNow();
    // A hole in a side face is seen from that side, half turned; one in a top face from above; one in the front as it is.
    const turn = st.pose.angle * Math.PI / 180, az = hole?.axis === 0 ? turn + FACE_TURN * hole.sign : now.az, el = hole?.axis === 1 ? 1 : now.el;
    ports.camera.frameBox({ x: centre.x, z: centre.z, w: size.x, d: size.z, h: size.y, y: centre.y }, az, el, 1.3);
  }
  function step(by: number) {
    if (!st.piece) return;
    const parts = st.piece.parts, at = parts.findIndex(p => p.n === st.selected);
    select(parts[(at + by + parts.length) % parts.length]!.n, 'step');
  }
  /** Marks Make's tools as on or off, in the bottom toolbar and in the left bar. */
  function pressed() {
    const set = (key: string, on: boolean) => { for (const button of app.querySelectorAll(`[data-action="${key}"],[data-tool="${key}"]`)) button.setAttribute('aria-pressed', String(on)); };
    set('make-apart', st.apartOn); set('make-open', st.openOn); set('make-fronts', st.solidFronts); set('make-measures', st.measures); set('make-parts', st.panel !== 'closed'); set('make-numbers', st.numbers);
    for (const look of ['material', 'lines', 'xray'] satisfies MakeLook[]) set('look-' + look, st.look === look);
    for (const from of ['iso', 'front', 'side', 'top'] satisfies View[]) set('view-' + from, st.from === from);
  }
  /** Squares the editor's camera on the piece: from the front, the side or above; 3D is the editor's own framing. */
  function look(at: View) {
    if (!st.piece) return;
    st.from = at;
    if (at === 'iso') { ports.camera.frameWardrobe(); return; }
    const angle = st.pose.angle * Math.PI / 180;
    ports.camera.frameBox(bounds(), angle + (at === 'side' ? Math.PI / 2 : 0), at === 'top' ? 1.35 : 0, 1.12);
  }
  /** The room the piece takes, assembled or taken apart (its boards spread out `apart` far). */
  function bounds(apart = st.apartOn ? 1 : 0) {
    const box = make3d.extent(apart), centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    return { x: centre.x, z: centre.z, w: size.x, d: size.z, h: size.y, y: centre.y };
  }

  /** In the Lines look the view is a sheet of paper, the editor's panel colour, the boards drawn in its ink; any other
   * look, or leaving Make, gives the editor's own backdrop back. */
  function paper(on: boolean) {
    const css = getComputedStyle(view), sheet = css.getPropertyValue('--panel').trim() || '#fbfbf8', ink = css.getPropertyValue('--ink').trim() || '#1a1a1a';
    make3d.setPaper(sheet, ink);
    if (on && st.look === 'lines') resources.R.setClearColor(sheet, 1);
    else resources.R.setClearColor(css.getPropertyValue('--scene').trim() || '#dce6ee', 0);
  }
  /** The piece with this id taken apart, from the design as it is now. */
  function pieceOf(id: number) {
    const s = ports.scene(), cabinet = s.wardrobes.find(c => c.id === id);
    const input = drawingInputOf(s);
    return { cabinet, piece: cabinet ? makePiece(studioCtx, input, cabinet.id) : null, input };
  }
  const roomSolids = (input: ReturnType<typeof drawingInputOf>) => inTheWay(studioCtx, 'front', input.studio, placePieces(studioCtx, input));
  /** Takes the active piece apart; its list of parts then opens on `tab`. */
  function open() {
    const { cabinet, piece, input } = pieceOf(ports.scene().activeWardrobe);
    if (!piece || !cabinet) { ports.toast('Select a wardrobe or cabinet to make'); return; }
    ports.closePanels();
    Object.assign(st, { piece, pose: { x: cabinet.x, y: cabinet.y || 0, z: cabinet.z, angle: cabinet.angle }, apartOn: false, apart: 0, selected: null, marks: '',
      id: cabinet.id, tab: 'parts', cut: null, openOn: false, open: 0, filming: false, from: 'iso' });
    player.load(piece, -(cabinet.y || 0), buildsLying(piece, ports.scene())); player.seek(0);
    make3d.show(piece, st.pose, roomSolids(input));
    make3d.setLook(st.look);
    make3d.setSolidFronts(st.solidFronts);
    paper(true);
    resources.scene.traverse(o => { if ((o as THREE.Light).isLight) o.layers.enable(MAKE_LAYER); });
    resources.cam.layers.set(MAKE_LAYER);
    resources.frameHooks.add(frame);
    app.classList.add('make-on');
    ports.refreshToolbar();
    pressed(); ports.note?.({ kind: 'opened', parts: piece.parts.length, findings: piece.findings.length });
  }
  function close(exit: MakeExit = 'editor_closed') {
    if (!st.piece) return;
    if (st.studio) leaveStudio(true, 'make_closed');
    ports.note?.({ kind: 'closed', exit });
    hidePanel();
    resources.frameHooks.delete(frame);
    resources.cam.layers.set(0);
    resources.R.shadowMap.needsUpdate = true;
    make3d.hide();
    paper(false);
    overlay.innerHTML = '';
    app.classList.remove('make-on');
    Object.assign(st, { piece: null, selected: null, marks: '', cut: null });
    ports.refreshToolbar();
  }
  /** A tool from the bottom toolbar or its View menu. */
  function act(key: string) {
    if (!st.piece) return;
    if (key === 'make-done') { close('done'); return; }
    ports.note?.({ kind: 'tool', key });
    if (key === 'make-assembly') { if (allowAssembly) enterStudio(); return; }
    if (key === 'make-apart') st.apartOn = !st.apartOn;
    else if (key === 'make-fronts') { st.solidFronts = !st.solidFronts; make3d.setSolidFronts(st.solidFronts); }
    else if (key === 'make-measures') st.measures = !st.measures;
    else if (key === 'make-numbers') st.numbers = !st.numbers;
    else if (key === 'make-open') st.openOn = !st.openOn;
    else if (key === 'make-parts') { if (st.panel === 'closed') showPanel(st.selected === null ? 'list' : 'part'); else hidePanel(); }
    else if (key.startsWith('look-')) { st.look = key.slice(5) as MakeLook; make3d.setLook(st.look); paper(true); }
    else if (key.startsWith('view-')) look(key.slice(5) as View);
    st.marks = '';
    pressed();
  }
  /** A tap on the canvas while Make is open: the part under it, or nothing. */
  function pick(e: { clientX: number; clientY: number }) {
    if (!st.piece) return;
    if (st.studio && !st.explore) { studio.wake(); return; }
    const r = resources.cv.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), resources.cam);
    select(make3d.pick(raycaster), 'canvas');
  }

  listen(panel, 'click', e => {
    const t = e.target as Element, row = t.closest<HTMLElement>('[data-n]'), bandButton = t.closest<HTMLElement>('[data-band]'), stepBy = t.closest<HTMLElement>('[data-step]');
    if (t.closest('[data-pax-assembly]') && allowAssembly) enterStudio(undefined, true, 'panel', Number(panel.querySelector<HTMLSelectElement>('[data-pax-size]')!.value));
    else if (t.closest('[data-assembly]') && allowAssembly) enterStudio(undefined, true, 'panel');
    else if (t.closest<HTMLElement>('[data-assembly-part]') && allowAssembly) enterStudio(stageForPart(Number(t.closest<HTMLElement>('[data-assembly-part]')!.dataset.assemblyPart)), true, 'part');
    else if (t.closest<HTMLElement>('[data-hardware]') && allowAssembly) {
      const row = t.closest<HTMLElement>('[data-hardware]')!;
      const index = st.piece?.fittings.findIndex(f => f.kind === row.dataset.hardware && (f.size ?? '') === row.dataset.size) ?? -1;
      const stages = st.piece?.steps.map((step, k) => ({ step, k })).filter(({ step }) => step.items.some(i => { const f = st.piece!.fittings[i]!; return f.kind === row.dataset.hardware && (f.size ?? '') === row.dataset.size; })) ?? [];
      ports.note?.({ kind: 'hardware' }); if (index >= 0) enterStudio(stages.find(({ k }) => k >= player.head.step)?.k ?? stages[0]?.k, true, 'hardware');
    } else if (t.closest('.make-close')) hidePanel();
    else if (gate.click(t)) { /* the closed gate's own buttons */ }
    else if (t.closest('.make-back')) toList();
    else if (t.closest<HTMLElement>('[data-finding]')) showFinding(Number(t.closest<HTMLElement>('[data-finding]')!.dataset.finding));
    else if (row) select(Number(row.dataset.n), 'list');
    else if (bandButton) {
      st.cut = null;
      const raw = bandButton.dataset.band;
      band = raw === 'catalog' ? 'catalog' : Number(raw);
      try { globalThis.localStorage?.setItem(BAND_KEY, String(band)); } catch { /* private window */ }
      renderPanel(); ports.note?.({ kind: 'construction', setting: 'edge_band_mm', value: String(band) });
    }
    else if (stepBy) step(Number(stepBy.dataset.step));
    else if (t.closest('[data-set],[data-price]')) {
      const price = !!t.closest('[data-price]');
      if ((price && !allowDesignCheck) || (!price && !allowDrawings)) return;
      ports.note?.({ kind: price ? 'price' : 'drawings' });
      if (price) ports.openPrice?.(); else ports.openDrawings?.();
    }
    else if (t.closest<HTMLElement>('[data-tab]')) { st.tab = t.closest<HTMLElement>('[data-tab]')!.dataset.tab as PanelTab; renderPanel(); ports.note?.({ kind: 'tab', tab: st.tab }); }
    else if (t.closest<HTMLElement>('[data-save]')) {
      const saveKind = t.closest<HTMLElement>('[data-save]')!.dataset.save as 'pdf' | 'csv' | 'parts' | 'dxf' | 'mpr' | 'cix' | 'job-csv';
      if (saveKind !== 'parts' && !allowDrawings) return;
      const piece = st.piece!;
      const shots = () => picturesFor(piece, player, { renderer: resources.R, scene: resources.scene, layer: MAKE_LAYER, document: doc, make3d, camera: ports.camera },
        st.pose, { look: st.look, filming: st.filming, paper: () => paper(st.filming), size: [view.clientWidth, view.clientHeight] });
      void gate.save(saveKind, view.ownerDocument, band, id => material(id), () => st.cut ??= pieceCutLayout(studioCtx, piece, band), shots);
    }
  });
  /** After a construction change or a method chosen: the piece taken apart again. */
  const changed = (done: boolean) => { if (!done) return false; if (gate.shut) gate.passes(gate.shut.wanted); rebuild(); return true; };
  const construct = (change: Parameters<MakeViewPorts['setConstruction']>[1]) => !!st.piece && changed(ports.setConstruction(st.id, change));
  const chooseMethod = (family: string, method: string) => !!st.piece && changed(!!ports.setMethod?.(st.id, family, method));
  /** Takes the piece apart again from the design as it is now, keeping the view, the tab and the part picked. */
  function rebuild() {
    const { piece, input } = pieceOf(st.id);
    if (!piece) { close('piece_gone'); return; }
    const selected = st.selected !== null && piece.parts.some(p => p.n === st.selected) ? st.selected : null;
    Object.assign(st, { piece, cut: null, marks: '', shotsFor: '' });
    player.load(piece, -st.pose.y, buildsLying(piece, ports.scene()));
    make3d.show(piece, st.pose, roomSolids(input));
    make3d.setLook(st.look); make3d.setSolidFronts(st.solidFronts); make3d.setApart(st.apart); make3d.setOpen(st.open); make3d.setSelected(selected);
    st.selected = selected;
    renderPanel();
  }
  lifetime.observe(new MutationObserver(() => { if (st.panel !== 'closed' && !panel.classList.contains('show')) { st.panel = 'closed'; filming(); pressed(); } }),
    panel, { attributes: true, attributeFilter: ['class'] });
  bindMakeInput({ dom, lifetime, resources, app, panel, st, player, studio, showFilm, studioAction, select, step, leaveStudio, close, historyChanged, construct, chooseMethod,
    note: n => ports.note?.(n), film: filmFacts });
  listen(dom.$('#view-modes'), 'click', () => close('view_mode'), true); // Changing between Studio and Furniture leaves Make.
  lifetime.cleanup(onLengthUnitChange(() => { st.marks = ''; renderPanel(); }));
  lifetime.cleanup(onLanguageChange(() => { st.marks = ''; }));
  lifetime.cleanup(() => { close(); make3d.dispose(); overlay.remove(); panel.remove(); studio.root?.remove(); });
  return { open, close, act, pick, get active() { return !!st.piece; } };
}
