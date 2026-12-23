import type { MarketingCopy } from './copy';
import { ASSISTANTS_SLUG, assistantsCopy, assistantsVersions, type AssistantsCopy } from './assistants-copy';
import type { Guide } from './guide-types';
import { footerHtml, siteHeader } from './page';
import { escapeHtml as e } from './seo';
import { homePath } from './translations';

/**
 * The page that teaches a person to connect our MCP server to their AI assistant and to use it: one instruction sheet,
 * three steps to connect and three to use, then more to ask for and what to do when something is not right. The steps
 * follow each maker's own help pages as read on 2026-12-21; when a maker renames a button, change it here
 * and in the words (assistant-locales/).
 */

/** What a person sees at a step, drawn in lines: a title and its rows, the one to press marked. */
type Row = { field: string; value: string } | { press: string } | { on: string } | { text: string } | { say: string } | { code: string };
interface Step {
  title: string;
  body: string;
  links?: readonly { label: string; href: string }[];
  /** Text to copy: a message to say, or an address or a command. */
  say?: string;
  codes?: readonly string[];
  window: { title: string; rows: readonly Row[] };
}
interface Assistant { id: string; name: string; need: string; steps: readonly Step[] }

/** Claude's own link to its "Add custom connector" window with the name and address filled in. */
export const claudeLink = (address: string) => 'https://claude.ai/customize/connectors?'
  + new URLSearchParams({ modal: 'add-custom-connector', connectorName: 'FurniDraw', connectorUrl: address });
export const cursorLink = (address: string) => 'cursor://anysphere.cursor-deeplink/mcp/install?name=FurniDraw&config='
  + encodeURIComponent(btoa(JSON.stringify({ url: address })));
export const vsCodeLink = (address: string) => 'https://vscode.dev/redirect?url='
  + encodeURIComponent('vscode:mcp/install?' + encodeURIComponent(JSON.stringify({ name: 'FurniDraw', type: 'http', url: address })));

/** Gemini takes an app of one's own in the United States and in English only, so the English page alone shows it. */
const gemini = (address: string, short: string, hello: (body: string) => Step): Assistant => ({
  id: 'gemini', name: 'Gemini', need: 'A personal Google account in the United States, in English. Add it in a browser; it then works on your phone.',
  steps: [
    { title: 'Open Connected Apps', body: 'In Gemini, open Settings, then Connected Apps, and choose Add a custom app.',
      links: [{ label: 'Open Gemini', href: 'https://gemini.google.com/' }],
      window: { title: 'Connected Apps', rows: [{ text: 'Your apps' }, { press: 'Add a custom app' }] } },
    { title: 'Paste our address', body: 'Press Next and follow it to the end.', codes: [address],
      window: { title: 'Add a custom app', rows: [{ field: 'MCP URL', value: short }, { press: 'Next' }] } },
    hello('Ask in a new chat.'),
  ],
});

