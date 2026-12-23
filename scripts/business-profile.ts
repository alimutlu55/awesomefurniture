/**
 * The business profile generator (B91): every profile states every setting, and this writes them. Each write is a
 * reviewed diff in a repo file.
 *
 *   npm run profile -- gaps                                          every profile's gaps (exit 1 when there are any)
 *   npm run profile -- decline <collection> <id> (--into <business> | --all)
 *   npm run profile -- decline methods.<family>.<method> (--into <business> | --all)
 *   npm run profile -- adopt <setting> (--into <business> | --all)
 *   npm run profile -- new <id> --name <name> --agreement <key,key,...> [--out <file>]
 *
 * `decline` writes a new platform item or method into a profile's `declined`; `adopt` offers it (`collections.<key>.<id>`,
 * `methods.<family>.<method>`) or writes any other setting from the registries' own profile (`parameters.<key>`,
 * `parameters.<key>.defaults.<kind>`, `features.<key>`, `collections.<key>.defaults.<slot>.<kind>`...). This is how a
 * developer lands a new item: it is stated in each profile, never taken by omission. `new` copies furnidraw's profile
 * without its studio identity, every feature outside the agreement off.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { platformEntries } from '../src/catalogue/domain/collection-registry';
import { profileGaps } from '../src/setup/domain/profile-completeness';
import { profileRegistries, type ProfileRegistries } from '../src/setup/domain/profile-sections';
import { hasOffer, registryProfile } from '../src/setup/domain/registry-profile';
import type { FieldProblem } from '../src/catalogue/domain/construction/field-descriptors';

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => !!value && typeof value === 'object' && !Array.isArray(value);
const strings = (value: unknown): readonly string[] => Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** A profile as the repo keeps it: two-space JSON, ending as the file it replaces ended (with or without a newline). */
export function profileText(profile: object, before = ''): string {
  return JSON.stringify(profile, null, 2) + (before.endsWith('\n') ? '\n' : '');
}

/** Every profile file the repo's directories name, once each, with the businesses that use it. */
export function profileFiles(root = process.cwd()): readonly { readonly businesses: readonly string[]; readonly file: string }[] {
  const files = new Map<string, string[]>();
  for (const dir of ['businesses', 'tests/fixtures/businesses']) {
    const index = resolve(root, dir, 'directory.json');
    if (!existsSync(index)) continue;
    const { businesses } = JSON.parse(readFileSync(index, 'utf8')) as { businesses: readonly { id: string; profile: string }[] };
    for (const { id, profile } of businesses) {
      const file = resolve(root, dir, profile);
      files.set(file, [...files.get(file) ?? [], id]);
    }
  }
  return [...files].map(([file, businesses]) => ({ file, businesses }));
}

/** An offer list in registry order, from a set of ids. */
const inOrder = (ids: readonly string[], chosen: ReadonlySet<string>) => ids.filter(id => chosen.has(id));

/** Moves `id` into `to` (`allow` or `declined`) of an offer, out of the other, both kept in `order`. */
function listIn(choice: Json, id: string, to: 'allow' | 'declined', order: readonly string[]): Json {
  const from = to === 'allow' ? 'declined' : 'allow';
  const into = new Set([...strings(choice[to]), id]), out = new Set(strings(choice[from]).filter(entry => entry !== id));
  return { ...choice, allow: inOrder(order, to === 'allow' ? into : out), declined: inOrder(order, to === 'allow' ? out : into) };
}

/** `profile` with a platform item of a collection declined: it states the item, and nothing is offered differently. */
export function declineIn(profile: Json, collectionKey: string, id: string, registries: ProfileRegistries = {}): Json {
  const collection = profileRegistries(registries).collections.find(entry => entry.key === collectionKey);
  if (!collection) throw new Error(`No collection ${collectionKey}`);
  if (!hasOffer(collection)) throw new Error(`The ${collectionKey} collection has no offer: nothing to decline`);
  const ids = platformEntries(collection).map(entry => entry.id);
  if (!ids.includes(id)) throw new Error(`"${id}" is not a platform item of ${collectionKey}`);
  const collections = isRecord(profile['collections']) ? profile['collections'] : {};
  const choice = isRecord(collections[collectionKey]) ? collections[collectionKey] : {};
  return { ...profile, collections: { ...collections, [collectionKey]: listIn(choice, id, 'declined', ids) } };
}

