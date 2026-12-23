import { supportedLanguage, type AppLanguage } from '../../../basics/domain/language/app-languages';

export { APP_LANGUAGES, supportedLanguage, type AppLanguage } from '../../../basics/domain/language/app-languages';

export type Messages = Readonly<Record<string, string>>;
export const LANGUAGE_KEY = 'furnidraw.language';
export function chooseLanguage(
  query: string | null,
  stored: string | null,
  preferred: readonly string[],
  firstVisit?: AppLanguage | null,
): AppLanguage {
  return supportedLanguage(query)
    ?? supportedLanguage(stored)
    ?? supportedLanguage(firstVisit)
    ?? preferred.map(supportedLanguage).find(Boolean)
    ?? 'en';
}