export function assistants(address: string, lang = 'en'): readonly Assistant[] {
  const t: AssistantsCopy = assistantsCopy(lang), short = address.replace(/^https?:\/\//, '');
  const hello = (body: string, title = t.helloTitle): Step => ({
    title, body: `${body} ${t.connected}`, say: t.hello,
    window: { title: 'New chat', rows: [{ say: t.hello }, { text: 'Use FurniDraw?' }, { press: 'Allow' }] },
  });
  const step = ([title, body]: readonly string[], rest: Omit<Step, 'title' | 'body'>): Step => ({ title: title!, body: body!, ...rest });
  const button = (words: string, name: string, href: string) => ({ label: words.replace('{name}', name), href });
  return [
    {
      id: 'claude', name: 'Claude', need: t.claude.need,
      steps: [
        step(t.claude.add, { links: [button(t.addButton, 'Claude', claudeLink(address))],
          window: { title: 'Add custom connector', rows: [{ field: 'Name', value: 'FurniDraw' }, { field: 'URL', value: short }, { press: 'Continue' }] } }),
        step(t.claude.on, { window: { title: 'Connectors', rows: [{ text: 'Web search' }, { on: 'FurniDraw' }, { text: 'Add connector' }] } }),
        hello(t.claude.hello),
      ],
    },
    {
      id: 'chatgpt', name: 'ChatGPT', need: t.chatgpt.need,
      steps: [
        step(t.chatgpt.open, { links: [button(t.openButton, 'ChatGPT Plugins', 'https://chatgpt.com/plugins')],
          window: { title: 'Plugins', rows: [{ text: 'Browse' }, { press: 'Add custom MCP server' }] } }),
        step(t.chatgpt.form, { codes: [address],
          window: { title: 'Custom MCP server', rows: [{ field: 'Server URL', value: short }, { field: 'Authentication', value: 'No authentication' }, { press: 'Create as a plugin' }] } }),
        hello(t.chatgpt.hello, t.chatgpt.helloTitle),
      ],
    },
    ...(lang === 'en' ? [gemini(address, short, hello)] : []),
    {
      id: 'coding-tools', name: t.coding.name, need: t.coding.need,
      steps: [
        step(t.coding.add, { codes: [`claude mcp add --transport http furnidraw ${address}`, `gemini mcp add --transport http furnidraw ${address}`],
          links: [button(t.addButton, 'Cursor', cursorLink(address)), button(t.addButton, 'VS Code', vsCodeLink(address))],
          window: { title: 'Terminal', rows: [{ code: 'claude mcp add furnidraw' }] } }),
        step(t.coding.paste, { codes: [address],
          window: { title: 'mcp.json', rows: [{ code: '"furnidraw": {' }, { code: `  "url": "${address}"` }, { code: '}' }] } }),
        hello(t.coding.hello),
      ],
    },
  ];
}

/** What each of the three messages gave: the editor's own pictures of the design those messages made. */
const PICTURES = ['described', 'inside', 'changed'] as const;

/** The page's entry beside the guides, one for each language: its address, its words in search results and its questions. */
export const assistantsPages = (address: string): Guide[] => assistantsVersions.map(({ lang }) => {
  const t = assistantsCopy(lang);
  return {
    slug: t.slug, label: t.label, eyebrow: t.label, shape: 'regular', sections: [], title: t.title, description: t.description,
    heading: t.heading, intro: t.intro, faqs: t.faqs.map(([q, a]): [string, string] => [q!, a!.replace('{address}', address)]),
    ...(lang === 'en' ? {} : { lang, translationOf: ASSISTANTS_SLUG }),
  };
});

const copyButton = (t: AssistantsCopy, text: string) => `<button class="as-copy" type="button" data-copy="${e(text)}">${e(t.copy)}</button>`;
const copyLine = (t: AssistantsCopy, text: string, say = false) =>
  `<span class="as-line${say ? ' as-say' : ''}">${say ? `<span>${e(text)}</span>` : `<code translate="no">${e(text)}</code>`}${copyButton(t, text)}</span>`;

function rowHtml(row: Row): string {
  if ('field' in row) return `<span class="as-field"><i>${e(row.field)}</i><b>${e(row.value)}</b></span>`;
  if ('press' in row) return `<span class="as-press">${e(row.press)}</span>`;
  if ('on' in row) return `<span class="as-on">${e(row.on)}<i></i></span>`;
  if ('say' in row) return `<span class="as-said">${e(row.say)}</span>`;
  if ('code' in row) return `<span class="as-code">${e(row.code)}</span>`;
  return `<span class="as-text">${e(row.text)}</span>`;
}

const cell = (number: number, title: string, figure: string, body: string) =>
  `<li><div class="as-figure">${figure}</div><div class="as-cell"><b class="as-number" aria-hidden="true">${number}</b><div><h3>${e(title)}</h3>${body}</div></div></li>`;

const stepHtml = (t: AssistantsCopy, step: Step, number: number) => cell(number, step.title,
  `<div class="as-window" aria-hidden="true"><b class="as-title">${e(step.window.title)}</b>${step.window.rows.map(rowHtml).join('')}</div>`,
  `<p>${e(step.body)}</p>`
    + (step.codes ?? []).map(code => copyLine(t, code)).join('')
    + (step.say ? copyLine(t, step.say, true) : '')
    + (step.links ? `<span class="as-links">${step.links.map(l => `<a class="btn sm" href="${e(l.href)}">${e(l.label)}</a>`).join('')}</span>` : ''));

export function assistantsBody(c: MarketingCopy, page: Guide, address: string): string {
  const t = assistantsCopy(c.lang), all = assistants(address, c.lang);
  return `${siteHeader(c, page)}<main id="main" class="assistants" data-copied="${e(t.copied)}" data-copy-failed="${e(t.copyFailed)}">
    <div class="wrap as-top"><nav class="breadcrumb" aria-label="Breadcrumb"><a href="${homePath(c.lang)}">FurniDraw</a><span aria-hidden="true"> / </span><span aria-current="page">${e(page.label)}</span></nav>
      <h1>${e(page.heading)}</h1><p class="lede">${e(page.intro)}</p></div>
    <div class="wrap as-sheet">
      <fieldset class="as-pick"><legend class="sr-only">${e(t.pick)}</legend>${all.map((a, i) =>
        `<label><input type="radio" name="assistant" value="${a.id}"${i ? '' : ' checked'}><span>${e(a.name)}</span></label>`).join('')}</fieldset>
      ${all.map(a => `<section class="as-panel" data-assistant="${a.id}" aria-label="${e(a.name)}"><p class="as-need">${e(a.need)}</p>
        <ol class="as-steps">${a.steps.map((step, i) => stepHtml(t, step, i + 1)).join('')}</ol></section>`).join('')}
      <ol class="as-steps as-use" start="4">${t.talk.map(([title, say, alt], i) => cell(i + 4, title!,
        `<img src="/assets/assistants/${PICTURES[i]}.webp" alt="${e(alt!)}" width="1280" height="826">`, `<p class="as-quote">${e(say!)}</p>${copyButton(t, say!)}`)).join('')}</ol>
      <p class="as-end">${e(t.end)}</p>
    </div>
    <section class="sheet as-section"><div class="wrap"><h2>${e(t.more)}</h2><dl class="as-ask">${t.ask.map(([title, say]) =>
      `<div><dt>${e(title!)}</dt><dd>${e(say!)}</dd><dd class="as-ask-copy">${copyButton(t, say!)}</dd></div>`).join('')}</dl></div></section>
    <section class="sheet as-section"><div class="wrap split"><h2>${e(t.trouble)}</h2><div class="faq-list">${(page.faqs ?? []).map(([q, a]) =>
      `<details><summary>${e(q)}</summary><p>${e(a)}</p></details>`).join('')}</div></div></section>
    <div class="fitting-room" data-nosnippet style="display:none"></div>
  </main>${footerHtml(c, assistantsVersions)}`;
}
