// What each button of the room's own bars opens or does, by what of the room is chosen and what is already open; and which it
// leaves to the furniture's tools. The panels are told in words, with the title they get.
import assert from 'node:assert/strict';
import test from 'node:test';
import { roomToolAction } from '../../src/presentation/editor/room-tool-actions.js';

interface Room {
  /** What of the room is chosen, and whether Room is the view. */
  chosen?: 'wall' | 'opening' | 'ceiling' | 'fixture'; inRoom?: boolean; no?: 'room';
  /** The panel at the left that is open: the section of the piece's own, or the room's. */
  open?: 'material' | 'surface-shape' | 'resize' | 'wall-paint'; whole?: boolean;
  /** What the Add sheet, if open, adds to. */
  adding?: 'studio' | 'wall';
}
/** What the button does, in words; `left`: it is not the room's. */
function does(key: string, { chosen, inRoom = false, no, open, whole = false, adding }: Room = {}) {
  const told: string[] = [], title = { textContent: '' }, app = new Set(open ? ['props-open'] : []), fold = { open: false };
  const list = (classes: Set<string>) => ({ contains: (name: string) => classes.has(name), add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name) });
  const parts: Record<string, object> = { '#left': { dataset: { contextSection: open ?? 'handles' } },
    '#pop2': { classList: list(new Set(adding ? ['show'] : [])), dataset: { addContext: adding ?? 'furniture' }, querySelector: () => fold } };
  const $ = (selector: string) => parts[selector];
  const room = no ? null : { openShape: () => told.push('shape opened'), actOnWall: (what: string) => told.push(what + ' put in the wall'), editor: { act: (what: string) => told.push('room: ' + what) },
    resizePanel: { whole: () => whole, showing: (section: string) => open === section, close: () => { told.push('panel closed'); },
      open: (section = 'what is chosen') => told.push('size of ' + section),
      openPaint: (all = false) => told.push(all ? 'paint of every wall' : 'paint of the wall'),
      openFixture: (view: string) => told.push(view + ' opened') } };
  const mine = roomToolAction(key, {
    dom: { $ }, $, elements: { app: { classList: list(app) } }, room, leftTitle: title as unknown as HTMLElement, shell: { closeDD() {} },
    selectionState: { viewMode: inRoom ? 'studio' : 'furniture', room: chosen ? { kind: chosen, id: 'it' } : null },
    inspector: { hidePop: () => told.push('sheet closed'), clearFocus: () => told.push('piece let go'),
      showPop: (_e: unknown, sheet: string, to: string) => told.push(`${sheet} adds to the ${to}`), addCabinet: (_copy: boolean, _shape: unknown, wall: string) => told.push('piece at wall ' + wall) },
  });
  if (open && !app.has('props-open')) told.push(app.has('props-hidden') ? 'panel put away' : 'panel shut');
  return (title.textContent ? title.textContent + ': ' : '') + (told.join(', ') || (mine ? 'nothing' : 'left')) + (mine || !told.length ? '' : ', left');
}

const DOES: [string, Room, string][] = [
  ['wall-paint', { chosen: 'wall' }, 'Paint: paint of the wall'], ['wall-paint', { chosen: 'wall', open: 'material' }, 'panel put away'],
  ['wall-paint', { chosen: 'wall', open: 'resize' }, 'Paint: paint of the wall'],
  ['room-size', { inRoom: true }, 'Size: size of room'], ['room-size', { inRoom: true, whole: true, open: 'resize' }, 'panel closed'], ['room-size', { inRoom: true, open: 'resize' }, 'Size: size of room'],
  ['room-paint', { inRoom: true }, 'Paint: paint of every wall'], ['room-paint', { inRoom: true, whole: true, open: 'wall-paint' }, 'panel closed'],
  ['room-paint', { inRoom: true, whole: true, open: 'resize' }, 'Paint: paint of every wall'],
  ['door-opens', { chosen: 'opening' }, 'Opens: size of opens'], ['opening-size', { chosen: 'opening' }, 'Size: size of what is chosen'], ['fixture-size', { chosen: 'fixture' }, 'Size: size of what is chosen'],
  ['fixture-type', { chosen: 'fixture' }, 'Type: fixture-type opened'], ['furnishing-type', { chosen: 'fixture' }, 'Type: fixture-type opened'], ['fixture-finish', { chosen: 'fixture' }, 'Finish: fixture-finish opened'],
  ['wall-size', { chosen: 'wall' }, 'Size: shape opened'], ['ceiling-size', { chosen: 'ceiling' }, 'Size: shape opened'],
  ['wall-size', { chosen: 'wall', open: 'surface-shape' }, 'panel put away'], ['ceiling-size', { chosen: 'ceiling', open: 'surface-shape' }, 'panel put away'],
  // Add: the room's parts with nothing chosen in Room, what goes in the wall with a wall chosen, furniture otherwise.
  ['new', { inRoom: true }, '#pop2 adds to the studio'], ['new', { inRoom: true, adding: 'studio' }, 'sheet closed'], ['new', { inRoom: true, adding: 'wall' }, '#pop2 adds to the studio'],
  ['new', { inRoom: true, chosen: 'wall' }, '#pop2 adds to the wall'], ['new', { chosen: 'wall' }, '#pop2 adds to the wall'],
  ['new', { chosen: 'wall', adding: 'wall' }, 'sheet closed'], ['new', { chosen: 'wall', adding: 'studio' }, '#pop2 adds to the wall'],
  ['new', { inRoom: true, chosen: 'opening' }, 'room: new'], ['new', {}, 'left'],
  // A door or window goes in the wall in Room; with a wall chosen outside it, the room's editor does it.
  ['window', { inRoom: true }, 'window put in the wall'], ['door', { inRoom: true, chosen: 'wall' }, 'door put in the wall'], ['window', { chosen: 'wall' }, 'room: window'], ['window', {}, 'left'],
  ['wardrobe-here', { chosen: 'wall' }, 'piece at wall it'], ['wardrobe-here', { chosen: 'ceiling' }, 'room: wardrobe-here'], ['wardrobe-here', {}, 'left'],
  ['remove', { chosen: 'wall' }, 'room: remove'], ['remove', { inRoom: true }, 'left'], ['wall-paint', { no: 'room' }, 'left'], ['new', { no: 'room', inRoom: true }, 'left'],
];
for (const [key, room, what] of DOES) test(`${key} with ${JSON.stringify(room).replace(/["{}]/g, '') || 'nothing chosen'}: ${what}`, () => assert.equal(does(key, room), what));
