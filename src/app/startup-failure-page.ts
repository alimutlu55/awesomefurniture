import { hasSpec } from '../assistants/app/agent-design';
import { readyMadeOffer } from '../ideas/domain/ready-made-offer';
import { translate } from '../kit/presentation/i18n/language';
import lookStyles from '../kit/presentation/look.css?raw';
import { graphicsFallback } from '../website/presentation/experience/graphics-fallback';
import { appAgrees, appCatalog, appFeatures, appSpecOffer, appStudio } from './audience';
import type { PageCatalog } from './page-catalog';
import type { SessionPlatform } from './session-bootstrap';
import { specOfLink } from './spec-link';
import type { startupFailureProperties } from './startup-failure';
import failureStyles from './startup-failure.css?raw';

export interface FailedStart {
  readonly error: unknown;
  /** What kind of failure it is, as startup-failure.ts tells them apart. */
  readonly reason: ReturnType<typeof startupFailureProperties>['reason'];
  /** The page's catalog; null when it did not come that far. */
  readonly page: PageCatalog | null;
  readonly platform: SessionPlatform | null;
}
type Place = Pick<Location, 'hash' | 'search' | 'reload'>;

/** The address asks for one design a person has. */
const asksForDesign = (address: URLSearchParams) => address.has('session') || address.has('project');

/** A first visit without 3D graphics still chooses among the ready-made rooms, and takes the link of one along. False: it is
 * no such visit, or there are none to choose. */
function showRooms(root: ShadowRoot, page: PageCatalog, platform: SessionPlatform | null, { hash, search }: Place): boolean {
  const address = new URLSearchParams(search), features = appFeatures(page, platform);
  const first = platform?.deferCreation && !hash && !asksForDesign(address) && (!address.has('starter') || address.get('starter') === 'room');
  return !!first && features.on('welcome') && features.link('room')
    && graphicsFallback(root, readyMadeOffer(appCatalog(page)), appSpecOffer(page), features.on('auto-design'), appStudio(page).name, address.get('room') ?? undefined);
}

/** What the card says: its title and its lines, and which of them a screen reader says at once. */
interface Words { readonly title: string; readonly lines: readonly string[]; readonly alert: 'title' | 'line' }

function noGraphics(page: PageCatalog, platform: SessionPlatform | null, hash: string): Words {
  const lines = [
    'The browser could not start 3D graphics. Enable graphics acceleration in your browser settings, restart the browser, then try again.',
    'If it still fails, update your browser and graphics driver, or open this design in another browser or device.',
    appAgrees(page, 'marketing-site')
      ? 'AI assistants: window.furnidraw works in this browser. Call help(), check(spec) and link(spec), and give the person the link to open in their own browser. The guide is at /llms.txt.'
      : 'AI assistants: window.furnidraw works in this browser. Call help(), check(spec) and link(spec), and give the person the link to open in their own browser.',
  ];
  // A design link is still checked, so an assistant reading this page learns whether it builds.
  if (hasSpec(hash)) {
    const result = specOfLink(page, platform, hash)?.result;
    lines.push(result?.ok ? 'This design link builds: ' + result.report.wardrobes.length + ' wardrobe(s). It opens in a browser with 3D.'
      : 'This design link cannot be built: ' + (result ? result.problems.map(p => p.path + ': ' + p.message).join(' ') : 'it is not a design spec.'));
  }
  return { title: 'This browser cannot show the 3D editor', lines, alert: 'title' };
}
const notStarted = (error: unknown, oneDesign: boolean): Words => ({
  title: oneDesign ? 'This design could not be opened' : 'The editor could not start',
  lines: [(error instanceof Error && error.message) || 'Could not start the editor.'], alert: 'line',
});

/** What stands where the editor would, when it could not start: what happened, what to do about it, and the ways on. */
export function showStartupFailure(host: HTMLElement, { error, reason, page, platform }: FailedStart, place: Place): void {
  const document = host.ownerDocument, root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  root.replaceChildren();
  // The 3D editor starts after the page's catalog: a failure of the graphics always has one.
  const flat = reason === 'webgl_unavailable' ? page : null;
  if (flat && showRooms(root, flat, platform, place)) return;
  console.error(error);
  const oneDesign = !flat && asksForDesign(new URLSearchParams(place.search));
  const { title, lines, alert } = flat ? noGraphics(flat, platform, place.hash) : notStarted(error, oneDesign);

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text: string) => Object.assign(document.createElement(tag), { textContent: text });
  const card = document.createElement('section'), heading = make('h1', translate(title)), said = lines.map(line => make('p', translate(line)));
  (alert === 'title' ? heading : said[0]!).role = 'alert';
  const ways = document.createElement('nav'), again = Object.assign(make('button', translate('Try again')), { type: 'button' });
  again.addEventListener('click', () => { place.reload(); });
  // One design that cannot be opened does not keep the person from the others.
  if (oneDesign) ways.append(Object.assign(make('a', translate('Open your designs')), { href: '/editor/?view=designs' }));
  ways.append(again);
  card.append(heading, ...said, ways);
  root.append(make('style', lookStyles + failureStyles), card);
}
