import type { Studio } from '../../design/domain/studio/studio';
import { REFERENCE_HOUR, lampPlace, litLamp, nightness, roomDaylight } from '../../room/domain/lighting/room-light';
import { kelvinToSrgb } from '../../room/domain/lighting/colour-temperature';
import type { LampSetting, LightSetting } from './scene-lighting';
import type { HourOfDay } from './daylight';

/** What a person chose to light the room with: the hour on the day dial and the room's lamp (room-light.ts ROOM_LAMPS:
 * automatic, a colour temperature, or off). */
export interface RoomLightChoice { readonly time: HourOfDay; readonly lamp: string }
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
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function roomLighting(choice: RoomLightChoice, studio: Studio | null | undefined,
  furniture: { x: number; z: number; w: number; d: number; h: number }): RoomLight {
  // Everything that differs between day and night blends with how far into the night it is, so dragging the dial is smooth.
  const base = choice.time.light, hour = choice.time.hour, night = nightness(hour), day = 1 - night, daylight = roomDaylight(studio, hour);
  let light: LightSetting = base;
  if (daylight) {
    const { window: w, openness } = daylight;
    light = {
      ...base, direction: daylight.sun,
      // Clear glazing lets most of the sun through; the sky seen through the window is the room's main soft light.
      sun: [base.sun[0], base.sun[1] * .92],
      fill: [mix(daylight.sky, base.fill[0], night), base.fill[1] + lerp(.3, .04, night) * openness],
      fillDirection: [-w.nx * .8, .45, -w.nz * .8],
      // Daylight bounced round a closed room reaches every face: walls, ceiling and floor give it back.
      sky: [base.sky[0], base.sky[1], base.sky[2] + SKY_BOUNCE * day * openness],
      ambient: [base.ambient[0], base.ambient[1] + AMBIENT_BOUNCE * day * openness],
    };
  }
  const lit = litLamp(choice.lamp, hour), dimmer = lit.dimmer;
  let lamp: LampSetting | null = null;
  if (lit.kelvin && dimmer > 0) {
    // The eye adapts to the light that fills the room: at night the lamp is that light and looks less orange than its
    // Kelvin; by day the eye keeps to the daylight and the lamp stays warm against it (partial chromatic adaptation).
    const colour = mix(kelvinToSrgb(lit.kelvin), 0xffffff, lerp(DAY_ADAPTATION, NIGHT_ADAPTATION, night)), place = lampPlace(studio, furniture);
    // Stronger against the dark of night than beside daylight, as a lamp seems.
    lamp = { ...place, colour, intensity: dimmer * lerp(.3, 1.15, night) };
    // The lamp's light bounces off the walls and ceiling: the room's soft light takes its colour.
    const share = Math.min(1, dimmer * lerp(.12, .9, night));
    light = {
      ...light,
      ambient: [mix(light.ambient[0], colour, share), light.ambient[1] + .1 * dimmer],
      sky: [mix(light.sky[0], colour, share), mix(light.sky[1], colour, share * .5), light.sky[2] + lerp(.06, .18, night) * dimmer],
    };
  }
  // 12:30 with no lamp lit is the colour reference; the light's own colour reaches the boards as the day moves from it.
  const away = Math.min(1, Math.abs(hour - REFERENCE_HOUR) / 2.5);
  return {
    light, lamp, boardTint: lamp ? .8 : .8 * away,
    // The eye adapts: indoors, out of the sun, it sees the room's soft daylight as full light (measured so Cashmere Grey
    // shows its swatch colour at midday, as the editor did with the sun on it); a closed room without a window adapts too.
    boardExposure: lerp(daylight ? INDOOR_ADAPTATION : studio ? 1.32 : 1, lamp ? 1 + .25 * dimmer : 1, night),
    window: daylight?.window.id ?? null,
  };
}
