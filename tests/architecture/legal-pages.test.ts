import test from 'node:test';
import assert from 'node:assert/strict';
import { accountSheet } from '../../src/account/presentation/account-markup';
import { walletShell } from '../../src/account/presentation/credits/wallet-markup';
import { IMAGE_DAYS } from '../../src/pictures/application/projects/design-image';
import { informationPages } from '../../src/website/presentation/information-pages';

test('sign-up and checkout link to the legal pages where the address serves them, and only there', () => {
  for (const markup of [accountSheet, walletShell]) {
    for (const page of ['href="/terms/"', 'href="/privacy/"']) {
      assert.ok(markup(true).includes(page)); assert.ok(!markup(false).includes(page));
    }
  }
});

const text = (slug: string) => informationPages.find(p => p.slug === slug)!.sections.map(s => s.body).join(' ');

test('pricing, privacy and terms say what is done with an AI image: charged when ordered, kept 7 days, credits back if it fails', () => {
  assert.equal(IMAGE_DAYS, 7);
  for (const slug of ['pricing', 'privacy', 'terms']) assert.match(text(slug), /AI image[^.]*(?:\.[^.]*)?\b7 days/, slug);
  for (const slug of ['pricing', 'terms']) assert.match(text(slug), /charged when you order it.*cannot be made, its credits/, slug);
  assert.match(text('privacy'), /pictures of your design are deleted once the image is made/);
});

test('the legal pages name the business with its address and tax number, and the privacy policy names who receives data', () => {
  for (const slug of ['privacy', 'terms', 'contact']) {
    for (const part of ['ALI MUTLU IT Consultancy', 'ul. Ogińskiego 11 lok. 9, 03-318 Warszawa, Poland', 'NIP 5214015390']) assert.ok(text(slug).includes(part), `${slug}: ${part}`);
  }
  for (const name of ['Supabase', 'Cloudflare', 'Stripe', 'Google', '13 months', 'UODO']) assert.ok(text('privacy').includes(name), name);
});
