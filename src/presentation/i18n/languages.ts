import { supportedLanguage, type AppLanguage } from '../../domain/language/app-languages';

export { APP_LANGUAGES, supportedLanguage, type AppLanguage } from '../../domain/language/app-languages';

export type Messages = Readonly<Record<string, string>>;
export const LANGUAGE_KEY = 'furnidraw.language';
export function chooseLanguage(query: string | null, stored: string | null, preferred: readonly string[]): AppLanguage {
  return supportedLanguage(query) ?? supportedLanguage(stored) ?? preferred.map(supportedLanguage).find(Boolean) ?? 'en';
}
