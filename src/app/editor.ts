import { plannedRefused } from '../spec/domain/sets/set-requirements';
import { initializeLanguage, setDocumentTitle, translate } from '../kit/presentation/i18n/language';
import { useFirstVisitLengthUnit } from '../kit/presentation/length-unit-state';
import { startPage } from './page-install';
import type { PageCatalog } from './page-catalog';
import { bindLocalizedUi } from '../kit/presentation/i18n/localized-ui';
import { browserStorage } from '../kit/infrastructure/browser-storage';
import { preloadOakTextures } from '../view-3d/presentation/wood-textures';
import type { mountEditor } from '../editor/presentation/mount-editor';
import { createAgentApi, registerWebMcpTools } from '../assistants/app/agent-api';
import { specLinkMade } from '../assistants/app/agent-design';
import { designFromLink, hasDesign } from '../assistants/app/design-link';
import { prepareSession } from './session-bootstrap';
import { createDesignWorkspace } from './design-workspace';
import { takeCheckoutReturn } from './credit-platform';
import { createLoadingPlaceholder } from '../kit/presentation/components/loading-state';
import { createAnalyticsPlatform, sessionStart } from './analytics-platform';
import { usageConsentFor } from './usage-consent';
import { openUsageConsentStore } from '../usage/infrastructure/usage-consent-store';
import { openVisitHistory } from '../usage/infrastructure/visit-history';
import { keepWorkFor, returnVisitFor } from './return-visit';
import type { SessionPlatform } from './session-bootstrap';
import { starterCategory, starterDesignFromUrl } from '../ideas/domain/project/starter-design';
import { readyMadeOffer } from '../ideas/domain/ready-made-offer';
import { buildStarterDesign } from '../ideas/application/projects/build-starter-design';
import { startupFailureProperties } from './startup-failure';
import { showStartupFailure } from './startup-failure-page';
import { hasSpec, specOfLink } from './spec-link';
import { appAgrees, appCatalog, appFeatures, appSpecOffer, appStudio } from './audience';
import '../kit/presentation/components/loading-state.css';

/** What a design link that opens nothing is told with. */
const LINK_FAILED='This design link could not be opened';

