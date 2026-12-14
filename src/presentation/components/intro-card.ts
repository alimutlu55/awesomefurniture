import type { IntroCardPorts, IntroSlide } from './intro-card.ports';

/**
 * The intro card: how a feature is presented the first time someone opens it. A small card at the upper right of the
 * feature's own surface plays its slides, each a short looping clip (or a picture) with a title and a line or two, with
 * Back, Next and dots; Got it (or ×) puts it away. It shows once per intro (`Intro.version` raised shows it again), kept
 * in the viewer's browser; a How to button (`data-intro-open`) in the feature opens it again. Any feature presents itself
 * by handing its `Intro` here: include intro-card.css with the feature's styles.
 */
const KEY = 'furnidraw.intros';

const esc = (text: string) => text.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);

function readSeen(storage: Storage | null): Record<string, number> {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? '{}') as unknown;
    return saved && typeof saved === 'object' ? saved as Record<string, number> : {};
  } catch { return {}; }
}

export function createIntroCard({ dom, lifetime, host, opener, intro, storage, reducedMotion, seen }: IntroCardPorts) {
  const card = dom.document.createElement('aside');
  card.className = 'intro-card';
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', intro.title);
  host.append(card);
  let at = 0;

  const hasSeen = () => (readSeen(storage())[intro.id] ?? 0) >= intro.version;
  function markSeen() {
    try { storage()?.setItem(KEY, JSON.stringify({ ...readSeen(storage()), [intro.id]: intro.version })); } catch { /* storage is a convenience */ }
  }

  function media(slide: IntroSlide): string {
    const m = slide.media;
    if (!m) return '';
    if (m.kind === 'image') return `<img class="intro-media" src="${esc(m.src)}" alt="${esc(m.label)}">`;
    const play = reducedMotion() ? 'controls' : 'autoplay loop';
    return `<video class="intro-media" src="${esc(m.src)}" ${play} muted playsinline preload="auto" aria-label="${esc(m.label)}"></video>`;
  }
  function render() {
    const slide = intro.slides[at]!, last = at === intro.slides.length - 1;
    const dots = intro.slides.map((_, i) => `<button type="button" class="intro-dot" data-intro-go="${i}" aria-label="Slide ${i + 1}" aria-current="${i === at}"></button>`).join('');
    card.innerHTML = `<header class="intro-head"><span class="intro-kicker">${esc(intro.title)}</span>`
      + `<span class="intro-count">${at + 1} / ${intro.slides.length}</span>`
      + `<button type="button" class="intro-x" data-intro-close aria-label="Close">×</button></header>`
      + media(slide)
      + `<h3 class="intro-title">${esc(slide.title)}</h3><p class="intro-text">${esc(slide.text)}</p>`
      + `<footer class="intro-foot"><div class="intro-dots">${dots}</div>`
      + (at ? `<button type="button" class="intro-btn" data-intro-back>Back</button>` : '')
      + `<button type="button" class="intro-btn is-primary" data-intro-next>${last ? 'Got it' : 'Next'}</button></footer>`;
  }
  function open(start = 0) {
    at = Math.max(0, Math.min(intro.slides.length - 1, start));
    render();
    card.hidden = false;
    markSeen();
    seen?.({ id: intro.id, how: 'shown', slide: at });
  }
  function close(how: 'finished' | 'closed' = 'closed') {
    if (card.hidden) return;
    card.hidden = true;
    card.innerHTML = '';
    seen?.({ id: intro.id, how, slide: at });
  }

  lifetime.listen(card, 'click', (e: Event) => {
    const target = e.target as HTMLElement;
    // A press on the card is the card's: never a tap on what is under it.
    e.stopPropagation();
    if (target.closest('[data-intro-close]')) { close(); return; }
    if (target.closest('[data-intro-back]')) { at = Math.max(0, at - 1); render(); return; }
    if (target.closest('[data-intro-next]')) { if (at === intro.slides.length - 1) close('finished'); else { at++; render(); } return; }
    const go = target.closest<HTMLElement>('[data-intro-go]')?.dataset.introGo;
    if (go !== undefined) { at = Number(go); render(); }
  });
  for (const type of ['pointerdown', 'pointerup', 'wheel']) lifetime.listen(card, type, (e: Event) => e.stopPropagation());
  lifetime.listen(opener, 'click', (e: Event) => {
    if ((e.target as HTMLElement).closest?.('[data-intro-open]')) { if (card.hidden) open(); else close(); }
  });

  return {
    /** Shown if this viewer has not seen it yet. */
    offer() { if (!hasSeen()) open(); },
    open,
    close: () => close(),
    get opened() { return !card.hidden; },
  };
}
