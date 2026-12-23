/**
 * A robot that uses the whole editor (tests/helpers/mounted-editor.ts) by chance, the same way for one seed: it presses
 * buttons, types and slides fields, taps and drags in the picture and presses keys. After every deed it writes down a mark
 * of what the page shows and of the design as saved. Two versions of the app are the same where their marks are.
 * Copy it to tests/architecture/ of each checkout. SEED, STEPS; DUMP=1 keeps every step's page and design beside OUT.
 */
import test from 'node:test';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { openAgain, openEditor, page } from '../helpers/mounted-editor';

const SEED = Number(process.env.SEED ?? 1), STEPS = Number(process.env.STEPS ?? 60), OUT = process.env.OUT ?? '/tmp/robot-out';
const chance = (seed: number) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mine = chance(SEED), pick = <T>(of: readonly T[]): T => of[Math.floor(mine() * of.length)]!;
Math.random = chance(77);
let made = 0; crypto.randomUUID = () => `00000000-0000-4000-8000-${String(++made).padStart(12, '0')}`;
/** Time is the page's own (it passes only in a pause), so a busy computer changes nothing. */
const began = Date.UTC(2026, 11, 23, 12), Real = Date, now = () => began + performance.now();
globalThis.Date = class extends Real { constructor(...at: [] | [number]) { super(...(at.length ? at : [now()]) as [number]); } static override now() { return now(); } } as DateConstructor;
/** Leaves the page, asks the network, or prints. */
const NOT = /sign in|log in|account|share|copy link|download|export|import|print|feedback|contact|legal|privacy|terms|open a file|buy|coins|credit|language|image|picture|photo|start over|new design|close editor|back to|home|light:|lamp|time of day/i;
const mark = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 10);
const named = (text: string) => { const names = new Map<string, string>(); return text.replaceAll(process.cwd(), '').replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, id => names.get(id) ?? names.set(id, `id${names.size + 1}`).get(id)!); };
const STARTS = [{ kind: 'wardrobe', width: 240, shape: 'regular' }, { kind: 'wardrobe', width: 180, shape: 'regular' }, { kind: 'wardrobe', width: 300, shape: 'regular' }] as const;
const KEYS: [string, KeyboardEventInit?][] = [['ArrowLeft'], ['ArrowRight'], ['ArrowUp'], ['ArrowDown'], ['Escape'], ['Delete'], ['z', { ctrlKey: true }], ['z', { ctrlKey: true, shiftKey: true }], ['d', { ctrlKey: true }], ['Tab'], ['Enter'], ['r'], ['m'], ['2'], ['3']];

/** What a closed panel still says of the last bay it was open on is nothing anyone sees. */
const CLOSED = ['section-meta', 'pfree'];
function shown(root: ShadowRoot) {
  const copy = root.cloneNode(true) as ShadowRoot;
  if (!root.querySelector('[data-editor-id="pop2"].show')) for (const id of CLOSED) copy.querySelectorAll(`[data-editor-id="${id}"]`).forEach(e => { e.textContent = ''; });
  return copy.innerHTML;
}

