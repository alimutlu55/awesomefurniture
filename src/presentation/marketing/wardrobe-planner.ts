import type { EditorScene } from '../../application/projects/editor-scene';
import { projectToScene } from '../../application/projects/editor-mapper';
import { createEditorSession } from '../editor/editor-session';
import { buildInBackground } from '../experience/spec-worker-client';
import type { mountPreviewEditor } from './clothes-preview';
import { wardrobePlannerElevation } from './wardrobe-planner-elevation';
import { wardrobePlannerHref, wardrobePlannerSpec, type WardrobePlannerSize } from './wardrobe-planner-spec';

const drawingFrame = { instant: true, sidePadding: 48 };

export function mountWardrobePlanner(root: HTMLElement) {
  const doc = root.ownerDocument;
  const fieldset = root.querySelector<HTMLFieldSetElement>('.wardrobe-measurements')!;
  const inputs = Array.from(fieldset.querySelectorAll<HTMLInputElement>('input'));
  const status = root.querySelector<HTMLElement>('.wardrobe-planner-status')!;
  const links = doc.querySelectorAll<HTMLAnchorElement>('[data-wardrobe-open]');
  const render = root.querySelector<HTMLElement>('[data-wardrobe-render]')!;
  const renderFallback = root.querySelector<HTMLImageElement>('.wardrobe-render-fallback')!;
  const drawing = root.querySelector<HTMLElement>('[data-wardrobe-drawing]')!;
  const comparison = root.querySelector<HTMLElement>('.wardrobe-comparison')!;
  const slider = comparison.querySelector<HTMLInputElement>('input')!;
  const sizeLabel = root.querySelector<HTMLElement>('[data-wardrobe-size]')!;
  const lang = doc.documentElement.lang;
  const measure = new Intl.NumberFormat(lang);
  let editor: ReturnType<typeof mountPreviewEditor> | undefined;
  let currentScene: EditorScene | undefined;
  let revision = 0, pending = 0;
  let drawingOnly = false;

  function updateLinks(href?: string) {
    links.forEach(link => {
      if (href) {
        link.href = href;
        link.removeAttribute('aria-disabled');
      } else {
        link.removeAttribute('href');
        link.setAttribute('aria-disabled', 'true');
      }
    });
  }

  function updateDrawing() {
    if (!currentScene || !comparison.clientWidth || !comparison.clientHeight) return;
    const viewport = { width: comparison.clientWidth, height: comparison.clientHeight };
    drawing.innerHTML = wardrobePlannerElevation(currentScene, viewport, editor?.projectPoint);
  }

  function showDrawingOnly() {
    drawingOnly = true;
    const lostEditor = editor;
    editor = undefined;
    lostEditor?.dispose();
    render.hidden = true;
    comparison.dataset.drawingOnly = '';
    slider.value = '100';
    slider.dispatchEvent(new Event('input'));
    slider.disabled = true;
    updateDrawing();
  }

  async function generate(id: number, size: WardrobePlannerSize) {
    let spec = wardrobePlannerSpec(size);
    let result = await buildInBackground(spec);
    if (id !== revision) return;
    const needsEmptyLayout = result?.ok === false && result.problems.some(problem => problem.path.endsWith('.for'));
    if (needsEmptyLayout) {
      spec = wardrobePlannerSpec(size, false);
      result = await buildInBackground(spec);
    }
    if (id !== revision) return;
    const scene = result?.ok ? projectToScene(result.project) : undefined;
    if (!result?.ok || !scene?.wardrobes.length) {
      status.textContent = result?.ok === false ? result.problems[0]?.message ?? 'This wardrobe could not be generated.'
        : 'The preview could not load. Try changing a measurement.';
      return;
    }

    if (!drawingOnly) {
      try {
        if (editor) editor.viewport.render(result.project, createEditorSession());
        else {
          const { mountPreviewEditor } = await import('./clothes-preview');
          if (id !== revision) return;
          render.hidden = false;
          editor = mountPreviewEditor(render, scene);
          render.shadowRoot?.querySelector('canvas')?.addEventListener('webglcontextlost', () => {
            showDrawingOnly();
            status.textContent = 'The technical drawing is ready. 3D preview is unavailable on this device.';
          }, { once: true });
        }
        editor.frameFront(drawingFrame);
        // Wait for Studio to apply the front camera before projecting the drawing into its viewport.
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      } catch {
        showDrawingOnly();
      }
    }
    if (id !== revision) return;
    currentScene = scene;
    updateDrawing();
    renderFallback.hidden = true;
    const { w, h, d } = scene.wardrobes[0]!.state;
    sizeLabel.textContent = `${measure.format(w)} × ${measure.format(h)} × ${measure.format(d)} cm`;
    updateLinks(wardrobePlannerHref(lang, spec));
    status.textContent = [
      needsEmptyLayout ? 'This size starts with an empty cabinet. Choose its fittings in Studio.' : null,
      drawingOnly ? 'The technical drawing is ready. 3D preview is unavailable on this device.' : null,
    ].filter(Boolean).join(' ');
  }

  fieldset.addEventListener('input', () => {
    const id = ++revision;
    window.clearTimeout(pending);
    updateLinks();
    const invalid = inputs.find(input => !input.validity.valid);
    inputs.forEach(input => input.setAttribute('aria-invalid', String(!input.validity.valid)));
    if (invalid) {
      status.textContent = invalid.validity.stepMismatch ? 'Enter measurements to the nearest millimetre.'
        : `Enter a ${invalid.name} between ${invalid.min} and ${invalid.max} cm.`;
      return;
    }
    const size = Object.fromEntries(inputs.map(input => [input.name, input.valueAsNumber])) as WardrobePlannerSize;
    status.textContent = 'Updating your wardrobe…';
    pending = window.setTimeout(() => void generate(id, size), 300);
  });

  new ResizeObserver(() => {
    if (!currentScene) return;
    editor?.frameFront(drawingFrame);
    requestAnimationFrame(updateDrawing);
  }).observe(comparison);
  fieldset.disabled = false;
  slider.disabled = false;
}
