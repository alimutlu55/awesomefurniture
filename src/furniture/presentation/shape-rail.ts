import type { ShapeTemplateId } from '../../design/domain/wardrobe/shape/outline';
import { createCardRail } from '../../kit/presentation/card-rail';
import { esc } from '../../kit/presentation/editor-format.js';
import { keepFocus } from '../../kit/presentation/keep-focus';
import { card } from '../../kit/presentation/section-parts';
import type { FurnitureOffer } from '../domain/furniture-offer';
import { catalogPhoto } from './catalog-art';
import { shapeTemplates } from './shape-art';

/** The cards of the shapes a wardrobe can have: the offered ones under the business's names, and its own where that is no
 * longer offered (a saved sloped wardrobe keeps its card, under the registry's name), in the registry's order. */
export function shapeCards(offer: Pick<FurnitureOffer, 'shapes' | 'offersShape'>, active: string): string[] {
  return shapeTemplates().filter(({ id }) => offer.offersShape(id) || id === active).map(({ id, name, note }) => card({
    attributes: `data-template="${esc(id)}"`, art: catalogPhoto('shape-' + id), name: offer.shapes.find(entry => entry.id === id)?.label ?? name, note, on: id === active,
    press: id === active ? { icon: 'done', label: 'Now' } : { icon: 'plus', label: 'Use' },
  }));
}

/** Size's row of shapes, beside the room: a press gives the piece that one. */
export function createShapeRail({ document, host, offer, active, choose }: {
  readonly document: Document; readonly host: HTMLElement; readonly offer: Pick<FurnitureOffer, 'shapes' | 'offersShape'>;
  /** The shape the chosen piece has. */
  active(): string;
  choose(id: ShapeTemplateId): void;
}) {
  let shown = '';
  host.addEventListener('click', event => {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-template]')?.dataset.template;
    if (id) choose(id as ShapeTemplateId);
  });
  return {
    render() {
      const cards = shapeCards(offer, active()), now = cards.join('');
      if (now === shown) return;
      shown = now;
      // The row stays where a person paged it to.
      const row = () => host.querySelector('.rail-cards'), at = row()?.scrollLeft ?? 0;
      keepFocus(host, () => { host.replaceChildren(createCardRail(document, { title: 'Shape', cards })); });
      if (at) row()!.scrollLeft = at;
    },
  };
}
