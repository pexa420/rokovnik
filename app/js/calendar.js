// The month with its little markers, and half a year on one screen.
import { add, addMonths, DAYS, DAYS3, dow, duties, holiday, key, left, long, monday, MONTHS, parts, span, up, when } from './dates.js';
import { TYPES } from './parse.js';
import { composer } from './compose.js';
import { emit, find, FULL, go, inWeek, items, moveTo, periodsIn, S, title, undo } from './store.js';
import { h, icon, popover, toast } from './ui.js';

const PERIODS = ['#8a7a3a', '#4b7f86', '#8d5f78', '#5d7a4b'];
const tint = p => PERIODS[S.data.periods.indexOf(p) % PERIODS.length];
const byDay = () => Map.groupBy(items(), e => e.date);
const week = mon => Array.from({ length: 7 }, (_, i) => add(mon, i));
const weeks = first => { // Mondays of a month
  const [y, m] = parts(first), out = [], end = key(y, m + 1, 0);
  for (let k = monday(first); k <= end; k = add(k, 7)) out.push(k);
  return out;
};
const about = e => [TYPES[e.type].label, title(e) !== TYPES[e.type].label && title(e), e.time && `u ${e.time}`, e.place].filter(Boolean).join(', ');
const heat = mon => { const n = inWeek(mon).length; return n >= FULL && add(mon, 6) >= S.today ? h('span', { class: 'heat', 'data-tip': `Gužva: ${duties(n)} ove nedelje` }) : null; };
let focus = null; // the day that the Tab key lands on

/* ---------- month ---------- */

export function drawMonth(box) {
  const [y, m] = parts(S.at), list = weeks(S.at), days = byDay();
  const height = (box.clientHeight - 34) / list.length;
  if (!focus || focus.slice(0, 7) !== S.at.slice(0, 7)) focus = S.today.slice(0, 7) === S.at.slice(0, 7) ? S.today : S.at;
  const sheet = h('div', { class: 'sheet month', role: 'grid', 'aria-label': `${up(MONTHS[m])} ${y}` },
    h('div', { class: 'names', role: 'row' }, DAYS3.map((d, i) => h('span', { role: 'columnheader', 'aria-label': DAYS[i] }, d))),
    list.map(mon => row(mon, m, days, height)));
  interact(sheet);
  box.replaceChildren(sheet);
}

function row(mon, month, days, height) {
  const end = add(mon, 6), lanes = [];
  for (const p of periodsIn(mon, end).sort((a, b) => (a.from < b.from ? -1 : 1))) {
    const a = Math.max(0, left(p.from, mon)), b = Math.min(6, left(p.to, mon));
    let lane = lanes.findIndex(l => l.at(-1).b < a);
    if (lane < 0) lane = lanes.push([]) - 1;
    lanes[lane].push({ p, a, b });
  }
  return h('div', { class: 'week', role: 'row', style: `--bands:${lanes.length}` }, heat(mon),
    week(mon).map((k, i) => cell(k, i, month, days.get(k) ?? [], height - 40 - lanes.length * 22)),
    lanes.flatMap((l, i) => l.map(({ p, a, b }) => h('button', { type: 'button', class: `band${p.from < mon ? ' from' : ''}${p.to > end ? ' to' : ''}`, 'data-period': p.id,
      style: `--c:${tint(p)};--lane:${i};grid-column:${a + 1}/${b + 2}`, 'aria-label': `${p.name}, ${span(p.from, p.to)}` }, h('span', {}, p.name)))));
}

function cell(k, column, month, list, space) {
  const room = Math.max(1, Math.floor(space / 28)), tall = list.length * 62 <= space; // with enough space a marker also says what it is
  const [, m, d] = parts(k), hol = holiday(k), shown = list.length > room ? room - 1 : list.length;
  const cls = ['cell', m !== month && 'out', dow(k) > 4 && 'off', k === S.today && 'today', k < S.today && 'past', hol && 'red'].filter(Boolean).join(' ');
  return h('div', { class: cls, role: 'gridcell', 'data-day': k, style: `grid-column:${column + 1}`, tabindex: k === focus ? 0 : -1,
    'aria-label': [long(k, S.today), hol, list.length && duties(list.length)].filter(Boolean).join(', ') },
  h('span', { class: 'day' }, h('i', {}, d), hol && h('small', { title: hol }, hol)),
  list.slice(0, shown).map(e => pill(e, tall)),
  list.length > shown && h('span', { class: 'rest' }, shown ? `još ${list.length - shown}` : duties(list.length)));
}

const pill = (e, tall) => h('button', { type: 'button', tabindex: -1, 'data-id': e.id, title: about(e), style: `--c:${TYPES[e.type].color}`, html: icon(e.done ? 'check' : TYPES[e.type].icon),
  class: `pill${tall ? ' tall' : ''}${e.done ? ' done' : ''}${e.id === S.open ? ' sel' : ''}${e.id === S.fresh ? ' fresh' : ''}` },
h('span', {}, h('b', {}, tall || !e.period ? title(e) : `Prijava: ${title(e)}`), tall && h('small', {}, title(e) !== TYPES[e.type].label && h('i', {}, TYPES[e.type].label), e.time && h('em', {}, e.time))));

