import { APP_LANGUAGES, LANGUAGE_KEY, chooseLanguage, type AppLanguage, type Messages } from './languages';
import { translateMessage } from './message';
export { APP_LANGUAGES } from './languages';
export type { AppLanguage } from './languages';
const loaders = {
  de: () => import('./locales/de.json'), fr: () => import('./locales/fr.json'), es: () => import('./locales/es.json'),
  pl: () => import('./locales/pl.json'), pt: () => import('./locales/pt.json'), tr: () => import('./locales/tr.json'),
};
let language: AppLanguage = 'en', messages: Messages = {}, request = 0;
let fixedDocumentTitle: string | null = null;
const listeners = new Set<() => void>();
export const currentLanguage = () => language;
export const translate = (source: string) => translateMessage(source, messages, language);
/** One English word can mean two things: "Front" in the sense "door or drawer" is the message "Front (door or drawer)" where a language has one, else the plain "Front". */
export const translateInSense = (source: string, sense: string) => translateMessage(source, messages, language, sense);
export function setDocumentTitle(title: string | null): void {
  fixedDocumentTitle = title;
}
export function onLanguageChange(listener: () => void): () => void {
  listeners.add(listener); return () => listeners.delete(listener);
}
/** A display preference: changing it never remounts an editor or writes a project. */
export async function setLanguage(next: AppLanguage, persist = true): Promise<void> {
  if (!APP_LANGUAGES.some(item => item.code === next)) throw new Error('Unsupported language');
  const token = ++request;
  const loaded = next === 'en' ? {} : (await loaders[next]()).default;
  if (token !== request) return;
  messages = loaded; language = next;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
    // The studio's page title (B66): furnidraw's is one of the app's messages, so it is translated; a business's name shows as written.
    document.title = fixedDocumentTitle === null ? document.title : messages[fixedDocumentTitle] ?? fixedDocumentTitle;
  }
  if (persist) {
    try { localStorage.setItem(LANGUAGE_KEY, next); } catch { /* Preferences can be unavailable in private mode. */ }
  }
  for (const listener of listeners) listener();
}
export async function initializeLanguage(options?: { readonly firstVisit?: AppLanguage | undefined }): Promise<void> {
  let stored: string | null = null;
  try { stored = localStorage.getItem(LANGUAGE_KEY); } catch { /* Use the URL or browser preference. */ }
  const query = new URL(location.href).searchParams.get('lang');
  const chosen = chooseLanguage(query, stored, navigator.languages ?? [navigator.language], options?.firstVisit);
  // Preserve public app behaviour (first visit saves the chosen language); for a business studio's firstVisit
  // default, avoid persisting until the visitor explicitly picks a language.
  const persist = options?.firstVisit === undefined || query !== null || stored !== null;
  try { await setLanguage(chosen, persist); }
  catch { await setLanguage('en', persist); }
  // A URL-selected language is now a preference; a later in-app choice must survive refresh.
  if (query !== null) {
    const url = new URL(location.href); url.searchParams.delete('lang'); history.replaceState(history.state, '', url);
  }
}
