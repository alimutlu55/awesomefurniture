import { optionalControl } from '../../kit/presentation/editor-dom.js';

interface ViewModePorts {
    dom: ReturnType<typeof import('../../kit/presentation/editor-dom').createEditorDom>;
    selectionState: ReturnType<typeof import('../../editing/presentation/selection-state.js').createSelectionState>;
    inspector: Pick<ReturnType<typeof import('./inspector-presenter.js').createInspectorPresenter>, 'clearFocus' | 'update'>;
    shell: Pick<ReturnType<typeof import('./editor-shell.js').createEditorShell>, 'closeDD'>;
    planner: Pick<ReturnType<typeof import('./planner-presenter.js').createPlannerPresenter>, 'closeWizard'>;
    lifetime: Pick<ReturnType<typeof import('../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen'>;
    onStudioFormatChange?: (format: '2d' | '3d') => void;
    allowStudio?: boolean;
    /** Ends a tool whose bar stands in the toolbar's place (Measure, the finish picker, a board being placed for doors): it is for the view being left. */
    endTools?: () => void;
}

/** Modes own selection scope; changing a view never changes the design, its history or where the camera stands. */
export function createViewModes({ dom, selectionState, inspector, shell, planner, lifetime, onStudioFormatChange, allowStudio = true, endTools }: ViewModePorts) {
    const { $ } = dom;
    const switcher = $('#view-modes');

    if (!allowStudio) {
        selectionState.viewMode = 'furniture';
        selectionState.studioView = '3d';
        switcher?.querySelectorAll?.('button[data-view-mode]').forEach(button => button.remove());
    } else if (switcher?.querySelector && switcher?.appendChild && dom.document?.createElement) {
        let formatSeg = switcher.querySelector<HTMLSpanElement>('.studio-format-seg');
        if (!formatSeg) {
            formatSeg = dom.document.createElement('span');
            formatSeg.className = 'studio-format-seg';
            formatSeg.setAttribute('role', 'group');
            formatSeg.setAttribute('aria-label', 'Room view');
            formatSeg.innerHTML = `
                <button type="button" data-studio-format="2d" aria-pressed="false">2D</button>
                <button type="button" data-studio-format="3d" aria-pressed="true">3D</button>
            `;
            switcher.appendChild(formatSeg);
        }
    }

    const sync = () => {
        if (!allowStudio) selectionState.viewMode = 'furniture';
        if (selectionState.viewMode !== 'studio') selectionState.studioView = '3d';
        $('#app').dataset.viewMode = selectionState.viewMode;
        $('#app').dataset.studioView = selectionState.studioView || '3d';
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
                button.setAttribute('aria-pressed', String(button.dataset.studioFormat === (selectionState.studioView || '3d')));
            }
        });
    };

    const setStudioFormat = (format: '2d' | '3d') => {
        if (!allowStudio) return;
        if (selectionState.viewMode !== 'studio') return;
        if (selectionState.studioView === format) return;
        selectionState.studioView = format;
        sync();
        onStudioFormatChange?.(format);
    };

    const change = (mode: 'studio' | 'furniture') => {
        if (!allowStudio && mode === 'studio') return;
        if (selectionState.viewMode === mode) return;
        shell.closeDD();
        endTools?.();
        const wizard = optionalControl(dom, '#wizard');
        if (wizard && !wizard.hidden) planner.closeWizard();
        selectionState.pendingStudioAction = null;
        selectionState.room = null;
        selectionState.viewMode = mode;
        inspector.clearFocus();
        $('#app').classList.remove('props-open');
        $('#app').classList.add('props-hidden');
        sync();
        inspector.update(true);
        if (mode === 'studio' && selectionState.studioView === '2d') {
            onStudioFormatChange?.('2d');
        } else {
            onStudioFormatChange?.('3d');
        }
    };

    lifetime.listen(switcher, 'click', (e: Event) => {
        const target = e.target as Element;
        const modeBtn = target.closest<HTMLButtonElement>('button[data-view-mode]');
        if (modeBtn && (modeBtn.dataset.viewMode === 'studio' || modeBtn.dataset.viewMode === 'furniture')) {
            change(modeBtn.dataset.viewMode);
            return;
        }
        const formatBtn = target.closest<HTMLButtonElement>('button[data-studio-format]');
        const format = formatBtn?.dataset.studioFormat;
        if (format === '2d' || format === '3d') {
            setStudioFormat(format);
        }
    });

    sync();
    return { change, sync, setStudioFormat };
}
