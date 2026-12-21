import type { MarketingCopy } from './copy';
import type { Guide } from './guide-types';
import { footerHtml, siteHeader } from './page';
import { escapeHtml as e } from './seo';

/**
 * The page that teaches a person to connect our MCP server to their AI assistant and to use it: one instruction sheet,
 * three steps to connect and three to use, then more to ask for and what to do when something is not right. The steps
 * follow each maker's own help pages as read on 2026-12-21; when a maker renames a button, change it here. English only.
 */
export const ASSISTANTS_SLUG = 'ai-assistants';

const HELLO = 'What can you design with FurniDraw?';
const CONNECTED = 'If it answers with rooms, wardrobes and kitchens, you’re connected.';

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

const hello = (body: string, title = 'Say hello'): Step => ({
  title, body, say: HELLO,
  window: { title: 'New chat', rows: [{ say: HELLO }, { text: 'Use FurniDraw?' }, { press: 'Allow' }] },
});

export function assistants(address: string): readonly Assistant[] {
  const short = address.replace(/^https?:\/\//, '');
  return [
    {
      id: 'claude', name: 'Claude',
      need: 'Any plan, on a computer the first time. Afterwards it is on your phone too. '
        + 'A free plan holds one connector like this; on a Team or Enterprise plan, an owner adds it.',
      steps: [
        { title: 'Add FurniDraw', body: 'This opens Claude with our address already filled in. Press Continue, then Add.',
          links: [{ label: 'Add to Claude', href: claudeLink(address) }],
          window: { title: 'Add custom connector', rows: [{ field: 'Name', value: 'FurniDraw' }, { field: 'URL', value: short }, { press: 'Continue' }] } },
        { title: 'Switch it on in a chat', body: 'Press the plus under the message box, open Connectors and switch FurniDraw on.',
          window: { title: 'Connectors', rows: [{ text: 'Web search' }, { on: 'FurniDraw' }, { text: 'Add connector' }] } },
        hello('Claude asks before it uses FurniDraw: press Always allow. ' + CONNECTED),
      ],
    },
    {
      id: 'chatgpt', name: 'ChatGPT', need: 'ChatGPT Business, Enterprise or Edu, in a browser. An admin of your workspace adds it.',
      steps: [
        { title: 'Open Plugins', body: 'Press the plus button and choose Add custom MCP server.',
          links: [{ label: 'Open ChatGPT Plugins', href: 'https://chatgpt.com/plugins' }],
          window: { title: 'Plugins', rows: [{ text: 'Browse' }, { press: 'Add custom MCP server' }] } },
        { title: 'Fill in the form', body: 'Name it FurniDraw, paste this address, choose No authentication, tick the box and press Create as a plugin.',
          codes: [address],
          window: { title: 'Custom MCP server', rows: [{ field: 'Server URL', value: short }, { field: 'Authentication', value: 'No authentication' }, { press: 'Create as a plugin' }] } },
        hello('Start a new chat once it is installed. ' + CONNECTED, 'Install it and say hello'),
      ],
    },
    {
      id: 'gemini', name: 'Gemini', need: 'A personal Google account in the United States, in English. Add it in a browser; it then works on your phone.',
      steps: [
        { title: 'Open Connected Apps', body: 'In Gemini, open Settings, then Connected Apps, and choose Add a custom app.',
          links: [{ label: 'Open Gemini', href: 'https://gemini.google.com/' }],
          window: { title: 'Connected Apps', rows: [{ text: 'Your apps' }, { press: 'Add a custom app' }] } },
        { title: 'Paste our address', body: 'Press Next and follow it to the end.', codes: [address],
          window: { title: 'Add a custom app', rows: [{ field: 'MCP URL', value: short }, { press: 'Next' }] } },
        hello('Ask in a new chat. ' + CONNECTED),
      ],
    },
    {
      id: 'coding-tools', name: 'Coding tools', need: 'Claude Code, Cursor, VS Code, Gemini CLI, or any tool that takes a remote MCP server.',
      steps: [
        { title: 'Add the server', body: 'In a terminal, or with your editor’s button.',
          codes: [`claude mcp add --transport http furnidraw ${address}`, `gemini mcp add --transport http furnidraw ${address}`],
          links: [{ label: 'Add to Cursor', href: cursorLink(address) }, { label: 'Add to VS Code', href: vsCodeLink(address) }],
          window: { title: 'Terminal', rows: [{ code: 'claude mcp add furnidraw' }, { text: 'Added.' }] } },
        { title: 'Or paste the address', body: 'Streamable HTTP, no sign-in and no key.', codes: [address],
          window: { title: 'mcp.json', rows: [{ code: '"furnidraw": {' }, { code: `  "url": "${address}"` }, { code: '}' }] } },
        hello('Allow the FurniDraw tools when asked. ' + CONNECTED),
      ],
    },
  ];
}

/** Three messages and what each gave: the pictures are the editor's own, of the design those messages made. */
const TALK = [
  { title: 'Describe it', say: 'With FurniDraw, design a wardrobe for a 360 cm wall, 240 cm high. I have 6 long coats, 24 shirts, 20 jumpers and 8 pairs of shoes.',
    image: 'described', alt: 'An oak wardrobe with closed doors on the back wall of a room' },
  { title: 'Look inside', say: 'Take the doors off so I can see inside.',
    image: 'inside', alt: 'The same wardrobe open: long hanging, shirts, drawers and shoe shelves' },
  { title: 'Change your mind', say: 'Now white shaker doors with black handles.',
    image: 'changed', alt: 'The same wardrobe with white doors and black handles' },
] as const;

export const ASK: readonly (readonly [string, string])[] = [
  ['Fill an awkward space', 'With FurniDraw, fill the alcove by the chimney: 112 cm wide, 250 high, 38 deep. Cupboard below, shelves above.'],
  ['Plan a kitchen', 'With FurniDraw, put an L-shaped kitchen in a 400 by 400 cm room, with the sink under the window.'],
  ['Draw your home', 'With FurniDraw, draw my flat: 12 by 9 metres outside, a 4 by 4 metre bedroom in one corner, inside walls 10 cm thick.'],
  ['Choose a finish', 'Show me oak finishes for the doors, close to the colour #c8a27a.'],
  ['See if it can be built', 'Is it ready to build? Fix whatever isn’t.'],
  ['Get the parts', 'List the parts and hardware for the wardrobe and the order to put it together.'],
];

/** The page's entry beside the guides: its address, its words in search results and its questions. */
export function assistantsPage(address: string): Guide {
  return {
    slug: ASSISTANTS_SLUG, label: 'AI assistants', eyebrow: 'AI assistants', shape: 'regular', sections: [],
    title: 'Use FurniDraw with Claude, ChatGPT & Gemini (MCP)',
    description: 'Connect the FurniDraw MCP server to your AI assistant in three steps, then design wardrobes, kitchens and rooms by asking. No account needed.',
    heading: 'Design furniture with your AI assistant',
    intro: 'Three steps to connect it, three to use it.',
    faqs: [
      ['My assistant answers without using FurniDraw', 'Check that it is switched on in that chat, then say “with FurniDraw” in your message.'],
      ['I can’t find the place to add it', 'On a company plan, only an owner or admin can add it. Send them this page.'],
      ['It won’t let me add another connector', 'Claude’s free plan holds one custom connector. Remove the other one first.'],
      ['Can it see my designs or my account?',
        'No. It doesn’t sign in as you. To work on a design you already have, share it in the editor and paste the link into the chat: it starts from a copy.'],
      ['What does it cost?', 'Designing this way is free. Technical drawings, the workshop cut list and AI images are made in the editor, with credits.'],
      ['How do I disconnect it?', 'Remove FurniDraw in the same place you added it. Designs you opened in the editor stay yours.'],
      ['What is MCP?', `The standard AI assistants use to work with other apps. Our MCP server is at ${address}`],
    ],
  };
}

const copyButton = (text: string) => `<button class="as-copy" type="button" data-copy="${e(text)}">Copy</button>`;
const copyLine = (text: string, say = false) =>
  `<span class="as-line${say ? ' as-say' : ''}">${say ? `<span>${e(text)}</span>` : `<code>${e(text)}</code>`}${copyButton(text)}</span>`;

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

const stepHtml = (step: Step, number: number) => cell(number, step.title,
  `<div class="as-window" aria-hidden="true"><b class="as-title">${e(step.window.title)}</b>${step.window.rows.map(rowHtml).join('')}</div>`,
  `<p>${e(step.body)}</p>`
    + (step.codes ?? []).map(code => copyLine(code)).join('')
    + (step.say ? copyLine(step.say, true) : '')
    + (step.links ? `<span class="as-links">${step.links.map(l => `<a class="btn sm" href="${e(l.href)}">${e(l.label)}</a>`).join('')}</span>` : ''));

export function assistantsBody(c: MarketingCopy, page: Guide, address: string): string {
  const all = assistants(address);
  return `${siteHeader(c, page)}<main id="main" class="assistants">
    <div class="wrap as-top"><nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">FurniDraw</a><span aria-hidden="true"> / </span><span aria-current="page">${e(page.label)}</span></nav>
      <h1>${e(page.heading)}</h1><p class="lede">${e(page.intro)}</p></div>
    <div class="wrap as-sheet">
      <fieldset class="as-pick"><legend class="sr-only">Your assistant</legend>${all.map((a, i) =>
        `<label><input type="radio" name="assistant" value="${a.id}"${i ? '' : ' checked'}><span>${e(a.name)}</span></label>`).join('')}</fieldset>
      ${all.map(a => `<section class="as-panel" data-assistant="${a.id}" aria-label="${e(`Connect ${a.name}`)}"><p class="as-need">${e(a.need)}</p>
        <ol class="as-steps">${a.steps.map((step, i) => stepHtml(step, i + 1)).join('')}</ol></section>`).join('')}
      <ol class="as-steps as-use" start="4">${TALK.map((t, i) => cell(i + 4, t.title,
        `<img src="/assets/assistants/${t.image}.webp" alt="${e(t.alt)}" width="1280" height="826">`, `<p class="as-quote">${e(t.say)}</p>${copyButton(t.say)}`)).join('')}</ol>
      <p class="as-end">Ask for the link when you like it. It opens in the FurniDraw editor as your own copy, ready to change by hand.</p>
    </div>
    <section class="sheet as-section"><div class="wrap"><h2>More to ask for</h2><dl class="as-ask">${ASK.map(([title, say]) =>
      `<div><dt>${e(title)}</dt><dd>${e(say)}</dd><dd class="as-ask-copy">${copyButton(say)}</dd></div>`).join('')}</dl></div></section>
    <section class="sheet as-section"><div class="wrap split"><h2>If something isn’t right</h2><div class="faq-list">${(page.faqs ?? []).map(([q, a]) =>
      `<details><summary>${e(q)}</summary><p>${e(a)}</p></details>`).join('')}</div></div></section>
    <div class="fitting-room" data-nosnippet style="display:none"></div>
  </main>${footerHtml(c)}`;
}
