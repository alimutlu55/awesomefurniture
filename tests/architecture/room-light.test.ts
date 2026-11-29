import test from 'node:test';
import assert from 'node:assert/strict';
import { kelvinToHex, kelvinToLinearRgb, planckianXy } from '../../src/domain/lighting/colour-temperature';
import { lampPlace, roomDaylight, roomLamp, roomWindows, sunThroughWindow, ROOM_LAMPS } from '../../src/domain/lighting/room-light';
import { createStudio, rectangleStudio } from '../../src/domain/studio/studio-templates';
import { addOpening } from '../../src/domain/studio/studio-edit';
import { roomLighting } from '../../src/presentation/viewport/room-lighting';
import { timeOfDay } from '../../src/presentation/viewport/daylight';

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
  const bigger = addOpening(room, room.walls[0]!.id, 'window')!;
  assert.equal(roomWindows(bigger).length, 2);
  assert.equal(roomDaylight(rectangleStudio(400, 300), 'midday'), null, 'no window, no daylight through one');
  assert.equal(roomDaylight(undefined, 'midday'), null);
});

test('the lamp hangs under the ceiling of the room, or above the furniture without one', () => {
  const room = rectangleStudio(400, 300, 260), place = lampPlace(room, furniture);
  assert.ok(place.y < 260 && place.y > 200);
  assert.ok(Math.abs(place.x) < 1 && place.z > 100 && place.z < 200);
  assert.ok(lampPlace(null, furniture).y > furniture.h);
  assert.equal(roomLamp('nonsense').id, 'off');
});

test('midday with the lamp off is the colour reference; other light colours the boards, and the eye adapts to a lamp', () => {
  const room = createStudio('bedroom');
  const reference = roomLighting({ time: timeOfDay('midday'), lamp: 'off', dimmer: .8 }, room, furniture);
  assert.equal(reference.boardTint, 0);
  assert.equal(reference.lamp, null);
  assert.equal(reference.window, roomWindows(room)[0]!.id);
  assert.deepEqual(reference.light.direction, roomDaylight(room, 'midday')!.sun);
  assert.ok(reference.boardTint === 0 && reference.boardExposure > 1, 'indoors the eye adapts to the soft daylight');
  const sunset = roomLighting({ time: timeOfDay('golden'), lamp: 'off', dimmer: .8 }, room, furniture);
  assert.ok(sunset.boardTint > 0);
  const night = roomLighting({ time: timeOfDay('night'), lamp: 'warm', dimmer: 1 }, room, furniture);
  assert.ok(night.lamp && night.lamp.intensity > 0 && night.boardTint > 0);
  // Partly adapted: less orange than the bare 2700 K colour, still warm.
  const blue = night.lamp!.colour & 255, bare = parseInt(kelvinToHex(2700).slice(5), 16);
  assert.ok(blue > bare && blue < 255, `${blue} vs ${bare}`);
  const off = roomLighting({ time: timeOfDay('night'), lamp: 'warm', dimmer: 0 }, room, furniture);
  assert.equal(off.lamp, null);
  // Without a room the editor keeps its own studio light.
  assert.deepEqual(roomLighting({ time: timeOfDay('midday'), lamp: 'off', dimmer: 1 }, undefined, furniture).light, timeOfDay('midday').light);
});
