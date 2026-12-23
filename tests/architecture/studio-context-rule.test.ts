// The studio context rule (B92): one context, first in a domain function, received only by factories, constructors and
// src/app elsewhere; no bare `known` items outside the catalog module.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSource } from '../../scripts/architecture/source.mjs';
import { studioContextIssues } from '../../scripts/architecture/studio-context-rule.mjs';

const issues = (file: string, text: string): string[] => studioContextIssues(parseSource(file, text));

test('a parameter named known is refused', () => {
  assert.match(issues('src/room/domain/a.ts', 'export function f(design, known) {}')[0]!, /a parameter named known/);
  assert.match(issues('src/room/presentation/a.js', 'const f = (x, known) => x;')[0]!, /a parameter named known/);
});

test('a parameter typed KnownItems or CatalogPort is refused', () => {
  assert.match(issues('src/room/domain/a.ts', 'export function f(studioCtx, items: KnownItems) {}')[0]!, /typed KnownItems or CatalogPort/);
  assert.match(issues('src/room/application/a.ts', 'export function createA(port: CatalogPort) {}')[0]!, /typed KnownItems or CatalogPort/);
});

test('studioCtx comes first in a domain function', () => {
  assert.match(issues('src/room/domain/a.ts', 'export function f(design, studioCtx) {}')[0]!, /studioCtx must be the first parameter/);
  assert.deepEqual(issues('src/room/domain/a.ts', 'export function f(studioCtx, design) {}'), []);
  assert.deepEqual(issues('src/room/domain/a.ts', 'class A { constructor(studioCtx, data) {} }'), []);
});

test('a contract\'s callback takes it where the contract puts it; a function of its own takes it first', () => {
  // The contract (a member's function type, a method signature) and what is written for it (an object's member).
  assert.deepEqual(issues('src/room/domain/a.ts', 'interface P { saved: (design, studioCtx) => number; check?(item, studioCtx): string[] }'), []);
  assert.deepEqual(issues('src/room/domain/a.ts', 'const P = { saved: (design, studioCtx) => f(studioCtx, design), check(item, studioCtx) { return []; } };'), []);
  assert.deepEqual(issues('src/room/domain/a.ts', 'const P = { assign: (design, value, studioCtx, context) => null };'), []);
  // Declared on its own, the function is the domain's: first.
  assert.match(issues('src/room/domain/a.ts', 'const saved = (design, studioCtx) => 1;')[0]!, /studioCtx must be the first parameter/);
  assert.match(issues('src/room/domain/a.ts', 'const of = kind => (design, studioCtx) => 1;')[0]!, /studioCtx must be the first parameter/);
});

test('outside the domain only factories, constructors and src/app take it', () => {
  assert.match(issues('src/room/presentation/a.js', 'function draw(studioCtx, x) {}')[0]!, /read it from the ports/);
  assert.deepEqual(issues('src/room/presentation/a.js', 'export function createA({ studioCtx, dom }) {}'), []);
  assert.deepEqual(issues('src/room/application/a.ts', 'export function createA(getScene, studioCtx) {}'), []);
  assert.deepEqual(issues('src/room/presentation/a.ts', 'class A { constructor(studioCtx) {} }'), []);
  assert.deepEqual(issues('src/app/a.ts', 'function boot(studioCtx) {}'), []);
});

test('the catalog module may name the items it builds the context from', () => {
  assert.deepEqual(issues('src/setup/domain/a.ts', 'function f(known: KnownItems) {}'), []);
});

test('only src is held to it', () => {
  assert.deepEqual(issues('tests/a.ts', 'function f(x, known) {}'), []);
});
