import type { Studio } from '../../design/domain/studio/studio';
import { createCardRail } from '../../kit/presentation/card-rail';
import { esc } from '../../kit/presentation/editor-format.js';
import { card } from '../../kit/presentation/section-parts';
import { pickerPreview } from '../../room/presentation/picker-preview';
import type { StudioTemplateId } from '../../design/domain/studio/studio-templates';
import { studioChoices } from '../../room/presentation/studio-art';

/** The shapes a room can have, each with its picture. */
export const roomShapes = () => studioChoices('product-art studio-plan-art').map(({ id, name, description, art }) => ({ id, name, description, art: pickerPreview('plan-' + id, () => art) }));

export interface RoomShapesPorts {
  readonly document: Document;
  getStudio(): Studio | undefined;
  /** Puts a room of this shape in: the first one, or one beside those there are. */
  place(id: StudioTemplateId): void;
}

/** The shapes a room can have, under its sizes beside the room: to start with one, or to put another room beside it. */
export function createRoomShapes({ document, getStudio, place }: RoomShapesPorts) {
  const root = document.createElement('div');
  root.className = 'bar-only';
  let shaped: boolean | undefined;
  root.addEventListener('click', event => {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-room-shape]')?.dataset.roomShape;
    if (id) place(id as StudioTemplateId);
  });
  return {
    root,
    /** Draws them once: they are the same for every room. */
    render() {
      const room = !!getStudio();
      if (room === shaped) return;
      shaped = room;
      root.replaceChildren(createCardRail(document, { title: 'Room shapes', about: room ? 'Add another room beside yours' : 'Start with the shape of your room',
        cards: roomShapes().map(({ id, name, description, art }) => card({ attributes: `data-room-shape="${esc(id)}"`, art, name, note: description, press: room ? { icon: 'plus', label: 'Add room' } : { icon: 'done', label: 'Use shape' } })) }));
    },
  };
}
