import { mountProductPreview } from './product-preview';
import { translate } from '../../../kit/presentation/i18n/language';
import { lengthWithUnit } from '../../../kit/presentation/length-unit-state';
import * as THREE from 'three';
import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import type { ProjectDocument } from '../../../design/domain/project/project';
import { buildFromSpec } from '../../../spec/application/build-from-spec';
import { createSceneDescriber } from '../../../spec/application/describe-scene';
import { createStudio, DEFAULT_STARTING_ROOM, type BuiltInStudioId } from '../../../design/domain/studio/studio-templates';
import { createEditorMapper } from '../../../saving/application/editor-mapper';
import { isUntouchedStart } from '../../../account/application/guest-work';
import type { CameraPose, CameraState } from '../../../view-3d/presentation/camera-types';
import type { LampSetting, LightSetting } from '../../../view-3d/presentation/scene-lighting';
import { roomLighting } from '../../../view-3d/presentation/room-lighting';
import { NAMED_HOURS, REFERENCE_HOUR, clampHour, roomLamp } from '../../../room/domain/lighting/room-light';
import { createDayDial } from './day-dial';
import { createSceneLooks, type SceneLook } from '../../../view-3d/presentation/scene-looks';
import { clockTime, createWardrobeLamps, timeAt, timeOfDay } from '../../../view-3d/presentation/daylight';
import { createAssemblyMotion, type AssemblyPhase } from '../../../view-3d/presentation/assembly-motion';
import { createWorkshopLens } from '../../../view-3d/presentation/workshop-lens';
import { createWelcome, type WardrobeJourney } from './welcome';
import { createReveal, fitSummary } from './reveal';
import { createMoodControl, type Mood } from './mood-control';
import { createWoodSounds } from './wood-sounds';
import { readPreferences, writePreferences } from './preferences';
import type { BuildInBackground } from '../../../spec/presentation/spec-worker-client';
import { countBelongings, spaceSpec, type Belongings, type Space } from './spaces';
import { createStageFraming } from './stage-framing';
import type { ExperienceDocument, ExperienceLifetime } from './lifetime.ports';
import { WIDE_VIEW } from '../../../kit/presentation/panel-over-room';
import type { TrackEvent } from '../../../usage/application/analytics-port';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

export interface ExperiencePorts {
  readonly dom: {
    $(selector: string): HTMLElement; readonly document: ExperienceDocument; readonly host: HTMLElement;
    matchMedia(query: string): { readonly matches: boolean };
  };
  readonly lifetime: ExperienceLifetime;
  readonly resources: {
    readonly scene: THREE.Scene; readonly cam: THREE.PerspectiveCamera; readonly R: THREE.WebGLRenderer; readonly cv: HTMLCanvasElement;
    readonly lighting: { set(setting: LightSetting): void; setLamp(setting: LampSetting | null): void; setBoards(tint: number, exposure: number): void }; readonly frameHooks: Set<(camera: THREE.PerspectiveCamera, dt: number) => boolean>;
    readonly ground?: THREE.Object3D | undefined; readonly aoTexture?: THREE.Texture | undefined;
  };
  readonly renderState: {
    readonly wardrobeGroups: THREE.Object3D[]; readonly sharedGroups: THREE.Object3D[]; readonly pivots: THREE.Object3D[]; readonly buildStamp: number;
  };
  readonly cameraState: CameraState;
  readonly camera: {
    frameWardrobe(options: { instant: boolean }): void;
    applyView(): void; cameraTransition(goal: CameraPose, duration: number): void; frameScene(): void;
    sceneBox(): { x: number; z: number; w: number; d: number; h: number };
    fittedCamera(az: number, el: number, padding: number, bounds: { x: number; z: number; w: number; d: number; h: number; y?: number }): CameraPose;
  };
  scene(): EditorScene;
  /** Shows a design without an undo step (a preview), or puts one in as one undo step, framed whole. */
  readonly design: { preview(project: ProjectDocument): void; replace(project: ProjectDocument): void; snapshot(): string; restore(snapshot: string): void };
  drawings?: (() => void) | undefined;
  autoDesign?: ((cabinetId?: number) => void) | undefined;
  editWardrobe(size: boolean): void;
  closeMenu(): void;
  /** Product analytics: the welcome, the reveal and changes of mood. */
  track?: TrackEvent | undefined;
  welcome?: boolean;
  firstVisit?: ((plan: (flow: WardrobeJourney) => void, force: boolean) => void) | undefined;
  moods?: boolean;
  autoDesignOn?: boolean;
  drawingsOn?: boolean;
  /** What the business offers: the welcome's spec is held to it (B23). */
  readonly offer: import('../../../spec/application/spec-offer').SpecOffer;
  readonly buildInBackground: BuildInBackground;
  /** The business's starting room (B81): untouched, it is nothing yet, as the bedroom is when none is named. */
  readonly startingRoom?: BuiltInStudioId | undefined;
  /** The session's own start in that room, its first piece untouched (`createSessionStart(...).untouched`): nothing yet either. */
  readonly start?: ProjectDocument | undefined;
}

