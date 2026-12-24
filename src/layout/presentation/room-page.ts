import { roomSizes, setRoomSize, type RoomSizeKey } from '../../room/domain/room-size';
import type { Studio } from '../../design/domain/studio/studio';
import type { RoomSelection } from '../../editing/application/room-selection';
import { createCardRail } from '../../kit/presentation/card-rail';
import { esc } from '../../kit/presentation/editor-format.js';
import { keepFocus } from '../../kit/presentation/keep-focus';
import { createProductPage } from '../../kit/presentation/product-page';
import { card, cardGrid, groupHeading, headingLink, heroCard, swatch } from '../../kit/presentation/section-parts';
import { createSizeTiles } from '../../kit/presentation/size-tiles';
import type { createStudioPaintPanel } from '../../room/presentation/studio-paint-panel';
import { pickerPreview } from '../../room/presentation/picker-preview';
import type { createStudioPanel } from './studio-panel';

export interface RoomPagePorts {
  readonly document: Document;
  getStudio(): Studio | undefined;
  getSelection(): RoomSelection;
  editStudio(edit: (studio: Studio) => Studio | null): boolean;
  /** What a room is made of and what goes in it; a press of a card is theirs. */
  readonly parts: Pick<ReturnType<typeof createStudioPanel>, 'groups' | 'rooms'>;
  readonly paints: Pick<ReturnType<typeof createStudioPaintPanel>, 'samples' | 'paintRoom'>;
}

/** So many colours stand in one line. */
const SAMPLES = 3;

/**
 * Room beside the room itself: its size, its floor plan, its paint, everything that goes in it, and the shapes a room can
 * have. With a wall chosen it is what goes on that wall. Without a room the shapes come first.
 * `data-tool` names the editor's own tool that a button opens (left-bar-wiring.ts).
 */
export function createRoomPage({ document, getStudio, getSelection, editStudio, parts, paints }: RoomPagePorts) {
  const div = () => document.createElement('div');
  const sizes = createSizeTiles({ document, set: (key, value) => { editStudio(studio => setRoomSize(studio, key as RoomSizeKey, value)); } });
  const plan = div(), walls = div(), first = div(), last = div();
  plan.innerHTML = heroCard({ art: pickerPreview('plan-bedroom', () => ''), title: 'Draw the floor plan', text: 'Move walls and corners from above, in the 2D plan', tag: '2D PLAN',
    action: { attributes: 'data-tool="plan"', icon: 'shape-edit', label: 'Open plan' } });
  const page = createProductPage({ document, id: 'room-filter', over: [sizes.host, plan, first, walls], under: [last] });
  let painted = '', shaped: boolean | undefined;

  /** The colour of the walls, and a few more a tap away. A maker's colour keeps its name in every language; the app's own has a word. */
  function drawPaint(show: boolean) {
    const samples = show ? paints.samples(SAMPLES, render) : [], now = JSON.stringify(samples);
    if (now === painted) return;
    painted = now;
    walls.innerHTML = samples.length ? groupHeading('Wall paint', undefined, headingLink('data-tool="room-paint"', 'All paints'))
      + cardGrid(samples.map(({ id, color, name, on }) => card({ attributes: id ? `data-room-paint="${esc(id)}"` : '', art: swatch(color), name, note: on ? 'Now' : 'Paint', on, asWritten: !!id })), 'three') : '';
  }
  /** The shapes a room can have, once: they are the same for every room. */
  function drawShapes(room: boolean) {
    if (room === shaped) return;
    shaped = room;
    const rail = createCardRail(document, { title: 'Room shapes', about: room ? 'Add another room beside yours' : 'Start with the shape of your room',
      cards: parts.rooms().map(({ id, name, description, art }) => card({ attributes: `data-studio="${esc(id)}"`, art, name, note: description, press: room ? { icon: 'plus', label: 'Add room' } : { icon: 'done', label: 'Use shape' } })) });
    first.replaceChildren(...(room ? [] : [rail]));
    last.replaceChildren(...(room ? [rail] : []));
  }
  function render() {
    const studio = getStudio(), whole = !!studio && getSelection()?.kind !== 'wall';
    sizes.render(whole ? roomSizes(studio) : []);
    plan.hidden = !whole;
    first.hidden = last.hidden = !!studio && !whole;
    keepFocus(page.host, () => { drawPaint(whole); drawShapes(!!studio); });
    page.show(parts.groups());
  }
  page.host.addEventListener('click', event => {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-room-paint]')?.dataset.roomPaint;
    if (id) paints.paintRoom(id);
  });
  return { host: page.host, render, start: page.start };
}
