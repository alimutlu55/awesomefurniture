/**
 * How a room is lit, as a lighting designer would set it up to judge a finish: daylight comes in through the room's own
 * windows, and the room's lamps have a colour temperature and a dimmer. Pure: centimetres in the studio's floor
 * coordinates (studio.ts), directions as plain vectors, colours as sRGB numbers. The viewport turns it into lights.
 */
import type { Studio } from '../studio/studio';
import { roomHeight, wallLine } from '../studio/studio';
import { kelvinToSrgb } from './colour-temperature';

/** A window the daylight comes through: its middle, the way into the room (`nx`, `nz`), and its size. */
export interface DaylightWindow {
  readonly id: string; readonly x: number; readonly y: number; readonly z: number;
  readonly nx: number; readonly nz: number; readonly width: number; readonly height: number;
}

/** The room's windows, largest first: the first is where the sun comes in. */
export function roomWindows(studio: Studio | null | undefined): DaylightWindow[] {
  if (!studio) return [];
  return studio.openings.filter(o => o.kind === 'window').flatMap(o => {
    const w = studio.walls.find(x => x.id === o.wall), line = w && wallLine(studio, w);
    if (!line) return [];
    return [{ id: o.id, x: line.a.x + line.ux * o.offset, z: line.a.z + line.uz * o.offset, y: o.sill + o.height / 2,
      nx: line.nx, nz: line.nz, width: o.width, height: o.height }];
  }).sort((a, b) => b.width * b.height - a.width * a.height);
}

/**
 * Where the sun stands for a time of day, relative to the window it shines through: `turn` degrees round from straight
 * in (negative from the left as you look out), `rise` degrees above the horizon, and the sky's colour temperature.
 */
export const SUN_PATHS: Readonly<Record<string, { readonly turn: number; readonly rise: number; readonly skyKelvin: number }>> = {
  midday: { turn: 8, rise: 46, skyKelvin: 6500 },
  morning: { turn: -42, rise: 22, skyKelvin: 7500 },
  golden: { turn: 50, rise: 9, skyKelvin: 4300 },
  night: { turn: 20, rise: 35, skyKelvin: 9000 },
};

/** The way from the scene towards the sun when it shines in through `window`, a unit vector (x, y up, z). */
export function sunThroughWindow(window: DaylightWindow, timeId: string): readonly [number, number, number] {
  const path = SUN_PATHS[timeId] ?? SUN_PATHS.midday!, turn = path.turn * Math.PI / 180, rise = path.rise * Math.PI / 180;
  // Out of the window is against the room side; turn it round the vertical, then lift it.
  const ox = -window.nx, oz = -window.nz, c = Math.cos(turn), s = Math.sin(turn);
  const hx = ox * c - oz * s, hz = ox * s + oz * c;
  return [hx * Math.cos(rise), Math.sin(rise), hz * Math.cos(rise)];
}

/** Daylight in a room: where the sun comes from, and how much of the sky the windows let in (0 none, 1 a bright room).
 * Null without a window: the editor keeps its studio light. */
export function roomDaylight(studio: Studio | null | undefined, timeId: string) {
  const windows = roomWindows(studio);
  const main = windows[0];
  if (!studio || !main) return null;
  const glass = windows.reduce((sum, w) => sum + w.width * w.height, 0);
  // Glazing as a share of the floor: about one fifth is a bright room (daylight factor rules of thumb), less is dimmer.
  const xs = studio.corners.map(c => c.x), zs = studio.corners.map(c => c.z);
  const floor = Math.max(1, (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs)));
  const openness = Math.min(1, Math.max(.35, glass / floor / .2));
  return { window: main, windows, sun: sunThroughWindow(main, timeId), sky: kelvinToSrgb((SUN_PATHS[timeId] ?? SUN_PATHS.midday!).skyKelvin),
    openness, ceiling: roomHeight(studio) };
}

/** The room's own lamps, by the colour temperatures lamps are sold in. */
export const ROOM_LAMPS = [
  { id: 'off', name: 'Off', kelvin: 0, hint: 'Daylight only' },
  { id: 'warm', name: '2700 K', kelvin: 2700, hint: 'Warm white: bedrooms and living rooms' },
  { id: 'soft', name: '3000 K', kelvin: 3000, hint: 'Soft white: most homes' },
  { id: 'neutral', name: '4000 K', kelvin: 4000, hint: 'Neutral white: kitchens and dressing rooms' },
  { id: 'daylight', name: '6500 K', kelvin: 6500, hint: 'Daylight white: showrooms and studios' },
] as const;
export type RoomLampId = typeof ROOM_LAMPS[number]['id'];
export const roomLamp = (id: string) => ROOM_LAMPS.find(l => l.id === id) ?? ROOM_LAMPS[0];

/** Where the room's lamp hangs: under the middle of the ceiling, or above the furniture when there is no room. */
export function lampPlace(studio: Studio | null | undefined, furniture: { x: number; z: number; w: number; d: number; h: number }) {
  if (studio?.corners.length) {
    const xs = studio.corners.map(c => c.x), zs = studio.corners.map(c => c.z), ceiling = roomHeight(studio);
    const w = Math.max(...xs) - Math.min(...xs), d = Math.max(...zs) - Math.min(...zs);
    return { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: ceiling - 12, z: (Math.max(...zs) + Math.min(...zs)) / 2, reach: Math.hypot(w, d, ceiling) };
  }
  // In front of the furniture and above it, as a ceiling light in a room the furniture would stand in.
  const reach = Math.max(300, Math.hypot(furniture.w, furniture.d) * 1.4);
  return { x: furniture.x, y: Math.max(250, furniture.h + 40), z: furniture.z + furniture.d / 2 + 120, reach };
}
