import type { UsageConsentPorts } from './usage-consent.ports';
import { PRIVACY_PAGE } from '../../../kit/presentation/components/legal-links';

const CHART = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20v-6M12 20V4M19 20v-9"/></svg>';

/**
 * The consent banner, as sites usually show it: on opening, at the bottom, until it is answered, with Accept and Reject in
 * one style. It never blocks the editor, and no answer is never a yes. The menu's "Usage data" turns it off at once, or
 * shows the banner again to turn it on.
 */
export function bindUsageConsent({ dom, lifetime, usage, worked, closeMenu, toast }: UsageConsentPorts) {
  const app = dom.$('#app'), page = app.ownerDocument;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => {
    const node = page.createElement(tag); node.className = className; node.textContent = text; return node;
  };
  let banner: HTMLElement | null = null;

  const item = el('button', 'mi usage-menu'), state = el('small', '');
  item.type = 'button'; item.setAttribute('role', 'menuitemcheckbox');
  item.innerHTML = CHART + '<span>Usage data</span>'; item.append(state);
  dom.$('#menu').querySelector('.legal-menu')?.after(item);
  const paint = () => { const on = usage.choice() === 'yes'; state.textContent = on ? 'On' : 'Off'; item.setAttribute('aria-checked', String(on)); };
  paint();
  // Another tab may have changed it.
  lifetime.listen(dom.$('#menu-btn'), 'click', paint);
  lifetime.listen(item, 'click', () => {
    closeMenu();
    if (usage.choice() !== 'yes') { show('menu'); banner?.focus(); return; }
    usage.choose('no', 'menu', worked()); paint();
    toast('Usage data is off.');
  });

  function show(from: 'banner' | 'menu') {
    if (banner) return;
    const made = el('section', 'usage-banner'), text = el('p', ''), policy = el('a', '', 'Privacy Policy'), actions = el('div', 'usage-actions');
    made.setAttribute('role', 'region'); made.setAttribute('aria-label', 'Usage data'); made.tabIndex = -1;
    policy.href = PRIVACY_PAGE; policy.target = '_blank'; policy.rel = 'noopener';
    text.append(el('span', '', 'We use cookies and similar technologies to analyse usage and improve this site.'), ' ', policy);
    for (const [label, choice] of [['Accept', 'yes'], ['Reject', 'no']] as const) {
      const button = el('button', '', label); button.type = 'button'; actions.append(button);
      lifetime.listen(button, 'click', () => { made.remove(); banner = null; usage.choose(choice, from, worked()); paint(); });
    }
    made.append(text, actions); banner = made;
    // Beside the editor rather than in it, so a press on the banner is no press on the design or its cards.
    app.after(made); usage.shown();
  }
  lifetime.cleanup(() => { banner?.remove(); item.remove(); });
  if (!usage.choice()) show('banner');
}
