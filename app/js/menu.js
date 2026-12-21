// The menu: reminders and the widget, exam periods, lists for friends.
import { call } from './host.js';
import { dots, duties, RANGE, short, span } from './dates.js';
import { fold, fromText, toText, TYPES } from './parse.js';
import { addAll, emit, items, on, patchPeriod, remove, reveal, S, subjects, title, undo } from './store.js';
import { actions, h, icon, modal, popover, toast } from './ui.js';

/* ---------- reminders and widget ---------- */

let set = { remind: false, widget: false, days: [7, 3, 1], asked: false };
export async function loadSettings() {
  try { set = { ...set, ...JSON.parse(await call('settings') ?? '{}') }; } catch { /* a damaged settings file means the defaults */ }
}
async function change(p) {
  Object.assign(set, p, { asked: true });
  drawOffer();
  try { await call('set', JSON.stringify(set)); } catch { toast('Podešavanje nije sačuvano. Probaj ponovo.'); }
}

// Asked once, when there is something to be reminded of.
export function drawOffer() {
  document.getElementById('offer')?.replaceChildren(...(set.asked || !items().length ? [] : [h('div', { class: 'offer' },
    h('b', {}, 'Da te podsećam?'),
    h('p', {}, 'Obaveštenje 7, 3 i 1 dan ranije i mala kartica na desktopu. Za to se program tiho pali sa Windowsom.'),
    h('div', {}, h('button', { type: 'button', class: 'solid', onclick: () => change({ remind: true, widget: true }) }, 'Uključi'),
      h('button', { type: 'button', class: 'plain', onclick: () => change({}) }, 'Ne, hvala')))]));
}

export async function openMenu(anchor) {
  await loadSettings(); // the widget may have been closed from its own menu
  const pop = popover(anchor, true);
  if (!pop) return;
  const item = (name, text, run) => h('button', { type: 'button', class: 'item', html: icon(name), onclick: () => { pop.hidePopover(); run(); } }, h('span', {}, text));
  const toggle = (name, text, k) => h('button', { type: 'button', class: 'item', role: 'switch', 'aria-checked': String(set[k]), html: icon(name), onclick: () => { change({ [k]: !set[k] }); draw(); } }, h('span', {}, text), h('i', { class: 'switch' }));
  const draw = () => pop.replaceChildren(...[
    toggle('bell', 'Podsetnici', 'remind'),
    set.remind && h('div', { class: 'ahead', role: 'group', 'aria-label': 'Koliko dana ranije' }, h('span', {}, 'Dana ranije'), [14, 7, 5, 3, 2, 1, 0].map(n => h('button', { type: 'button', 'aria-pressed': String(set.days.includes(n)),
      onclick: () => { change({ days: set.days.includes(n) ? set.days.filter(v => v !== n) : [...set.days, n].sort((a, b) => b - a) }); draw(); } }, n || 'na dan'))),
    toggle('screen', 'Kartica na desktopu', 'widget'),
    h('hr'),
    item('range', 'Dodaj ispitni rok', () => periodForm()),
    item('copy', 'Kopiraj obaveze za Discord', () => {
      const list = items().filter(e => !e.period && e.date >= S.today && !e.done), periods = S.data.periods.filter(p => p.to >= S.today);
      if (list.length + periods.length) emit('copy', toText(list, periods), list.length);
      else toast('Nema budućih obaveza za kopiranje.');
    }),
    item('paste', 'Nalepi obaveze od drugara', async () => { try { importText(await navigator.clipboard.readText()); } catch { toast('Ne mogu da pročitam kopirani tekst. Nalepi ga sa Ctrl+V.'); } }),
  ].filter(Boolean));
  pop.classList.add('menu');
  draw();
}

/* ---------- exam periods ---------- */