test('robot', { timeout: 600_000 }, async t => {
  // Every fourth one starts with doors and fittings behind them, which chance alone seldom gets to.
  const open = SEED % 4 === 3 ? await openAgain(t, { kind: 'wardrobe', width: 100, shape: 'regular' }, kept => { kept.does(({ piece }) => { piece.setDoors('hinged'); piece.addMod('folded'); piece.addMod('drawer'); }); })
    : await openEditor(t, STARTS[SEED % STARTS.length]! as never), nameOf = (e: HTMLElement) => (e.getAttribute('aria-label') ?? e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const lines: string[] = [], picture = () => page.all('picture', /^Wardrobe editor/)[0];
  const at = () => ({ x: .15 + mine() * .7, y: .1 + mine() * .8 });
  // The furniture is chosen first, as nearly everything there is to do is done to it.
  await page.tap(picture()!, open.editor!.projectPoint(0, 100, 30));
  for (let step = 0; step < STEPS; step++) {
    const roll = mine(); let did = '';
    try {
      if (roll < .12 && picture()) { const p = at(); did = `tap ${p.x.toFixed(3)},${p.y.toFixed(3)}`; await page.tap(picture()!, p); }
      else if (roll < .2 && open.editor && picture()) { const x = (mine() - .5) * 200, y = mine() * 230; did = `tap furniture ${x.toFixed(1)},${y.toFixed(1)}`; await page.tap(picture()!, open.editor.projectPoint(x, y, 30)); }
      else if (roll < .3 && picture()) {
        const from = mine() < .6 && open.editor ? open.editor.projectPoint((mine() - .5) * 200, mine() * 230, 30) : at(), to = [0, 1, 2, 3].map(k => ({ x: from.x + (k + 1) * (mine() - .4) * .06, y: from.y + (k + 1) * (mine() - .5) * .05 }));
        const taken = mine() < .15; did = `drag ${from.x.toFixed(3)},${from.y.toFixed(3)}${taken ? ' taken' : ''}`; await page.drag(picture()!, from, to, taken);
      } else if (roll < .42) { const [key, held] = pick(KEYS); did = 'key ' + JSON.stringify([key, held]); await page.key(key, held); }
      else if (roll < .62) {
        const fields = page.all('field', /./).filter(f => !(f as HTMLInputElement).disabled && !['file', 'email', 'password', 'color'].includes((f as HTMLInputElement).type) && !/time of day/i.test(nameOf(f) + f.id)) as HTMLInputElement[];
        if (!fields.length) { did = 'no field'; mine(); mine(); }
        else {
          const field = pick(fields), r = mine(), low = Number(field.min || 0), high = Number(field.max || 260);
          if (field.type === 'checkbox' || field.type === 'radio') { did = `tick ${nameOf(field)}`; field.click(); await page.pause(); }
          else {
            const value = field.localName === 'select' ? pick([...(field as unknown as HTMLSelectElement).options].map(o => o.value)) : String(Math.round((low + r * (high - low)) * 10) / 10);
            did = `type ${nameOf(field) || field.id} = ${value}`; field.focus(); field.value = value;
            for (const kind of ['input', 'change']) field.dispatchEvent(new page.window.Event(kind, { bubbles: true, composed: true }));
            field.blur(); await page.pause();
          }
        }
      } else {
        const buttons = page.all('button', /./).filter(b => !(b as HTMLButtonElement).disabled && !NOT.test(nameOf(b)));
        if (!buttons.length) { did = 'no button'; mine(); await page.key('Escape'); }
        else { const b = pick(buttons); did = `press ${nameOf(b)}`; for (const kind of ['pointerdown', 'pointerup']) b.dispatchEvent(new page.window.PointerEvent(kind, { bubbles: true, composed: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: 640, clientY: 400 })); b.focus(); b.click(); await page.pause(); }
      }
    } catch (error) { did += ' !! ' + String(error).slice(0, 120); }
    const html = named(shown(open.root.shadowRoot!)), kept = named(JSON.stringify(open.drafts.read()?.document ?? null)), errors = open.errors.splice(0);
    lines.push(`${step}\t${did}\t${mark(html)}\t${mark(kept)}${errors.length ? '\tE ' + mark(named(errors.join('|'))) + ' ' + errors[0]!.slice(0, 160).replace(/\s+/g, ' ') : ''}`);
    if (process.env.DUMP) { writeFileSync(`${OUT}.${step}.html`, html.replace(/></g, '>\n<')); writeFileSync(`${OUT}.${step}.json`, JSON.stringify(JSON.parse(kept), null, 1)); }
  }
  writeFileSync(OUT + '.log', lines.join('\n') + '\n');
});
