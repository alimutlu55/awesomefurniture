import { STARTER_WARDROBE_SHAPES, starterDesignHref } from '../../ideas/domain/project/starter-design';
import { studyMeasure, studySvg, type StudyFinish } from './study';

const FINISHES: readonly StudyFinish[] = ['oak', 'smoked', 'chalk'];

export function mountWardrobeStudy(doc: Document) {
  const width = doc.querySelector<HTMLInputElement>('#study-width');
  if (!width) return;
  const room = width.closest<HTMLElement>('.fitting-room')!;
  const preview = room.querySelector<HTMLElement>('.study-fallback')!;
  const output = room.querySelector<HTMLOutputElement>('#width-output')!;
  const link = room.querySelector<HTMLAnchorElement>('#study-start')!;
  const choices = room.querySelectorAll<HTMLButtonElement>('.study-shapes button');
  const finishChoices = room.querySelectorAll<HTMLButtonElement>('.study-finishes button');
  const unitChoices = room.querySelectorAll<HTMLButtonElement>('.unit-toggle button[data-unit]');
  const lang = doc.documentElement.lang || 'en';

  const render = () => {
    const shape = STARTER_WARDROBE_SHAPES.find(id => id === room.dataset.shape) ?? 'regular';
    const finish = FINISHES.find(id => id === room.dataset.finish) ?? 'oak';
    const inches = room.dataset.units === 'in';
    const cm = width.valueAsNumber;
    const measure = studyMeasure(cm, inches, lang);
    output.value = measure;
    output.setAttribute('aria-label', measure);
    width.setAttribute('aria-valuetext', measure);
    preview.innerHTML = studySvg({ width: cm, shape, finish, inches }, lang);
    link.setAttribute('href', starterDesignHref(lang, { kind: 'wardrobe', width: cm, shape }));
    for (const choice of choices) choice.setAttribute('aria-pressed', String(choice.dataset.shape === shape));
    for (const choice of finishChoices) choice.setAttribute('aria-pressed', String(choice.dataset.finish === finish));
    for (const choice of unitChoices) choice.setAttribute('aria-pressed', String(choice.dataset.unit === (inches ? 'in' : 'cm')));
  };

  width.addEventListener('input', render);
  for (const choice of choices) choice.addEventListener('click', () => {
    room.dataset.shape = choice.dataset.shape!;
    render();
  });
  for (const choice of finishChoices) choice.addEventListener('click', () => {
    room.dataset.finish = choice.dataset.finish!;
    render();
  });
  for (const choice of unitChoices) choice.addEventListener('click', () => {
    room.dataset.units = choice.dataset.unit!;
    render();
  });
  doc.defaultView?.addEventListener('pageshow', render);
  render();
}
