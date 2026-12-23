// The type check skips every declaration file (`skipLibCheck`), so a type that cannot be found in one silently becomes
// `any`. The project's own types live in `.ts` files, and a `.d.ts` under src is left only for what has no source to type.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';

/** The declaration files that cannot be `.ts`, each with why. */
const ALLOWED: Readonly<Record<string, string>> = {
  'src/domain/planner/wardrobe-planner.d.ts': 'types wardrobe-planner.js, which is hash locked and stays JavaScript',
  'src/log-level.d.ts': "declares __LOG_LEVEL__, a name Vite's define puts in at build time: no module holds it",
};

const under = (ending: string): string[] => readdirSync('src', { recursive: true, encoding: 'utf8' })
  .map(path => 'src/' + path.replaceAll('\\', '/')).filter(path => path.endsWith(ending)).sort();

/** Whether a statement is gone once the types are stripped. */
function onlyTypes(statement: ts.Statement): boolean {
  if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) return true;
  if (ts.isImportDeclaration(statement)) return statement.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword;
  return ts.isExportDeclaration(statement) && statement.isTypeOnly;
}

test("no declaration file under src holds the project's own types", () => {
  assert.deepEqual(under('.d.ts'), Object.keys(ALLOWED).sort());
});

test('a port file holds only types, so it adds nothing to what runs', () => {
  const files = under('.ports.ts');
  assert.ok(files.length > 0, 'no port files found');
  const running = files.flatMap(file => ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
    .statements.filter(statement => !onlyTypes(statement)).map(statement => `${file}: ${statement.getText().split('\n')[0]}`));
  assert.deepEqual(running, []);
});
