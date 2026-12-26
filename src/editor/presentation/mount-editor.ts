import { bindLocalizedUi } from '../../kit/presentation/i18n/localized-ui';
import { onLanguageChange } from '../../kit/presentation/i18n/language';
import { refreshContextualToolbar } from './contextual-toolbar.js';
import { createLanguageControl } from '../../kit/presentation/i18n/language-control';
import languageStylesheet from '../../kit/presentation/i18n/language-control.css?raw';
import { scopeEditorStyles } from '../../kit/presentation/editor-styles';
import { startEditor } from './editor-runtime.js';
import { createEditorDom } from '../../kit/presentation/editor-dom.js';
import type { EditorScene } from '../../editing/application/projects/editor-scene';
import rawMarkup from './editor.html?raw';
import { withPossessionFields } from '../../furniture/presentation/possession-fields';
import stylesheet from './editor.css?raw';
import decorStylesheet from '../../furniture/presentation/decor-picker.css?raw';
import mobileStylesheet from './mobile.css?raw';
import mobileSheetStylesheet from '../../kit/presentation/mobile-sheet.css?raw';
import lookStylesheet from '../../kit/presentation/look.css?raw';
import sectionPartsStylesheet from '../../kit/presentation/section-parts.css?raw';
import leftBarStylesheet from './left-bar.css?raw';
import leftBarSectionsStylesheet from './left-bar-sections.css?raw';
import furnitureCatalogStylesheet from './furniture-catalog.css?raw';
import shapeStylesheet from '../../furniture/presentation/shape.css?raw';
import studioStylesheet from '../../room/presentation/studio.css?raw';
import fixturesStylesheet from '../../room/presentation/fixtures.css?raw';
import surfaceShapeStylesheet from '../../room/presentation/surface-shape.css?raw';
import toolbarLayoutStylesheet from './toolbar-layout.css?raw';
import overBarsStylesheet from './over-bars.css?raw';
import toolbarBesideStylesheet from './toolbar-beside.css?raw';
import doorMarksStylesheet from '../../furniture/presentation/door-marks.css?raw';
import furnitureStylesheet from '../../furniture/presentation/furniture.css?raw';
import legsTopStylesheet from '../../furniture/presentation/legs-top.css?raw';
import focusedEditingStylesheet from './focused-editing.css?raw';
import tactileStylesheet from './tactile-controls.css?raw';
import measurementStylesheet from '../../kit/presentation/components/measurement-badge.css?raw';
import smartGuideStylesheet from '../../kit/presentation/smart-guides.css?raw';
import drawingsStylesheet from '../../documents/presentation/drawings.css?raw';
import designImageStylesheet from '../../pictures/presentation/design-image.css?raw';
import type { ImagesPage } from '../../pictures/presentation/design-images';
import creditsStylesheet from '../../account/presentation/credits/credits.css?raw';
import type { CreditsPlatform } from '../../account/presentation/credits/credits.ports';
import accountStylesheet from '../../account/presentation/account.css?raw';
import type { AccountPlatform } from '../../account/presentation/account.ports';
import { noopAnalytics, type AnalyticsPort } from '../../usage/application/analytics-port';
import experienceStylesheet from '../../website/presentation/experience/experience.css?raw';
import firstVisitStyles from '../../website/presentation/experience/first-visit.css?raw';
import wardrobeStepsStyles from '../../website/presentation/experience/wardrobe-steps.css?raw';
import welcomeStylesheet from '../../website/presentation/experience/welcome.css?raw';
import loadingStylesheet from '../../kit/presentation/components/loading-state.css?raw';
import studio2DStylesheet from '../../room/presentation/studio-2d.css?raw';
import makeStylesheet from '../../documents/presentation/make/make.css?raw';
import sketchStylesheet from '../../ideas/presentation/sketch/sketch.css?raw';
import sketchPhoneStylesheet from '../../ideas/presentation/sketch/sketch-phone.css?raw';
import messageCardStylesheet from '../../kit/presentation/components/message-card.css?raw';
import introCardStylesheet from '../../kit/presentation/components/intro-card.css?raw';
import insightStylesheet from '../../checks/presentation/insight.css?raw';
import backdropStylesheet from '../../room/presentation/studio-backdrop.css?raw';
import returnCardStylesheet from '../../account/presentation/retention/return-card.css?raw';
import usageConsentStylesheet from '../../account/presentation/retention/usage-consent.css?raw';
import type { KeepWorkOffer, ReturnVisit } from '../../account/presentation/retention/return-card.ports';
import type { UsageConsentPort } from '../../account/presentation/retention/usage-consent.ports';
import type { StudioSettings } from '../../setup/domain/business-profile';
import type { BackgroundWork } from './background-work.ports';
import type { SpecOffer } from '../../spec/application/spec-offer';
import type { FeaturesPort } from '../../setup/domain/features/feature-on';
export interface MountEditorOptions {
    root: HTMLElement;
    designId?: string | undefined;
    initialScene?: EditorScene | undefined;
    /** Makes a link that opens a design; given, the menu offers Share design. */
    shareLink?: ((scene: EditorScene) => Promise<string>) | undefined;
    onBack?: (() => void) | undefined;
    /** Given, the toolbar shows the credit balance and paid features charge credits (src/app/credit-platform.ts). */
    credits?: CreditsPlatform | undefined;
    /** Given, the toolbar offers AI images of the design (src/app/image-platform.ts). */
    images?: ImagesPage | undefined;
    /** Given, the menu offers signing in and creating an account (src/app/account-platform.ts). */
    account?: AccountPlatform | undefined;
    /** Product analytics (src/app/analytics-platform.ts); without it nothing is measured. */
    analytics?: AnalyticsPort | undefined;
    onDesignEdit?: ((pieceCount: number) => void) | undefined;
    /** Someone coming back to this design: the editor greets them with its next step (src/account/presentation/retention/). */
    returnVisit?: ReturnVisit | undefined;
    /** A guest who may be offered, once this visit, an account to keep their work in (src/app/return-visit.ts). */
    keepWork?: KeepWorkOffer | undefined;
    /** Asks whether a visit's steps may be kept together; given, the menu has its switch (src/app/usage-consent.ts). */
    usageConsent?: UsageConsentPort | undefined;
    /** Given, the design was just begun for this person (a start link) and opens on its main piece, chosen, with that piece's
     * own first section beside it, or with `category` of Add furniture where the next piece comes first. */
    begin?: { readonly category?: string | undefined } | undefined;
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
    /** Long work beside the page's own thread (src/app/background-work.ts); where a thread cannot run it is done in place. */
    backgroundWork: BackgroundWork;
}
const markup = withPossessionFields(rawMarkup);
const mounted = new WeakSet<HTMLElement>();
/** Each editor owns a separate DOM tree, controls, focus, working scene and lifetime. */
export function mountEditor({
    root, initialScene, shareLink, onBack, credits, images, account, analytics = noopAnalytics,
    designId, onDesignEdit, returnVisit, keepWork, usageConsent, begin, cameraPerspective, backdrop = 'paper', features, specOffer, backgroundWork, studio, legalPages,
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
    const styles = scopeEditorStyles([lookStylesheet, stylesheet, mobileStylesheet, mobileSheetStylesheet,
        shapeStylesheet, studioStylesheet, studio2DStylesheet, fixturesStylesheet, surfaceShapeStylesheet, toolbarLayoutStylesheet, doorMarksStylesheet, furnitureStylesheet, legsTopStylesheet, focusedEditingStylesheet, tactileStylesheet,
        measurementStylesheet, smartGuideStylesheet, drawingsStylesheet, designImageStylesheet,
        creditsStylesheet, accountStylesheet, decorStylesheet, experienceStylesheet, welcomeStylesheet, firstVisitStyles, wardrobeStepsStyles, loadingStylesheet, languageStylesheet,
        makeStylesheet, sketchStylesheet, sketchPhoneStylesheet, messageCardStylesheet, introCardStylesheet, backdropStylesheet, insightStylesheet, returnCardStylesheet, usageConsentStylesheet, leftBarStylesheet, overBarsStylesheet, toolbarBesideStylesheet, sectionPartsStylesheet, leftBarSectionsStylesheet, furnitureCatalogStylesheet].join('\n'), controlIds);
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
        editor = startEditor(initialScene, dom, shareLink, credits, images, account, cameraPerspective, analytics.track, onDesignEdit,
            { returnVisit, keepWork, usageConsent }, features, studio, specOffer, backgroundWork, designId, legalPages, begin);
        if (onBack) {
            dom.$('#view-modes').setAttribute('aria-label', 'Design navigation and editing mode');
            dom.$('#designs-separator').hidden = false;
            for (const back of [dom.$('#designs-back'), dom.$('#left-bar-back')]) {
                back.hidden = false;
                back.addEventListener('click', onBack);
            }
        }
        const mountedEditor=editor;
        let disposed = false;
        return {
            snapshot: mountedEditor.snapshot,
            playAssembly: mountedEditor.playAssembly,
            viewport: mountedEditor.viewport,
            /** For the agent API (src/assistants/app/agent-api.ts): load a whole design, read the current one, tell the person. */
            replaceDesign: mountedEditor.replaceDesign,
            scene: mountedEditor.scene,
            notify: mountedEditor.notify,
            /** Tells something that stays until it is closed; `null` takes it away. */
            tell: mountedEditor.tell,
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
