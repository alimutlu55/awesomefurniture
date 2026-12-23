export function sketchIcon(compact = false) {
  return `<svg class="${compact ? 'fv-pencil' : 'product-art'}" viewBox="${compact ? '30 4 100 104' : '0 0 146 110'}" aria-hidden="true">
    <rect x="40" y="12" width="66" height="88" rx="2" fill="none" stroke="currentColor" stroke-width="3"/>
    <path d="M73 14v84M42 62h30M76 40h28" stroke="currentColor" stroke-width="2.5" stroke-dasharray="5 4" fill="none"/>
    <path d="M96 76l18-18 7 7-18 18h-7z" fill="#e5a000"/></svg>`;
}
