import type { UsageChoice } from '../../../usage/application/usage-consent';

/** The answer to the usage data banner (src/app/usage-consent.ts). */
export interface UsageConsentPort {
  /** The answer that holds; null when the banner has to ask. */
  choice(): UsageChoice | null;
  shown(): void;
  /** `worked`: the person had already changed the design when answering. */
  choose(choice: UsageChoice, from: 'banner' | 'menu', worked: boolean): void;
}

export interface UsageConsentPorts {
  readonly dom: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>, '$'>>;
  readonly lifetime: Readonly<Pick<ReturnType<typeof import('../../../kit/presentation/viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'cleanup'>>;
  readonly usage: UsageConsentPort;
  readonly worked: () => boolean;
  readonly closeMenu: () => void;
  readonly toast: (message: string) => void;
}
