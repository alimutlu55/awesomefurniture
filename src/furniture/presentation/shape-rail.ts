import type { ShapeTemplateId } from '../../design/domain/wardrobe/shape/outline';
import { createCardGroup } from '../../kit/presentation/folded-cards';
import { esc } from '../../kit/presentation/editor-format.js';
import { card } from '../../kit/presentation/section-parts';
import type { FurnitureOffer } from '../domain/furniture-offer';
import { catalogPhoto } from './catalog-art';
import { shapeTemplates } from './shape-art';

/** The cards of the shapes a wardrobe can have: the offered ones under the business's names, and its own where that is no
 * longer offered (a saved sloped wardrobe keeps its card, under the registry's name), in the registry's order. */
export function shapeCards(offer: Pick<FurnitureOffer, 'shapes' | 'offersShape'>, active: string): string[] {
  return shapeTemplates().filter(({ id }) => offer.offersShape(id) || id === active).map(({ id, name, note }) => card({
    attributes: `data-template="${esc(id)}"`, art: catalogPhoto('shape-' + id), name: offer.shapes.find(entry => entry.id === id)?.label ?? name, note, on: id === active,
  }));
}

/** Size's shapes, beside the room: a press gives the piece that one. */
export function createShapeRail({ document, host, offer, active, choose }: {
  readonly document: Document; readonly host: HTMLElement; readonly offer: Pick<FurnitureOffer, 'shapes' | 'offersShape'>;
  /** The shape the chosen piece has. */
  active(): string;
  choose(id: ShapeTemplateId): void;
}) {
  const group = createCardGroup(document, { title: 'Shape' });
  host.append(group.host);
  host.addEventListener('click', event => {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-template]')?.dataset.template;
    if (id) choose(id as ShapeTemplateId);
  });
  return { render: () => group.show(shapeCards(offer, active())) };
}
