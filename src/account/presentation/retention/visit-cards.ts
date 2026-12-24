import type { KeepWorkOffer, KeepWorkOfferPorts, ReturnCardPorts, ReturnVisit } from './return-card.ports';
import type { UsageConsentPort, UsageConsentPorts } from './usage-consent.ports';
import { mountReturnCard } from './return-card';
import { watchKeepWorkOffer } from './keep-work-offer';
import { bindUsageConsent } from './usage-consent';
import { panelOverRoom, panelsOverRoom } from '../../../kit/presentation/panel-over-room';

/** The cards this visit may show, each given by the app only when it applies. */
export interface VisitCards {
  readonly returnVisit?: ReturnVisit | undefined;
  readonly keepWork?: KeepWorkOffer | undefined;
  readonly usageConsent?: UsageConsentPort | undefined;
}
interface Ports extends Pick<ReturnCardPorts, 'scene' | 'start' | 'allowedSteps' | 'blocking' | 'track'>, Pick<UsageConsentPorts, 'closeMenu' | 'toast' | 'dom'> {
  readonly lifetime: KeepWorkOfferPorts['lifetime'] & Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'frame'>;
  readonly cards: VisitCards;
  readonly account: { open(request: { reason: 'keep-work'; view: 'sign-up' }): void } | null;
  /** The person changed this design. */
  readonly reportedEdit: () => boolean;
}

const BUSY = ['make-on', 'assembly-studio-on'];
const OPEN = '.dd:not([hidden]), .cr-overlay:not([hidden]), .rc-card, .fv-gallery, .ai-overlay:not([hidden]), dialog[open]';

/** Welcome back, the offer to keep a guest's work, and the usage data banner. The cards come one at a time, never over an open panel. */
export function mountVisitCards({ dom, lifetime, track, cards, account, scene, start, allowedSteps, blocking, reportedEdit, closeMenu, toast }: Ports) {
  const app = dom.$('#app'), { returnVisit, keepWork, usageConsent } = cards;
  /** A panel the person opened. A section of the left bar is always open, so it is none; what lies over it is. */
  const panel = () => panelOverRoom(app) || !!app.querySelector(panelsOverRoom(app) ? '.pop.show' : '.editor-panel.show');
  const busy = () => BUSY.some(name => app.classList.contains(name)) || panel() || !!app.querySelector(OPEN);
  const keepSafe = () => account?.open({ reason: 'keep-work', view: 'sign-up' });
  if (returnVisit) lifetime.frame(() => lifetime.frame(() => mountReturnCard({ dom, lifetime, scene, track, start, allowedSteps,
    visit: account ? returnVisit : { ...returnVisit, keepSafe: false }, keepSafe, blocking })));
  if (keepWork && account) watchKeepWorkOffer({ dom, lifetime, offer: keepWork, track, keepSafe, busy,
    working: () => reportedEdit() && scene().wardrobes.length > 0, pieces: () => scene().wardrobes.length });
  if (usageConsent) bindUsageConsent({ dom, lifetime, usage: usageConsent, worked: reportedEdit, closeMenu, toast });
}
