const paths: Record<string,string> = {
  terminal:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3m6 0h4"/>',
  inventory:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 5v9l9 5 9-5V8m-9 5v9"/>',
  shop:'<path d="M4 9h16l-1-5H5L4 9Zm1 3v8h14v-8M3 9c0 4 5 4 5 0 0 4 4 4 4 0 0 4 4 4 4 0 0 4 5 4 5 0"/>',
  upgrades:'<path d="m4 17 6-6 4 4 7-9m-6 0h6v6"/>',
  collections:'<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="14" y="3" width="7" height="8" rx="1"/><rect x="3" y="14" width="8" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  trade:'<path d="M3 8h17m-4-4 4 4-4 4M21 16H4m4-4-4 4 4 4"/>',
  missions:'<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2M8 11l2 2 5-5m-7 9h8"/>',
  trophy:'<path d="M8 3h8v7a4 4 0 0 1-8 0V3Zm0 2H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 2v5m-4 2h8"/>',
  profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  stats:'<path d="M4 20h16M7 16v-5m5 5V4m5 12V8"/>',
  settings:'<path d="m9 3-.7 3-2.6 1.5-2.8-.8-2 3.5 2.3 2.1v2.9L1 17l2 3.4 2.8-.8L8.3 21 9 24h4l.8-3 2.6-1.4 2.8.8 2-3.4-2.3-2.1V12l2.3-2.1-2-3.5-2.8.8L13.8 6 13 3H9Z" transform="translate(2 0) scale(.85)"/><circle cx="12" cy="12" r="3"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  coin:'<circle cx="12" cy="12" r="9"/><path d="M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9m3-10v12"/>',
  bolt:'<path d="m13 2-9 12h7l-1 8 10-13h-7l0-7Z"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  volume:'<path d="M3 9h4l5-5v16l-5-5H3V9Zm12-1a6 6 0 0 1 0 8m2-11a10 10 0 0 1 0 14"/>',
  key:'<circle cx="8" cy="9" r="5"/><path d="m12 12 9 9m-5-5 3-3m-1 5 3-3"/>',
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>'
};
export function icon(name:string,size=20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.inventory}</svg>`;
}
export const logo = `<svg viewBox="0 0 44 44" aria-hidden="true"><path fill="#ff8738" d="M22 2 40 12 22 22 4 12 22 2Z"/><path fill="#e66522" d="M4 15 20 24v18L4 32V15Z"/><path fill="#ff9d50" d="m24 24 16-9v17L24 42V24Z"/><path fill="#15191f" d="m13 7 18 10 3-2L16 5l-3 2Z"/></svg>`;
