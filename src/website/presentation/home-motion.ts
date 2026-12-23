import { doorSwingAt, swingArcAt } from './door-swing-math';

/**
 * The home page's motion (home-page.ts). With reduced motion the page is still: everything shows at once and the door
 * study stays where the reader scrolls it, without easing.
 *
 * - The hero's wordmark parts as the page scrolls: the upper line up and outward, the lower down and outward, while the
 *   drawing between them rises. Bound to the scroll position, so it closes again on the way back up.
 * - Initial paint keeps every block visible (`opacity: 1`) so first paint (LCP) and non-scrolling search crawlers never
 *   see hidden content. Once the reader scrolls, blocks still below the viewport (`data-reveal`) rise in as they enter.
 * - The door study turns its leaf from the reader's progress through its tall section; the drawing and the printed
 *   figures both come from `doorSwing`.
 */
export function mountHomeMotion(doc: Document, win: Window & typeof globalThis = window) {
  const root = doc.documentElement, still = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reveals = Array.from(doc.querySelectorAll<HTMLElement>('[data-reveal]'));
  let motionStarted = false;

  const startRevealMotion = () => {
    if (motionStarted || still || !('IntersectionObserver' in win)) return;
    motionStarted = true;
    const fold = win.innerHeight;
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    reveals.forEach(el => {
      if (el.getBoundingClientRect().top <= fold) {
        el.classList.add('is-in');
        return;
      }
      const siblings = Array.from(el.parentElement?.children ?? []).filter(s => s.hasAttribute('data-reveal'));
      el.style.setProperty('--step', String(Math.max(0, siblings.indexOf(el))));
      observer.observe(el);
    });
    root.classList.add('motion');
  };

  const hero = doc.querySelector<HTMLElement>('.hero');
  const door = doc.querySelector<HTMLElement>('[data-door-study]');
  const leaf = door?.querySelector<SVGGElement>('[data-door-leaf]');
  const arc = door?.querySelector<SVGPathElement>('[data-door-arc]');
  const edge = door?.querySelector<SVGCircleElement>('[data-door-edge]');
  const outputs = new Map(Array.from(door?.querySelectorAll<HTMLOutputElement>('[data-readout]') ?? []).map(o => [o.dataset.readout!, o]));
  const number = new Intl.NumberFormat(door?.dataset.lang || root.lang || 'en', { maximumFractionDigits: 0 });
  const leafWidth = Number(door?.dataset.leaf ?? 0);
  const maxAngle = Number(door?.dataset.maxAngle ?? 0);
  let pending = 0, lastAngle = -1;

  function frame() {
    pending = 0;
    const view = win.innerHeight;
    if (hero && !still) {
      const p = Math.min(1, Math.max(0, win.scrollY / Math.max(1, hero.offsetHeight)));
      hero.style.setProperty('--part', p.toFixed(4));
    }
    if (door && leaf && leafWidth > 0 && maxAngle > 0) {
      const box = door.getBoundingClientRect(), run = Math.max(1, box.height - view);
      const progress = Math.min(1, Math.max(0, -box.top / run));
      const angle = Math.round(progress * maxAngle * 2) / 2;
      if (angle !== lastAngle) {
        lastAngle = angle;
        const swing = doorSwingAt(angle, leafWidth, maxAngle);
        leaf.setAttribute('transform', `rotate(${-swing.angle})`);
        arc?.setAttribute('d', swingArcAt(swing.angle, leafWidth, maxAngle));
        edge?.setAttribute('cx', swing.edge.x.toFixed(1));
        edge?.setAttribute('cy', swing.edge.y.toFixed(1));
        outputs.get('angle')!.textContent = `${number.format(swing.angle)}°`;
        outputs.get('into')!.textContent = `${number.format(swing.into)} mm`;
        outputs.get('travelled')!.textContent = `${number.format(swing.travelled)} mm`;
        outputs.get('clear')!.textContent = `${number.format(swing.clear)} mm`;
      }
    }
  }
  const request = () => { if (win.scrollY > 0) startRevealMotion(); if (!pending) pending = win.requestAnimationFrame(frame); };
  win.addEventListener('scroll', request, { passive: true });
  win.addEventListener('resize', request);
  if (win.scrollY > 0) startRevealMotion();
  frame();
}
