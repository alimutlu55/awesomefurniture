import { roomSize, starterLayouts } from '../../ideas/application/projects/starter-layouts';
import { BUILT_IN_LAYOUTS } from '../../ideas/application/projects/built-in-layouts';
import type { SpecOffer } from '../../spec/application/spec-offer';
import type { RoomTemplateId } from '../../ideas/domain/rooms/room-templates';
import { homePath } from './translations';
import en from './room-locales/en.json';
import de from './room-locales/de.json';
import es from './room-locales/es.json';
import fr from './room-locales/fr.json';
import pl from './room-locales/pl.json';
import pt from './room-locales/pt.json';
import tr from './room-locales/tr.json';
import enPages from './room-locales/en-categories.json';
import dePages from './room-locales/de-categories.json';
import esPages from './room-locales/es-categories.json';
import frPages from './room-locales/fr-categories.json';
import plPages from './room-locales/pl-categories.json';
import ptPages from './room-locales/pt-categories.json';
import trPages from './room-locales/tr-categories.json';

export type Category = keyof typeof enPages.categories;
const copies: Record<string, typeof en> = { en, de, es, fr, pl, pt, tr };
const pages: Record<string, typeof enPages> = { en: enPages, de: dePages, es: esPages, fr: frPages, pl: plPages, pt: ptPages, tr: trPages };
export const roomCopy = (lang: string) => copies[lang] ?? en;
export const categoryCopy = (lang: string) => pages[lang] ?? enPages;
export const categoryPath = (lang: string, key: Category) => homePath(lang) + 'designs/' + categoryCopy(lang).categories[key].slug + '/';

export interface Layout {
  id: RoomTemplateId;
  width: number;
  depth: number;
  area: number;
}

// Both the gallery and comparison pages follow the editor's availability and actual starter dimensions.
export function roomGroups(offer: SpecOffer) {
  const groups = new Map<Category, Layout[]>();
  for (const entry of starterLayouts(offer, true)) {
    if (!Object.hasOwn(BUILT_IN_LAYOUTS, entry.id)) continue;
    const id = entry.id as RoomTemplateId, key = entry.item.room as Category;
    const { width, depth } = roomSize(entry.item.spec.room ?? {});
    if (!width || !depth || !Object.hasOwn(enPages.categories, key)) throw new Error('Missing room page data for ' + id);
    const group = groups.get(key) ?? [];
    group.push({ id, width, depth, area: width * depth / 10000 });
    groups.set(key, group);
  }
  return groups;
}
