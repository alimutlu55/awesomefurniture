import type { Studio } from '../../domain/studio/studio';
import { lampPlace, roomDaylight, roomLamp } from '../../domain/lighting/room-light';
import { kelvinToSrgb } from '../../domain/lighting/colour-temperature';
import type { LampSetting, LightSetting } from './scene-lighting';
import type { TimeOfDay } from './daylight';

/** What a person chose to light the room with: the time of day, the room's lamp (room-light.ts ROOM_LAMPS) and its dimmer. */
export interface RoomLightChoice { readonly time: TimeOfDay; readonly lamp: string; readonly dimmer: number }
export interface RoomLight {
  readonly light: LightSetting; readonly lamp: LampSetting | null;
  /** How the boards take the light (BoardLight): its colour, and the eye adapting. */
  readonly boardTint: number; readonly boardExposure: number;
  /** Where the daylight comes in, for the panel to say so: null without a window. */
  readonly window: string | null;
}

/** How much daylight a closed room bounces round (hemisphere and ambient), per unit of window openness. */
const SKY_BOUNCE = .9, AMBIENT_BOUNCE = .25;
/** The eye's adaptation to daylight indoors, out of the sun's patch (for catalog boards). */
const INDOOR_ADAPTATION = 1.65;
/** How far the eye adapts a lamp's colour towards white: when the lamp lights the room alone, and beside daylight. */
const NIGHT_ADAPTATION = .4, DAY_ADAPTATION = .12;
/** sRGB mix of two colours, `t` towards the second. */
function mix(a: number, b: number, t: number) {
  const c = (x: number, s: number) => (x >> s) & 255, m = (s: number) => Math.round(c(a, s) + (c(b, s) - c(a, s)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

/**
 * The room's light, as a lighting designer sets it to judge a finish. Daylight comes in through the room's largest window:
 * the sun shines through it (the room's walls and ceiling shadow the rest, room-light-shell.ts) and the sky lights the
 * room from it. The lamp hangs under the ceiling in its colour temperature, and warms or cools the light bounced round the
 * room. At midday with the lamp off the boards show their measured colours (the colour reference); under any other light
 * that light's colour reaches them.
 */
export function roomLighting(choice: RoomLightChoice, studio: Studio | null | undefined,
  furniture: { x: number; z: number; w: number; d: number; h: number }): RoomLight {
  const base = choice.time.light, night = choice.time.lamps, daylight = roomDaylight(studio, choice.time.id);
  let light: LightSetting = base;
  if (daylight) {
    const { window: w, openness } = daylight;
    light = {
      ...base, direction: daylight.sun,
      // Clear glazing lets most of the sun through; the sky seen through the window is the room's main soft light.
      sun: [base.sun[0], base.sun[1] * .92],
      fill: [night ? base.fill[0] : daylight.sky, base.fill[1] + (night ? .04 : .3) * openness],
      fillDirection: [-w.nx * .8, .45, -w.nz * .8],
      // Daylight bounced round a closed room reaches every face: walls, ceiling and floor give it back.
      sky: [base.sky[0], base.sky[1], base.sky[2] + (night ? 0 : SKY_BOUNCE) * openness],
      ambient: [base.ambient[0], base.ambient[1] + (night ? 0 : AMBIENT_BOUNCE) * openness],
    };
  }
  const chosen = roomLamp(choice.lamp), dimmer = Math.min(1, Math.max(0, choice.dimmer));
  let lamp: LampSetting | null = null;
  if (chosen.kelvin && dimmer > 0) {
    // The eye adapts to the light that fills the room: at night the lamp is that light and looks less orange than its
    // Kelvin; by day the eye keeps to the daylight and the lamp stays warm against it (partial chromatic adaptation).
    const colour = mix(kelvinToSrgb(chosen.kelvin), 0xffffff, night ? NIGHT_ADAPTATION : DAY_ADAPTATION), place = lampPlace(studio, furniture);
    // Stronger against the dark of night than beside daylight, as a lamp seems.
    lamp = { ...place, colour, intensity: dimmer * (night ? 1.15 : .3) };
    // The lamp's light bounces off the walls and ceiling: the room's soft light takes its colour.
    const share = Math.min(1, dimmer * (night ? .9 : .12));
    light = {
      ...light,
      ambient: [mix(light.ambient[0], colour, share), light.ambient[1] + .1 * dimmer],
      sky: [mix(light.sky[0], colour, share), mix(light.sky[1], colour, share * .5), light.sky[2] + (night ? .18 : .06) * dimmer],
    };
  }
  const reference = choice.time.id === 'midday' && !lamp;
  return {
    light, lamp, boardTint: reference ? 0 : .8,
    // The eye adapts: indoors, out of the sun, it sees the room's soft daylight as full light (measured so Cashmere Grey
    // shows its swatch colour at midday, as the editor did with the sun on it); a lamp-lit room at night a little brighter.
    boardExposure: daylight && !night ? INDOOR_ADAPTATION : night && lamp ? 1 + .25 * dimmer : 1,
    window: daylight?.window.id ?? null,
  };
}