export function periodForm(p) {
  const field = (label, props) => { const input = h('input', { type: 'date', ...RANGE, ...props }); return [h('label', { class: 'field' }, h('span', {}, label), input), input]; };
  const [nameEl, name] = field('Naziv', { type: 'text', value: p?.name ?? '', placeholder: 'npr. Januarski rok', maxlength: 60, required: true, autofocus: true, list: 'rokovi' });
  const [fromEl, from] = field('Od', { value: p?.from ?? '', required: true, onchange: () => { to.min = from.value || RANGE.min; } });
  const [toEl, to] = field('Do', { value: p?.to ?? '', required: true, min: p?.from ?? RANGE.min });
  const [regEl, reg] = field('Prijava ispita do (ne mora)', { value: p?.reg ?? '' });
  const d = modal('small', h('form', { method: 'dialog' }, h('h2', {}, p ? 'Ispitni rok' : 'Novi ispitni rok'), nameEl, h('div', { class: 'pair' }, fromEl, toEl), regEl,
    h('datalist', { id: 'rokovi' }, ['Januarski rok', 'Februarski rok', 'Aprilski rok', 'Junski rok', 'Julski rok', 'Septembarski rok', 'Oktobarski rok', 'Kolokvijumska nedelja', 'Raspust'].map(v => h('option', { value: v }))),
    actions(p ? 'Sačuvaj' : 'Dodaj', 'solid', p && h('button', { type: 'button', class: 'plain away', onclick: () => { d.close(); remove(p.id); toast(`Obrisano: ${p.name}.`, 'Vrati', undo); } }, 'Obriši'))));
  d.addEventListener('close', () => {
    if (d.returnValue !== 'yes') return;
    const v = { name: name.value.trim() || 'Ispitni rok', from: from.value, to: to.value };
    if (v.to < v.from) v.to = v.from;
    if (p) return patchPeriod(p.id, reg.value === p.reg ? v : { ...v, reg: reg.value });
    reveal(v.from);
    addAll([], [{ ...v, reg: reg.value }]);
  });
}
on('period', id => periodForm(S.data.periods.find(p => p.id === id)));

/* ---------- lists for friends ---------- */

on('copy', async (text, n) => {
  try {
    await navigator.clipboard.writeText(text);
    toast(`Kopirano${n ? `: ${duties(n)}` : ''}. Nalepi u Discord sa Ctrl+V.`);
  } catch { toast('Kopiranje nije uspelo. Probaj ponovo.'); }
});

export function importText(text) {
  const { events, periods } = fromText(text, { now: S.today, subjects: subjects() });
  const same = (a, b) => a.date === b.date && a.type === b.type && fold(title(a)) === fold(title(b));
  const list = [
    ...events.map(e => ({ e, have: S.data.events.some(v => same(v, e)), kind: TYPES[e.type].label, name: title(e), sub: short(e.date, S.today) + (e.time ? ` u ${e.time}` : '') + (e.topics.length ? `, gradivo: ${e.topics.length}` : ''), color: TYPES[e.type].color })),
    ...periods.map(p => ({ p, have: S.data.periods.some(v => v.from === p.from && v.to === p.to), kind: 'Rok', name: p.name, sub: span(p.from, p.to) + (p.reg ? `, prijava do ${dots(p.reg)}` : ''), color: '#8a7a3a' })),
  ];
  if (!list.length) return toast('U tom tekstu nema nijednog datuma.');
  const d = modal('small import', h('form', { method: 'dialog' }, h('h2', {}, 'Dodaj sa spiska'),
    h('div', { class: 'picks' }, list.map(v => h('label', { class: v.have ? 'have' : '', style: `--c:${v.color}` }, v.box = h('input', { type: 'checkbox', checked: !v.have }),
      h('span', { class: 'what' }, h('b', {}, v.name), h('span', {}, `${v.kind}, ${v.sub}`)), v.have && h('small', {}, 'već imaš')))),
    actions('Dodaj')));
  d.querySelector('.solid').focus();
  d.addEventListener('close', () => {
    const picked = list.filter(v => v.box.checked);
    if (d.returnValue !== 'yes' || !picked.length) return;
    reveal(picked[0].e?.date ?? picked[0].p.from);
    addAll(picked.filter(v => v.e).map(v => v.e), picked.filter(v => v.p).map(v => v.p));
    toast(`Dodato: ${picked.length}.`, 'Vrati', undo);
  });
}
on('import', importText);
