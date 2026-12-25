import type { AccountPlatform } from '../account/presentation/account.ports';
import { adoptGuest, declineGuest, rememberGuest } from '../account/infrastructure/guest-handover';
import { forgetDrafts } from '../saving/infrastructure/persistence/browser-drafts';
import { resolveSupabaseProject } from '../kit/infrastructure/supabase/project-config';
import type { SessionPlatform } from './session-bootstrap';
import { authCaptchaOptions } from '../account/infrastructure/auth-captcha';


interface AccountWorkspace {
  /** Saves the open design to the account; false when it could not. */
  save(): Promise<boolean>;
  /** Keeps the open design before the page is loaded anew, one that was not touched yet too, unless its address brings it back. */
  keep(): Promise<boolean>;
}

/**
 * Accounts for the editor, on the Supabase session the app already holds. Designing needs none: every visitor starts
 * as a guest. Signing in or creating an account remembers the guest first, and the next start moves the guest's
 * designs and credits into the account (src/account/infrastructure/guest-handover.ts) before any design opens.
 */
export function createAccountPlatform(platform: SessionPlatform, workspace: AccountWorkspace): AccountPlatform | undefined {
  const { client, user, storage } = platform;
  if (!client) return undefined;
  const auth = client.auth;
  const email = user && !user.is_anonymous ? user.email ?? null : null;
  let offer = platform.handover.status === 'offer' ? platform.handover : null;
  // Set while this tab changes who is signed in: it reloads itself once done. Any other change (another tab signed
  // in or out) reloads this one, so it never keeps saving as someone it no longer is.
  let changing = false;
  auth.onAuthStateChange((_event, session) => {
    if (!changing && user && (session?.user.id ?? null) !== user.id) setTimeout(() => location.reload(), 0);
  });

  const fail = (error: unknown): never => { changing = false; throw error; };
  /** A reset code is used once: after it was accepted, a retry only sets the password (the person is signed in by then). */
  let resetVerified: string | null = null;
  /** What the next start finds of the guest: the design that is open, and who they were. */
  async function leaveAsGuest() {
    changing = true;
    await workspace.keep().catch(() => false);
    await rememberGuest(client!, storage).catch(() => undefined);
  }
  /** Signs in (the work), then reloads: the next start moves the guest into the account. */
  async function signInWith(work: () => Promise<{ error: unknown }>) {
    await leaveAsGuest();
    const { error } = await work().catch((e: unknown) => ({ error: e }));
    if (error) fail(error);
    location.reload();
    return new Promise<never>(() => { /* the page is reloading */ });
  }

  let providers: Promise<readonly string[]> | null = null;
  return {
    email: () => email,
    // A provider that is not turned on in Supabase would end on its error page: ask Auth's public settings first.
    providers() {
      const project = resolveSupabaseProject(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
      providers ??= fetch(`${project.url}/auth/v1/settings`, { headers: { apikey: project.publishableKey } })
        .then(response => response.ok ? response.json() as Promise<{ external?: Record<string, unknown> }> : null)
        .then(settings => settings?.external?.google === true ? ['google'] : [], () => []);
      return providers;
    },
    offer: () => offer,
    async adopt() {
      const project = resolveSupabaseProject(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
      await adoptGuest(client, { url: project.url, key: project.publishableKey }, storage);
      // The page starts again, quietly: the added designs are in the library and the design that was open opens.
      changing = true; location.reload();
      return new Promise<never>(() => { /* the page is reloading */ });
    },
    decline() { declineGuest(storage); offer = null; },
    signIn: (address, password) => signInWith(async () => auth.signInWithPassword({ email: address, password,
      options: await authCaptchaOptions() })),
    async signUp(address, password) {
      // Remembered first: a project that confirms new accounts at once signs in within signUp itself.
      await leaveAsGuest();
      const captcha = await authCaptchaOptions().catch(fail);
      const { data, error } = await auth.signUp({ email: address, password, options: { emailRedirectTo: location.href, ...captcha } })
        .catch((e: unknown) => ({ data: null, error: e }));
      if (error) fail(error);
      // An email that already has an account gets no new one (and no email): Supabase answers without identities.
      if (data?.user && data.user.identities?.length === 0) fail(Object.assign(new Error('Email exists.'), { code: 'user_already_exists' }));
      if (data?.session) await signInWith(async () => ({ error: null }));
      changing = false;
      return 'confirm';
    },
    confirmSignUp: (address, code) => signInWith(() => auth.verifyOtp({ email: address, token: code, type: 'email' })),
    async resendSignUp(address) {
      const { error } = await auth.resend({ type: 'signup', email: address,
        options: { emailRedirectTo: location.href, ...await authCaptchaOptions() } });
      if (error) throw error;
    },
    async google() {
      await leaveAsGuest();
      // Supabase leaves for Google at once; the person comes back to this page, signed in.
      const { error } = await auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href } });
      if (error) fail(error);
    },
    async sendReset(address) {
      const { error } = await auth.resetPasswordForEmail(address, { redirectTo: location.href, ...await authCaptchaOptions() });
      if (error) throw error;
    },
    resetPassword: (address, code, password) => signInWith(async () => {
      if (resetVerified !== address) {
        const verified = await auth.verifyOtp({ email: address, token: code, type: 'recovery' });
        if (verified.error) return verified;
        resetVerified = address;
      }
      return auth.updateUser({ password });
    }),
    async signOut() {
      changing = true;
      // Designs belong to their owner: nothing stays in this browser. So the open design is saved to the account first,
      // and a design that could not be saved stops the sign-out instead of being lost.
      if (!await workspace.save().catch(() => false)) fail(Object.assign(new Error('Unsaved changes.'), { code: 'unsaved_changes' }));
      const { error } = await auth.signOut({ scope: 'local' });
      if (error) fail(error);
      if (user) forgetDrafts(storage, user.id);
      try { ['wardrobe:credits:resume', 'wardrobe:credits:after-sign-in', 'wardrobe:credits:confirming'].forEach(key => sessionStorage.removeItem(key)); }
      catch { /* private mode: nothing was kept */ }
      location.reload();
      return new Promise<never>(() => { /* the page is reloading */ });
    },
  };
}