const root=document.querySelector<HTMLElement>('#editor-root');
if(!root) throw new Error('Editor mount point is missing.');
const startup = document.querySelector<HTMLElement>('#workspace-loading') ?? document.createElement('div');
startup.className = 'ui-loading-startup';
startup.replaceChildren(createLoadingPlaceholder(document, 'Opening your workspace…', 'canvas'));
const startupCopy = document.createElement('p'); startupCopy.textContent = 'Opening your workspace…'; startup.append(startupCopy);
document.body.append(startup);
const stopStartupTranslation = bindLocalizedUi(startup);
let editor:ReturnType<typeof mountEditor>|null=null;
// What saves the open design for an agent (agent-api.ts save): the workspace's own saving, once it has started.
let saveOpenDesign:()=>Promise<boolean>=()=>Promise.resolve(false);
let shareOpenDesign:()=>Promise<string>=()=>Promise.reject(new Error('Your design is still opening. Try again.'));
let platform:SessionPlatform|null=null;
// The page's catalog, resolved from its entry as the page starts (startPage); null until then, and when it failed.
let page:PageCatalog|null=null;
// This browser's visits, for the Welcome back card: how long the person was away. Never sent.
const visits=openVisitHistory(browserStorage('localStorage'));
// First-party product analytics: off in automated browsers and with Do Not Track, and sent only once
// an installed catalog agrees `analytics` (B88).
const usageStore=openUsageConsentStore({local:browserStorage('localStorage'),session:browserStorage('sessionStorage')});
const analytics=createAnalyticsPlatform(new URL(location.href),document,()=>appAgrees(page,'analytics'),usageStore.sessionId);
const leaving=()=>{analytics.flush();visits.touch();};
const onPageHidden=()=>{if(document.visibilityState==='hidden')leaving();};
document.addEventListener('visibilitychange',onPageHidden);
async function main(): Promise<void> {
 // The page's entry is the only source (B86): furnidraw's on its own pages, a business's on its host. Without one this
 // throws "This page has no studio entry." and the start-up error page shows it.
 // AI agents are welcome: a guide and functions on window.furnidraw (WebMCP tools where offered), only once the page's
 // catalog is installed (B87). They are ready before the editor and stay when it cannot start (agents' browsers often
 // have no WebGL).
 const started=startPage(document,window,p=>createAgentApi(p.studioCtx,()=>editor,location,analytics.track,()=>appFeatures(p,platform),()=>saveOpenDesign(),()=>shareOpenDesign()));
 const {agents}=started, here=started.page;
 page=here;
 const studio = appStudio(here);
 setDocumentTitle(studio.title ?? studio.name);
 if (studio.lengthUnit) useFirstVisitLengthUnit(studio.lengthUnit);
 console.info(`${studio.name}: AI agents can design here. Call window.furnidraw.help() for the guide${appAgrees(here, 'marketing-site') ? ', or read /llms.txt.' : '.'}`);
 await initializeLanguage({ firstVisit: studio.language });
 const url=new URL(location.href);
 preloadOakTextures(document);
 // A starter the business does not offer is refused: the session opens as if there were none (B24).
 const offer = readyMadeOffer(appCatalog(here));
 const requestedStarter = starterDesignFromUrl(url, offer, key => appFeatures(here, null).link(key), plannedRefused(offer, appFeatures(here, null).on('auto-design')));
 // The starter is built under the same catalog's offer and items (B67).
 const starterDesign = requestedStarter && buildStarterDesign(requestedStarter, crypto.randomUUID(), appSpecOffer(here), studio.startingRoom, appFeatures(here, null).on('auto-design'));
 const starter = starterDesign && { ...starterDesign, name: translate(starterDesign.name) };
 const initialFeatures = appFeatures(here, null);
 platform=await prepareSession(here, url, starter, initialFeatures.link('design'), appAgrees(here, 'account'));
 const session=platform;
 const features=appFeatures(here, session);
 registerWebMcpTools(agents,document,navigator,features);
 const checkout=features.link('checkout') ? takeCheckoutReturn(new URL(location.href),history) : null;
 if(session.sharedSession) analytics.track('shared_link_opened',{link_kind:'session',status:session.sharedSession});
 // A design link opens that design, on loading and when the link changes: #design= is a design someone
 // shared (the whole design), #spec= one an assistant described.
 const openLink=async()=>{
  editor?.tell(null);
  if(features.link('design') && hasDesign(location.hash)) {
   await designFromLink(here.studioCtx, location.hash).then(project=>{editor?.replaceDesign(project);editor?.notify('This is the shared design. Undo goes back to yours.');
    analytics.track('shared_link_opened',{link_kind:'design_hash',status:'opened'});},
    ()=>{editor?.tell({title:LINK_FAILED,text:'It is damaged or cut short. Ask for the link again.'});
    analytics.track('shared_link_opened',{link_kind:'design_hash',status:'invalid'});});
   return;
  }
  if(!hasSpec(location.hash)) return;
  const built=specOfLink(here,session,location.hash,true);
  analytics.track('shared_link_opened',{link_kind:'spec_hash',status:built?.project?'opened':'invalid',made:specLinkMade(url.search,location.hash)});
  if(built?.project) editor?.replaceDesign(built.project, url.searchParams.get('edit') === 'wardrobe');
  else if(built && !built.result.ok) editor?.tell({title:LINK_FAILED,text:'If an assistant made this link, give it these problems. It can then make a new one.',
   details:{lines:built.result.problems.map(p=>(p.path ? p.path+': ' : '')+p.message),copy:'Copy problems for AI'}});
  else editor?.tell({title:LINK_FAILED,text:'It does not hold a design. Ask for the link again.'});
 };
 analytics.track('editor_session_started', sessionStart(url, session, starter && requestedStarter && (requestedStarter.kind === 'kitchen' ? 'kitchen' : 'wardrobe'), document.referrer));
 const returnVisit=returnVisitFor(url,session,visits,!!starter,!!navigator.webdriver,features.link('design'));
 const keepWork=keepWorkFor(url,session,visits,returnVisit);
 // Asked only where the privacy policy it points to is served.
 const usageConsent=usageConsentFor(url,usageStore,analytics.track,appAgrees(here,'analytics')&&appAgrees(here,'marketing-site'));
 const workspace=createDesignWorkspace({root:root!,platform:session,analytics,returnVisit,keepWork,usageConsent,features,specOffer:appSpecOffer(here),studio,
  legalPages:appAgrees(here,'marketing-site'),begin:starter && requestedStarter ? {category:starterCategory(requestedStarter)} : undefined,
  changed:value=>{editor=value;(window as unknown as {__furnidrawEditor?: typeof value}).__furnidrawEditor=value;},initialLink:openLink,checkout});
 saveOpenDesign=()=>workspace.save();
 shareOpenDesign=()=>workspace.share();
 startup.remove();
 await workspace.start();
 if (starter && requestedStarter) {
  analytics.track('starter_design_loaded', { product: requestedStarter.kind === 'kitchen' ? 'kitchen' : 'wardrobe' });
 }
 // The session opens all the same, on what the person had: that is not what the link promised.
 if(url.searchParams.get('starter') && !requestedStarter && !url.hash && !['session','project','view'].some(name=>url.searchParams.has(name))) editor?.notify('The ready-made design of this link was not found.');
 window.addEventListener('hashchange',openLink);
 const dispose=()=>{window.removeEventListener('hashchange',openLink);document.removeEventListener('visibilitychange',onPageHidden);
  workspace.dispose();analytics.dispose();};
 window.addEventListener('pagehide',event=>{leaving();if(!event.persisted)dispose();},{once:true});
 import.meta.hot?.dispose(dispose);
}
void main().finally(() => { stopStartupTranslation(); startup.remove(); }).catch(error=>{
 editor=null;
 const failure=startupFailureProperties(error,navigator);
 analytics.track('editor_startup_failed',failure);
 analytics.flush();
 showStartupFailure(root,{error,reason:failure.reason,page,platform},location);
});
