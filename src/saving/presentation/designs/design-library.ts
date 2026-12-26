import { currentLanguage, onLanguageChange, translate } from '../../../kit/presentation/i18n/language';
import { bindLocalizedUi } from '../../../kit/presentation/i18n/localized-ui';
import { bindPageViewport } from '../../../kit/presentation/page-viewport';
import type { ProjectSummary } from '../../application/ports/project-repository';
import { createDesignDialog } from './name-dialog';
import { createDesignMenu, type DesignDeed } from './design-menu';
import { createLibraryTabs, type LibraryPage, type PageBeside } from './library-tabs';
import lookStyles from '../../../kit/presentation/look.css?raw';
import styles from './design-library.css?raw';
import loadingStyles from '../../../kit/presentation/components/loading-state.css?raw';
import { createLoadingPlaceholder, createLoadingState } from '../../../kit/presentation/components/loading-state';

interface LibraryState {
  items: readonly ProjectSummary[];
  currentId: string | null;
  warning: string | null;
  localOnly: boolean;
}
interface LibraryActions {
  open(id: string): Promise<void>;
  create(name: string): Promise<void>;
  rename(id: string, name: string): Promise<void>;
  duplicate(id: string): Promise<void>;
  remove(id: string, revision: number): Promise<void>;
  refresh(): Promise<void>;
  preview(id: string): Promise<string | null>;
  /** The person turned to the other page. */
  turned(page: LibraryPage): void;
}

const icon = (path: string) => `<svg viewBox="0 0 20 20" aria-hidden="true">${path}</svg>`;
const BACK = icon('<path d="M12.2 4.4 6.6 10l5.6 5.6"/>'), FIND = icon('<circle cx="8.8" cy="8.8" r="5.6"/><path d="m13 13 4 4"/>'), ADD = icon('<path d="M10 3v14M3 10h14"/>');
const SELECT = icon('<path d="m2.6 5.4 1.5 1.5 2.7-3M2.6 13.2l1.5 1.5 2.7-3M10.2 5.6h7.2M10.2 13.6h7.2"/>'), DONE = icon('<path d="m4.4 10.6 3.8 3.8 7.6-8.6"/>');
const MORE = icon('<path d="M10 4.2v.01M10 10v.01M10 15.8v.01"/>');

/** Parent destination only. It never mutates the live editor or owns persistence. At the top the way back to the current
 * design and the heading; with a page `beside` the designs, the tabs of the two in its place. The tools float at the bottom. */
