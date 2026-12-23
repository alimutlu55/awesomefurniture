import * as THREE from 'three';
import { LIGHT_UNITS } from './three-compat';
import type { LightSetting } from './scene-lighting';
import { MIDDAY_LIGHT } from './scene-lighting';
import { drawnSettings } from '../../domain/design/design-settings';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { isKitchen } from '../../domain/furniture/furniture';
import type { EditorCabinet } from '../../application/projects/editor-scene';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** A time of day: the room's light, how much the surroundings light the surfaces (`env`) and how bright glowing
 * glass is (`emissive`), and whether the wardrobes' own lights are on. */
export interface TimeOfDay {
  readonly id: string; readonly name: string; readonly hint: string;
  readonly light: LightSetting; readonly env: number; readonly emissive: number; readonly lamps: boolean;
}

/** The times of day, in the order of the day. The first is the editor's own light. */
export const TIMES_OF_DAY = [
  { id: 'midday', name: 'Midday', hint: 'Soft daylight, true colours', light: MIDDAY_LIGHT, env: 1, emissive: 1, lamps: false },
  {
    id: 'morning', name: 'Morning', hint: 'Cool, clear light from the left', env: .95, emissive: 1, lamps: false,
    light: { direction: [-2.8, 1.45, 1.5], sun: [0xfff6ec, 1.25], sky: [0xe7efff, 0x6d6658, .26], fill: [0xd6e2ff, .32], ambient: [0xf2f6ff, .07] },
  },
  {
    id: 'golden', name: 'Sunset', hint: 'Low, warm sun and long shadows', env: .62, emissive: .8, lamps: false,
    light: { direction: [2.6, .78, 1.9], sun: [0xffa860, 1.75], sky: [0xffd2a6, 0x51372a, .24], fill: [0x8592cc, .16], ambient: [0xffe2c8, .05] },
  },
  {
    id: 'night', name: 'Night', hint: 'Lights on inside the wardrobe', env: .1, emissive: .06, lamps: true,
    light: { direction: [1.2, 2.4, 1.4], sun: [0x9fb6ff, .14], sky: [0x334674, 0x0f0c0a, .2], fill: [0x6a78a8, .1], ambient: [0x1c2442, .08] },
  },
] as const satisfies readonly TimeOfDay[];
export type TimeOfDayId = typeof TIMES_OF_DAY[number]['id'];
export const timeOfDay = (id: string): TimeOfDay => (TIMES_OF_DAY as readonly TimeOfDay[]).find(t => t.id === id) ?? TIMES_OF_DAY[0];

