import { addMonths, MONTHS, parts, today, up } from './dates.js';
import { call, hooks } from './host.js';
import { composer } from './compose.js';
import { drawMonth, drawSemester } from './calendar.js';
import { drawGrades } from './grades.js';
import { drawOffer, importText, loadSettings, openMenu, periodForm } from './menu.js';
import { drawSide } from './side.js';
import { emit, find, go, load, on, redo, reveal, S, undo } from './store.js';
import { button, dropOffers, h, setTheme, toast } from './ui.js';

const view = document.getElementById('view'), head = document.getElementById('head');
const entry = composer();
document.getElementById('compose').append(entry.form);

/* ---------- drawing ---------- */

const VIEWS = { mesec: ['Mesec', drawMonth], semestar: ['Semestar', drawSemester], ocene: ['Ocene', drawGrades] };
let last = '';
function drawView() {
  const id = S.view + (S.view === 'ocene' ? '' : S.at), old = last;
  VIEWS[S.view][1](view);
  if (id === old) return;
  last = id;
  drawHead();
  const dir = old.startsWith(S.view) && old !== id ? (id > old ? 1 : -1) : 0; // months slide, views fade
  if (old && !matchMedia('(prefers-reduced-motion: reduce)').matches) view.firstChild.animate([{ opacity: 0, translate: `${dir * 26}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 190, easing: 'cubic-bezier(.2,.7,.3,1)' });
}

function drawHead() {
  const [y, m] = parts(S.at), end = parts(addMonths(S.at, 5)), grades = S.view === 'ocene';
  const name = grades ? ['Ocene'] : S.view === 'mesec' ? [up(MONTHS[m]), h('span', {}, ` ${y}.`)]
    : [`${up(MONTHS[m])} – ${MONTHS[end[1]]}`, h('span', {}, ` ${y === end[0] ? y : `${y}/${end[0] % 100}`}.`)];
  head.replaceChildren(
    h('h1', {}, name),
    grades ? '' : h('div', { class: 'nav' }, button('back', 'Nazad', () => move(-1), { 'data-key': 'PgUp' }),
      h('button', { type: 'button', class: 'now', disabled: S.at === S.today.slice(0, 8) + '01', onclick: () => { go(S.today); drawView(); } }, 'Danas'),
      button('next', 'Napred', () => move(1), { 'data-key': 'PgDn' })),
    h('div', { class: 'tools' }, h('div', { class: 'seg', role: 'tablist' }, Object.entries(VIEWS).map(([k, [label]]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === S.view), onclick: () => { S.view = k; drawView(); } }, label))),
    button(S.dark ? 'sun' : 'moon', S.dark ? 'Svetla tema' : 'Tamna tema', () => setTheme(!S.dark)),
    button('more', 'Meni', e => openMenu(e.currentTarget))));
}
const move = n => { S.at = addMonths(S.at, n * (S.view === 'semestar' ? 6 : 1)); drawView(); };
const drawAll = rebuild => { drawView(); drawSide(rebuild); drawOffer(); S.fresh = null; };

on('data', () => { dropOffers(); drawAll(); });
on('rebuild', () => drawSide(true));
on('view', drawView);
on('theme', drawHead);
on('open', id => {
  const e = id && find(id);
  if (e?.period) return periodForm(e.period);
  S.open = e ? id : null;
  if (e && S.view !== 'ocene') reveal(e.date);
  drawAll();
});
hooks.open = id => emit('open', id);

let failed = null;
hooks.saved = ok => {
  if (ok) { failed?.gone(); failed = null; } else if (!failed) { failed = toast('Čuvanje nije uspelo. Pokušavam ponovo…'); failed.stay(); }
};

new ResizeObserver(() => drawView()).observe(view);
setInterval(() => { if (today() !== S.today) { S.today = today(); last = ''; drawAll(true); } }, 15000); // past midnight

/* ---------- keyboard, wheel, paste ---------- */

const busy = () => document.querySelector('dialog[open], :popover-open');
const typing = e => e.target.closest?.('input, textarea');

document.addEventListener('keydown', e => {
  if (e.ctrlKey && !e.altKey && !typing(e) && /^[zyзy]$/i.test(e.key)) {
    e.preventDefault();
    if (e.key.toLowerCase() === 'y' || e.shiftKey) redo(); else undo();
    return;
  }
  if (busy() || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === 'Escape') {
    if (entry.input.value) entry.clear();
    else if (S.open) emit('open', null);
  } else if ((e.key === 'PageUp' || e.key === 'PageDown') && S.view !== 'ocene') {
    e.preventDefault();
    move(e.key === 'PageUp' ? -1 : 1);
  } else if (e.key.length === 1 && e.key !== ' ' && !typing(e)) entry.input.focus(); // just start typing
});

document.addEventListener('paste', e => {
  const text = e.clipboardData.getData('text/plain');
  if (typing(e) || busy() || !text.trim()) return;
  e.preventDefault();
  if (/\n/.test(text.trim())) return importText(text);
  entry.input.value = text.trim();
  entry.input.focus();
  entry.input.dispatchEvent(new Event('input'));
});

let turned = 0, rolled = 0;
view.addEventListener('wheel', e => {
  if (S.view === 'ocene' || e.ctrlKey || view.firstChild.scrollHeight > view.firstChild.clientHeight + 1) return; // a small window scrolls instead
  rolled = Math.sign(rolled) === Math.sign(e.deltaY) ? rolled + e.deltaY : e.deltaY;
  if (Math.abs(rolled) < 90 || performance.now() - turned < 320) return;
  turned = performance.now();
  move(Math.sign(rolled));
  rolled = 0;
}, { passive: true });

/* ---------- start ---------- */

setTheme((localStorage.getItem('tema') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark');
async function start() {
  try {
    await loadSettings();
    const note = await load();
    drawAll(true);
    if (note) toast(note).stay();
    entry.input.focus();
    const wanted = await call('wanted'); // started by a click on a reminder or on the card
    if (wanted) emit('open', wanted);
  } catch { // the file is there but cannot be read right now; starting empty would overwrite it
    document.body.append(h('div', { class: 'stuck' }, h('b', {}, 'Ne mogu da otvorim fajl sa obavezama'), h('p', {}, 'Možda ga je OneDrive ili neki drugi program upravo zauzeo.'),
      h('button', { type: 'button', class: 'solid', onclick: e => { e.target.parentNode.remove(); start(); } }, 'Probaj ponovo')));
  }
}
await start();
