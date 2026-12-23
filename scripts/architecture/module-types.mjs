/**
 * Whether a module uses a line that a module above it added to one of its types. A module may add to a type of a module
 * below it (`declare module`: collection-items.ts); no import tells when a lower module then uses that line. So the lower
 * files that name one are type checked with only the modules below the one that adds it.
 */
import { readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { moduleOf } from './module-guard.mjs';
import { parseSource } from './source.mjs';

/** What each module adds to types declared in other files: the names of the lines. @param {readonly string[]} files @param {(file: string) => string} textOf */
export function addedLines(files, textOf) {
  /** @type {Map<string, Set<string>>} */
  const added = new Map();
  for (const file of files) {
    if (!file.endsWith('.ts') || !textOf(file).includes('declare module \'.')) continue;
    for (const block of parseSource(file, textOf(file)).statements) {
      if (!ts.isModuleDeclaration(block) || !ts.isStringLiteral(block.name) || !block.body || !ts.isModuleBlock(block.body)) continue;
      const names = added.get(moduleOf(file)) ?? new Set();
      added.set(moduleOf(file), names);
      for (const type of block.body.statements) if (ts.isInterfaceDeclaration(type)) {
        for (const { name } of type.members) if (name && (ts.isIdentifier(name) || ts.isStringLiteral(name))) names.add(name.text);
      }
    }
  }
  return added;
}

/** The lines used below the module that adds them. @param {readonly { name: string }[]} modules @param {readonly string[]} files paths under src/ @param {string} [root] @returns {string[]} */
export function hiddenTypeIssues(modules, files, root = '.') {
  const { config } = ts.readConfigFile(join(root, 'tsconfig.json'), path => readFileSync(path, 'utf8'));
  const { options } = ts.convertCompilerOptionsFromJson({ ...config.compilerOptions, noEmit: true }, root);
  const host = ts.createCompilerHost(options), read = host.getSourceFile, parsed = new Map();
  host.getSourceFile = (path, ...rest) => { if (!parsed.has(path)) parsed.set(path, read(path, ...rest)); return parsed.get(path); };
  const height = new Map(modules.map(({ name }, index) => [name, index])), pathOf = (/** @type {string} */ file) => resolve(root, 'src', file);
  const texts = new Map(files.filter(file => file.endsWith('.ts')).map(file => [file, readFileSync(pathOf(file), 'utf8')]));
  return [...addedLines([...texts.keys()], file => texts.get(file) ?? '')].flatMap(([name, lines]) => {
    const below = [...texts.keys()].filter(file => (height.get(moduleOf(file)) ?? 0) < (height.get(name) ?? 0));
    const using = below.filter(file => [...lines].some(line => texts.get(file)?.includes(`'${line}'`)));
    if (!using.length) return [];
    const program = ts.createProgram({ rootNames: below.map(pathOf), options, host });
    return using.flatMap(file => program.getSemanticDiagnostics(program.getSourceFile(pathOf(file)))).map(({ file, start, messageText }) => {
      const at = file ? `${relative(resolve(root, 'src'), file.fileName)}:${file.getLineAndCharacterOfPosition(start ?? 0).line + 1}` : 'src';
      return `${at} needs a type line that ${name}, or a module above it, adds: ${ts.flattenDiagnosticMessageText(messageText, ' ')}`;
    });
  });
}
