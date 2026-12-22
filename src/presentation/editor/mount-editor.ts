import { bindLocalizedUi } from '../i18n/localized-ui';
import { onLanguageChange } from '../i18n/language';
import { refreshContextualToolbar } from './contextual-toolbar.js';
import { createLanguageControl } from '../i18n/language-control';
import languageStylesheet from '../i18n/language-control.css?raw';
import { scopeEditorStyles } from './editor-styles';
import { startEditor } from './editor-runtime.js';
import { createEditorDom } from './editor-dom.js';
import type { EditorScene } from '../../application/projects/editor-scene';
import rawMarkup from './editor.html?raw';
import { withPossessionFields } from './possession-fields';
import stylesheet from './editor.css?raw';
import decorStylesheet from './decor-picker.css?raw';
import mobileStylesheet from './mobile.css?raw';
import mobileSheetStylesheet from './mobile-sheet.css?raw';
import shapeStylesheet from './shape.css?raw';
import studioStylesheet from './studio.css?raw';
import fixturesStylesheet from './fixtures.css?raw';
import surfaceShapeStylesheet from './surface-shape.css?raw';
import toolbarLayoutStylesheet from './toolbar-layout.css?raw';
import doorMarksStylesheet from './door-marks.css?raw';
import furnitureStylesheet from './furniture.css?raw';
import legsTopStylesheet from './legs-top.css?raw';
import focusedEditingStylesheet from './focused-editing.css?raw';
import tactileStylesheet from './tactile-controls.css?raw';
import measurementStylesheet from '../components/measurement-badge.css?raw';
import smartGuideStylesheet from './smart-guides.css?raw';
import drawingsStylesheet from '../drawings/drawings.css?raw';
import designImageStylesheet from '../ai/design-image.css?raw';
import designImageLoadingStylesheet from '../ai/design-image-loading.css?raw';
import creditsStylesheet from '../credits/credits.css?raw';
import type { CreditsPlatform } from '../credits/credits.ports';
import accountStylesheet from '../account/account.css?raw';
import type { AccountPlatform } from '../account/account.ports';
import { noopAnalytics, type AnalyticsPort } from '../../application/analytics/analytics-port';
import experienceStylesheet from '../experience/experience.css?raw';
import firstVisitStyles from '../experience/first-visit.css?raw';
import wardrobeStepsStyles from '../experience/wardrobe-steps.css?raw';
import welcomeStylesheet from '../experience/welcome.css?raw';
import loadingStylesheet from '../components/loading-state.css?raw';
import studio2DStylesheet from './studio-2d.css?raw';
import makeStylesheet from '../make/make.css?raw';
import sketchStylesheet from '../sketch/sketch.css?raw';
import sketchPhoneStylesheet from '../sketch/sketch-phone.css?raw';
import introCardStylesheet from '../components/intro-card.css?raw';
import insightStylesheet from '../insight/insight.css?raw';
import backdropStylesheet from './studio-backdrop.css?raw';
import returnCardStylesheet from '../retention/return-card.css?raw';
import usageConsentStylesheet from '../retention/usage-consent.css?raw';
import type { KeepWorkOffer, ReturnVisit } from '../retention/return-card.ports';
import type { UsageConsentPort } from '../retention/usage-consent.ports';
import type { StudioSettings } from '../../domain/catalog/business-profile';
import type { SpecOffer } from '../../application/spec/build-from-spec';
import type { FeaturesPort } from '../../domain/features/feature-on';
export interface MountEditorOptions {
    root: HTMLElement;
    designId?: string | undefined;
    initialScene?: EditorScene | undefined;
    /** Makes a link that opens a design; given, the menu offers Share design. */
    shareLink?: ((scene: EditorScene) => Promise<string>) | undefined;
    onBack?: (() => void) | undefined;
    /** Given, the toolbar shows the credit balance and paid features charge credits (src/app/credit-platform.ts). */
    credits?: CreditsPlatform | undefined;
    /** Given, the menu offers signing in and creating an account (src/app/account-platform.ts). */
    account?: AccountPlatform | undefined;
    /** Product analytics (src/app/analytics-platform.ts); without it nothing is measured. */
    analytics?: AnalyticsPort | undefined;
    onDesignEdit?: ((pieceCount: number) => void) | undefined;
    /** Someone coming back to this design: the editor greets them with its next step (src/presentation/retention/). */
    returnVisit?: ReturnVisit | undefined;
    /** A guest who may be offered, once this visit, an account to keep their work in (src/app/return-visit.ts). */
    keepWork?: KeepWorkOffer | undefined;
    /** Asks whether a visit's steps may be kept together; given, the menu has its switch (src/app/usage-consent.ts). */
    usageConsent?: UsageConsentPort | undefined;
    cameraPerspective?: 'front' | 'scene' | undefined;
    /** Scene keeps the photographic backdrop for embedded product previews. */
    backdrop?: 'paper' | 'scene' | undefined;
    /** The business's feature switches for this session's audience. */
    features: FeaturesPort;
    /** The business's studio identity (name, logo, accent, support email). */
    studio: StudioSettings;
    /** Whether this address serves the terms and the privacy policy, for the editor to link to. */
    legalPages?: boolean | undefined;
    /**
     * What the welcome's spec is held to (the offer and the items it knows, B67) and, as its `port`, the catalog the
     * editor's lists read (B79): one catalog, so the lists and the welcome never read two.
     */
    specOffer: SpecOffer;
}
const markup = withPossessionFields(rawMarkup);
const mounted = new WeakSet<HTMLElement>();
/** Each editor owns a separate DOM tree, controls, focus, working scene and lifetime. */
export function mountEditor({
    root, initialScene, shareLink, onBack, credits, account, analytics = noopAnalytics,
    designId, onDesignEdit, returnVisit, keepWork, usageConsent, cameraPerspective, backdrop = 'paper', features, specOffer, studio, legalPages,
}: MountEditorOptions) {
    if (mounted.has(root))
        throw new Error('This container already contains a mounted editor.');
    mounted.add(root);
    const shadow = root.shadowRoot ?? root.attachShadow({ mode: 'open' });
    root.dataset.backdrop = backdrop;
    root.dataset.theme ??= root.ownerDocument.documentElement.dataset.theme ?? 'light';
    if (studio.accent) root.style.setProperty('--acc', studio.accent);
    const style = root.ownerDocument.createElement('style');
    const controlIds = new Set([...markup.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]!).concat(['item-bar', 'item-type-menu', 'ctx-menu', 'studio-2d-planner']));
    const styles = scopeEditorStyles([stylesheet, mobileStylesheet, mobileSheetStylesheet,
        shapeStylesheet, studioStylesheet, studio2DStylesheet, fixturesStylesheet, surfaceShapeStylesheet, toolbarLayoutStylesheet, doorMarksStylesheet, furnitureStylesheet, legsTopStylesheet, focusedEditingStylesheet, tactileStylesheet,
        measurementStylesheet, smartGuideStylesheet, drawingsStylesheet, designImageStylesheet, designImageLoadingStylesheet,
        creditsStylesheet, accountStylesheet, decorStylesheet, experienceStylesheet, welcomeStylesheet, firstVisitStyles, wardrobeStepsStyles, loadingStylesheet, languageStylesheet,
        makeStylesheet, sketchStylesheet, sketchPhoneStylesheet, introCardStylesheet, backdropStylesheet, insightStylesheet, returnCardStylesheet, usageConsentStylesheet].join('\n'), controlIds);
    style.textContent = ':host{display:block;position:relative;container-type:size;overflow:hidden;height:100%;width:100%}\n' + styles;
    shadow.innerHTML = markup;
    shadow.prepend(style);
    // The menu title is the studio's name, keeping the version: FurniDraw's own profile gives the markup's text (B66).
    const title = shadow.querySelector('#menu .dd-title');
    const version = title?.querySelector('small');
    if (title) title.replaceChildren(studio.name, ...(version ? [' ', version] : []));
    const language = createLanguageControl(root.ownerDocument);
    shadow.querySelector('[data-menu-group="preferences"]')!.append(language.element);
    const dom = createEditorDom(shadow);
    const stopTranslation = bindLocalizedUi(shadow);
    const stopToolbarLanguage = onLanguageChange(() => {
        refreshContextualToolbar(dom.$('#toolbar'));
    });
    let editor:ReturnType<typeof startEditor>|undefined;
    try {
        editor = startEditor(initialScene, dom, shareLink, credits, account, cameraPerspective, analytics.track, onDesignEdit,
            { returnVisit, keepWork, usageConsent }, features, studio, specOffer, designId, legalPages);
        if (onBack) {
            dom.$('#view-modes').setAttribute('aria-label', 'Design navigation and editing mode');
            const back = dom.$('#designs-back');
            back.hidden = false;
            dom.$('#designs-separator').hidden = false;
            back.addEventListener('click', onBack);
        }
        const mountedEditor=editor;
        let disposed = false;
        return {
            snapshot: mountedEditor.snapshot,
            playAssembly: mountedEditor.playAssembly,
            viewport: mountedEditor.viewport,
            /** For the agent API (src/app/agent-api.ts): load a whole design, read the current one, tell the person. */
            replaceDesign: mountedEditor.replaceDesign,
            scene: mountedEditor.scene,
            notify: mountedEditor.notify,
            preview: mountedEditor.preview,
            frameFront: mountedEditor.frameFront,
            frameSymmetric: mountedEditor.frameSymmetric,
            projectPoint: mountedEditor.projectPoint,
            dispose() {
                if (disposed)
                    return;
                disposed = true;
                stopToolbarLanguage(); stopTranslation(); language.dispose();
                mountedEditor.dispose();
                shadow.replaceChildren();
                mounted.delete(root);
            }
        };
    }
    catch (error) {
        stopToolbarLanguage(); stopTranslation(); language.dispose();
        editor?.dispose();
        dom.dispose();
        shadow.replaceChildren();
        mounted.delete(root);
        throw error;
    }
}
