import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { layerOf, callsNamed, lineAt, parseSource, walk } from './source.mjs';

const REGISTRY_FILE = 'src/setup/domain/features/feature-registry.ts';
const FRONT_SETTINGS_FILE = 'src/design/domain/wardrobe/front-settings.ts';
const ACTIONS_FILE = 'src/layout/domain/pieces/contextual-actions.js';
const EDITOR_HTML_FILE = 'src/editor/presentation/editor.html';

/** Static panels in editor.html -> key in FEATURES[*].surfaces.panels or CORE_PANELS. */
export const STATIC_PANEL_KEYS = Object.freeze({
  pop2: 'add-menu',
  pop3: 'item-panel',
  pop4: 'divider-panel',
  'pill-menu': 'pill-menu',
  'plan-panel': 'plan-panel',
  menu: 'menu',
  left: 'left-panel',
  'help-panel': 'help-panel',
  wizard: 'auto-design',
});

/** Presentation files that mount a mobile sheet or dialog -> key in FEATURES[*].surfaces.panels or CORE_PANELS. */
export const DIALOG_FILE_PANELS = Object.freeze({
  'src/editor/presentation/shell-bindings.js': 'left-panel',
  'src/website/presentation/experience/welcome.ts': 'welcome',
  'src/website/presentation/experience/reveal.ts': 'welcome',
  'src/website/presentation/experience/mood-control.ts': 'moods',
  'src/checks/presentation/insight-panel.ts': 'design-check',
  'src/documents/presentation/make/make-view.ts': 'make',
  'src/pictures/presentation/design-image-viewer.ts': 'ai-images',
  'src/account/presentation/account-markup.ts': 'account',
  'src/account/presentation/credits/credit-gate.ts': 'credits',
  'src/account/presentation/credits/wallet-markup.ts': 'credits',
});

function propertyKeyName(name) {
  return ts.isIdentifier(name) || ts.isStringLiteralLike(name) ? name.text : null;
}

function readObjectKeys(initializer) {
  const keys = [];
  if (!initializer) return keys;
  walk(initializer, node => {
    if (ts.isPropertyAssignment(node)) {
      const k = propertyKeyName(node.name);
      if (k) keys.push(k);
    }
  });
  return keys;
}

function readStringArrayProp(obj, propName) {
  const out = [];
  for (const prop of obj.properties) {
    if (!ts.isPropertyAssignment(prop) || propertyKeyName(prop.name) !== propName) continue;
    if (!ts.isArrayLiteralExpression(prop.initializer)) continue;
    for (const el of prop.initializer.elements) {
      if (ts.isStringLiteralLike(el)) out.push(el.text);
    }
  }
  return out;
}

/** Reads every declared action and panel key from the feature registry and CORE_ACTIONS / CORE_PANELS. */
export function readDeclaredSurfaces() {
  const registryText = readFileSync(REGISTRY_FILE, 'utf8');
  const registrySource = parseSource(REGISTRY_FILE, registryText);
  const frontText = readFileSync(FRONT_SETTINGS_FILE, 'utf8');
  const maxLeavesMatch = frontText.match(/\bMAX_LEAVES\s*=\s*(\d+)/);
  const maxLeaves = maxLeavesMatch ? Number(maxLeavesMatch[1]) : 4;

  const actions = new Set();
  const panels = new Set();
  const coreActions = new Set();
  const corePanels = new Set();

  for (let n = 0; n <= maxLeaves; n++) {
    actions.add(`leaves-${n}`);
    coreActions.add(`leaves-${n}`);
  }

  walk(registrySource, node => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'CORE_ACTIONS' && node.initializer) {
      for (const k of readObjectKeys(node.initializer)) {
        actions.add(k);
        coreActions.add(k);
      }
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'CORE_PANELS' && node.initializer) {
      for (const k of readObjectKeys(node.initializer)) {
        panels.add(k);
        corePanels.add(k);
      }
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'defineFeature') {
      const arg = node.arguments[0];
      if (!arg || !ts.isObjectLiteralExpression(arg)) return;
      for (const prop of arg.properties) {
        if (!ts.isPropertyAssignment(prop) || propertyKeyName(prop.name) !== 'surfaces') continue;
        if (!ts.isObjectLiteralExpression(prop.initializer)) continue;
        for (const a of readStringArrayProp(prop.initializer, 'actions')) actions.add(a);
        for (const p of readStringArrayProp(prop.initializer, 'panels')) panels.add(p);
      }
    }
  });

  return { actions, panels, coreActions, corePanels };
}

