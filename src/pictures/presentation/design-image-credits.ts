import type { DesignImageOrdered } from '../application/projects/design-image';
import type { CreditFeatureKey } from '../../catalogue/domain/credits/credit-catalog';
import type { CreditWalletApi } from '../../account/presentation/credits/credit-wallet';
import { coin } from '../../account/presentation/credits/wallet-markup';
import { DesignImageUserError } from './design-image-errors';

const FEATURE: CreditFeatureKey = 'ai-image';

interface Ports {
  credits: CreditWalletApi | null;
  /** The dialog whose `.ai-cost` tags show the price. */
  dialog: HTMLElement;
  lifetime: { cleanup(callback: () => void): void };
  /** Opens the image dialog again after a purchase that started from it. */
  reopen(): void;
}

/** How the AI image dialog pays: its price on the buttons, the wallet when short, and the balance after each image. */
export function bindImageCredits({ credits, dialog, lifetime, reopen }: Ports) {
  const sync = () => {
    const feature = credits?.client.feature(FEATURE);
    dialog.querySelectorAll<HTMLElement>('.ai-cost').forEach(tag => {
      tag.hidden = !feature;
      if (feature) tag.innerHTML = feature.cost + coin();
    });
  };
  if (credits) {
    lifetime.cleanup(credits.client.subscribe(sync));
    credits.resume(FEATURE, 'Create your AI image', reopen);
  }
  const need = (cost: number, balance: number) => credits?.open({ need: { feature: FEATURE, cost, balance } });
  return {
    /** True for a guest, who is then asked to sign in: images belong to an account. */
    guest: () => credits?.needsAccount() ?? false,
    /** True when it cannot run now: a guest is asked to sign in, and a short wallet opens on the packs. */
    short() {
      if (credits?.needsAccount()) return true;
      const feature = credits?.client.feature(FEATURE), wallet = credits?.client.wallet;
      if (!feature || !wallet || wallet.balance >= feature.cost) return false;
      need(feature.cost, wallet.balance);
      return true;
    },
    headers: async (more: Record<string, string> = {}) => credits ? credits.client.headers(more) : more,
    /** An image was ordered: shows what it left, or asks when that is not known. */
    paid(left: DesignImageOrdered['credits'] | null) { if (left) credits?.client.balance(left.balance); else this.refresh(); },
    /** After an image that failed: its credits are back. */
    refresh() { void credits?.client.refresh().catch(() => undefined); },
    /** True when the server refused for lack of credits or of an account: the wallet or sign-in opens, no error shows. */
    refused(error: unknown) {
      if (credits && error instanceof DesignImageUserError && error.code === 'ACCOUNT_REQUIRED') return credits.needsAccount();
      if (!credits || !(error instanceof DesignImageUserError) || error.code !== 'INSUFFICIENT_CREDITS') return false;
      const fallback = { cost: credits.client.feature(FEATURE)?.cost ?? 0, balance: 0 };
      const { cost, balance } = error.credits ?? fallback;
      need(cost, balance);
      return true;
    },
  };
}
