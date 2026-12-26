import { bindLocalizedUi } from '../../kit/presentation/i18n/localized-ui';
import { scopeEditorStyles } from '../../kit/presentation/editor-styles';
import { bindPageViewport } from '../../kit/presentation/page-viewport';
import { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import lookStyles from '../../kit/presentation/look.css?raw';
import loadingStyles from '../../kit/presentation/components/loading-state.css?raw';
import type { TrackEvent } from '../../usage/application/analytics-port';
import type { AccountPlatform } from './account.ports';
import { createAccountSheet } from './account-sheet';
import accountStyles from './account.css?raw';
import creditsStyles from './credits/credits.css?raw';

interface Ports { readonly page: Document; readonly platform: AccountPlatform; readonly track?: TrackEvent | undefined; readonly legalPages?: boolean | undefined }

/** The account sheet where no editor is open: over the pages with the person's designs and images. What was found of a guest
 * is asked here too, as in the editor. Lets every press through while the sheet is closed. */
export function createAccountWindow({ page, platform, track, legalPages }: Ports) {
  const host = page.createElement('div'), lifetime = createEditorLifetime();
  host.id = 'account-window';
  const shadow = host.attachShadow({ mode: 'open' }), style = page.createElement('style');
  style.textContent = ':host{position:fixed;inset:0;z-index:95;container-type:size;pointer-events:none;font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}'
    + '.cr-overlay{pointer-events:auto}button,input{font-family:inherit}\n' + scopeEditorStyles(lookStyles + creditsStyles + accountStyles + loadingStyles, []);
  shadow.append(style); page.body.append(host);
  const stopTranslation = bindLocalizedUi(shadow), freeViewport = bindPageViewport(host, page.defaultView!);
  const sheet = createAccountSheet({ place: shadow, lifetime, platform, track, legalPages });
  const open: typeof sheet.open = (...asked) => { host.dataset.theme = page.documentElement.dataset.theme ?? 'light'; return sheet.open(...asked); };
  return { open, dispose() { lifetime.dispose(); stopTranslation(); freeViewport(); host.remove(); } };
}