/** Checks that every action key declared in contextual-actions.js belongs to a feature or CORE_ACTIONS. */
export function actionKeyIssues(source, allowedActions) {
  const file = source.fileName;
  const issues = [];
  const check = (key, node) => {
    if (allowedActions.has(key)) return;
    issues.push(`${file}:${lineAt(source, node.getStart(source))} Unclassified action key "${key}". Declare it in a feature's surfaces.actions or CORE_ACTIONS in ${REGISTRY_FILE}.`);
  };

  walk(source, node => {
    if (ts.isArrayLiteralExpression(node) && node.elements.length >= 2) {
      const [first, second] = node.elements;
      if (ts.isStringLiteralLike(first) && ts.isStringLiteralLike(second)) check(first.text, first);
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'fieldActions' &&
        node.initializer && ts.isArrayLiteralExpression(node.initializer)) {
      for (const el of node.initializer.elements) if (ts.isStringLiteralLike(el)) check(el.text, el);
    }
  });
  return issues;
}

/** Checks that every static panel in editor.html and every modal/sheet of the presentation layer maps to a declared panel key. */
export function panelIssues(htmlText, presentationSources, allowedPanels) {
  const issues = [];
  const lines = htmlText.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const tags = line.matchAll(/<([a-z0-9-]+)\b([^>]*)\bid="([^"]+)"([^>]*)>/gi);
    for (const match of tags) {
      const tagName = match[1].toLowerCase();
      const attrs = `${match[2]} ${match[4]}`;
      const id = match[3];
      const isPanelTag = tagName === 'aside'
        || /\brole="(?:dialog|alertdialog)"/.test(attrs)
        || /\bclass="[^"]*\b(?:pop|dd)\b[^"]*"/.test(attrs);
      if (!isPanelTag) continue;
      const panelKey = STATIC_PANEL_KEYS[id];
      if (!panelKey || !allowedPanels.has(panelKey)) {
        issues.push(`${EDITOR_HTML_FILE}:${i + 1} Unclassified panel #${id}. Classify it in STATIC_PANEL_KEYS and ${REGISTRY_FILE} (feature surfaces.panels or CORE_PANELS).`);
      }
    }
  }

  for (const source of presentationSources) {
    const file = source.fileName;
    if (file === 'src/kit/presentation/mobile-sheet.js') continue;
    const sheetCalls = callsNamed(source, 'mountMobileSheet');
    const dialogLine = (() => {
      const idx = source.text.search(/\brole=["'](?:dialog|alertdialog)["']/);
      return idx >= 0 ? lineAt(source, idx) : null;
    })();
    if (!sheetCalls.length && dialogLine === null) continue;
    const panelKey = DIALOG_FILE_PANELS[file];
    if (!panelKey || !allowedPanels.has(panelKey)) {
      const line = sheetCalls[0] ? lineAt(source, sheetCalls[0].getStart(source)) : dialogLine;
      issues.push(`${file}:${line} Unclassified dialog or mobile sheet. Classify it in DIALOG_FILE_PANELS and ${REGISTRY_FILE} (feature surfaces.panels or CORE_PANELS).`);
    }
  }

  return issues;
}

/** Runs the full feature-surface completeness guard against contextual-actions.js, editor.html, and the presentation layer. */
export function featureSurfaceIssues(sourcesByFile) {
  const declared = readDeclaredSurfaces();
  const actionsSource = sourcesByFile.get(ACTIONS_FILE) ?? parseSource(ACTIONS_FILE, readFileSync(ACTIONS_FILE, 'utf8'));
  const htmlText = readFileSync(EDITOR_HTML_FILE, 'utf8');
  const presentationSources = [...sourcesByFile.entries()]
    .filter(([file]) => layerOf(file) === 'presentation')
    .map(([, source]) => source);
  return [
    ...actionKeyIssues(actionsSource, declared.actions),
    ...panelIssues(htmlText, presentationSources, declared.panels),
  ];
}
