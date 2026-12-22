// The Quality panel: a card per level with a tick on the one the pieces have, the price difference where prices are shown,
// the estimate said once; and every word of it, whatever the pieces are, in every language of the app.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { startingScene } from '../../src/application/projects/editor-mapper';
import { createQualityOffer, type QualityOffer } from '../../src/application/quality/quality-offer';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { qualityMarkup } from '../../src/presentation/editor/quality-panel';
import { APP_LANGUAGES } from '../../src/presentation/i18n/languages';
import { translateMessage } from '../../src/presentation/i18n/message';

const ctx = PLATFORM_STUDIO;
function offered(presets: readonly string[], change?: (r: { setQuality(level: string): void; design(i: number): ReturnType<typeof createDesignCommands> }) => void): QualityOffer {
  const scene = startingScene(), commands = createSceneCommands(() => scene, { studioCtx: ctx, report: () => {}, checkpoint: () => {} });
  for (const id of presets) commands.addCabinet(false, 'regular', undefined, id === 'wardrobe' ? undefined : presetChoice(ctx, id));
  const ids = scene.wardrobes.map(c => c.id);
  change?.({ setQuality: level => commands.setQuality(ids, level), design: i => createDesignCommands(ctx, () => scene.wardrobes[i]!.state, { report: () => {} }, { fittings: undefined, items: ctx, limits: ctx.limits }) });
  return createQualityOffer({ studioCtx: ctx }).offer(scene, ids, 'eur');
}
const texts = (html: string) => html.split(/<[^>]+>/).map(t => t.replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n))).trim()).filter(Boolean);
const pressed = (html: string) => [...html.matchAll(/data-quality="([^"]+)" aria-pressed="true"/g)].map(m => m[1]);

test('a tick is on the level the pieces have, the others say what they cost against it, and the estimate is said once', () => {
  const html = qualityMarkup(offered(['chest'], r => r.setQuality('good')), 'eur');
  assert.deepEqual(pressed(html), ['good']);
  assert.match(html, /− ?€?\d/);
  assert.match(html, /\+ ?€?\d/);
  assert.equal(texts(html).filter(t => /^Estimate/.test(t)).length, 1);
  assert.ok(!texts(html).some(t => /own mix/.test(t)));
});

test('a mix has no tick and names the nearest level; with no prices the cards say the rest and work the same', () => {
  const mix = offered(['chest'], r => { r.setQuality('good'); r.design(0).setDrawerRunner('bottom-mount'); }), html = qualityMarkup(mix, 'eur');
  assert.deepEqual(pressed(html), []);
  assert.ok(texts(html).some(t => /own mix/.test(t)));
  const silent = qualityMarkup(mix, undefined);
  assert.ok(!texts(silent).some(t => /€|Estimate|price/i.test(t)));
  assert.equal(silent.match(/data-quality=/g)?.length, 3);
});

test('every word of the cards is in every language of the app, whatever the pieces have', () => {
  const doors = (r: { design(i: number): ReturnType<typeof createDesignCommands> }, kind: 'hinged' | 'glass') => r.design(0).setDoors(kind);
  const said = new Set([
    offered(['chest']), offered(['chest'], r => r.setQuality('best')), offered(['bookcase']), offered(['wardrobe'], r => { doors(r, 'glass'); }),
    offered(['wardrobe', 'chest', 'dressing-drawers', 'bookcase'], r => { doors(r, 'hinged'); }), offered(['wardrobe', 'chest'], r => { doors(r, 'glass'); r.design(1).setDrawerRunner('hidden-mount'); }),
  ].flatMap(one => texts(qualityMarkup(one, 'eur'))));
  assert.ok(said.size > 20);
  for (const { code } of APP_LANGUAGES.filter(language => language.code !== 'en')) {
    const messages = JSON.parse(readFileSync(`src/presentation/i18n/locales/${code}.json`, 'utf8')) as Record<string, string>;
    const left = [...said].filter(text => !/^[+−] /.test(text) && translateMessage(text, messages) === text);
    assert.deepEqual(left, [], code);
  }
});
