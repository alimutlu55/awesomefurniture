import { ASSISTANTS_SLUG, assistantsVersions } from './assistants-copy';
import type { Guide } from './guide-types';
import { page as deWardrobe } from './translated/de/wardrobe-designer';
import { page as deKitchen } from './translated/de/kitchen-cabinet-design-software';
import { page as deUnderStairs } from './translated/de/under-stairs-wardrobe';
import { page as deSloped } from './translated/de/sloped-ceiling-wardrobe-designer';
import { page as deCutList } from './translated/de/cabinet-cut-list-generator';
import { page as frWardrobe } from './translated/fr/wardrobe-designer';
import { page as frKitchen } from './translated/fr/kitchen-cabinet-design-software';
import { page as frUnderStairs } from './translated/fr/under-stairs-wardrobe';
import { page as frCutList } from './translated/fr/cabinet-cut-list-generator';
import { page as esWardrobe } from './translated/es/wardrobe-designer';
import { page as esKitchen } from './translated/es/kitchen-cabinet-design-software';
import { page as esUnderStairs } from './translated/es/under-stairs-wardrobe';
import { page as esCutList } from './translated/es/cabinet-cut-list-generator';
import { page as plWardrobe } from './translated/pl/wardrobe-designer';
import { page as plKitchen } from './translated/pl/kitchen-cabinet-design-software';
import { page as plUnderStairs } from './translated/pl/under-stairs-wardrobe';
import { page as plCutList } from './translated/pl/cabinet-cut-list-generator';
import { page as plDrawings } from './translated/pl/furniture-technical-drawings';
import { page as ptWardrobe } from './translated/pt/wardrobe-designer';
import { page as ptKitchen } from './translated/pt/kitchen-cabinet-design-software';
import { page as ptUnderStairs } from './translated/pt/under-stairs-wardrobe';
import { page as ptCutList } from './translated/pt/cabinet-cut-list-generator';
import { page as trWardrobe } from './translated/tr/wardrobe-designer';
import { page as trKitchen } from './translated/tr/kitchen-cabinet-design-software';
import { page as trUnderStairs } from './translated/tr/under-stairs-wardrobe';
import { page as trCutList } from './translated/tr/cabinet-cut-list-generator';

/** The pages written in the site's other languages (one directory per language, `translated/<lang>/`), each the
 * translation of an English page (`translationOf`), in the order of `languages` (translations.ts). A page is translated
 * for the people who search in that language, so a language can have pages of its own (Polish searches ask for furniture
 * drawings); the guides it links to that have no translation stay English. */
export const translatedPages: readonly Guide[] = [
  deWardrobe, deKitchen, deUnderStairs, deSloped, deCutList,
  frWardrobe, frKitchen, frUnderStairs, frCutList,
  esWardrobe, esKitchen, esUnderStairs, esCutList,
  plWardrobe, plKitchen, plUnderStairs, plCutList, plDrawings,
  ptWardrobe, ptKitchen, ptUnderStairs, ptCutList,
  trWardrobe, trKitchen, trUnderStairs, trCutList,
];

/** One language a page is written in, and its address. */
export interface PageVersion { readonly lang: string; readonly path: string }

/** Every language a page is written in, English first; empty for a page with no translation. Read by the page's
 * hreflang alternates, the sitemap and its language menu. */
export function pageVersions(guide: Pick<Guide, 'slug' | 'translationOf'>): PageVersion[] {
  const base = guide.translationOf ?? guide.slug;
  if (base === ASSISTANTS_SLUG) return [...assistantsVersions];
  const translations = translatedPages.filter(page => page.translationOf === base);
  if (!translations.length) return [];
  return [{ lang: 'en', path: `/${base}/` }, ...translations.map(page => ({ lang: page.lang!, path: `/${page.slug}/` }))];
}

/** The translated pages of one language, in the order the English pages are listed. */
export const pagesInLanguage = (lang: string): readonly Guide[] => translatedPages.filter(page => page.lang === lang);
