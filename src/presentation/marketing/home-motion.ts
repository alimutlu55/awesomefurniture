import { doorSwing, swingArc } from './door-swing';

/**
 * The home page's motion (home-page.ts). With reduced motion the page is still: everything shows at once and the door
 * study stays where the reader scrolls it, without easing.
 *
 * - The hero's wordmark parts as the page scrolls: the upper line up and outward, the lower down and outward, while the
 *   drawing between them rises. Bound to the scroll position, so it closes again on the way back up.
 * - What is on screen at load (`data-arrive`) arrives on the next frames; it is never observed, so a short screen whose
 *   hero sits outside an observer's margin cannot leave it hidden.
 * - Blocks further down (`data-reveal`) rise in as they come into view, a step apart among siblings.
 * - The door study turns its leaf from the reader's progress through its tall section; the drawing and the printed
 *   figures both come from `doorSwing`.
 */
export function mountHomeMotion(doc: Document, win: Window & typeof globalThis = window) {
  const root = doc.documentElement, still = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!still) root.classList.add('motion');

  const arrive = Array.from(doc.querySelectorAll<HTMLElement>('[data-arrive]'));
  arrive.forEach((el, i) => el.style.setProperty('--step', String(i)));
  win.requestAnimationFrame(() => win.requestAnimationFrame(() => arrive.forEach(el => el.classList.add('is-in'))));

  const reveals = Array.from(doc.querySelectorAll<HTMLElement>('[data-reveal]'));
  if (still || !('IntersectionObserver' in win)) reveals.forEach(el => el.classList.add('is-in'));
  else {
    reveals.forEach(el => {
      const siblings = Array.from(el.parentElement?.children ?? []).filter(s => s.hasAttribute('data-reveal'));
      el.style.setProperty('--step', String(Math.max(0, siblings.indexOf(el))));
    });
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    reveals.forEach(el => observer.observe(el));
  }

  const hero = doc.querySelector<HTMLElement>('.hero');
  const door = doc.querySelector<HTMLElement>('[data-door-study]');
  const leaf = door?.querySelector<SVGGElement>('[data-door-leaf]');
  const arc = door?.querySelector<SVGPathElement>('[data-door-arc]');
  const edge = door?.querySelector<SVGCircleElement>('[data-door-edge]');
  const outputs = new Map(Array.from(door?.querySelectorAll<HTMLOutputElement>('[data-readout]') ?? []).map(o => [o.dataset.readout!, o]));
  const number = new Intl.NumberFormat(door?.dataset.lang || root.lang || 'en', { maximumFractionDigits: 0 });
  const maxAngle = doorSwing(Infinity).angle;
  let pending = 0, lastAngle = -1;

  function frame() {
    pending = 0;
    const view = win.innerHeight;
    if (hero && !still) {
      const p = Math.min(1, Math.max(0, win.scrollY / Math.max(1, hero.offsetHeight)));
      hero.style.setProperty('--part', p.toFixed(4));
    }
    if (door && leaf) {
      const box = door.getBoundingClientRect(), run = Math.max(1, box.height - view);
      const progress = Math.min(1, Math.max(0, -box.top / run));
      const angle = Math.round(progress * maxAngle * 2) / 2;
      if (angle !== lastAngle) {
        lastAngle = angle;
        const swing = doorSwing(angle);
        leaf.setAttribute('transform', `rotate(${-swing.angle})`);
        arc?.setAttribute('d', swingArc(swing.angle));
        edge?.setAttribute('cx', swing.edge.x.toFixed(1));
        edge?.setAttribute('cy', swing.edge.y.toFixed(1));
        outputs.get('angle')!.textContent = `${number.format(swing.angle)}°`;
        outputs.get('into')!.textContent = `${number.format(swing.into)} mm`;
        outputs.get('travelled')!.textContent = `${number.format(swing.travelled)} mm`;
        outputs.get('clear')!.textContent = `${number.format(swing.clear)} mm`;
      }
    }
  }
  const request = () => { if (!pending) pending = win.requestAnimationFrame(frame); };
  win.addEventListener('scroll', request, { passive: true });
  win.addEventListener('resize', request);
  frame();
}
