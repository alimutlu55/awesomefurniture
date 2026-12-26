import type { StarterDesign, StarterWardrobeShape } from '../../ideas/domain/project/starter-design';
import type { Category } from './room-catalog';

export interface GuideSection {
  title: string;
  body: string;
  list?: readonly string[];
}

export interface Guide {
  slug: string;
  label: string;
  title: string;
  description: string;
  eyebrow: string;
  heading: string;
  intro: string;
  shape: StarterWardrobeShape;
  /** The galleries of finished rooms (/designs/<category>/) the page links to, the nearest first; its translations do too. */
  rooms?: readonly Category[];
  /** What the page's buttons open in the editor, when not a wardrobe of `shape` (a kitchen, a chest of drawers...). */
  starter?: StarterDesign;
  sections: readonly GuideSection[];
  faqs?: readonly [string, string][];
  /** A translated page: its language (a studio language other than English) and the slug of the English page it
   * translates, which it shares hreflang alternates with. Absent on English pages. */
  lang?: string;
  translationOf?: string;
  /** Guide articles: when the guide was first published and last changed in substance (ISO dates, YYYY-MM-DD). */
  published?: string;
  updated?: string;
}
