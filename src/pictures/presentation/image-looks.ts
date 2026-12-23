import type { RenderStyle } from '../application/projects/design-image';

/** The looks an image can have, by the name each has for the person and with a sample of it. */
export const IMAGE_LOOKS: readonly { readonly style: RenderStyle; readonly name: string; readonly sample: string }[] = [
  { style: 'realistic', name: 'Realistic', sample: '/assets/realistic-photo.jpg' },
  { style: 'studio', name: 'Studio', sample: '/assets/studio-look.jpg' },
  { style: 'concept', name: 'Concept', sample: '/assets/concept-render.jpg' },
];

/** A look's name as markup: "Studio" is a room elsewhere in the app, so it says which of the two is meant. */
export const lookName = (style: RenderStyle) => `<b data-i18n-sense="look">${IMAGE_LOOKS.find(look => look.style === style)?.name ?? ''}</b>`;
