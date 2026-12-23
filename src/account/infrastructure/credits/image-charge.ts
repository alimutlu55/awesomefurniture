import { CreditError } from '../../application/credits/credit-service';
import type { CreditRuntime } from './credit-environment';

/** Credits held for one result: settled later, by its id in the ledger, wherever the result is made. */
interface ChargeHold {
  readonly spendId: string;
  readonly balance: number;
  readonly cost: number;
  /** For a request that was here before, known by its key: whether that hold is still open. Null for a new one. */
  readonly earlier: 'open' | 'settled' | null;
}
/** Charges one use of a feature whose result can fail. `begin` throws CreditError when it cannot be paid for; the same
 * request sent again is not charged again, and must not have its result made again (`earlier`). A hold is
 * settled once: settling it again changes nothing, and one never settled is given back by the schedule. */
export interface FeatureCharge {
  authorize(request: Request): Promise<string>;
  begin(request: Request): Promise<ChargeHold>;
  /** The result is there: keep the credits, with the provider's usage for the margin report. */
  keep(spendId: string, usage: Readonly<Record<string, number>>): Promise<void>;
  /** There is no result: give the credits back. */
  giveBack(spendId: string, reason: string): Promise<void>;
}

const KEY = /^[A-Za-z0-9:_-]{8,200}$/;

/** Reserves the AI image price before the provider is called. Without a credit runtime nothing is generated. */
export function featureCharge(runtime: CreditRuntime | null, feature: string): FeatureCharge {
  const users = new WeakMap<Request, NonNullable<Awaited<ReturnType<CreditRuntime['authenticate']>>>>();
  const ledger = () => {
    if (!runtime) throw new CreditError('CREDITS_UNAVAILABLE', 'Credits are temporarily unavailable. Please try again later.');
    return runtime;
  };
  const authorize = async (request: Request) => {
    const user = users.get(request) ?? await ledger().authenticate(request);
    if (!user) throw new CreditError('SIGN_IN_REQUIRED', 'Your session has ended. Reload the page and try again.');
    if (user.anonymous) throw new CreditError('ACCOUNT_REQUIRED', 'Sign in to generate an image.');
    users.set(request, user);
    return user.id;
  };
  return {
    authorize,
    async begin(request) {
      await authorize(request);
      const user = users.get(request)!;
      const header = request.headers.get('idempotency-key');
      const key = header && KEY.test(header) ? header : crypto.randomUUID();
      const held = await ledger().service.reserve(user, feature, key);
      return { spendId: held.spendId!, balance: held.balance, cost: held.cost, earlier: !held.replay ? null : held.status === 'reserved' ? 'open' : 'settled' };
    },
    keep: async (spendId, usage) => ledger().service.settle(spendId, 'captured', usage),
    giveBack: async (spendId, reason) => ledger().service.settle(spendId, 'released', { reason }),
  };
}
