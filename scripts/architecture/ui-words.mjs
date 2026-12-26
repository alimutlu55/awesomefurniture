import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { layerOf, lineAt, parseSource, sourceFiles } from './source.mjs';

/** Where a text has a value put into it. */
export const SLOT = '\u0001';
/** The attributes a language is applied to (kit/presentation/i18n/localized-ui.ts). */
const READ = 'aria-label|title|placeholder|data-tip|alt';
const READ_PROPERTIES = new Set(['textContent', 'innerText', 'title', 'placeholder', 'alt', 'ariaLabel', 'tip']);
/** Files whose words no one reads in the app: the site has pages of its own per language (but its `experience` and
 * `viewport` are drawn in the editor), the assistants and the spec speak English, the planner speaks to its own checks
 * and pictures' `application` to the image model. */
const ELSEWHERE = /^src\/(?:website\/(?!presentation\/(?:experience|viewport)\/)|assistants\/|spec\/|setup\/|planner\/|pictures\/application\/)/;
/** Files that speak to someone else than the person at the editor: what a business can set in its profile, what a front, a
 * fitting or a finish is (told to the assistants), hardware (its shown texts are read from the registry itself), a
 * machine's program, and the planner's remarks, which the panel says in its own words (kit/presentation/storage-tags.js). */
const TO_OTHERS = new RegExp('(?:-parameters|-collections|-geometry-fields|-schema|/design-settings|/parameter-groups|/parameter-limits-port|/own-[\\w-]+'
  + '|/domain/hardware/[\\w-]+|/front-geometries[\\w-]*|/front-styles|/front-style-items|/fitting-bodies|/part-natures|/domain/wardrobe/fittings|/configured-materials|/compile-factory-job|/wardrobe-planner)\\.[jt]s$');
/** Fields that explain an item to who adds one, not to who uses the app. */
const EXPLAINS = new Set(['help', 'source']);
/** Fields that hold what an item is called or what is said of it, whoever shows it. */
const NAMES = new Set(['label', 'title', 'name', 'says', 'short', 'note', 'hint', 'description', 'detail', 'heading', 'finds']);

/** A string as it is written, with a slot for each value put into it; null for anything else. @returns {string | null} */
function written(node) {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map(span => SLOT + span.literal.text).join('');
  if (ts.isParenthesizedExpression(node)) return written(node.expression);
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = written(node.left), right = written(node.right);
    return left === null && right === null ? null : (left ?? SLOT) + (right ?? SLOT);
  }
  return null;
}

/** The words of a piece of markup: its texts, and the attributes that are read out or shown. */
function wordsOfMarkup(markup) {
  const attributes = [...markup.matchAll(new RegExp(`(?:${READ})="([^"]*)"`, 'g'))].map(match => match[1]);
  const kept = markup.replace(/<([a-z]+)[^>]*\btranslate="no"[^>]*>[^<]*<\/\1>/g, ' ').replace(/<(style|script|svg|code)\b[\s\S]*?<\/\1>/g, ' ');
  return [...attributes, ...kept.replace(/<[^>]*$/, '<>').replace(/^[^<]*>/, '<>').split(/<[^>]*>/)];
}

/** Whether a string is handed to something that shows it: `node.textContent = …`, `setAttribute('title', …)`, `node.dataset.tip = …`. */
function shown(node) {
  let at = node;
  while (ts.isConditionalExpression(at.parent) || ts.isParenthesizedExpression(at.parent)) at = at.parent;
  const { parent } = at;
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken && parent.right === at)
    return ts.isPropertyAccessExpression(parent.left) && READ_PROPERTIES.has(parent.left.name.text);
  return ts.isCallExpression(parent) && ts.isPropertyAccessExpression(parent.expression) && parent.expression.name.text === 'setAttribute' &&
    parent.arguments[1] === at && new RegExp(`^(?:${READ})$`).test(written(parent.arguments[0]) ?? '');
}

/** A whole sentence is said to a person wherever it is written: a refusal, a finding, a note. */
const isSentence = text => /^[A-Z][^<>{}]* [^<>{}]*[a-z)\u0001][.!?]$/.test(text);

/** Whether a string is what an item is called, whichever of two it is: `{ label: 'Thicker top' }`, and not a key such as 'level'. */
function names(node, text) {
  if (/^\p{Ll}+$/u.test(text)) return false;
  let at = node;
  while (ts.isConditionalExpression(at.parent) && at.parent.condition !== at || ts.isParenthesizedExpression(at.parent)) at = at.parent;
  return ts.isPropertyAssignment(at.parent) && at.parent.initializer === at && NAMES.has(at.parent.name.getText());
}

/** What is thrown stops the program: what the person reads then is said where it is caught. */
const saidToDevelopers = node => ts.isThrowStatement(node) || ts.isNewExpression(node) && node.expression.getText() === 'Error';

/** Every text the app itself says, where it is written. @returns {{ file: string, line: number, text: string }[]} */
export function uiWords(directory = 'src') {
  const found = [];
  for (const file of sourceFiles(directory)) {
    if (ELSEWHERE.test(file) || TO_OTHERS.test(file) || layerOf(file) === 'infrastructure') continue;
    const drawn = ['presentation', 'app'].includes(layerOf(file)), source = parseSource(file, readFileSync(file, 'utf8'));
    const add = (node, text) => {
      const words = text.replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
      if (/\p{L}{2}/u.test(words.replaceAll(SLOT, ' '))) found.push({ file, line: lineAt(source, node.getStart()), text: words });
    };
    const visit = node => {
      if (ts.isPropertyAssignment(node) && EXPLAINS.has(node.name.getText(source)) || saidToDevelopers(node)) return;
      const text = written(node);
      if (text === null) { ts.forEachChild(node, visit); return; }
      if (drawn && /<\/?[a-z][^>]*>/.test(text) && !text.includes('#include')) wordsOfMarkup(text).forEach(words => add(node, words));
      else if ((drawn && shown(node)) || names(node, text) || isSentence(text)) add(node, text);
      const inside = child => { if (written(child) === null) visit(child); else ts.forEachChild(child, inside); };
      ts.forEachChild(node, inside);
    };
    visit(source);
  }
  return found;
}