export function mountDesignLibrary(document: Document, actions: LibraryActions, beside: PageBeside | null = null) {
  const host = document.createElement('div'); host.id = 'design-library'; host.hidden = true;
  host.dataset.theme = document.documentElement.dataset.theme ?? 'light';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style'); style.textContent = lookStyles + styles + loadingStyles; shadow.append(style);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
    const node = document.createElement(tag); node.className = className; node.textContent = text; return node;
  };
  const page = el('section', 'page'); page.setAttribute('aria-label', 'Your designs');
  const content = el('div', 'content'), header = el('header');
  const heading = el('h1', '', 'Your designs'); heading.tabIndex = -1;
  const back = el('button', 'back glass'); back.innerHTML = BACK; back.setAttribute('data-i18n-preserve-attributes', 'aria-label');
  const tools = el('div', 'tools'), select = el('button', 'select glass'), find = el('label', 'find glass');
  const add = el('button', 'new'); add.innerHTML = ADD; add.setAttribute('aria-label', 'New design');
  const search = el('input', 'search'); search.type = 'search'; search.placeholder = 'Find a design'; search.setAttribute('aria-label', 'Find a design');
  find.innerHTML = FIND; find.append(search);
  const message = el('p', 'message'); message.setAttribute('role', 'status');
  const retry = el('button', 'retry', 'Retry'); retry.hidden = true;
  const status = el('div', 'status'); status.setAttribute('role', 'status');
  const list = el('div', 'list');
  const placeholder = createLoadingPlaceholder(document, 'Loading your designs…', 'design-list');
  const listLoading = createLoadingState(list);
  const empty = el('div', 'empty');
  empty.append(el('h2', '', 'A place for your ideas.'), el('p', '', 'Start a design for your room.'));
  const emptyNew = el('button', 'primary', 'New design'); empty.append(emptyNew);
  const note = el('p', 'note');
  const bar = el('div', 'managebar glass'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Selected design actions');
  const rename = el('button', '', 'Rename'), duplicate = el('button', '', 'Duplicate'), remove = el('button', 'danger', 'Delete');
  bar.append(rename, duplicate, remove); tools.append(select, find, add, bar);
  const designs = el('div');
  designs.append(tools, message, retry, status, placeholder, list, empty, note);
  const tabs = beside && createLibraryTabs(document, designs, beside, turned => { if (selecting) choose(false); actions.turned(turned); });
  header.append(back, tabs ? tabs.element : heading);
  content.append(header, designs, ...(beside ? [beside.element] : [])); page.append(content); shadow.append(page);
  const dialog = createDesignDialog(document, shadow);
  const menu = createDesignMenu(document, shadow, () => tools.getBoundingClientRect().top, (deed, opener) => {
    const row = state.items.find(item => item.id === opener.dataset.of);
    if (row) void act[deed](row, opener);
  });
  document.body.append(host);
  const stopTranslation = bindLocalizedUi(shadow);
  // The tools stay above the keyboard of a phone, and what was found stays in sight.
  const freeViewport = bindPageViewport(host, document.defaultView!);
  let state: LibraryState = { items: [], currentId: null, warning: null, localOnly: true };
  let selecting = false, selected: string | null = null, busy = false, generation = 0;
  let fetching = false, loaded = false, activeId: string | null = null;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target);
      const row = entry.target as HTMLButtonElement, img = row.querySelector('img');
      const frame = row.querySelector<HTMLElement>('.preview-frame')!;
      const finish = () => {
        if (img) img.hidden = !img.naturalWidth;
        frame.classList.remove('ui-loading-surface'); frame.removeAttribute('aria-busy');
      };
      if (img) void actions.preview(row.dataset.id!).then(source => {
        if (!img.isConnected) return;
        if (source) { img.onload = img.onerror = finish; img.src = source; }
        else finish();
      }).catch(finish);
    }
  }, { root: page, rootMargin: '200px' });
  /** Where the keyboard starts on this page. */
  const start = () => { if (tabs) tabs.focus(); else heading.focus({ preventScroll: true }); };
  /** Rows are chosen, to rename, duplicate or delete, or opened. */
  function choose(on: boolean) { selecting = on; selected = null; render(); }
  function selectedRow() { return state.items.find(item => item.id === selected); }
  function controls() {
    select.innerHTML = selecting ? DONE : SELECT; select.setAttribute('aria-label', selecting ? 'Done' : 'Select'); select.setAttribute('aria-pressed', String(selecting));
    const waiting = busy || fetching || !loaded;
    select.disabled = waiting; add.disabled = waiting; emptyNew.disabled = waiting;
    retry.disabled = waiting; search.disabled = waiting; back.disabled = waiting;
    bar.hidden = !selecting; add.hidden = selecting; find.hidden = selecting || !state.items.length;
    for (const button of [rename, duplicate, remove]) button.disabled = waiting || !selectedRow();
    for (const row of list.querySelectorAll<HTMLButtonElement>('button')) {
      row.disabled = waiting;
      row.classList.toggle('ui-loading-surface', busy && row.dataset.id === activeId);
    }
    placeholder.hidden = (loaded && !fetching && !busy) || !!state.items.length;
    empty.hidden = waiting || !!state.items.length || !!state.warning || message.classList.contains('error');
    host.setAttribute('aria-busy', String(waiting));
    if (fetching && state.items.length) listLoading.start(); else listLoading.stop();
  }
  function render() {
    generation++; observer.disconnect(); menu.close();
    if (!selectedRow()) selected = null;
    const query = search.value.toLocaleLowerCase();
    const items = state.items.filter(row => row.name.toLocaleLowerCase().includes(query));
    list.replaceChildren();
    for (const item of items) {
      const row = el('button', 'design' + (selecting ? ' selecting' : '')); row.dataset.id = item.id;
      row.setAttribute('data-i18n-preserve-attributes', 'aria-label');
      row.setAttribute('aria-label', translate(selecting ? 'Select' : 'Open') + ' ' + item.name);
      if (selecting) {
        row.setAttribute('aria-pressed', String(selected === item.id));
        const check = el('span', 'selection', selected === item.id ? '✓' : ''); check.setAttribute('aria-hidden', 'true'); row.append(check);
      } else if (state.currentId === item.id) row.setAttribute('aria-current', 'true');
      const image = el('img', 'preview'); image.alt = ''; image.hidden = true;
      const frame = el('span', 'preview-frame ui-loading-surface');
      frame.setAttribute('aria-busy', 'true'); frame.append(image);
      const copy = el('span', 'copy'), name = el('strong', '', item.name); name.title = item.name; name.setAttribute('translate', 'no');
      const date = new Date(item.updatedAt);
      const edited = Number.isNaN(date.valueOf()) ? 'Saved in this browser' : 'Edited ' + new Intl.DateTimeFormat(currentLanguage(), { dateStyle: 'medium' }).format(date);
      copy.append(name, el('small', '', edited));
      row.append(frame, copy);
      const card = el('div', 'design-card'); card.append(row);
      if (!selecting) card.append(moreOf(item));
      list.append(card); observer.observe(row);
    }
    const current = state.items.find(item => item.id === state.currentId);
    back.hidden = !current;
    if (current) back.setAttribute('aria-label', translate('Open') + ' ' + current.name);
    select.hidden = !state.items.length; empty.hidden = !!state.items.length;
    if (!items.length && state.items.length) list.append(el('p', 'message', 'No designs match your search.'));
    note.textContent = state.localOnly ? 'Saved for your next visit in this browser.' : 'Your designs are saved. This browser holds your access.';
    note.hidden = !state.items.length;
    message.textContent = state.warning ?? ''; retry.hidden = !state.warning;
    controls();
  }
  /** The ⋮ of a card. */
  function moreOf(item: ProjectSummary) {
    const more = el('button', 'more'); more.innerHTML = MORE; more.dataset.of = item.id;
    more.setAttribute('data-i18n-preserve-attributes', 'aria-label'); more.setAttribute('aria-label', translate('More') + ' ' + item.name);
    more.setAttribute('aria-haspopup', 'menu'); more.setAttribute('aria-expanded', 'false');
    return more;
  }
  async function run(work: () => Promise<void>, label: string, id: string | null = selected, place: HTMLElement = id ? bar : add) {
    if (busy || fetching) return false;
    activeId = id;
    busy = true; status.textContent = label; message.classList.remove('error'); controls();
    const action = createLoadingState(place); action.start();
    const token = generation;
    try { await work(); return true; }
    catch (error) {
      message.textContent = error instanceof Error ? error.message : 'This action could not be completed. Try again.';
      message.classList.add('error'); retry.hidden = false;
      return false;
    } finally {
      action.stop(); busy = false; activeId = null; status.textContent = ''; controls();
      if (!host.hidden && token !== generation) { if (selecting) select.focus({ preventScroll: true });
        else (place.matches('.more') && list.querySelector<HTMLElement>(`.more[data-of="${CSS.escape(id!)}"]`) || { focus: start }).focus({ preventScroll: true }); }
    }
  }
  async function create() {
    const untitled = translate('Untitled design');
    let name = untitled, index = 2;
    while (state.items.some(item => item.name === name)) name = `${untitled} ${index++}`;
    const value = await dialog.open('create', name);
    if (value !== null) await run(() => actions.create(value), 'Creating design…');
  }
  add.addEventListener('click', () => { void create(); }); emptyNew.addEventListener('click', () => { void create(); });
  select.addEventListener('click', () => { choose(!selecting); select.focus(); });
  back.addEventListener('click', async () => {
    const id = state.currentId;
    // What went wrong is said on the page of the designs.
    if (id && !await run(() => actions.open(id), 'Opening design…', id, back)) tabs?.choose('designs');
  });
  search.addEventListener('input', render);
  retry.addEventListener('click', () => { void run(actions.refresh, 'Loading designs…'); });
  list.addEventListener('click', event => {
    const more = (event.target as Element).closest<HTMLButtonElement>('.more');
    if (more) { menu.toggle(more); return; }
    const row = (event.target as Element).closest<HTMLButtonElement>('button[data-id]');
    if (!row || busy) return;
    if (selecting) { selected = selected === row.dataset.id ? null : row.dataset.id!; render(); list.querySelector<HTMLButtonElement>(`[data-id="${CSS.escape(row.dataset.id!)}"]`)?.focus(); }
    else void run(() => actions.open(row.dataset.id!), 'Opening design…', row.dataset.id!);
  });
  /** What can be done with a design: with the chosen one from the bar, and with each from its own card. */
  const act: Record<DesignDeed, (row: ProjectSummary, place: HTMLElement) => Promise<void>> = {
    async rename(row, place) {
      const name = await dialog.open('rename', row.name);
      if (name !== null) await run(() => actions.rename(row.id, name), 'Renaming design…', row.id, place);
    },
    async duplicate(row, place) { await run(() => actions.duplicate(row.id), 'Duplicating design…', row.id, place); },
    async remove(row, place) {
      if (await dialog.open('delete', row.name) === null) return;
      if (await run(() => actions.remove(row.id, row.revision), 'Deleting design…', row.id, place) && selecting) { choose(false); start(); }
    },
  };
  for (const [button, deed] of [[rename, 'rename'], [duplicate, 'duplicate'], [remove, 'remove']] as const)
    button.addEventListener('click', () => { const row = selectedRow(); if (row) void act[deed](row, bar); });
  shadow.addEventListener('keydown', event => {
    if ((event as KeyboardEvent).key === 'Escape' && selecting && !shadow.querySelector('dialog[open]')) {
      choose(false); select.focus();
    }
  });
  render();
  const stopDates = onLanguageChange(render);
  return {
    get visible() { return !host.hidden; },
    update(next: LibraryState) { state = next; loaded = true; beside?.designs?.(new Map(next.items.map(({ id, name }) => [id, name]))); message.classList.remove('error'); render(); },
    loading(on: boolean) {
      fetching = on;
      if (on) { status.textContent = 'Loading your designs…'; message.textContent = ''; message.classList.remove('error'); retry.hidden = true; }
      else if (!busy) status.textContent = '';
      controls();
    },
    show(page: LibraryPage = 'designs') { host.dataset.theme = document.documentElement.dataset.theme ?? 'light'; host.hidden = false; tabs?.show(page); start(); },
    hide() { host.hidden = true; menu.close(); tabs?.show(null); selecting = false; selected = null; search.value = ''; },
    error(text: string) { loaded = true; message.textContent = text; message.classList.add('error'); retry.hidden = false; controls(); },
    dispose() { tabs?.dispose(); freeViewport(); stopDates(); stopTranslation(); observer.disconnect(); dialog.dispose(); host.remove(); },
  };
}
