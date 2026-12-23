import test from 'node:test';
import assert from 'node:assert/strict';
import { accountSheet } from '../../src/account/presentation/account-markup';
import { walletShell } from '../../src/account/presentation/credits/wallet-markup';
import { informationPages } from '../../src/website/presentation/information-pages';

test('sign-up and checkout link to the legal pages where the address serves them, and only there', () => {
  for (const markup of [accountSheet, walletShell]) {
    for (const page of ['href="/terms/"', 'href="/privacy/"']) {
      assert.ok(markup(true).includes(page)); assert.ok(!markup(false).includes(page));
    }
  }
});

test('the legal pages name the business with its address and tax number, and the privacy policy names who receives data', () => {
  const text = (slug: string) => informationPages.find(p => p.slug === slug)!.sections.map(s => s.body).join(' ');
  for (const slug of ['privacy', 'terms', 'contact']) {
    for (const part of ['ALI MUTLU IT Consultancy', 'ul. Ogińskiego 11 lok. 9, 03-318 Warszawa, Poland', 'NIP 5214015390']) assert.ok(text(slug).includes(part), `${slug}: ${part}`);
  }
  for (const name of ['Supabase', 'Cloudflare', 'Stripe', 'Google', '13 months', 'UODO']) assert.ok(text('privacy').includes(name), name);
});
