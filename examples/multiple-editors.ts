import {mountEditor} from '../src/presentation/editor/mount-editor';
import {specOffer} from '../src/application/spec/build-from-spec';
import {platformCatalog} from '../src/domain/catalog/platform-catalog';
import {readBusinessCatalogSource} from '../src/app/business-entry';
import {featuresPort} from '../src/domain/features/feature-on';
import {studioSettings} from '../src/domain/catalog/business-profile';
/** The platform's ports, named: the editor takes no default (B79). */
const platform={features:featuresPort(platformCatalog(),'clients'),specOffer:specOffer(platformCatalog()),studio:studioSettings(readBusinessCatalogSource(document).profile.studio!)};
const first=document.querySelector<HTMLElement>('#first')!;
const second=document.querySelector<HTMLElement>('#second')!;
const status=document.querySelector<HTMLOutputElement>('#mount-status')!;
let firstEditor:ReturnType<typeof mountEditor>|undefined=mountEditor({...platform,root:first});
const secondEditor=mountEditor({...platform,root:second});
document.querySelector<HTMLButtonElement>('#dispose-first')!.onclick=()=>{firstEditor?.dispose();firstEditor=undefined;status.value='First editor disposed; second remains mounted';};
document.querySelector<HTMLButtonElement>('#mount-first')!.onclick=()=>{if(!firstEditor){firstEditor=mountEditor({...platform,root:first});status.value='Both editors mounted';}};
window.addEventListener('pagehide',()=>{firstEditor?.dispose();secondEditor.dispose();},{once:true});
import.meta.hot?.dispose(()=>{firstEditor?.dispose();secondEditor.dispose();});
