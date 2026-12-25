import './marketing.css';
import './assistants.css';
import './home-ask.css';
import '../../ideas/presentation/sketch/sketch.css';
import '../../ideas/presentation/sketch/sketch-phone.css';
import { editorEntry } from './entry-route';
import { mountThemeToggle } from './theme-toggle';
import { mountLanguagePicker } from './language-picker';
import { mountCopyButtons } from './copy-buttons';
import { mountWardrobeStudy } from './wardrobe-study';
import { keepEarlyLines } from './early-lines';
import { letPaperScroll } from './paper-scrolls';
import type { TrackEvent } from '../../usage/application/analytics-port';
import type { StudioContext } from '../../catalogue/domain/studio-context';

/** The marketing site's pages come alive: theme, language, films, the studies and the wardrobe designer's Sketch. Returns
 * false when the address belongs to the editor and the page is on its way there. */
/** `loadCatalog`: resolves and returns the site's catalog on demand when the visitor interacts with the wardrobe
 * designer's Sketch (B23, B78), keeping crawlers and passive readers off the full domain bundle. `returning`: this
 * browser has used the editor, so the Sketch's button, untouched, goes back to the person's latest design. */
export function startMarketing({ track, loadCatalog, returning = false }: {
  track: TrackEvent;
  loadCatalog: () => Promise<StudioContext>;
  returning?: boolean;
}): boolean {
  mountThemeToggle();
  mountLanguagePicker();
  mountCopyButtons();
  mountWardrobeStudy(document);

  // Shared links and checkout returns must reach the editor with their payload intact.
  const destination = editorEntry(location.href);
  if (destination) {
    location.replace(destination);
  }

  // Keep decoding work to visible films and respect the visitor's motion preference.
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const films = Array.from(document.querySelectorAll<HTMLVideoElement>('.stage video'));
  const visibility = new Map<HTMLVideoElement, number>();

  const reconcileFilms = () => {
    if (document.hidden || reduceMotion.matches) {
      films.forEach(video => video.pause());
      return;
    }
    films.forEach(video => {
      const isVisible = (visibility.get(video) || 0) >= 0.15;
      if (isVisible && video.paused) {
        if (!video.getAttribute('src') && video.dataset.src) video.src = video.dataset.src;
        void video.play().catch(() => {});
      } else if (!isVisible && !video.paused) {
        video.pause();
      }
    });
  };

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => visibility.set(entry.target as HTMLVideoElement, entry.isIntersecting ? entry.intersectionRatio : 0));
    reconcileFilms();
  }, { threshold: [0, 0.15, 0.35, 0.6, 1] });

  films.forEach(video => {
    observer.observe(video);
  });

  reduceMotion.addEventListener('change', event => {
    if (event.matches) films.forEach(video => video.pause());
    else reconcileFilms();
  });
  document.addEventListener('visibilitychange', reconcileFilms);

  if (document.querySelector('main.home')) {
    const startMotion = () => { void import('./home-motion').then(({ mountHomeMotion }) => mountHomeMotion(document)); };
    if (window.scrollY > 0) startMotion();
    else window.addEventListener('scroll', startMotion, { once: true, passive: true });
  }

  document.querySelectorAll<HTMLInputElement>('.kitchen-comparison input').forEach(input => {
    input.addEventListener('input', () => input.parentElement!.style.setProperty('--reveal', input.value + '%'));
  });
  const wardrobePlanner = document.querySelector<HTMLElement>('[data-wardrobe-planner]');
  if (wardrobePlanner) {
    const lang = document.documentElement.lang || 'en';
    const openLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-wardrobe-open]'));
    if (returning) {
      const latestHref = '/editor/?' + new URLSearchParams({ lang });
      openLinks.forEach(link => { link.href = latestHref; });
    }
    let mounted = false;
    const onUntouchedOpen = (event: Event) => {
      if (mounted) return;
      const link = event.currentTarget as HTMLAnchorElement;
      track('landing_editor_opened', { from: link.closest('header') ? 'header' : 'hero', changed_size: false, drew: false });
    };
    openLinks.forEach(link => link.addEventListener('click', onUntouchedOpen));

    let loading = false;
    let pendingControl: HTMLButtonElement | null = null;
    const captureEarlyTap = (event: Event) => {
      if (mounted) return;
      const button = (event.target as Element | null)?.closest<HTMLButtonElement>('[data-unit-choice]');
      if (button) pendingControl = button;
    };
    wardrobePlanner.addEventListener('click', captureEarlyTap);
    const card = wardrobePlanner.querySelector<HTMLElement>('[data-wardrobe-sketch]')!;
    letPaperScroll(card);
    const early = keepEarlyLines(card.querySelector<SVGSVGElement>('svg.sk-svg')!);
    const activateEvents = ['pointermove', 'pointerdown', 'touchstart', 'focusin', 'input', 'keydown'] as const;
    const activate = () => {
      if (loading) return;
      loading = true;
      activateEvents.forEach(type => window.removeEventListener(type, activate, true));
      void Promise.all([import('./wardrobe-planner'), loadCatalog()]).then(async ([{ createWardrobePlanner }, studioCtx]) => {
        const lines = await early.take();
        mounted = true;
        wardrobePlanner.removeEventListener('click', captureEarlyTap);
        openLinks.forEach(link => link.removeEventListener('click', onUntouchedOpen));
        const { draw } = createWardrobePlanner({ studioCtx }).mountWardrobePlanner(wardrobePlanner, track, returning);
        lines.forEach(draw);
        if (pendingControl) {
          const replay = pendingControl;
          pendingControl = null;
          replay.click();
        }
      }).catch(() => {
        wardrobePlanner.querySelector<HTMLElement>('.wardrobe-planner-status')!.textContent = 'The live drawing could not load. Build it in 3D opens this wardrobe in the editor.';
      });
    };
    activateEvents.forEach(type => window.addEventListener(type, activate, { capture: true, passive: true }));
  }
  return !destination;
}
