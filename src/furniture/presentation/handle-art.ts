import type { HandleKind } from '../../design/domain/wardrobe/material-choices';
import { HANDLES, HANDLE_FINISH_DEFS, PUSH_TO_OPEN, type HandleDef } from '../../catalogue/domain/wardrobe/handles';
import { esc } from './leaf-popover-cards';

// Product views seen from above the face. The metal inherits its colour from the selected finish.
// Use solid overlays so two pickers (and multiple mounted editors) never share SVG gradient ids.
const post = (x: number) =>
  `<g transform="translate(${x} 0)"><ellipse cy="41" rx="6" ry="3"/><path d="M-4 40V26h8v14q-4 3-8 0Z"/>`
  + '<path d="M-4 40V26h8v14q-4 3-8 0Z" fill="#140f0b" opacity=".38"/><path d="M-2 30v10" stroke="#fff" opacity=".5" stroke-width="1.5"/></g>';
const bar = (x: number, length: number) =>
  `<rect x="${x}" y="20" width="${length}" height="12" rx="3"/>`
  + `<path d="M${x + 1} 27h${length - 2}v3q0 2-3 2h-${length - 8}q-3 0-3-2z" fill="#21180e" opacity=".37" stroke="none"/>`
  + `<path d="M${x + 3} 23h${length - 6}" stroke="#fff" opacity=".72" stroke-width="1.7"/>`
  + `<ellipse cx="${x + length - 2}" cy="26" rx="2.4" ry="5.6"/><path d="M${x + length - 3} 23v6" stroke="#fff" opacity=".54"/>`;
const slant = (shape: string) => `<g transform="rotate(-11 54 32)">${shape}</g>`;
const icons: Record<HandleKind, string> = {
  bar: slant(post(30) + post(79) + bar(12, 84)),
  tbar: slant(post(54) + bar(28, 52)),
  knob: '<ellipse cx="54" cy="45" rx="9" ry="4"/><path d="M47 44V28h14v16q-7 4-14 0Z"/>'
    + '<ellipse cx="54" cy="29" rx="21" ry="12"/><ellipse cx="54" cy="29" rx="21" ry="12" fill="#23170a" opacity=".38"/>'
    + '<ellipse cx="54" cy="23" rx="21" ry="12"/><path d="M35 23a19 10 0 0 0 38 0" fill="none" stroke="#fff" opacity=".8" stroke-width="1.5"/>'
    + '<path d="M40 23q3-9 24-7" fill="none" stroke="#fff" stroke-width="3" opacity=".31"/>',
  bridge: slant('<path d="M16 40V23q0-4 4-4h66q4 0 4 4v17h-9V29H25v11Z"/>'
    + '<path d="M16 40V26h74v14h-9V30H25v10Z" fill="#100b05" opacity=".38"/><path d="M17 25h72" stroke="#fff" opacity=".8" stroke-width="1.6"/>'),
  bow: slant('<path d="M14 39C20 9 86 9 94 39l-8 2C76 24 31 24 22 41Z"/>'
    + '<path d="M15 39C24 16 84 16 93 39l-7 2C76 24 31 24 22 41Z" fill="#1e1309" opacity=".4"/>'
    + '<path d="M16 36C26 16 82 16 92 36" stroke="#fff" opacity=".82" stroke-width="1.4" fill="none"/>'),
  edge: slant('<path d="M12 19h82v11H12Z"/><path d="M12 19h82v11H12Z" fill="#231709" opacity=".47"/>'
    + '<path d="M12 28h82l-6 13H6Z"/><path d="M6 41h82l6-13v5l-6 12H6Z" fill="#282016" opacity=".6"/><path d="M7 40h81" stroke="#fff" opacity=".74"/>'),
  recessed: slant('<rect x="14" y="18" width="80" height="28" rx="8"/><rect x="19" y="22" width="70" height="19" rx="5" fill="#29241f"/>'
    + '<path d="M20 36h68q0 5-6 5H26q-6 0-6-5Z" opacity=".64"/><path d="M19 43h70" stroke="#fff" opacity=".8"/>'),
  profile: '<g transform="rotate(12 54 32)"><path d="M38 5h31v54H38Z" fill="#dbd0c0"/><path d="M58 5h14v54H58Z"/>'
    + '<path d="M61 5h7v54h-7Z" fill="#201912" opacity=".87"/><path d="M70 5v54" stroke="#fff" opacity=".72"/></g>',
  full: '<g transform="rotate(18 54 32)"><path d="M53 9h11v5H53ZM53 50h11v5H53Z"/><rect x="48" y="3" width="8" height="58" rx="2"/>'
    + '<path d="M53 4h3v56h-3Z" fill="#180f07" opacity=".48"/><path d="M50 4v56" stroke="#fff" opacity=".8"/></g>',
};

// One image per metal, in registry order. Keep the SVG beneath it for custom finishes and offline use.
export function showHandleFinish(panel: HTMLElement, finish?: string) {
  const item = HANDLE_FINISH_DEFS.find(f => f.key === finish && f.key !== PUSH_TO_OPEN);
  panel.style?.setProperty('--handle-sheet', item ? `url('/assets/picker/fronts/handles-${item.key}.webp')` : 'none');
}

export function handleArt(def: HandleDef, colour?: string) {
  const view = def.picture ? `<img src="${esc(def.picture)}" alt="" style="max-width:100%;max-height:100%;object-fit:contain">`
    : `<svg viewBox="0 0 108 64" fill="currentColor" stroke="#261d1566" stroke-width=".8">${icons[def.role]}</svg>`;
  const index = HANDLES.findIndex(kind => kind.key === def.role);
  const rows = Math.ceil(HANDLES.length / 3);
  const x = index % 3 * 50, y = Math.floor(index / 3) * 100 / Math.max(1, rows - 1);
  const photo = def.picture || index < 0 ? '' : `<span class="handle-photo" style="background-size:300% ${rows * 100}%;background-position:${x}% ${y}%"></span>`;
  return `<i class="mp-hpic bar-pic" aria-hidden="true"${colour ? ` style="color:${esc(colour)}"` : ''}>${view}${photo}</i>`;
}

export const pushArt = '<i class="mp-hpic bar-pic" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="#615647" stroke-width="2.4" stroke-linecap="round">'
  + '<path d="M9 10h17v28H9z" fill="#d8c6ae"/><path d="M40 24H19m5-5-5 5 5 5"/></svg><span class="push-photo"></span></i>';