/** `profile` with a method of a family declined: it states the method, and nothing is offered differently. A method the
 * profile builds a kind with by default is refused: the profile chooses another default first. */
export function declineMethodIn(profile: Json, familyKey: string, key: string, registries: ProfileRegistries = {}): Json {
  const { methods } = profileRegistries(registries);
  if (!methods.isFamily(familyKey)) throw new Error(`No method family ${familyKey}`);
  if (!methods.isMethod(familyKey, key)) throw new Error(`"${key}" is not a method of ${familyKey}`);
  const choice = at(profile, ['methods', familyKey]), family = isRecord(choice) ? choice : {};
  const defaults = isRecord(family['defaults']) ? family['defaults'] : {};
  const kinds = Object.keys(defaults).filter(kind => defaults[kind] === key);
  if (kinds.length) throw new Error(`${familyKey}/${key} is the profile's default for ${kinds.join(', ')}: choose another default first`);
  return setAt(profile, ['methods', familyKey], listIn(family, key, 'declined', methods.methodsOf(familyKey).map(method => method.key)));
}

/** The value at `path` in `value`, or undefined. */
const at = (value: unknown, path: readonly string[]): unknown => path.reduce<unknown>((inner, key) => isRecord(inner) ? inner[key] : undefined, value);

/** `value` with `path` set to `next`, every object on the way kept and its other keys in their order. */
function setAt(value: Json, path: readonly string[], next: unknown): Json {
  const [key, ...rest] = path as [string, ...string[]];
  return { ...value, [key]: rest.length ? setAt(isRecord(value[key]) ? value[key] : {}, rest, next) : next };
}

/** `profile` with one setting stated from the registries' own profile: a platform item of a collection, or a method of a
 * family, allowed; any other setting (a parameter, a parameter's default for a kind, a feature, a slot default, a whole
 * collection or family) written as the registries' profile states it. */
export function adoptIn(profile: Json, setting: string, registries: ProfileRegistries = {}): Json {
  const all = profileRegistries(registries), path = setting.split('.');
  const [section, key, item] = path;
  if (section === 'collections' && path.length === 3) {
    const collection = all.collections.find(entry => entry.key === key);
    const ids = collection ? platformEntries(collection).map(entry => entry.id) : [];
    if (collection && hasOffer(collection) && ids.includes(item!)) {
      const choice = at(profile, ['collections', key!]);
      return setAt(profile, ['collections', key!], listIn(isRecord(choice) ? choice : {}, item!, 'allow', ids));
    }
  }
  if (section === 'methods' && path.length === 3 && all.methods.isFamily(key!) && all.methods.isMethod(key!, item!)) {
    const choice = at(profile, ['methods', key!]);
    return setAt(profile, ['methods', key!], listIn(isRecord(choice) ? choice : {}, item!, 'allow', all.methods.methodsOf(key!).map(method => method.key)));
  }
  const value = at(registryProfile(registries), path);
  if (value === undefined) throw new Error(`The registries state no ${setting}`);
  return setAt(profile, path, value);
}

/** A new business's profile: `base` (furnidraw's) without its studio identity, every feature outside `agreement` off and
 * every feature that requires one that is off, off. */
export function newProfile(base: Json, name: string, agreement: readonly string[], registries: ProfileRegistries = {}): Json {
  const { features: registry } = profileRegistries(registries);
  const unknown = agreement.filter(key => !registry.some(feature => feature.key === key));
  if (unknown.length) throw new Error(`Unknown features: ${unknown.join(', ')}`);
  const studio = isRecord(base['studio']) ? base['studio'] : {};
  const features = Object.fromEntries(registry.map(({ key }) => {
    const choice = at(base, ['features', key]);
    return [key, agreement.includes(key) && isRecord(choice) ? { ...choice } : { clients: false, staff: false }];
  })) as Record<string, { clients: boolean; staff: boolean }>;
  for (let changed = true; changed;) {
    changed = false;
    for (const { key, requires } of registry) {
      for (const audience of ['clients', 'staff'] as const) {
        if (features[key]![audience] && requires.some(required => !features[required]?.[audience])) { features[key]![audience] = false; changed = true; }
      }
    }
  }
  return {
    ...base,
    studio: { name, accent: null, lengthUnit: studio['lengthUnit'], startingRoom: studio['startingRoom'] ?? null },
    features,
  };
}

