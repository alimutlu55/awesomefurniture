import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { kelvinToHex, kelvinToLinearRgb, planckianXy } from '../../src/room/domain/lighting/colour-temperature';
import { lampPlace, litLamp, nextLamp, roomDaylight, roomLamp, roomWindows, sunPathAt, sunThroughWindow, ROOM_LAMPS } from '../../src/room/domain/lighting/room-light';
import { createStudio, rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { addOpening } from '../../src/room/domain/studio-edit';
import { roomLighting } from '../../src/view-3d/presentation/room-lighting';
import { TIMES_OF_DAY, clockTime, timeAt } from '../../src/view-3d/presentation/daylight';

const furniture = { x: 0, z: 30, w: 200, d: 60, h: 230 };

test('colour temperature follows the Planckian locus: warm lamps are orange, 6500 K is near white', () => {
  // CIE 1931 chromaticities of a black body (published tables): 2700 K ≈ (0.4599, 0.4106), 6500 K ≈ (0.3135, 0.3237).
  const [x27, y27] = planckianXy(2700), [x65, y65] = planckianXy(6500);
  assert.ok(Math.abs(x27 - .4599) < .002 && Math.abs(y27 - .4106) < .002, `${x27} ${y27}`);
  assert.ok(Math.abs(x65 - .3135) < .002 && Math.abs(y65 - .3237) < .002, `${x65} ${y65}`);
  const warm = kelvinToLinearRgb(2700), daylight = kelvinToLinearRgb(6500);
  assert.equal(warm[0], 1); assert.ok(warm[2] < .2, 'little blue in a 2700 K lamp');
  assert.ok(Math.min(...daylight) > .9, 'daylight white is nearly neutral');
  for (const lamp of ROOM_LAMPS.filter(l => l.kelvin)) assert.match(kelvinToHex(lamp.kelvin), /^#[0-9a-f]{6}$/);
  // Warmer lamps are always redder than cooler ones.
  const blue = ROOM_LAMPS.filter(l => l.kelvin).map(l => kelvinToLinearRgb(l.kelvin)[2]);
  assert.deepEqual([...blue].sort((a, b) => a - b), blue);
});

test('daylight comes in through the room\'s largest window, from outside it, low at sunset and high at midday', () => {
  const room = createStudio('bedroom'), windows = roomWindows(room);
  assert.equal(windows.length, 1);
  const w = windows[0]!;
  for (const time of ['midday', 'morning', 'golden']) {
    const sun = sunThroughWindow(w, time);
    assert.ok(Math.abs(Math.hypot(...sun) - 1) < 1e-9);
    // Towards the sun is out of the window: against the room side.
    assert.ok(sun[0] * w.nx + sun[2] * w.nz < 0, `${time}: the sun is outside the window`);
  }
  assert.ok(sunThroughWindow(w, 'golden')[1] < sunThroughWindow(w, 'morning')[1]);
  assert.ok(sunThroughWindow(w, 'morning')[1] < sunThroughWindow(w, 'midday')[1]);
  const bigger = addOpening(PLATFORM_STUDIO, room, room.walls[0]!.id, 'window')!;
  assert.equal(roomWindows(bigger).length, 2);
  assert.equal(roomDaylight(rectangleStudio(400, 300), 'midday'), null, 'no window, no daylight through one');
  assert.equal(roomDaylight(undefined, 'midday'), null);
});

test('the lamp hangs under the ceiling of the room, or above the furniture without one', () => {
  const room = rectangleStudio(400, 300, 260), place = lampPlace(room, furniture);
  assert.ok(place.y < 260 && place.y > 200);
  assert.ok(Math.abs(place.x) < 1 && place.z > 100 && place.z < 200);
  assert.ok(lampPlace(null, furniture).y > furniture.h);
  assert.equal(roomLamp('nonsense').id, 'auto');
});

test('the day dial: 12:30 is exactly the editor\'s midday, every hour between blends, and the sun moves smoothly', () => {
  assert.deepEqual(timeAt(12.5).light, TIMES_OF_DAY[0].light);
  assert.equal(timeAt(12.5).id, 'midday'); assert.equal(timeAt(22).id, 'night'); assert.equal(timeAt(19).id, 'golden');
  assert.equal(clockTime(19.75), '19:45'); assert.equal(clockTime(6), '6:00');
  assert.equal(timeAt(3).hour, 6); assert.equal(timeAt(30).hour, 23);
  assert.ok(timeAt(20.5).lamps && !timeAt(20).lamps, 'the wardrobes\' own lights come on after dusk');
  // A small step of the dial moves the sun a little, never a jump.
  for (let h = 6; h < 23; h += .25) {
    const a = sunPathAt(h), b = sunPathAt(h + .25);
    assert.ok(Math.abs(a.rise - b.rise) < 6 && Math.abs(a.turn - b.turn) < 8, `${h}`);
  }
  assert.ok(sunPathAt(19).rise < sunPathAt(12.5).rise);
});

test('the automatic lamp: off by day, on through dusk, full at night; a tap goes round every lamp', () => {
  assert.equal(litLamp('auto', 12.5).dimmer, 0);
  assert.ok(litLamp('auto', 19.5).dimmer > 0 && litLamp('auto', 19.5).dimmer < 1);
  assert.equal(litLamp('auto', 22).dimmer, 1);
  assert.ok(litLamp('auto', 6).dimmer > 0, 'before seven it is still dark');
  assert.equal(litLamp('off', 22).dimmer, 0);
  assert.equal(litLamp('neutral', 12.5).kelvin, 4000);
  const seen = new Set<string>(); let lamp = 'auto';
  for (let i = 0; i < ROOM_LAMPS.length; i++) { seen.add(lamp); lamp = nextLamp(lamp); }
  assert.equal(lamp, 'auto'); assert.equal(seen.size, ROOM_LAMPS.length);
});

test('12:30 with no lamp lit is the colour reference; other hours and lamps colour the boards, and the eye adapts', () => {
  const room = createStudio('bedroom');
  const reference = roomLighting({ time: timeAt(12.5), lamp: 'auto' }, room, furniture);
  assert.equal(reference.boardTint, 0);
  assert.equal(reference.lamp, null);
  assert.equal(reference.window, roomWindows(room)[0]!.id);
  assert.deepEqual(reference.light.direction, roomDaylight(room, 12.5)!.sun);
  assert.ok(reference.boardExposure > 1, 'indoors the eye adapts to the soft daylight');
  const sunset = roomLighting({ time: timeAt(19), lamp: 'off' }, room, furniture);
  assert.ok(sunset.boardTint > 0);
  const night = roomLighting({ time: timeAt(22), lamp: 'warm' }, room, furniture);
  assert.ok(night.lamp && night.lamp.intensity > 0 && night.boardTint > 0);
  // Partly adapted: less orange than the bare 2700 K colour, still warm.
  const blue = night.lamp!.colour & 255, bare = parseInt(kelvinToHex(2700).slice(5), 16);
  assert.ok(blue > bare && blue < 255, `${blue} vs ${bare}`);
  assert.ok(roomLighting({ time: timeAt(22), lamp: 'auto' }, room, furniture).lamp, 'the automatic lamp is on at night');
  assert.equal(roomLighting({ time: timeAt(22), lamp: 'off' }, room, furniture).lamp, null);
  // Dragging through dusk changes the light a little at a time.
  for (let h = 18; h < 21.5; h += .25) {
    const a = roomLighting({ time: timeAt(h), lamp: 'auto' }, room, furniture), b = roomLighting({ time: timeAt(h + .25), lamp: 'auto' }, room, furniture);
    assert.ok(Math.abs(a.light.sky[2] - b.light.sky[2]) < .2 && Math.abs(a.boardExposure - b.boardExposure) < .2, `${h}`);
  }
  // Without a room the editor keeps its own studio light at midday.
  assert.deepEqual(roomLighting({ time: timeAt(12.5), lamp: 'off' }, undefined, furniture).light, TIMES_OF_DAY[0].light);
});
