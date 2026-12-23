// The type check skips every declaration file (`skipLibCheck`), so a type that cannot be found in one silently becomes
// `any`. The project's own types live in `.ts` files, and a `.d.ts` under src is left only for what no `.ts` can hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';

/** The declaration files that cannot be `.ts`, each with why. */
const ALLOWED: Readonly<Record<string, string>> = {
  'src/furniture/domain/planner/wardrobe-planner.d.ts': 'only types wardrobe-planner.js, which is hash locked (tests/migration.test.cjs) and stays JavaScript',
  'src/pictures/presentation/log-level.d.ts': "declares __LOG_LEVEL__, which Vite's define (vite.config.ts) replaces with a text: no module holds it",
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
