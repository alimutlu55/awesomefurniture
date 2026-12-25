/** What an intro card shows: a feature's few slides, each a short clip (or picture) with a line or two beside it. */
export interface IntroMedia {
  readonly kind: 'video' | 'image';
  /** A bundled asset's URL (`new URL('./clip.mp4', import.meta.url).href`), so it is served from any studio's address. */
  readonly src: string;
  /** A clip's picture, shown until it plays: its last moment, which says what the slide says. */
  readonly poster?: string;
  /** What it shows, for someone who cannot see it. */
  readonly label: string;
}
export interface IntroSlide { readonly title: string; readonly text: string; readonly media?: IntroMedia }
export interface Intro {
  /** Which feature: one card per id, shown once. */
  readonly id: string;
  /** Raised when the intro changes enough to show again to someone who has seen it. */
  readonly version: number;
  readonly title: string;
  readonly slides: readonly IntroSlide[];
}

export interface IntroCardPorts {
  dom: { document: Pick<Document, 'createElement'> };
  lifetime: { listen(target: EventTarget, type: string, handler: (e: Event) => void, options?: AddEventListenerOptions): void };
  /** The positioned element the card sits in, at its upper right. */
  host: HTMLElement;
  /** Where a press opens it again (a How to button with `data-intro-open`), usually the feature's own root. */
  opener: EventTarget;
  intro: Intro;
  /** The viewer's browser storage, where the intros they have seen are kept; null where it is unavailable. */
  storage(): Storage | null;
  /** Whether the viewer asked for less motion: clips then stand as their picture until they are played. */
  reducedMotion(): boolean;
  /** Told when the card is shown, and how it was left (finished, closed, at which slide). */
  seen?(event: { id: string; how: 'shown' | 'finished' | 'closed'; slide: number }): void;
}
