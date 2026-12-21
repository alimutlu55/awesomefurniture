import en from './assistant-locales/en.json';
import de from './assistant-locales/de.json';
import fr from './assistant-locales/fr.json';
import es from './assistant-locales/es.json';
import pl from './assistant-locales/pl.json';
import pt from './assistant-locales/pt.json';
import tr from './assistant-locales/tr.json';

/** The AI assistants page's words. The names of the assistants' own buttons stay as their makers write them in English. */
export type AssistantsCopy = typeof en;
const copies: Record<string, AssistantsCopy> = { en, de, fr, es, pl, pt, tr };
export const assistantsCopy = (lang: string): AssistantsCopy => copies[lang] ?? en;
export const assistantsPath = (lang: string) => `/${assistantsCopy(lang).slug}/`;
export const ASSISTANTS_SLUG = en.slug;
/** The page in every language, English first. */
export const assistantsVersions = Object.keys(copies).map(lang => ({ lang, path: assistantsPath(lang) }));
