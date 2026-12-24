const { test } = require('node:test');
const assert = require('node:assert/strict');
const { takeMobilePanel } = require('../src/kit/presentation/mobile-panel-owner.js');
/** An editor in which everything is open. */
function everythingOpen() {
 const nodes = new Map();
 const $ = id => {
  if (!nodes.has(id)) {
   const classes = new Set(['show', 'props-open', 'inspecting', 'adding']);
   nodes.set(id, { hidden: false, attributes: {}, dataset: {}, classList: {
    contains: key => classes.has(key), remove: (...keys) => keys.forEach(key => classes.delete(key))
   }, setAttribute(key, value) { this.attributes[key] = value; },
   getRootNode: () => ({querySelectorAll: () => []}), click() { $('#wizard').hidden = true; } });
  }
  return nodes.get(id);
 };
 return $;
}
for (const width of [390, 900, 901, 1440, 1920]) {
 test(`${width}px: a newly opened panel replaces the previous editing surface`, () => {
  const $ = everythingOpen();
  const panel = $('#pop3');
  takeMobilePanel({ width, $ }, panel);
  assert.equal(panel.classList.contains('show'), true);
  assert.equal($('#pop2').classList.contains('show'), false);
  assert.equal($('#pop4').classList.contains('show'), false);
  for (const cls of ['props-open', 'inspecting', 'adding']) assert.equal($('#app').classList.contains(cls), false);
  for (const [trigger, id] of [['menu-btn','menu'], ['fitchip','plan-panel'], ['help-btn','help-panel']]) {
   assert.equal($('#'+id).hidden, true);
   assert.equal($('#'+trigger).attributes['aria-expanded'], 'false');
  }
  assert.equal($('#wizard').hidden, true);
 });
}

test('in the left bar a panel takes the place of another panel only, and a menu over the room takes neither', () => {
 const $ = everythingOpen(), shown = id => $(id).classList.contains('show');
 $('#app').dataset.leftBar = 'open';
 takeMobilePanel({ $ }, $('#menu'));
 assert.deepEqual([shown('#pop2'), $('#app').classList.contains('props-open'), $('#app').classList.contains('adding')], [true, true, true], 'what stands beside the room stays');
 assert.deepEqual([$('#menu').hidden, $('#help-panel').hidden], [false, true], 'one menu at a time');
 takeMobilePanel({ $ }, $('#pop3'));
 assert.deepEqual([shown('#pop2'), shown('#pop3'), $('#app').classList.contains('props-open')], [false, true, false]);
 assert.equal($('#menu').hidden, false, 'a section that follows what is chosen closes no menu');
});
