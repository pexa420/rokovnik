// Small building blocks: elements, icons, toasts, dialogs, popovers, theme.
import { call } from './host.js';
import { emit, S } from './store.js';

// Icons: Lucide (ISC licence).
const ICONS = {
  back: '<path d="m15 18-6-6 6-6"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  enter: '<path d="M20 4v7a4 4 0 0 1-4 4H4"/><path d="m9 10-5 5 5 5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  moon: '<path d="M20.99 12.49A9 9 0 1 1 11.51 3a7 7 0 0 0 9.48 9.49Z"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',
  paste: '<path d="M11 14h10"/><path d="M16 4h2a2 2 0 0 1 2 2v1.3"/><path d="m17 18 4-4-4-4"/><path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 1.8-1.1"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
  range: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M3 10h18M8 2v4M17 14h-6M13 18H7M7 14h.01M17 18h.01"/>',
  bell: '<path d="M10.3 21a2 2 0 0 0 3.4 0"/><path d="M3.3 15.3A1 1 0 0 0 4 17h16a1 1 0 0 0 .7-1.7C19.4 14 18 12.5 18 8A6 6 0 0 0 6 8c0 4.5-1.4 6-2.7 7.3"/>',
  screen: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8M12 17v4"/>',
  heat: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  cap: '<path d="M21.4 10.9a1 1 0 0 0 0-1.8L12.8 5.2a2 2 0 0 0-1.6 0L2.6 9.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.6 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  filepen: '<path d="M12.5 22H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v9.5"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M13.4 15.6a1 1 0 1 0-3-3l-5 5a2 2 0 0 0-.5.9L4 21.4a.5.5 0 0 0 .6.6l2.9-.8a2 2 0 0 0 .9-.5z"/>',
  checks: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8M13 12h8M13 18h8"/>',
  speech: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  layers: '<path d="M12.8 2.2a2 2 0 0 0-1.6 0L2.6 6.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.6 0l8.6-3.9a1 1 0 0 0 0-1.8z"/><path d="m22 12-9.2 4.2a2 2 0 0 1-1.6 0L2 12"/><path d="m22 17-9.2 4.2a2 2 0 0 1-1.6 0L2 17"/>',
  flask: '<path d="M14 2v6a2 2 0 0 0 .2 1l5.6 10a2 2 0 0 1-1.8 3H6a2 2 0 0 1-1.8-3L9.8 9a2 2 0 0 0 .2-1V2"/><path d="M6.5 15h11M8.5 2h7"/>',
  clip: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  mark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
};
export const icon = name => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style') el.style.cssText = v;
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter(v => v != null && v !== false));
  return el;
}

export const button = (name, label, onclick, props = {}) =>
  h('button', { type: 'button', class: 'ib', 'aria-label': label, 'data-tip': label, html: icon(name), onclick, ...props });

export function toast(text, action, run) {
  const el = h('div', { class: `toast${action ? ' act' : ''}` }, h('span', {}, text));
  const gone = () => { el.classList.add('out'); setTimeout(() => el.remove(), 250); };
  if (action) el.append(h('button', { type: 'button', onclick: () => { gone(); run(); } }, action));
  const box = document.getElementById('toasts');
  (document.querySelector('dialog[open]') ?? document.body).append(box); // an open dialog covers everything outside it
  for (const old of box.querySelectorAll('.toast:not(.stays)')) old.remove();
  box.append(el);
  const timer = setTimeout(gone, action ? 7000 : 4000);
  return { gone: () => { clearTimeout(timer); gone(); }, stay: () => { clearTimeout(timer); el.classList.add('stays'); } };
}
// An offer to undo is about the last change only.
export const dropOffers = () => document.querySelectorAll('.toast.act').forEach(el => el.remove());

export function modal(cls, ...content) {
  const d = h('dialog', { class: cls }, h('div', { class: 'in' }, ...content));
  document.body.append(d);
  d.addEventListener('close', () => {
    const box = document.getElementById('toasts');
    if (d.contains(box)) document.body.append(box);
    d.remove();
  });
  d.addEventListener('pointerdown', e => { if (e.target === d) d.close(); }); // a press on the dimmed background
  d.showModal();
  return d;
}

// Only the "yes" button submits, so Enter in a field never means cancel.
export const actions = (yes, cls = 'solid', ...extra) => h('footer', {}, ...extra,
  h('button', { type: 'button', class: 'plain', onclick: e => e.target.closest('dialog').close() }, 'Otkaži'),
  h('button', { class: cls, value: 'yes' }, yes));

let lastPop = {};
// Opens beside the anchor when there is room, otherwise on its other side; `below` puts it under.
export function popover(anchor, below, ...content) {
  if (lastPop.anchor === anchor && performance.now() - lastPop.closed < 250) return null; // the click that just closed it
  const p = h('div', { popover: 'auto', class: 'pop' }, ...content);
  document.body.append(p);
  anchor.toggleAttribute('data-open', true);
  p.addEventListener('toggle', e => {
    if (e.newState !== 'closed') return;
    anchor.removeAttribute('data-open');
    lastPop = { anchor, closed: performance.now() };
    p.remove();
  });
  p.showPopover();
  const place = () => {
    const a = anchor.getBoundingClientRect(), r = p.getBoundingClientRect();
    const x = below ? a.right - r.width : a.right + 8 + r.width < innerWidth - 8 ? a.right + 8 : a.left - 8 - r.width;
    const y = below ? a.bottom + 8 : a.top - 6;
    p.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
    p.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  };
  place();
  new ResizeObserver(() => p.isConnected && anchor.isConnected && place()).observe(p);
  return p;
}

export function setTheme(dark) {
  S.dark = dark;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  localStorage.setItem('tema', dark ? 'dark' : 'light');
  call('look', dark, getComputedStyle(document.documentElement).getPropertyValue('--panel').trim());
  emit('theme');
}
