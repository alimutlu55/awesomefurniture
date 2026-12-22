import { takeMobilePanel } from './mobile-panel-owner.js';
import { dropdowns } from './editor-dom.js';
/** Presentation behavior with explicit subsystem dependencies. */
/** @param {import('./editor-shell.ports').CreateEditorShellPorts} ports */
export function createEditorShell({ dom, shellState, geometry, model, lifetime, elements }) {
    const { $, document } = dom;
    const sync = () => {
        const on = !!document.querySelector('.pop.show');
        elements.app.classList.toggle('inspecting', on);
        elements.app.classList.toggle('adding', $('#pop2').classList.contains('show'));
        if (on) {
            elements.app.classList.remove('props-open');
        }
        const visible = !elements.app.classList.contains('props-hidden') && elements.app.classList.contains('props-open');
        const label = visible ? 'Hide settings' : 'Show settings';
        elements.propsButton.setAttribute('aria-pressed', String(visible));
        elements.propsButton.setAttribute('aria-expanded', String(visible));
        elements.propsButton.setAttribute('aria-label', label);
        elements.propsButton.setAttribute('data-tip', label);
    };
    /** @type {Array<[string, string, string, number, (stats: any) => boolean]>} */
    const Q = [['first', 'First Fit', 'Add any module', 50, s => s.mods > 0], ['hang', 'Hang Tight', 'Add a hanging rail', 50, s => s.hang > 0], ['drw', 'Drawer Duty', 'Have 3+ drawers', 75, s => s.drawers >= 3],
        ['shoe', 'Sole Mate', 'Add a shoe rack', 50, s => s.shoe > 0], ['tall', 'Tall Order', 'Make it 240 cm tall', 60, s => model.activeCabinet().state.h >= 240], ['door', 'Door Dandy', 'Add doors', 40, s => model.activeCabinet().state.doors !== 'none'], ['cut', 'Tailor-made', 'Resize a section by hand', 60, () => !!shellState.G.cut], ['tune', 'Fine Tuner', 'Resize an item by hand', 60, () => !!shellState.G.tune], ['paint', 'Odd One Out', 'Give an item its own finish', 60, () => !!shellState.G.paint],
        ['full', 'Tetris Master', 'Fill a section to 95%+', 100, s => s.maxFill >= .95],
        ['speed', 'Speed Builder', '3 quests in under 2 minutes', 150, s => Object.keys(shellState.G.done).length >= 3 && Date.now() - shellState.t0 < 12e4]];
    let feedback = null, feedbackTimer = null;
    /** Shared feedback stays readable above the editing surface on every screen. */
    /** A short message, or several with each on its own line. `always` says it at every screen size and over an open Size
     * panel: an edit that was not kept. */
    function toast(message, _action, hold = 4000, always = false) {
        if (!Number.isFinite(dom.width)) return;
        if (!feedback) {
            feedback = document.createElement('div');
            feedback.setAttribute('role', 'status');
            feedback.setAttribute('aria-live', 'polite');
            elements.app.append(feedback);
        }
        lifetime.cancelTimeout(feedbackTimer);
        feedback.className = always ? 'edit-notice' : 'mobile-feedback';
        if (Array.isArray(message)) feedback.replaceChildren(...message.map(line => Object.assign(document.createElement('div'), { textContent: line })));
        else feedback.textContent = message;
        feedback.hidden = false;
        feedbackTimer = lifetime.timeout(() => { feedback.hidden = true; }, hold);
    }
    function burst() {
        return;
        const v = $('#view');
        for (let i = 0; i < 22; i++) {
            const s = document.createElement('span');
            s.className = 'pt';
            s.textContent = ['✨', '⭐', '🎉'][i % 3];
            v.appendChild(s);
            s.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${(Math.random() - .5) * 500}px,${-120 - Math.random() * 320}px) rotate(${Math.random() * 360}deg)`, opacity: 0 }], { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => s.remove();
        }
    }
    function check() {
        const s = geometry.stats();
        Q.forEach(q => {
            if (!shellState.G.done[q[0]] && q[4](s)) {
                shellState.G.done[q[0]] = 1;
                shellState.G.xp += q[3]; /* quest rewards silenced */
            }
        });
    }
    function closeDD(except) {
        let any = false;
        for (const [b, p] of dropdowns) {
            const pe = document.getElementById(p);
            if (p === except) {
                continue;
            }
            if (!pe.hidden) {
                any = true;
            }
            const restoreStorageFocus = p === 'plan-panel' && pe.contains(document.activeElement);
            pe.hidden = true;
            document.getElementById(b).setAttribute('aria-expanded', 'false');
            if (restoreStorageFocus) $('#menu-btn').focus();
        }
        return any;
    }
    function openDD(btn, panel) {
        const pe = document.getElementById(panel);
        closeDD(panel);
        if (pe.hidden) takeMobilePanel(dom, pe);
        pe.hidden = !pe.hidden;
        document.getElementById(btn).setAttribute('aria-expanded', String(!pe.hidden));
    }
    return { toast, burst, check, closeDD, openDD, sync, Q };
}
