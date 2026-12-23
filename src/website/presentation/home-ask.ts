import { assistantsPath } from './assistants-copy';
import { homeCopy } from './home-copy';
import { escapeHtml as e } from './seo';

/**
 * The home page's second sheet: a room and its wardrobes designed by asking an AI assistant. Three messages, each with
 * the editor's own picture of the design after it; pressing one shows its picture, by the stylesheet alone (home-ask.css).
 */
const PICTURES = ['room', 'wardrobe', 'finish'] as const;
/** The message shown first: the room and the inside of its wardrobes together. */
const SHOWN = 'wardrobe';

/** The line under the first screen's buttons. On a phone it is the only way to the page above the footer. */
export const askLine = (lang: string): string =>
  `<p class="hero-ask"><a href="${assistantsPath(lang)}">${e(homeCopy(lang).studio.ask.hero)}</a></p>`;

export function askSection(lang: string): string {
  const t = homeCopy(lang).studio.ask, says = PICTURES.map((id, i) => ({ id, say: t.says[i]![0]!, alt: t.says[i]![1]! }));
  return `<section class="sheet ask" id="ask" aria-labelledby="ask-title"><div class="wrap split">
    <div class="split-copy"><p class="label" data-reveal>${e(t.label)}</p><h2 id="ask-title" data-reveal>${e(t.title)} <em>${e(t.em)}</em></h2>
      <p class="lede" data-reveal>${e(t.lede)}</p>
      <fieldset class="ask-says" data-reveal><legend class="sr-only">${e(t.pick)}</legend>${says.map(({ id, say }) =>
        `<label><input type="radio" name="ask" value="${id}"${id === SHOWN ? ' checked' : ''}><span>${e(say)}</span></label>`).join('')}</fieldset>
      <div class="ask-go" data-reveal><a class="btn" href="${assistantsPath(lang)}">${e(t.connect)} <span aria-hidden="true">→</span></a><p>${e(t.plans)}</p></div></div>
    <figure class="ask-view" data-reveal>${says.map(({ id, alt }) =>
      `<img data-ask="${id}" src="/assets/home-ask/${id}.webp" alt="${e(alt)}" width="1480" height="935" loading="lazy">`).join('')}</figure>
  </div></section>`;
}