/** A moment of the day dial: the time of day at `hour`, blended from TIMES_OF_DAY. */
export interface HourOfDay extends TimeOfDay { readonly hour: number }
const mixColour = (a: number, b: number, t: number) => {
  const c = (x: number, s: number) => (x >> s) & 255, m = (s: number) => Math.round(c(a, s) + (c(b, s) - c(a, s)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const pair = (a: readonly [number, number], b: readonly [number, number], t: number) => [mixColour(a[0], b[0], t), lerp(a[1], b[1], t)] as const;
/** Two lights blended, `t` towards the second: colours in sRGB, strengths and the sun's direction linearly. */
export function mixLight(a: LightSetting, b: LightSetting, t: number): LightSetting {
  return {
    direction: [lerp(a.direction[0], b.direction[0], t), lerp(a.direction[1], b.direction[1], t), lerp(a.direction[2], b.direction[2], t)],
    sun: pair(a.sun, b.sun, t), fill: pair(a.fill, b.fill, t), ambient: pair(a.ambient, b.ambient, t),
    sky: [mixColour(a.sky[0], b.sky[0], t), mixColour(a.sky[1], b.sky[1], t), lerp(a.sky[2], b.sky[2], t)],
  };
}
const [MIDDAY, MORNING, GOLDEN, NIGHT] = TIMES_OF_DAY as readonly TimeOfDay[] as [TimeOfDay, TimeOfDay, TimeOfDay, TimeOfDay];
const blend = (a: TimeOfDay, b: TimeOfDay, t: number) => ({ light: mixLight(a.light, b.light, t), env: lerp(a.env, b.env, t), emissive: lerp(a.emissive, b.emissive, t) });
/** The day's lights at their hours: dawn and dusk are halfway to night, the afternoon on its way to sunset. */
const DAY_KEYS: readonly (readonly [number, Pick<TimeOfDay, 'light' | 'env' | 'emissive'>])[] = [
  [6, blend(MORNING, NIGHT, .45)], [8.5, MORNING], [12.5, MIDDAY], [16, blend(MIDDAY, GOLDEN, .35)], [19, GOLDEN],
  [20.5, blend(GOLDEN, NIGHT, .6)], [22, NIGHT], [23, NIGHT],
];
/** The hour as the dial shows it, 24-hour clock: 19.75 is 19:45. */
export const clockTime = (hour: number) => `${Math.floor(hour)}:${String(Math.round((hour % 1) * 60) % 60).padStart(2, '0')}`;
/** The time of day at any hour of the dial (6 to 23), blended between its neighbours. Its `id` is the nearest named time,
 * for what follows a named time (the backdrop, the wardrobes' own lights at night). Pure. */
export function timeAt(hour: number): HourOfDay {
  const h = Math.min(23, Math.max(6, Number.isFinite(hour) ? hour : 12.5)), after = DAY_KEYS.findIndex(([k]) => k > h), i = after < 0 ? DAY_KEYS.length - 1 : Math.max(0, after - 1);
  const [h0, a] = DAY_KEYS[i]!, [h1, b] = DAY_KEYS[Math.min(i + 1, DAY_KEYS.length - 1)]!, t = h1 > h0 ? Math.min(1, Math.max(0, (h - h0) / (h1 - h0))) : 0;
  const id = h >= 20.5 ? 'night' : h >= 17.5 ? 'golden' : h < 10.5 ? 'morning' : 'midday';
  return { id, name: clockTime(h), hint: '', hour: h, light: t ? mixLight(a.light, b.light, t) : a.light, env: lerp(a.env, b.env, t),
    emissive: lerp(a.emissive, b.emissive, t), lamps: h >= 20.5 };
}

/** Where a piece's lamps stand, under the studio's items. */
export function createDaylight({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDaylight');

  /** Where a wardrobe's lights go: one warm strip under the top of each section, at the front. Centimetres, in the
   * wardrobe's own frame (x across from its middle, y up from its foot, z out from its middle). Pure. */
  function lampSpots(cabinet: Pick<EditorCabinet, 'state'>): { x: number; y: number; z: number; width: number }[] {
    const state = cabinet.state;
    if (isKitchen(state)) return [];
    const geometry = createWardrobeGeometry(studioCtx, () => state), widths: number[] = geometry.widths(), { origins } = geometry.shapeInfo();
    return widths.map((width, i) => {
      const top = geometry.interiorFloor() + geometry.ceilingIn(i, 0, width);
      return { x: -state.w / 2 + (origins[i] ?? 0) + width / 2, y: top - 1.2, z: state.d / 2 - 5, width: Math.max(10, width - 6) };
    }).filter(s => Number.isFinite(s.y) && s.y > 20);
  }
  return { lampSpots };
}

/** Lights cost every lit pixel on a phone: the whole scene shares two, the strips glow in every section. */
const MAX_LAMPS = 2;
/** The wardrobes' own lights at night: a glowing strip in each section and a warm light falling from it. */
export function createWardrobeLamps(studioCtx: StudioContext, scene: THREE.Scene) {
  requireStudioCtx(studioCtx, 'createWardrobeLamps');
  const { lampSpots } = createDaylight({ studioCtx });
  const group = new THREE.Group(), strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe2b0), toneMapped: false });
  group.name = 'wardrobe-lamps';
  scene.add(group);
  let key = '';
  function clear() {
    for (const o of [...group.children]) {
      o.parent?.remove(o);
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    }
  }
  /** Lights the wardrobes, or puts the lights out. Cheap when nothing changed. */
  function sync(cabinets: readonly EditorCabinet[], on: boolean) {
    const next = on ? JSON.stringify(cabinets.map(c => [c.x, c.y ?? 0, c.z, c.angle, drawnSettings(c.state)])) : '';
    if (next === key) return;
    key = next;
    clear();
    if (!on) return;
    const spots = cabinets.flatMap(c => lampSpots(c).map(s => ({ c, s }))), share = Math.max(1, Math.ceil(spots.length / MAX_LAMPS));
    spots.forEach(({ c, s }, k) => {
      const turn = c.angle * Math.PI / 180, local = new THREE.Vector3(s.x, s.y, s.z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn);
      const at = new THREE.Vector3(c.x, c.y ?? 0, c.z).add(local);
      const led = new THREE.Mesh(new THREE.BoxGeometry(s.width, .7, 1.4), strip);
      led.position.copy(at);
      led.rotation.y = turn;
      led.raycast = () => {};
      group.add(led);
      // Light is costly: wide wardrobes share their lights between neighbouring sections.
      if (k % share) return;
      const lamp = new THREE.SpotLight(new THREE.Color(0xffc98a).convertSRGBToLinear(), 1.9 * LIGHT_UNITS, s.y * 1.9, 1.15, .95, 1.4);
      lamp.position.copy(at);
      lamp.target.position.copy(at).add(new THREE.Vector3(0, -s.y, 14).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn));
      group.add(lamp, lamp.target);
    });
  }
  return { sync, hide: (hidden: boolean) => { group.visible = !hidden; }, dispose() { clear(); scene.remove(group); strip.dispose(); } };
}