const KNOCKS: Record<AssemblyPhase, 'board' | 'fitting' | 'door'> = { base: 'board', side: 'board', back: 'board', top: 'board', fitting: 'fitting', door: 'door' };

/** The welcome and its moods, built with the studio's items. */
export function createExperience({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createExperience');
  const { describeScene } = createSceneDescriber({ studioCtx });
  const { sceneToProject } = createEditorMapper({ studioCtx });

  /**
   * The editor's experience layer: the welcome that builds a wardrobe from what someone owns, the wardrobe
   * assembling itself, the moods of the scene (living, maquette, workshop; morning to night) and the fit reveal.
   * Everything here draws over the editor and changes how the scene looks, never the design itself, except when
   * the person builds a design, which is one undo step.
   */
  function mountExperience(ports: ExperiencePorts) {
    const moodsOn = ports.moods !== false, welcomeOn = ports.welcome !== false;
    const drawingsOn = ports.drawingsOn ?? !!ports.drawings, autoDesignOn = ports.autoDesignOn ?? !!ports.autoDesign;
    const { dom, lifetime, resources, renderState, cameraState } = ports, doc = dom.document, page = dom.host.ownerDocument, view = page.defaultView;
    const storage = () => { try { return view?.localStorage ?? null; } catch { return null; } };
    const saved = readPreferences(storage);
    const mood: Mood = { look: (['living', 'maquette', 'workshop'].includes(saved.look) ? saved.look : 'living') as SceneLook, // Preferences saved before the day dial name a time (midday, sunset...); the dial keeps an hour.
      hour: clampHour(Number.isFinite(saved.hour) ? saved.hour! : NAMED_HOURS[saved.time] ?? REFERENCE_HOUR), lamp: roomLamp(saved.lamp).id,
      sounds: saved.sounds, apart: 0, flat: false };
    const reduced = () => !!view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const looks = createSceneLooks({ scene: resources.scene, skip: o => o === resources.ground || !!o.userData.make || !!o.userData.backdrop,
      shading: m => !!resources.aoTexture && (m as THREE.MeshBasicMaterial).map === resources.aoTexture,
      version: () => renderState.buildStamp * 1e6 + resources.R.info.memory.geometries });
    const lamps = createWardrobeLamps(studioCtx, resources.scene);
    const lens = createWorkshopLens(resources.scene);
    const sounds = createWoodSounds(view as unknown as { AudioContext?: typeof AudioContext });
    const isDoor = (o: THREE.Object3D) => renderState.pivots.includes(o);
    const assembly = createAssemblyMotion({ isDoor });
    // Panels are docked beside the view from this width, as every editor panel is.
    const docked = dom.matchMedia(WIDE_VIEW);
    const framing = createStageFraming({ resources, cameraState, applyView: () => ports.camera.applyView() });
    lifetime.cleanup(() => { looks.dispose(); lamps.dispose(); lens.dispose(); sounds.dispose(); });
    sounds.setEnabled(mood.sounds);

    /** Applies the mood to the scene: the look, the light of the time of day, the workshop's board and lens. */
    function applyMood(save = true) {
      const time = timeAt(mood.hour), workshop = mood.look === 'workshop';
      relight(true);
      looks.set({ look: mood.look, env: workshop ? 1 : time.env, emissive: workshop ? 1 : time.emissive });
      lens.set({ board: workshop ? 1 : 0, flatten: workshop && mood.flat ? 1 : 0 });
      if (!workshop && mood.apart) { mood.apart = 0; assembly.explode(renderState.wardrobeGroups, 0); }
      dom.host.dataset.look = mood.look;
      if (resources.ground) resources.ground.userData.hideStage = mood.look !== 'living';
      dom.host.dataset.time = workshop ? 'midday' : time.id;
      if (save) writePreferences(storage, { ...readPreferences(storage), look: mood.look, hour: mood.hour, lamp: mood.lamp, sounds: mood.sounds });
      control?.render(); dial?.render();
    }
    const track: TrackEvent = ports.track ?? (() => {});
    /** `commit` false while the sun is dragged: the light follows live; it is saved and counted when let go. */
    function change(next: Partial<Mood>, commit = true) {
      // The light is the living room's: changing it leaves the workshop.
      if ((next.hour !== undefined || next.lamp !== undefined) && mood.look === 'workshop' && next.look === undefined) next = { ...next, look: 'living' };
      if (next.look !== undefined && next.look !== mood.look) track('scene_mood_changed', { setting: 'look', value: next.look });
      if (commit && next.hour !== undefined) track('scene_mood_changed', { setting: 'time', value: clockTime(next.hour) });
      if (next.lamp !== undefined && next.lamp !== mood.lamp) track('scene_mood_changed', { setting: 'lamp', value: next.lamp });
      if (next.sounds !== undefined && next.sounds !== mood.sounds) track('scene_mood_changed', { setting: 'sound', value: String(next.sounds) });
      if (next.flat !== undefined && next.flat !== mood.flat) track('scene_mood_changed', { setting: 'lens', value: next.flat ? 'flat_elevation' : 'perspective' });
      Object.assign(mood, next);
      if (next.sounds !== undefined) sounds.setEnabled(next.sounds);
      if (next.apart !== undefined) { assembly.explode(renderState.wardrobeGroups, next.apart); resources.R.shadowMap.needsUpdate = true; }
      if (next.flat !== undefined || (next.look !== undefined && next.look !== 'workshop' && mood.flat)) elevation(mood.look === 'workshop' && mood.flat);
      if (next.look !== undefined || next.hour !== undefined || next.flat !== undefined || next.lamp !== undefined) applyMood(commit);
      else if (next.sounds !== undefined) writePreferences(storage, { ...readPreferences(storage), sounds: mood.sounds });
    }
    /** Lights the room for the mood: daylight through its windows, its lamp, and how the boards take that light. Cheap
     * when nothing changed; `force` after a change of mood. */
    let lit = '';
    function relight(force = false) {
      const scene = ports.scene(), key = [mood.hour, mood.look, mood.lamp, renderState.buildStamp, JSON.stringify(scene.studio ?? null)].join('|');
      if (!force && key === lit) return;
      lit = key;
      if (mood.look === 'workshop') plainLight(timeAt(mood.hour).light);
      else lightRoom(mood);
    }
    /** A light as it is, with no room round the furniture. */
    function plainLight(light: LightSetting) {
      resources.lighting.set(light); resources.lighting.setLamp(null); resources.lighting.setBoards(0, 1);
    }
    function lightRoom({ hour, lamp }: Pick<Mood, 'hour' | 'lamp'>) {
      const time = timeAt(hour), room = roomLighting({ time, lamp }, ports.scene().studio, ports.camera.sceneBox());
      // A broad front fill keeps the studio's unfiltered sun from drawing a hard
      // rectangle across the back. Rooms retain the actual window direction.
      const light = room.light;
      const soften = !room.window ? Math.max(0, 1 - Math.abs(time.hour - REFERENCE_HOUR) / 4) : 0;
      resources.lighting.set(soften ? {
        ...light, sun: [light.sun[0], light.sun[1] * (1 - .78 * soften)],
        fill: [light.fill[0], light.fill[1] + .38 * soften],
        fillDirection: [1 - 1.37 * soften, .72, 1 + .75 * soften],
      } : light);
      resources.lighting.setLamp(room.lamp); resources.lighting.setBoards(room.boardTint, room.boardExposure);
      resources.R.shadowMap.needsUpdate = true;
    }
    const control = moodsOn ? createMoodControl({ menuAnchor: dom.$('#fitchip'), container: dom.$('#app'), document: doc, lifetime, docked, mood: () => mood,
      change, ...(drawingsOn && ports.drawings ? { drawings: () => ports.drawings!() } : {}), closeMenu: () => ports.closeMenu() }) : null;
    const dial = moodsOn ? createDayDial({ bar: dom.$('#topright'), container: dom.$('#app'), document: doc, lifetime, view, toolbar: () => dom.$('#toolbar'),
      mood: () => mood, change, now: () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; } }) : null;
    lifetime.cleanup(() => { control?.dispose(); dial?.dispose(); });
    const reveal = welcomeOn ? createReveal({ edit: ports.editWardrobe, container: dom.$('#app'), panels: dom.$('#left-panel'), document: doc, lifetime, docked,
      ...(moodsOn ? {
        night: () => { track('fit_reveal_action_clicked', { action: 'see_at_night' }); change({ hour: NAMED_HOURS.night!, look: mood.look === 'workshop' ? 'living' : mood.look }); },
        workshop: () => { track('fit_reveal_action_clicked', { action: 'workshop' }); change({ look: 'workshop' }); },
      } : {}),
      ...(autoDesignOn && ports.autoDesign ? {
        autoDesign: () => {
          track('fit_reveal_action_clicked', { action: 'adjust_layout' });
          const scene = ports.scene();
          const shortage = describeScene(scene).wardrobes.findIndex(wardrobe => Object.values(wardrobe.holds).some(item => item.holds < item.asked));
          ports.autoDesign!(scene.wardrobes[shortage]?.id);
        },
      } : {}),
      ...(drawingsOn && ports.drawings ? {
        drawings: () => { track('fit_reveal_action_clicked', { action: 'view_drawings' }); ports.drawings!(); },
      } : {}) }) : null;
    lifetime.cleanup(() => reveal?.dispose());

    // The welcome: the room previews behind it; Build plans in the background, then the wardrobe assembles.
    let before: string | null = null, shown: EditorScene | null = null, building = false;
    function commit(project: ProjectDocument) {
      if (before !== null) ports.design.restore(before);
      before = shown = null;
      ports.design.replace(project);
    }
    /** The design a space becomes, named in the person's language. */
    const named = (space: Space, belongings?: Belongings) => ({ ...spaceSpec(space, belongings), name: translate(space.name) });
    const welcome = welcomeOn ? createWelcome({
      container: dom.$('#app'), panels: dom.$('#left-panel'), document: doc, lifetime, view: view as (Window & typeof globalThis) | null, docked, track,
      preview(space: Space) {
        before ??= ports.design.snapshot();
        const built = buildFromSpec(spaceSpec(space), 'preview', { offer: ports.offer });
        if (!built.ok) return { error: friendly(built.problems.map(p => p.message)) };
        for (const [i, w] of space.wardrobes.entries()) {
          const actual = built.report.wardrobes[i]!;
          for (const key of ['width', 'height', 'depth'] as const) {
            if (w[key] !== undefined && Math.abs(actual[key] - w[key]!) > .05) {
              return { error: `${key[0]!.toUpperCase()+key.slice(1)} · ${lengthWithUnit(actual[key])} available` };
            }
          }
        }
        ports.design.preview(built.project);
        shown = ports.scene();
        return { sizes: built.report.wardrobes };
      },
      turn(angle) {
        cameraState.camGoal = null;
        cameraState.az += angle;
        ports.camera.applyView();
      },
      async review(space, belongings) {
        const expected = shown;
        const result = await ports.buildInBackground(named(space, belongings), ports.offer);
        if (!expected || expected !== ports.scene() || shown !== expected || !result) {
          return { ok: false, message: 'Your design could not be previewed. Please try again.' };
        }
        if (!result.ok) return { ok: false, message: friendly(result.problems.map(p => p.message)) };
        ports.design.preview(result.project);
        shown = ports.scene();
        if (shown.wardrobes.length === 1) ports.camera.frameWardrobe({ instant: true });
        const fit = fitSummary(result.report);
        track('fit_reveal_shown', { everything_fits: fit.all, placed_count: fit.placed, missing_count: fit.asked - fit.placed });
        return { ok: true, report: result.report, accept: () => commit(result.project) };
      },
      manual(space) {
        const built = buildFromSpec(named(space), 'manual', { offer: ports.offer });
        if (built.ok) { commit(built.project); ports.editWardrobe(false); }
        else if (before !== null) { ports.design.restore(before); before = shown = null; }
      },
      prepare: (space: Space, belongings: Belongings) => { if (countBelongings(belongings)) void ports.buildInBackground(named(space, belongings), ports.offer); },
      async build(space: Space, belongings: Belongings) {
        building = true;
        try {
          const built = await ports.buildInBackground(named(space, belongings), ports.offer);
          if (!built) return { ok: false as const, message: 'The design could not be built here. Try again, or start empty.' };
          if (!built.ok) return { ok: false as const, message: friendly(built.problems.map(p => p.message)) };
          commit(built.project);
          const installed = ports.scene();
          void play().then(() => {
            if (installed !== ports.scene()) return;
            const focused = doc.activeElement as HTMLElement | null, report = describeScene(ports.scene());
            reveal?.show(report);
            const fit = fitSummary(report);
            if (fit.rows.length) track('fit_reveal_shown', { everything_fits: fit.all, placed_count: fit.placed, missing_count: fit.asked - fit.placed });
            // The welcome closed under the keyboard focus: it moves to the reveal.
            if (!focused || focused.closest('.xp-welcome') || focused === dom.host) reveal?.focus();
            if (fit.all) sounds.fits();
          });
          return { ok: true as const };
        } finally { building = false; }
      },
      skip() {
        if (before !== null) ports.design.restore(before);
        before = shown = null;
      },
      layout: (rect, instant) => framing.around(rect, instant),
    }) : null;
    lifetime.cleanup(() => welcome?.dispose());
    const friendly = (messages: string[]) => messages.some(m => /no layout|ask for less/i.test(m))
      ? 'Try a larger space or fewer items.'
      : messages[0] ?? 'The design could not be built.';

    /** Squares the camera to the front of the active wardrobe for an elevation, or goes back to the whole room. */
    function elevation(on: boolean) {
      if (!on) { mood.flat = false; ports.camera.frameScene(); return; }
      const scene = ports.scene(), w = scene.wardrobes.find(c => c.id === scene.activeWardrobe) ?? scene.wardrobes[0];
      if (!w) return;
      const bounds = { x: w.x, z: w.z, w: w.state.w, d: w.state.d, h: w.state.h, y: (w.y ?? 0) + w.state.h / 2 };
      ports.camera.cameraTransition(ports.camera.fittedCamera(w.angle * Math.PI / 180, .02, 1.25, bounds), 900);
    }
    /** Builds the scene's wardrobes in, with a knock for each part landing. */
    function play() {
      if (reduced()) return Promise.resolve();
      dom.host.classList.add('xp-assembling');
      return assembly.play(renderState.wardrobeGroups, { onLand: phase => sounds.knock(KNOCKS[phase]) })
        .finally(() => dom.host.classList.remove('xp-assembling'));
    }
    /** Auto design applied to a wardrobe (a new layout, not an undo or another design): its fittings fly in, once
     * the wardrobe has been rebuilt with them. */
    const layouts = new Map<number, unknown>();
    let waiting: { ids: number[]; seen: number; still: number; frames: number } | null = null;
    function noticeLayouts(scene: EditorScene, fresh: boolean) {
      for (const w of scene.wardrobes) {
        const proposal = w.state.proposal;
        if (!fresh && proposal && layouts.has(w.id) && layouts.get(w.id) !== proposal && !reduced()) {
          waiting = { ids: [...(waiting?.ids ?? []), w.id], seen: renderState.buildStamp, still: 0, frames: 0 };
        }
        layouts.set(w.id, proposal);
      }
      // The fittings fly once the wardrobe has stopped rebuilding (applying a layout can rebuild it more than once).
      if (waiting) {
        if (renderState.buildStamp !== waiting.seen) { waiting.seen = renderState.buildStamp; waiting.still = 0; } else waiting.still++;
        waiting.frames++;
      }
      if (waiting && (waiting.still >= 2 || waiting.frames > 45)) {
        const ids = waiting.ids, groups = renderState.wardrobeGroups.filter(g => ids.includes(g.userData.wardrobe));
        waiting = null;
        if (groups.length && !assembly.busy()) void assembly.play(groups, { seconds: 1.9, phases: ['fitting', 'door'], onLand: phase => sounds.knock(KNOCKS[phase]) });
      }
    }

    let stamp = -1, previous = ports.scene();
    noticeLayouts(previous, true);
    resources.frameHooks.add((camera, dt) => {
      const moved = assembly.frame();
      // A design put in by anyone else (a shared link, an assistant, undo) ends the welcome where it is.
      const now = ports.scene();
      if (now !== previous) { if (welcome?.isOpen() && !building && now !== shown) { before = shown = null; welcome.close(); } previous = now; layouts.clear(); waiting = null; }
      noticeLayouts(now, !layouts.size && now.wardrobes.length > 0);
      if (renderState.buildStamp !== stamp) {
        stamp = renderState.buildStamp;
        const box = ports.camera.sceneBox();
        lens.fit(box.x, box.z, Math.max(box.w, box.d));
        if (mood.apart) { assembly.explode(renderState.wardrobeGroups, mood.apart); resources.R.shadowMap.needsUpdate = true; }
      }
      lamps.sync(now.wardrobes, timeAt(mood.hour).lamps && mood.look !== 'workshop');
      relight();
      looks.frame();
      const focusing = lens.frame(camera, cameraState.tgt, dt, reduced());
      framing.frame(camera, dt);
      // Shadows are redrawn once the parts have landed, not while they fly: a shadow map is costly on phones.
      if (moved && !assembly.busy()) resources.R.shadowMap.needsUpdate = true;
      return moved || assembly.busy() || !!waiting || focusing;
    });
    applyMood(false);

    if (welcome) {
      // The menu offers the welcome again: a new design from what someone owns, which Undo takes back.
      const item = doc.createElement('button');
      item.type = 'button'; item.className = 'mi'; item.setAttribute('role', 'menuitem');
      item.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16M6 20V9l6-5 6 5v11M10 20v-6h4v6"/></svg><span>Plan from what I own</span>';
      dom.$('#fitchip').before(item);
      lifetime.listen(item, 'click', () => { ports.closeMenu(); reveal?.hide(); welcome.open('menu_plan_from_owned'); });
      lifetime.cleanup(() => item.remove());

      // Nothing here yet: no piece, and no room or the starting room untouched (the business's, B81, else the bedroom).
      const fresh = () => {
        const s = ports.scene(), start = ports.start;
        if (start && isUntouchedStart(sceneToProject(start, s), start)) return true;
        return !s.wardrobes.length && (!s.studio || JSON.stringify(s.studio) === JSON.stringify(createStudio(ports.startingRoom ?? DEFAULT_STARTING_ROOM)));
      };
      const params = new URLSearchParams(view?.location.search ?? ''), hash = view?.location.hash ?? '';
      const asked = params.get('welcome'), automated = !!(view?.navigator as Navigator | undefined)?.webdriver;
      // Automated browsers (scripted checks, assistants) drive the editor directly unless they ask for the welcome.
      const linked = /(^|[#&])(design|spec)=/.test(hash), opening = ports.scene();
      // A design link wins: it opens the design it carries, a moment after the editor starts.
      if (!linked && (asked === '1' || asked === 'owned' || (asked !== '0' && !automated && fresh()))) {
        // Mount the start card before the first studio paint. Only the legacy planner
        // needs to wait for the viewport before it can preview a replacement scene.
        if (ports.firstVisit && asked !== 'owned') ports.firstVisit(flow => welcome.open('initial_empty_design', flow), asked === '1');
        else lifetime.frame(() => { if (ports.scene() === opening) welcome.open(); });
      }
    }

    /** Draws the scene as it is (no look, wardrobes together) while `fn` runs: captures for images and previews. */
    function neutral<T>(fn: () => T): T {
      assembly.finish(); assembly.explode(renderState.wardrobeGroups, 0); looks.suspend(); lens.hide(true); lamps.hide(true);
      plainLight(timeOfDay('midday').light);
      try { return fn(); } finally {
        looks.resume(); lens.hide(false); lamps.hide(false);
        relight(true);
        if (mood.apart) assembly.explode(renderState.wardrobeGroups, mood.apart);
      }
    }
    /** The same in the light a room has by day in the editor, whatever hour it shows now: captures for people to look at. */
    function daylight<T>(fn: () => T): T { return neutral(() => { lightRoom({ hour: REFERENCE_HOUR, lamp: 'auto' }); return fn(); }); }
    const pictures = moodsOn ? mountProductPreview(ports, neutral) : null;
    let kept: { snapshot: string; scene: EditorScene } | null = null;
    return {
      playAssembly: play,
      /** Pictures and a 3D file of the design to save; null: the business does not offer them. */
      pictures,
      welcome: () => { if (!welcome) return; reveal?.hide(); welcome.open(); },
      /** The design as it was before the welcome, while the welcome previews spaces over it: what is saved. */
      persisted(): EditorScene | null {
        if (before === null) { kept = null; return null; }
        if (kept?.snapshot !== before) kept = { snapshot: before, scene: JSON.parse(before) as EditorScene };
        return kept.scene;
      },
      neutral, daylight,
    };
  }
  return { mountExperience };
}
