/**
 * How a room is lit, as a lighting designer would set it up to judge a finish: daylight comes in through the room's own
 * windows, and the room's lamps have a colour temperature and a dimmer. Pure: centimetres in the studio's floor
 * coordinates (studio.ts), directions as plain vectors, colours as sRGB numbers. The viewport turns it into lights.
 */
import type { Studio } from '../../../design/domain/studio/studio';
import { roomHeight, wallLine } from '../../../design/domain/studio/studio';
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

/** The day the dial runs through, in hours: from dawn to late evening. 12:30 is the colour reference. */
export const DAY_START = 6, DAY_END = 23, REFERENCE_HOUR = 12.5;
export const clampHour = (hour: number) => Math.min(DAY_END, Math.max(DAY_START, Number.isFinite(hour) ? hour : REFERENCE_HOUR));

/** Where the sun stands, relative to the window it shines through: `turn` degrees round from straight in (negative from
 * the left as you look out), `rise` degrees above the horizon, and the colour temperature of the sky it lights. */
export interface SunPath { readonly turn: number; readonly rise: number; readonly skyKelvin: number }
/** The sun through the day (the moon after dusk), between which every hour is interpolated. */
const SUN_KEYS: readonly (readonly [hour: number, path: SunPath])[] = [
  [6, { turn: -62, rise: 4, skyKelvin: 9000 }],
  [8.5, { turn: -42, rise: 22, skyKelvin: 7500 }],
  [12.5, { turn: 8, rise: 46, skyKelvin: 6500 }],
  [16, { turn: 30, rise: 28, skyKelvin: 5600 }],
  [19, { turn: 50, rise: 9, skyKelvin: 4300 }],
  [20.5, { turn: 40, rise: 20, skyKelvin: 8000 }],
  [23, { turn: 20, rise: 35, skyKelvin: 9000 }],
];
/** The named times the editor had before the dial, kept for saved preferences and links. */
export const NAMED_HOURS: Readonly<Record<string, number>> = { morning: 8.5, midday: REFERENCE_HOUR, golden: 19, night: 22 };
export const SUN_PATHS: Readonly<Record<string, SunPath>> = Object.fromEntries(Object.entries(NAMED_HOURS).map(([id, h]) => [id, sunPathAt(h)]));

/** The sun's path at any hour, interpolated between SUN_KEYS. */
export function sunPathAt(hour: number): SunPath {
  const h = clampHour(hour), after = SUN_KEYS.findIndex(([k]) => k > h), i = after < 0 ? SUN_KEYS.length - 1 : Math.max(0, after - 1);
  const [h0, a] = SUN_KEYS[i]!, [h1, b] = SUN_KEYS[Math.min(i + 1, SUN_KEYS.length - 1)]!, t = h1 > h0 ? Math.min(1, Math.max(0, (h - h0) / (h1 - h0))) : 0;
  const lerp = (x: number, y: number) => x + (y - x) * t;
  return { turn: lerp(a.turn, b.turn), rise: lerp(a.rise, b.rise), skyKelvin: lerp(a.skyKelvin, b.skyKelvin) };
}

/** The way from the scene towards the sun when it shines in through `window`, a unit vector (x, y up, z). `when` is an
 * hour, or a named time (NAMED_HOURS). */
export function sunThroughWindow(window: DaylightWindow, when: number | string): readonly [number, number, number] {
  const path = sunPathAt(typeof when === 'number' ? when : NAMED_HOURS[when] ?? REFERENCE_HOUR);
  const turn = path.turn * Math.PI / 180, rise = path.rise * Math.PI / 180;
  // Out of the window is against the room side; turn it round the vertical, then lift it.
  const ox = -window.nx, oz = -window.nz, c = Math.cos(turn), s = Math.sin(turn);
  const hx = ox * c - oz * s, hz = ox * s + oz * c;
  return [hx * Math.cos(rise), Math.sin(rise), hz * Math.cos(rise)];
}

/** How far into the night it is, 0 by day to 1 after dusk: the room's daylight fades, its lamps take over. */
export const nightness = (hour: number) => Math.min(1, Math.max(0, (clampHour(hour) - 19.5) / 1.5));

/** Daylight in a room: where the sun comes from, and how much of the sky the windows let in (0 none, 1 a bright room).
 * Null without a window: the editor keeps its studio light. */
export function roomDaylight(studio: Studio | null | undefined, when: number | string) {
  const hour = typeof when === 'number' ? when : NAMED_HOURS[when] ?? REFERENCE_HOUR;
  const windows = roomWindows(studio);
  const main = windows[0];
  if (!studio || !main) return null;
  const glass = windows.reduce((sum, w) => sum + w.width * w.height, 0);
  // Glazing as a share of the floor: about one fifth is a bright room (daylight factor rules of thumb), less is dimmer.
  const xs = studio.corners.map(c => c.x), zs = studio.corners.map(c => c.z);
  const floor = Math.max(1, (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs)));
  const openness = Math.min(1, Math.max(.35, glass / floor / .2));
  return { window: main, windows, sun: sunThroughWindow(main, hour), sky: kelvinToSrgb(sunPathAt(hour).skyKelvin),
    openness, ceiling: roomHeight(studio) };
}

/** The room's own lamps, by the colour temperatures lamps are sold in. */
export const ROOM_LAMPS = [
  { id: 'auto', name: 'Auto', kelvin: 2700, hint: 'On by itself after sunset, warm white' },
  { id: 'off', name: 'Off', kelvin: 0, hint: 'Daylight only' },
  { id: 'warm', name: '2700 K', kelvin: 2700, hint: 'Warm white: bedrooms and living rooms' },
  { id: 'soft', name: '3000 K', kelvin: 3000, hint: 'Soft white: most homes' },
  { id: 'neutral', name: '4000 K', kelvin: 4000, hint: 'Neutral white: kitchens and dressing rooms' },
  { id: 'daylight', name: '6500 K', kelvin: 6500, hint: 'Daylight white: showrooms and studios' },
] as const;
export type RoomLampId = typeof ROOM_LAMPS[number]['id'];
export const roomLamp = (id: string) => ROOM_LAMPS.find(l => l.id === id) ?? ROOM_LAMPS[0];
/** The order a tap on the bulb goes through: automatic, each colour temperature, off, and round again. */
const LAMP_CYCLE: readonly RoomLampId[] = ['auto', 'warm', 'soft', 'neutral', 'daylight', 'off'];
export const nextLamp = (id: string): RoomLampId => LAMP_CYCLE[(LAMP_CYCLE.indexOf(roomLamp(id).id) + 1) % LAMP_CYCLE.length]!;
/** A chosen lamp's brightness; the automatic lamp's follows the hour. */
export const MANUAL_DIMMER = .85;

/** The lamp actually lit at `hour`: its colour temperature and brightness (0 is off). The automatic lamp comes on
 * through dusk, from 18:30 to full at 20:30, and glows a little before 7:00 while it is still dark. */
export function litLamp(id: string, hour: number): { kelvin: number; dimmer: number } {
  const lamp = roomLamp(id), h = clampHour(hour);
  if (lamp.id !== 'auto') return { kelvin: lamp.kelvin, dimmer: lamp.kelvin ? MANUAL_DIMMER : 0 };
  const evening = Math.min(1, Math.max(0, (h - 18.5) / 2)), dawn = Math.min(1, Math.max(0, 7 - h)) * .6;
  return { kelvin: lamp.kelvin, dimmer: Math.max(evening, dawn) };
}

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