/** Every profile file's gaps (profileGaps), by file. */
export function repoGaps(root = process.cwd(), registries?: ProfileRegistries): readonly { readonly file: string; readonly gaps: readonly FieldProblem[] }[] {
  return profileFiles(root).map(({ file }) => ({ file, gaps: profileGaps(JSON.parse(readFileSync(file, 'utf8')), registries) }));
}

const USAGE = [
  'Usage: npm run profile -- gaps',
  '       npm run profile -- decline <collection> <id> (--into <business> | --all)',
  '       npm run profile -- decline methods.<family>.<method> (--into <business> | --all)',
  '       npm run profile -- adopt <setting> (--into <business> | --all)',
  '       npm run profile -- new <id> --name <name> --agreement <key,key,...> [--out <file>]',
].join('\n');

function option(args: readonly string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

/** The profile files `--into <business>` or `--all` names. */
function targets(args: readonly string[]): readonly string[] {
  const files = profileFiles();
  if (args.includes('--all')) return files.map(({ file }) => file);
  const business = option(args, '--into');
  const found = files.find(entry => business !== undefined && entry.businesses.includes(business));
  if (!found) throw new Error(business ? `No business ${business} in the directories` : USAGE);
  return [found.file];
}

function rewrite(file: string, change: (profile: Json) => Json) {
  const text = readFileSync(file, 'utf8');
  writeFileSync(file, profileText(change(JSON.parse(text) as Json), text));
  console.log(`Wrote ${relative(process.cwd(), file)}`);
}

function main([mode, ...args]: readonly string[]) {
  if (mode === 'gaps') {
    let count = 0;
    for (const { file, gaps } of repoGaps()) {
      for (const { path, message } of gaps) console.log(`${relative(process.cwd(), file)}: ${path}: ${message}`);
      count += gaps.length;
    }
    console.log(count ? `${count} gaps` : 'Every profile states every setting.');
    if (count) process.exitCode = 1;
    return;
  }
  if (mode === 'decline' && args[0]?.startsWith('methods.')) {
    const [, family, method, ...rest] = args[0].split('.');
    if (!family || !method || rest.length) throw new Error(USAGE);
    for (const file of targets(args)) rewrite(file, profile => declineMethodIn(profile, family, method));
    return;
  }
  if (mode === 'decline') {
    const [collection, id] = args;
    if (!collection || !id) throw new Error(USAGE);
    for (const file of targets(args)) rewrite(file, profile => declineIn(profile, collection, id));
    return;
  }
  if (mode === 'adopt') {
    const [setting] = args;
    if (!setting) throw new Error(USAGE);
    for (const file of targets(args)) rewrite(file, profile => adoptIn(profile, setting));
    return;
  }
  if (mode === 'new') {
    const [id] = args, name = option(args, '--name'), agreement = option(args, '--agreement');
    if (!id || !name || agreement === undefined) throw new Error(USAGE);
    const out = resolve(option(args, '--out') ?? `businesses/${id}/profile.json`);
    if (existsSync(out)) throw new Error(`${relative(process.cwd(), out)} exists`);
    const furnidraw = profileFiles().find(entry => entry.businesses.includes('furnidraw'));
    if (!furnidraw) throw new Error('No furnidraw profile in businesses/directory.json');
    const keys = agreement.split(',').map(key => key.trim()).filter(Boolean);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, profileText(newProfile(JSON.parse(readFileSync(furnidraw.file, 'utf8')) as Json, name, keys), '\n'));
    console.log(`Wrote ${relative(process.cwd(), out)}. Add its record to a directory.json with the same agreement.`);
    return;
  }
  throw new Error(mode ? `Unknown mode ${mode}.\n${USAGE}` : USAGE);
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