function interact(sheet) {
  let dragged = false;
  sheet.addEventListener('click', e => {
    if (dragged) return;
    const id = e.target.closest('.pill')?.dataset.id, period = e.target.closest('.band')?.dataset.period, c = e.target.closest('.cell');
    if (id) emit('open', id);
    else if (period) emit('period', period);
    else if (c) openDay(c.dataset.day, c);
  });
  sheet.addEventListener('keydown', e => {
    const c = e.target.closest('.cell'), n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!c || (!n && e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    if (!n) return openDay(c.dataset.day, c);
    focus = add(c.dataset.day, n);
    if (focus.slice(0, 7) !== S.at.slice(0, 7)) { go(focus); emit('view'); }
    for (const v of document.querySelectorAll('.cell[tabindex="0"]')) v.tabIndex = -1;
    const to = document.querySelector(`.cell[data-day="${focus}"]`);
    to.tabIndex = 0;
    to.focus();
  });
  // dragging a marker to another day
  sheet.addEventListener('pointerdown', e => {
    const p = e.target.closest('.pill');
    if (!p || e.button) return;
    const from = p.closest('.cell').dataset.day, stop = new AbortController(), on = (t, f) => window.addEventListener(t, f, { signal: stop.signal });
    let ghost = null, target = null;
    const end = date => {
      stop.abort();
      ghost?.remove();
      p.classList.remove('held');
      target?.classList.remove('drop');
      if (!ghost) return;
      dragged = true;
      setTimeout(() => { dragged = false; });
      const ev = find(p.dataset.id);
      if (!date || date === from || !ev) return;
      moveTo(ev, date);
      toast(`Pomereno na ${long(date, S.today)}.`, 'Vrati', undo);
    };
    on('pointermove', ev => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6) return;
        ghost = p.cloneNode(true);
        ghost.classList.add('ghost');
        ghost.style.width = `${p.offsetWidth}px`;
        document.body.append(ghost);
        p.classList.add('held');
      }
      ghost.style.translate = `${ev.clientX - 20}px ${ev.clientY - 12}px`;
      const c = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.cell') ?? null;
      if (c !== target) { target?.classList.remove('drop'); target = c; c?.classList.add('drop'); }
    });
    on('pointerup', () => end(target?.dataset.day));
    on('pointercancel', () => end());
    on('keydown', ev => { if (ev.key === 'Escape') end(); });
  });
}

/* ---------- one day ---------- */

export function openDay(k, anchor) {
  const n = left(k, S.today), list = items().filter(e => e.date === k), hol = holiday(k);
  const close = () => pop?.hidePopover();
  const c = composer({ date: k, done: close });
  const pop = popover(anchor, false,
    h('div', { class: 'dayhead' }, h('b', {}, up(long(k, S.today))), h('span', {}, [when(n), hol, ...periodsIn(k, k).map(p => p.name)].filter(Boolean).join(' · '))),
    ...(list.length ? [h('div', { class: 'daylist' }, list.map(e => h('button', { type: 'button', class: `line${e.done ? ' done' : ''}`, style: `--c:${TYPES[e.type].color}`, html: icon(TYPES[e.type].icon),
      onclick: () => { close(); emit('open', e.id); } }, h('b', {}, title(e)), h('span', {}, [TYPES[e.type].label, e.time].filter(Boolean).join(', ')))))] : []),
    c.form);
  pop?.classList.add('day-pop');
  if (pop) c.input.focus();
}

/* ---------- six months ---------- */

export function drawSemester(box) {
  const days = byDay();
  box.replaceChildren(h('div', { class: 'sheet semester' }, Array.from({ length: 6 }, (_, i) => mini(addMonths(S.at, i), days))));
}

function mini(first, days) {
  const [y, m] = parts(first), n = items().filter(e => e.date.slice(0, 7) === first.slice(0, 7)).length;
  return h('section', { class: 'mini' },
    h('button', { type: 'button', class: 'mname', onclick: () => { S.at = first; S.view = 'mesec'; emit('view'); } }, h('b', {}, up(MONTHS[m])), y !== parts(S.today)[0] && ` ${y}`, h('span', {}, n ? duties(n) : '')),
    h('div', { class: 'names' }, DAYS3.map(d => h('span', {}, d[0]))),
    weeks(first).map(mon => h('div', { class: 'mweek' }, heat(mon), week(mon).map(k => (parts(k)[1] === m ? dot(k, days.get(k) ?? []) : h('span', {}))))));
}

function dot(k, list) {
  const p = periodsIn(k, k)[0], hol = holiday(k), colors = [...new Set(list.map(e => TYPES[e.type].color))].slice(0, 3);
  const cls = ['dot', list.length && 'has', k === S.today && 'today', k < S.today && 'past', hol && 'red', p && 'in', p?.from === k && 'a', p?.to === k && 'b'].filter(Boolean).join(' ');
  const fill = colors.length && `linear-gradient(120deg, ${colors.map((c, i) => `${c} ${i / colors.length * 100}% ${(i + 1) / colors.length * 100}%`).join(', ')})`;
  const tip = [...list.map(about), hol, p?.name].filter(Boolean).join('\n');
  return h('button', { type: 'button', class: cls, style: [fill && `--fill:${fill}`, p && `--p:${tint(p)}`].filter(Boolean).join(';'), 'data-tip': tip || null, 'data-day': k,
    'aria-label': [long(k, S.today), tip.replaceAll('\n', ', ')].filter(Boolean).join(', '), onclick: e => openDay(k, e.currentTarget) }, h('i', {}, parts(k)[2]));
}
