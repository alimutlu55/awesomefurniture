import type { Catalog } from '../../setup/domain/resolve-catalog';
import { studioContext } from '../../catalogue/domain/studio-context';
import { CATALOG_TOPICS, loadTopicData, type CatalogItem } from './agent-catalog-topics';

/**
 * The catalog tool: everything a business offers an agent, by topic, read from its profile through the collections (B91),
 * so a new item, an own item or one the business declines changes what is listed and nothing here. Without a topic it
 * lists the topics and how many items each has; with one, a page of items, narrowed by what the agent asks: a part a
 * finish is made for, a type, a maker, words in a name or code, or the colour nearest a hex.
 */
export interface CatalogQuery {
  readonly topic?: string | undefined;
  /** Finishes: the part it is for (carcass, fronts, back, drawers, worktop, backsplash). */
  readonly part?: string | undefined;
  /** The item's `type` (a finish's kind, a storage piece's category, a kitchen unit's unit…). */
  readonly type?: string | undefined;
  /** Wall paints: the maker. */
  readonly maker?: string | undefined;
  /** Words that must all be in its id, name, code or maker. */
  readonly search?: string | undefined;
  /** A colour as "#rrggbb": the items nearest it first. */
  readonly colour?: string | undefined;
  readonly page?: number | undefined;
}

export const CATALOG_PAGE = 40;
const PARTS: Readonly<Record<string, string>> = { back: 'backing' };
const words = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9#]+/).filter(Boolean);
const rgb = (hex: unknown) => {
  const m = typeof hex === 'string' ? /^#?([0-9a-f]{6})$/i.exec(hex.trim()) : null;
  return m ? [0, 2, 4].map(i => parseInt(m[1]!.slice(i, i + 2), 16)) : null;
};
/** How far apart two colours look: a weighted distance that follows the eye more than plain RGB does. */
function colourDistance(a: readonly number[], b: readonly number[]) {
  const mean = (a[0]! + b[0]!) / 2, [dr, dg, db] = [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
  return Math.sqrt((2 + mean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - mean) / 256) * db * db);
}

const QUERY = ['topic', 'part', 'type', 'maker', 'search', 'colour', 'page'];

export type CatalogAnswer =
  | { readonly topics: readonly { topic: string; title: string; items: number; filters: readonly string[] }[]; readonly hint: string }
  | { readonly topic: string; readonly title: string; readonly total: number; readonly page: number; readonly pages: number;
    readonly items: readonly CatalogItem[]; readonly types?: readonly string[]; readonly next?: Record<string, unknown>; readonly ignored?: string }
  | { readonly error: string };

export async function agentCatalog(catalog: Catalog, query: CatalogQuery = {}, origin = ''): Promise<CatalogAnswer> {
  await loadTopicData();
  return answerCatalog(catalog, query, origin);
}

function answerCatalog(catalog: Catalog, query: CatalogQuery, origin: string): CatalogAnswer {
  const known = studioContext(catalog);
  if (!query.topic) {
    const topics = CATALOG_TOPICS.map(t => ({ topic: t.key, title: t.title, items: t.items(known, catalog).length, filters: ['search', ...(t.filters ?? []), 'page'] }));
    return { topics, hint: 'Ask for one topic: {"topic": "finishes", "part": "fronts", "colour": "#1f3a5f"}.' };
  }
  const topic = CATALOG_TOPICS.find(t => t.key === query.topic);
  if (!topic) return { error: `There is no topic "${query.topic}". The topics are: ${CATALOG_TOPICS.map(t => t.key).join(', ')}.` };
  const all = topic.items(known, catalog);
  let items = all;
  const part = query.part && (PARTS[query.part] ?? query.part);
  if (part) items = items.filter(item => Array.isArray(item.parts) && item.parts.includes(part));
  if (query.type) items = items.filter(item => item.type === query.type);
  if (query.maker) items = items.filter(item => words(String(item.maker ?? '')).join('') === words(query.maker!).join(''));
  if (query.search) {
    const asked = words(query.search);
    items = items.filter(item => {
      const text = words([item.id, item.name, item.code, item.maker, item.type].filter(Boolean).join(' ')).join(' ');
      return asked.every(w => text.includes(w));
    });
  }
  const target = rgb(query.colour);
  if (query.colour && !target) return { error: 'Give the colour as "#rrggbb".' };
  if (target) items = items.filter(item => rgb(item.hex)).map(item => ({ item, d: colourDistance(rgb(item.hex)!, target) }))
    .sort((a, b) => a.d - b.d).map(x => x.item);
  // A filter the catalog does not have changes nothing: said, or the whole list reads as what was asked for.
  const unknown = Object.keys(query).filter(name => !QUERY.includes(name));
  const pages = Math.max(1, Math.ceil(items.length / CATALOG_PAGE)), page = Math.min(Math.max(1, Math.floor(query.page ?? 1)), pages);
  const types = [...new Set(all.map(item => item.type).filter((t): t is string => typeof t === 'string'))];
  const absolute = (item: CatalogItem): CatalogItem => typeof item.picture === 'string' && item.picture.startsWith('/') ? { ...item, picture: origin + item.picture } : item;
  return {
    topic: topic.key, title: topic.title, total: items.length, page, pages,
    ...(unknown.length ? { ignored: `The catalog has no ${unknown.map(n => `"${n}"`).join(', ')}: it was not used. It takes ${QUERY.join(', ')}.` } : {}),
    items: items.slice((page - 1) * CATALOG_PAGE, page * CATALOG_PAGE).map(absolute),
    ...(types.length > 1 ? { types } : {}),
    ...(page < pages ? { next: { ...query, page: page + 1 } } : {}),
  };
}
