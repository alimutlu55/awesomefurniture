import './marketing.css';
import '../sketch/sketch.css';
import { editorEntry } from './entry-route';
import { mountThemeToggle } from './theme-toggle';
import { mountLanguagePicker } from './language-picker';
import { mountWardrobeStudy } from './wardrobe-study';
import type { TrackEvent } from '../../application/analytics/analytics-port';
import type { CatalogPort } from '../../domain/catalog/catalog-port';

/** The marketing site's pages come alive: theme, language, films, the studies and the wardrobe designer's Sketch. Returns
 * false when the address belongs to the editor and the page is on its way there. */
/** `catalog`: the site's catalog, which the wardrobe designer's Sketch builds with: what it offers (B23) and how it
 * stamps a new piece (B78). `returning`: this browser has used the editor, so the Sketch's button, untouched, goes back
 * to the person's latest design. */
export function startMarketing({ track, catalog, returning = false }: { track: TrackEvent; catalog: CatalogPort; returning?: boolean }): boolean {
  mountThemeToggle();
  mountLanguagePicker();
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

  if (document.querySelector('main.home')) void import('./home-motion').then(({ mountHomeMotion }) => mountHomeMotion(document));

  document.querySelectorAll<HTMLInputElement>('.kitchen-comparison input').forEach(input => {
    input.addEventListener('input', () => input.parentElement!.style.setProperty('--reveal', input.value + '%'));
  });
  const wardrobePlanner = document.querySelector<HTMLElement>('[data-wardrobe-planner]');
  if (wardrobePlanner) {
    void import('./wardrobe-planner').then(({ mountWardrobePlanner }) => mountWardrobePlanner(wardrobePlanner, catalog, track, returning)).catch(() => {
      wardrobePlanner.querySelector<HTMLElement>('.wardrobe-planner-status')!.textContent = 'The live drawing could not load. Build it in 3D opens this wardrobe in the editor.';
    });
  }
  return !destination;
}
