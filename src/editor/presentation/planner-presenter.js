import { bindComparison, layoutNames, shortlist } from './compare-layouts';
import { optionalControl } from '../../kit/presentation/editor-dom.js';
import { isKitchen, furnitureTraits } from '../../design/domain/furniture/furniture-traits';
import { createKitchenPlan } from '../../layout/presentation/kitchen-plan';
import { takeMobilePanel } from '../../kit/presentation/mobile-panel-owner.js';
import { animateMobileSheetClose } from '../../kit/presentation/mobile-sheet-motion.js';
import { PURPOSE, purposeName, itemName, r1 } from '../../furniture/domain/wardrobe/catalog.js';
import { dividerBoardRect, interiorFloorOf } from '../../furniture/domain/wardrobe/carcass';
import { esc, measureNumber, zoneColor, zoneText, unitSuffix } from '../../kit/presentation/editor-format.js';
import { tags, issueTags } from '../../kit/presentation/storage-tags.js';
import { WardrobePlanner } from '../../furniture/domain/planner/wardrobe-planner.js';
import { noPlanExplanation } from '../../planner/domain/selection-planner';
import { POSSESSION_KEYS, possession } from '../../design/domain/wardrobe/possessions';
import { piecePreset, presetNeeds } from '../../furniture/domain/piece-presets';
import { createLoadingState, createLoadingPlaceholder } from '../../kit/presentation/components/loading-state';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/** wizard presentation behavior; the view ports provide transient UI state and application commands. */
/** @param {import('./planner-presenter.ports').CreatePlannerPresenterPorts} ports */
export function createPlannerPresenter({ studioCtx, catalogSource, planInBackground, dom, inspector, shell, plannerState, geometry, model, commands, plannerService, lifetime, track = () => {}, allowAutoDesign = piece => furnitureTraits(piece).autoDesign }) {
    requireStudioCtx(studioCtx, 'createPlannerPresenter');
    const kitchenPlan = createKitchenPlan({ studioCtx, $: dom.$, model });
    const { $, document } = dom;
    const wizardEl = () => optionalControl(dom, '#wizard');
    let ideasLoading;
    lifetime?.cleanup?.(() => ideasLoading?.stop());
    const planned = k => Math.ceil((model.activeCabinet().state.profile.needs[k] || 0) * (1 + (model.activeCabinet().state.profile.growth ?? 15) / 100) - 1e-9);
    function miniPlan(p) {
        const state = model.activeCabinet().state, floor = interiorFloorOf(studioCtx, state);
        const H = geometry.ih(), reach = state.profile.reach;
        // In a narrow section only the name fits: its height is in its title.
        const across = p.sections.reduce((n, s) => n + s.width, 0);
        const previewHeight = Math.max(300, Math.min(420, H * 1.5));
        return '<div class="mini-plan" style="height:'+previewHeight+'px" role="img" aria-label="'+esc(p.sections.map(s=>s.role).join('; '))+'">'+p.sections.map((s,i)=>{
            const positions=WardrobePlanner.layoutSection(s.items,s.width);
            const zones=s.items.map((it,j)=>{
                const q=positions[j];
                const access = WardrobePlanner.accessInfo(it, q.y0 + floor, state.profile);
                const high = access.type === 'occasional' && access.aboveReach;
                const label = high ? (it.k === 'seasonal' ? 'High boxes' : 'High storage') : it.purpose === 'small' ? 'Socks' : zoneText(it);
                const detail = purposeName(it)+' · '+itemName(it)+' · Height '+measureNumber(it.h)+unitSuffix() + ' · '+access.label;
                return '<div class="mini-zone" title="'+esc(detail)+'" aria-label="'+esc(detail)+'" style="position:absolute;box-sizing:border-box;min-height:0;border-top:1px solid #ffffff80;left:'+q.x0/s.width*100+'%;bottom:'+q.y0/H*100+'%;width:'+q.w/s.width*100+'%;height:'+q.h/H*100+'%;background:'+zoneColor(it)+'"><span>'+esc(label)+(s.width < across * .35 ? '' : ' · '+measureNumber(it.h)+unitSuffix())+'</span></div>';
            }).join('');
            const boards=(p.dividers||[]).filter(d=>d.i===i).map(d=>{
                const r=dividerBoardRect(studioCtx,state, d),x=r.x0,y=r.y0,w=r.x1-r.x0,h=r.y1-r.y0;
                return '<div aria-hidden="true" style="position:absolute;left:'+x/s.width*100+'%;bottom:'+y/H*100+'%;width:'+w/s.width*100+'%;height:'+h/H*100+'%;background:var(--line)"></div>';
            }).join('');
            const reachLabel = i===0?'<span>Reach '+measureNumber(reach)+unitSuffix()+'</span>':'';
            return '<div class="mini-bay" style="flex:'+s.width+'">'+zones+boards+'<div class="mini-reach" style="bottom:'+Math.max(0,Math.min(100,(reach-floor)/H*100))+'%">'+reachLabel+'</div></div>';
        }).join('')+'</div><div class="mini-widths">'+p.sections.map(s=>'<span style="flex:'+s.width+'">'+measureNumber(s.width)+unitSuffix() + '</span>').join('')+'</div>';
    }
    function renderIdeas() {
        const cfg = geometry.plannerConfig();
        const tag = (text, tone = '') => '<span class="pill '+tone+'">'+esc(text)+'</span>';
        $('#ideas-note').innerHTML = '';
        $('#ideas-note').hidden = true;
        $('#wizard-size').textContent = measureNumber(model.activeCabinet().state.w) + ' × ' + measureNumber(model.activeCabinet().state.h) + ' × ' + measureNumber(model.activeCabinet().state.d) + unitSuffix();
        $('#ideas-count').textContent = plannerState.ideas.length + (plannerState.ideas.length === 1 ? ' layout' : ' layouts');
        const requested = POSSESSION_KEYS.filter(k => cfg.needs[k] > 0);
        const names = layoutNames(plannerState.ideas, requested);
        $('#ideas').innerHTML = plannerState.ideas.length ? plannerState.ideas.map((p, index) => {
            const m = p.metrics;
            const owned = requested.reduce((sum, k) => sum + cfg.needs[k], 0);
            const placed = requested.reduce((sum, k) => sum + Math.min(cfg.needs[k], Math.floor(m.capacities[k])), 0);
            const shortages = requested.filter(k => Math.floor(m.capacities[k]) < cfg.needs[k]);
            const tags = [tag(placed+' of '+owned+' items fit', shortages.length?'warn':'good')];
            const best = plannerState.ideas[0].metrics.capacities;
            const change = requested.map(k => ({ k, delta: Math.floor(m.capacities[k]) - Math.floor(best[k]) }))
                .filter(row => row.delta).sort((a,b) => Math.abs(b.delta) - Math.abs(a.delta));
            const trade = [change.find(r => r.delta > 0), change.find(r => r.delta < 0)].filter(Boolean)
                .map(r => (r.delta > 0 ? '+' : '') + r.delta + ' ' + PURPOSE[r.k]).join(' · ');
            const note = index && trade ? trade + ' vs best match' : p.sections.length + ' sections · ' + p.sections.reduce((n,s) => n+s.items.length,0) + ' fittings';
            return '<article class="idea '+(index===0?'best':'')+'">'+miniPlan(p)+'<div class="idea-text"><h4><span>'+esc(names[index])+'</span></h4><div class="layout-trade">'+esc(note)+'</div><div class="meta">'+tags.join('')+'</div><button class="apply" data-idea="'+index+'">Use this layout</button><div class="capacity"><span>Storage</span><b>Fits / Owned</b>'+requested.map(k=>{
                const have=Math.floor(m.capacities[k]),need=cfg.needs[k],cls=have<need?' class="low"':'';
                return '<span'+cls+'>'+esc(PURPOSE[k])+'</span><b'+cls+'>'+have+' / '+need+'</b>';
            }).join('')+'</div></div></article>';
        }).join('') : tag(Object.values(cfg.needs).some(n=>Number(n)>0)?'No layout fits':'Enter item counts','warn');
        if (plannerState.ideas.length > 1) bindComparison($('#ideas'), shortlist(plannerState.ideas, requested));
        else $('#ideas').classList?.remove('comparing');
        // Nothing to propose: say why, and what would change it, instead of an empty list.
        // Where even the best match leaves things out, say what makes room for them.
        const [first] = plannerState.ideas, short = !!first && requested.some(k => Math.floor(first.metrics.capacities[k]) < cfg.needs[k]);
        if (!first) $('#ideas-note').textContent = noPlanExplanation(cfg);
        else if (short) $('#ideas-note').textContent = 'Not everything fits at this size. A wider or taller piece holds more.';
        $('#ideas-note').hidden = !!first && !short;
    }
    function syncPreferences(preserveEditing = false) {
        const design = model.activeCabinet().state, p = design.profile, preset = piecePreset(studioCtx, design.piecePreset);
        const showRow = (selector, visible) => {
            const row = $(selector).closest?.('label');
            if (row) row.hidden = !visible;
        };
        const syncValue = (selector, value) => {
            const input = /** @type {HTMLInputElement} */ ($(selector));
            if (preserveEditing && document?.activeElement === input) return;
            const next = String(value);
            if (input.value !== next) input.value = next;
        };
        for (const k of Object.keys(p.needs)) {
            showRow('#need-' + k, !preset || k in preset.holds);
            syncValue('#need-' + k, p.needs[k]);
        }
        showRow('#jackets', !preset);
        showRow('#coats', !preset);
        const smallLabel = $('#need-small-label'), label = preset?.smallItemsLabel ?? possession('small')?.label;
        if (smallLabel && label && smallLabel.textContent !== label) smallLabel.textContent = label;
        syncValue('#jackets', p.jackets ?? 0);
        syncValue('#coats', p.coats ?? 0);
        WardrobePlanner.configure(p);
    }
    function readPreferences() {
        const design = model.activeCabinet().state, p = design.profile, preset = piecePreset(studioCtx, design.piecePreset);
        const bounded = (id, min, max, fallback) => {
            const v = Number($(id).value);
            return Math.max(min, Math.min(max, Number.isFinite(v) && $(id).value !== '' ? Math.round(v) : fallback));
        };
        const needs = { short: 0, long: 0, pants: 0, folded: 0, shoes: 0, small: 0 };
        for (const k of Object.keys(p.needs)) {
            needs[k] = bounded('#need-' + k, 0, possession(k)?.need.max ?? 80, p.needs[k] ?? 0);
        }
        const reachStd = p.reachStd ?? p.reach ?? 185;
        return { ...p, reach: p.accessible ? 122 : reachStd, reachStd, needs: preset ? presetNeeds(preset, needs) : needs,
            jackets: preset ? 0 : bounded('#jackets', 0, needs.short, 0), coats: preset ? 0 : bounded('#coats', 0, needs.long, 0), engaged: true };
    }
    function refreshIdeas(read = false) {
        lifetime.cancelTimeout(plannerState.ideasTimer);
        plannerState.ideasTimer = null;
        if (read) {
            commands.setPreferences(readPreferences());
            syncPreferences(true);
        }
        const cfg = geometry.plannerConfig();
        // Not planned yet: plan in the background and show the ideas when they arrive, so the page never freezes.
        if (!plannerService.has?.(cfg)) {
            const key = JSON.stringify({ ...cfg, engaged: 0 }), background = planInBackground(cfg, catalogSource);
            if (background) {
                plannerState.pendingKey = key;
                showCalculating('Calculating layouts…');
                void background.then(result => {
                    // A newer request supersedes this one.
                    if (plannerState.pendingKey !== key) return;
                    plannerState.pendingKey = null;
                    if (result) plannerService.store(cfg, result);
                    const wizard = wizardEl();
                    if (wizard && !wizard.hidden) showIdeas(cfg);
                });
                return;
            }
        }
        showIdeas(cfg);
    }
    function showIdeas(cfg) {
        ideasLoading?.stop();
        const started = Date.now();
        plannerState.ideas = plannerService.generate(cfg);
        track('auto_design_proposals_generated', { proposal_count: plannerState.ideas.length, compute_ms: Date.now() - started,
            complete_fit: plannerState.ideas.some(p => p.inventory?.complete ?? p.complete ?? false) });
        plannerState.ideasConfig = JSON.stringify({ ...cfg, engaged: 0 });
        renderIdeas();
        $('#ideas').setAttribute('aria-busy', 'false');
    }
    function showCalculating(text) {
        $('#ideas-count').textContent = text;
        if (!$('#ideas').querySelector('.idea, .ui-placeholder')) {
            $('#ideas').replaceChildren(createLoadingPlaceholder(document, 'Calculating layouts…', 'cards'));
        }
        ideasLoading ??= createLoadingState($('#ideas'));
        ideasLoading.start();
        $('#ideas').querySelectorAll('[data-idea]').forEach(b => ( /** @type {HTMLInputElement} */(b)).disabled = true);
    }
    /** Plans the current wardrobe's ideas in the background while the page is idle, a moment after it last
     * changed, so Auto design usually opens with them ready. */
    function prewarm() {
        if (!allowAutoDesign(model.activeCabinet().state)) return;
        if (!lifetime?.timeout || !plannerService?.store) return;
        lifetime.cancelTimeout(plannerState.prewarmTimer);
        plannerState.prewarmTimer = lifetime.timeout(() => {
            plannerState.prewarmTimer = null;
            const cfg = geometry.plannerConfig();
            if (plannerState.pendingKey || plannerService.has(cfg)) return;
            void planInBackground(cfg, catalogSource)?.then(result => { if (result) plannerService.store(cfg, result); });
        }, 900);
    }
    function openWizard() {
        shell.closeDD();
        // Auto design plans wardrobes; a kitchen cabinet is filled with Add item.
        if (!allowAutoDesign(model.activeCabinet().state)) {
            if (furnitureTraits(model.activeCabinet().state).autoDesign) return;
            shell.toast('Select a cabinet, then choose Fittings.');
            return;
        }
        if (!wizardEl()) return;
        plannerState.wizardTrigger = document.activeElement;
        inspector.hidePop();
        $('#app').classList.remove('props-open');
        takeMobilePanel(dom, $('#wizard'));
        syncPreferences();
        const sheet = /** @type {HTMLElement | null} */ ($('#wizard').querySelector('.wizard-shell'));
        if (sheet) sheet.dataset.sheetPosition = 'full';
        $('#wizard').hidden = false;
        $('#wizard').querySelector('.wizard-body').scrollTop = 0;
        $('#app').classList.add('auto-design-open');
        $('#app').inert = true;
        const { w, h, d } = model.activeCabinet().state;
        track('auto_design_opened', { wardrobe_w_cm: w, wardrobe_h_cm: h, wardrobe_d_cm: d });
        if (plannerService.has(geometry.plannerConfig())) {
            refreshIdeas();
        }
        else {
            showCalculating('Calculating layouts…');
            lifetime.cancelFrame(plannerState.openRaf);
            lifetime.cancelTimeout(plannerState.openTimer);
            // Wait for one paint so the wizard appears straight away, then compute. A pending edit timer will do its own refresh.
            plannerState.openRaf = lifetime.frame(() => {
                plannerState.openTimer = lifetime.timeout(() => {
                    plannerState.openTimer = null;
                    if (!$('#wizard').hidden && plannerState.ideasTimer === null) {
                        refreshIdeas();
                    }
                }, 0);
            });
        }
        $('#close-wizard').focus({ preventScroll: true }); // the sheet is still sliding in: Safari would scroll the whole editor to it
    }
    function closeWizard() {
        const wizard = wizardEl();
        if (!wizard) return;
        ideasLoading?.stop();
        lifetime.cancelFrame(plannerState.openRaf);
        lifetime.cancelTimeout(plannerState.openTimer);
        plannerState.openTimer = null;
        plannerState.pendingKey = null;
        if (plannerState.ideasTimer !== null) {
            lifetime.cancelTimeout(plannerState.ideasTimer);
            plannerState.ideasTimer = null;
            commands.setPreferences(readPreferences());
        }
        animateMobileSheetClose(wizard.querySelector('.wizard-shell'));
        wizard.hidden = true;
        $('#app').classList.remove('auto-design-open');
        $('#app').inert = false;
        (plannerState.wizardTrigger || optionalControl(dom, '#launch-wizard'))?.focus();
    }
    function storedNow(a) {
        const rows = /** @type {[string, number][]} */ (POSSESSION_KEYS.map(k => [PURPOSE[k], Math.floor(a.capacities[k] ?? 0)])).concat([['Seasonal boxes', Math.floor(a.capacities.seasonalBoxes)]]).filter(r => r[1] > 0);
        return (rows.length ? '<div class="capacity">' + rows.map(r => '<span>' + esc(r[0]) + '</span><b>~' + r[1] + '</b>').join('') + '</div>' + tags(['Current capacity']) : tags(['Empty', 'Add fittings']));
    }
    function planUI(a) {
        prewarm();
        $('#empty-scene').hidden = geometry.stats().mods > 0 || plannerState.emptyDismissed || !allowAutoDesign(model.activeCabinet().state);
        // A kitchen cabinet's Storage is what its kitchen holds, not a wardrobe's capacity.
        if (isKitchen(model.activeCabinet().state)) { kitchenPlan.render(); return; }
        $('#plan-title').textContent = model.activeCabinet().state.proposal?.title || (geometry.stats().mods ? 'Custom wardrobe' : 'Make it yours');
        const profile = model.activeCabinet().state.profile;
        const requested = Object.keys(profile.needs).filter(k => profile.needs[k] > 0);
        $('#plan-summary').innerHTML = profile.engaged ? tags([requested.every(k => a.capacities[k] >= profile.needs[k]) ? 'All items fit' : 'Some items won’t fit']) : '';
        $('#plan-summary').hidden = !profile.engaged;
        $('#plan-capacity').innerHTML = !model.activeCabinet().state.profile.engaged ? storedNow(a) : '<div class="capacity">' + Object.keys(model.activeCabinet().state.profile.needs).filter(k => model.activeCabinet().state.profile.needs[k] > 0).map(k => {
            const have = Math.floor(a.capacities[k]), need = profile.needs[k], cls = have < 1 ? ' class="none"' : have < need ? ' class="low"' : '';
            return '<span' + cls + '>' + esc(PURPOSE[k]) + '</span><b' + cls + '>~' + have + ' / ' + need + '</b><div class="bar"><i style="width:' + Math.min(100, (need ? have / need : 1) * 100) + '%"></i></div>';
        }).join('') + '</div>' + tags(['Fits / Owned']);
        const eng = model.activeCabinet().state.profile.engaged, issues = [...a.errors, ...a.warnings.filter(x => !/^(Occasional storage|Pull-down access)/.test(x) && (eng || !x.startsWith('Seasonal storage:')))];
        $('#plan-warnings').innerHTML = [...new Set(issues)].map(x => tags([issueTags(x).join(' · ')], 'warn')).join('');
    }
    /** A settings change makes the current ideas stale. While the reach slider is being dragged only its
     * label moves; ideas are recalculated once, when the user lets go (the change event). */
    function markIdeasDirty(event) {
        const wizard = wizardEl();
        if (!wizard || wizard.hidden) {
            return;
        }
        lifetime.cancelTimeout(plannerState.ideasTimer);
        if (event?.type === 'input' && /** @type {HTMLInputElement} */ (event.target).type === 'range') {
            plannerState.ideasTimer = null;
            return;
        }
        showCalculating('Settings changed · updating');
        plannerState.ideasTimer = lifetime.timeout(() => refreshIdeas(true), 350);
    }
    /** A proposal was used: which one, by its place in the list (product analytics). */
    function applied(proposal) {
        const rank = plannerState.ideas.indexOf(proposal);
        track('auto_design_proposal_applied', { chosen_rank: rank, chosen_archetype: proposal?.archetype ?? null });
    }
    return { applied, miniPlan, renderIdeas, syncPreferences, readPreferences, refreshIdeas, openWizard, closeWizard, storedNow, planUI, markIdeasDirty, planned, kitchenSpecs: kitchenPlan.specs };
}
