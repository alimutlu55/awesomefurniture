import { optionalControl } from '../../kit/presentation/editor-dom.js';

interface ViewModePorts {
    dom: ReturnType<typeof import('../../kit/presentation/editor-dom').createEditorDom>;
    selectionState: import('../../editing/application/selection').Selection;
    changes: Pick<import('../../editing/application/changes').Changes, 'together'>;
    inspector: Pick<ReturnType<typeof import('./inspector-presenter.js').createInspectorPresenter>, 'clearFocus'>;
    shell: Pick<ReturnType<typeof import('./editor-shell.js').createEditorShell>, 'closeDD'>;
    planner: Pick<ReturnType<typeof import('./planner-presenter.js').createPlannerPresenter>, 'closeWizard'>;
    lifetime: Pick<ReturnType<typeof import('../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>;
    onStudioFormatChange?: (format: '2d' | '3d') => void;
    allowStudio?: boolean;
    /** Ends a tool whose bar stands in the toolbar's place (Measure, the finish picker, a board being placed for doors): it is for the view being left. */
    endTools?: () => void;
    /** The names of what is chosen in the layer, from the whole to the part; none: nothing is. */
    path?: () => readonly string[];
    /** Goes back to what so many of those names stand for; none: to the layer with nothing chosen. */
    backTo?: (names: number) => void;
}

/** The mark behind the pressed button of a track (`.seg-mark`) goes to it: over the screen when another is pressed, at once
 *  when the words or the window have another size. */
function bindMark(track: HTMLElement): () => void {
    const mark = track.querySelector<HTMLElement>('.seg-mark'), Resize = track.ownerDocument.defaultView?.ResizeObserver;
    const place = () => {
        const pressed = track.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (!mark || !pressed) return;
        mark.style.width = `${pressed.offsetWidth}px`;
        mark.style.transform = `translateX(${pressed.offsetLeft}px)`;
    };
    if (mark && Resize) {
        const sized = new Resize(() => {
            mark.style.transition = 'none';
            place();
            void mark.offsetWidth;
            mark.style.transition = '';
        });
        track.querySelectorAll('button').forEach(button => sized.observe(button));
    }
    return place;
}

/**
 * The switch at the top: the layer that is worked on, the room or the furniture, how it is seen, as a plan or as the model, and
 * under them a trail of what is chosen in the layer. A layer owns what can be selected; how it is seen says nothing of
 * that, and neither changes the design, its history or where the camera stands.
 */
export function createViewModes({ dom, selectionState, changes, inspector, shell, planner, lifetime, onStudioFormatChange, allowStudio = true, endTools, path = () => [], backTo = () => {} }: ViewModePorts) {
    const { $ } = dom;
    const switcher = $('#view-modes');
    const marks: (() => void)[] = [];
    let named = '', trail: HTMLElement | undefined;

    if (!allowStudio) {
        switcher?.querySelectorAll?.('button[data-view-mode],.seg-mark').forEach(part => part.remove());
    } else if (switcher?.querySelector && switcher?.appendChild && dom.document?.createElement) {
        let formatSeg = switcher.querySelector<HTMLSpanElement>('.studio-format-seg');
        if (!formatSeg) {
            formatSeg = dom.document.createElement('span');
            formatSeg.className = 'studio-format-seg';
            formatSeg.setAttribute('role', 'group');
            formatSeg.setAttribute('aria-label', 'View');
            formatSeg.innerHTML = `
                <i class="seg-mark" aria-hidden="true"></i>
                <button type="button" data-studio-format="2d" aria-pressed="false"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M2.5 8h11M8 2.5v11"/></svg><span>2D</span></button>
                <button type="button" data-studio-format="3d" aria-pressed="true"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8 13.5 5v6L8 14.2 2.5 11V5L8 1.8Z"/><path d="M8 8.2 13.5 5M8 8.2 2.5 5M8 8.2v6"/></svg><span>3D</span></button>
            `;
            switcher.appendChild(formatSeg);
        }
        trail = dom.document.createElement('span');
        trail.className = 'chosen-trail';
        switcher.appendChild(trail);
        for (const track of [switcher.querySelector<HTMLElement>('.layer-seg'), formatSeg]) if (track) marks.push(bindMark(track));
    }

    /** What is chosen, as a trail under the switch, which stays as it is. */
    function showPath() {
        const names = path(), now = JSON.stringify([selectionState.viewMode, names]);
        if (now === named) return;
        named = now;
        const focus = (switcher.getRootNode() as Document | ShadowRoot).activeElement as HTMLElement | null, step = switcher.contains(focus) ? focus?.dataset.chosen : undefined;
        trail?.replaceChildren(...names.map((name, i) => {
            const step = dom.document.createElement('button');
            step.type = 'button';
            step.className = 'tb';
            step.dataset.chosen = String(i + 1);
            if (i === names.length - 1) step.setAttribute('aria-current', 'true');
            step.textContent = name;
            return step;
        }));
        // They are made anew: a step that was pressed by keyboard keeps the focus.
        if (step) switcher.querySelector<HTMLElement>(`[data-chosen="${step}"]`)?.focus();
    }

    const sync = () => {
        $('#app').dataset.viewMode = selectionState.viewMode;
        $('#app').dataset.studioView = selectionState.studioView;
        if (selectionState.viewMode === 'studio' && !$('#app').classList.contains('props-open')) {
            $('#app').classList.add('props-hidden');
        }
        switcher?.querySelectorAll<HTMLButtonElement>('button[data-view-mode]').forEach(button => {
            if (button.dataset.viewMode !== undefined) {
                button.setAttribute('aria-pressed', String(button.dataset.viewMode === selectionState.viewMode));
            }
        });
        switcher?.querySelectorAll<HTMLButtonElement>('button[data-studio-format]').forEach(button => {
            if (button.dataset.studioFormat !== undefined) {
                button.setAttribute('aria-pressed', String(button.dataset.studioFormat === selectionState.studioView));
            }
        });
        marks.forEach(place => place());
        if (allowStudio) showPath();
    };

    /** The same layer with the same thing chosen, seen the other way. */
    const setStudioFormat = (format: '2d' | '3d') => {
        if (!allowStudio || selectionState.studioView === format) return;
        changes.together(() => {
            endTools?.();
            selectionState.change({ studioView: format });
            // The page has the plan or the model in place before either is drawn: each fits itself to the room it has there.
            sync();
            onStudioFormatChange?.(format);
        });
    };

    const change = (mode: 'studio' | 'furniture') => {
        if (!allowStudio && mode === 'studio') return;
        if (selectionState.viewMode === mode) return;
        shell.closeDD();
        // As one deed. Told on its own, the end of the doors' tool would find its panel still open: it would start again, and
        // starting shows the furniture.
        changes.together(() => {
            endTools?.();
            const wizard = optionalControl(dom, '#wizard');
            if (wizard && !wizard.hidden) planner.closeWizard();
            inspector.clearFocus();
            selectionState.change({ viewMode: mode, room: null, pendingStudioAction: null });
            sync();
        });
    };

    lifetime.listen(switcher, 'click', (e: Event) => {
        const button = (e.target as Element).closest<HTMLButtonElement>('button'), { viewMode, studioFormat, chosen } = button?.dataset ?? {};
        if (viewMode === 'studio' || viewMode === 'furniture') {
            // The layer that is worked on already: what is chosen in it lets go, where the switch says what that is.
            if (viewMode === selectionState.viewMode && path().length) backTo(0); else change(viewMode);
        }
        else if (studioFormat === '2d' || studioFormat === '3d') setStudioFormat(studioFormat);
        else if (chosen && Number(chosen) < path().length) backTo(Number(chosen));
    });

    sync();
    return { change, sync, setStudioFormat };
}
