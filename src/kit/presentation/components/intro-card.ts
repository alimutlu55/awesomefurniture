import type { IntroCardPorts, IntroSlide } from './intro-card.ports';

/**
 * The intro card: how a feature is presented the first time someone opens it. A small card at the upper right of the
 * feature's own surface plays its slides, each a short looping clip (or a picture) over a title and a line or two; dots
 * say where it is, Back and Next (the arrow keys, a swipe) step through and Got it (×, Escape) puts it away. It shows
 * once per intro (`Intro.version` raised shows it again), kept in the viewer's browser; a How to button
 * (`data-intro-open`) in the feature opens it again. Any feature presents itself by handing its `Intro` here: include
 * intro-card.css with the feature's styles.
 */
const KEY = 'furnidraw.intros';
const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';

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
  const count = intro.slides.length;
  let at = 0, press: { x: number; y: number } | null = null;

  const hasSeen = () => (readSeen(storage())[intro.id] ?? 0) >= intro.version;
  function markSeen() {
    try { storage()?.setItem(KEY, JSON.stringify({ ...readSeen(storage()), [intro.id]: intro.version })); } catch { /* storage is a convenience */ }
  }
  const q = <T extends HTMLElement>(selector: string) => card.querySelector<T>(selector)!;

  function media(slide: IntroSlide): string {
    const m = slide.media;
    if (!m) return '';
    if (m.kind === 'image') return `<img class="intro-clip" src="${esc(m.src)}" alt="${esc(m.label)}">`;
    return `<video class="intro-clip" src="${esc(m.src)}"${m.poster ? ` poster="${esc(m.poster)}"` : ''} muted playsinline preload="auto" aria-label="${esc(m.label)}"></video>`
      + `<button type="button" class="intro-play" data-intro-play aria-label="Play" hidden>${PLAY}</button>`;
  }
  /** A clip loops by itself. Where less motion is asked for, or the browser will not start it (a phone saving power), it
   * stands as its picture with Play on it, and plays once for each press. */
  function start(clip: HTMLVideoElement | null) {
    if (!clip) return;
    const play = q('[data-intro-play]'), wait = () => { play.hidden = false; };
    clip.onplay = () => { play.hidden = true; };
    // Loaded again, a clip shows its picture.
    clip.onended = () => { clip.load(); wait(); };
    if (reducedMotion()) { wait(); return; }
    clip.loop = true;
    clip.play()?.catch(wait);
  }
  /** The card itself, made once each time it opens; `show` then changes only the slide in it. */
  function build() {
    const dots = intro.slides.map((_, i) => `<button type="button" class="intro-dot" data-intro-go="${i}" aria-label="Slide ${i + 1} of ${count}"></button>`).join('');
    card.innerHTML = `<button type="button" class="intro-x" data-intro-close aria-label="Close">${CLOSE}</button>`
      + `<div class="intro-media"></div><div class="intro-body" aria-live="polite"></div>`
      + `<footer class="intro-foot"><div class="intro-dots">${dots}</div>`
      + `<button type="button" class="intro-btn" data-intro-back>Back</button>`
      + `<button type="button" class="intro-btn is-primary" data-intro-next></button></footer>`;
  }
  function show(to: number) {
    const forward = to >= at;
    at = Math.max(0, Math.min(count - 1, to));
    const slide = intro.slides[at]!, stage = q('.intro-media'), body = q('.intro-body');
    card.dataset.introTurn = forward ? 'next' : 'back';
    stage.hidden = !slide.media;
    stage.innerHTML = media(slide);
    start(stage.querySelector('video'));
    body.innerHTML = `<p class="intro-kicker">${esc(intro.title)}</p><h3 class="intro-title">${esc(slide.title)}</h3><p class="intro-text">${esc(slide.text)}</p>`;
    card.querySelectorAll<HTMLElement>('.intro-dot').forEach((dot, i) => dot.setAttribute('aria-current', String(i === at)));
    q('[data-intro-back]').hidden = at === 0;
    q('[data-intro-next]').textContent = at === count - 1 ? 'Got it' : 'Next';
    // The next clip is fetched while this one plays, so stepping on shows it at once.
    const next = intro.slides[at + 1]?.media;
    if (next?.kind === 'video') { const ahead = dom.document.createElement('video'); ahead.preload = 'auto'; ahead.muted = true; ahead.src = next.src; }
  }
  function open(start = 0) {
    build();
    card.hidden = false;
    at = 0;
    show(start);
    markSeen();
    seen?.({ id: intro.id, how: 'shown', slide: at });
  }
  function close(how: 'finished' | 'closed' = 'closed') {
    if (card.hidden) return;
    card.hidden = true;
    card.innerHTML = '';
    seen?.({ id: intro.id, how, slide: at });
  }
  const step = (by: number) => { if (at + by >= count) close('finished'); else if (at + by >= 0) show(at + by); };

  lifetime.listen(card, 'click', (e: Event) => {
    const target = e.target as HTMLElement;
    // A press on the card is the card's: never a tap on what is under it.
    e.stopPropagation();
    if (target.closest('[data-intro-close]')) { close(); return; }
    if (target.closest('[data-intro-back]')) { step(-1); return; }
    if (target.closest('[data-intro-next]')) { step(1); return; }
    if (target.closest('[data-intro-play]')) { void card.querySelector('video')?.play()?.catch(() => {}); return; }
    const go = target.closest<HTMLElement>('[data-intro-go]')?.dataset.introGo;
    if (go !== undefined) show(Number(go));
  });
  lifetime.listen(card, 'keydown', (e: Event) => {
    const key = (e as KeyboardEvent).key;
    if (key !== 'ArrowRight' && key !== 'ArrowLeft' && key !== 'Escape') return;
    e.stopPropagation();
    if (key === 'Escape') close(); else step(key === 'ArrowRight' ? 1 : -1);
  });
  // A swipe across the card steps through it, as its dots suggest.
  lifetime.listen(card, 'pointerdown', (e: Event) => { const p = e as PointerEvent; press = { x: p.clientX, y: p.clientY }; e.stopPropagation(); });
  lifetime.listen(card, 'pointerup', (e: Event) => {
    const p = e as PointerEvent, dx = press ? p.clientX - press.x : 0, dy = press ? p.clientY - press.y : 0;
    press = null;
    e.stopPropagation();
    if (Math.abs(dx) > 44 && Math.abs(dx) > 2 * Math.abs(dy) && (dx > 0 ? at > 0 : at < count - 1)) step(dx < 0 ? 1 : -1);
  });
  lifetime.listen(card, 'wheel', (e: Event) => e.stopPropagation());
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
