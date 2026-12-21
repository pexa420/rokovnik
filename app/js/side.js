// The side panel: what is next, the list by months, and the details of one obligation.
import { add, dan, duties, left, long, monday, MONTHS, parts, RANGE, short, span, up, when } from './dates.js';
import { toText, TYPES } from './parse.js';
import { chips } from './compose.js';
import { emit, find, FULL, hasResult, inWeek, items, num, patch, progress, remove, result, reveal, S, setDone, ticks, title, undo, until } from './store.js';
import { button, h, icon, toast } from './ui.js';

const side = document.getElementById('side');
let shown = null; // id whose details are on screen
let pastOpen = false;

export function drawSide(rebuild) {
  const e = S.open && find(S.open);
  if (!e) S.open = null;
  if (e && shown === e.id && !rebuild) return refresh(e);
  const same = shown === (e?.id ?? ''), top = same ? side.scrollTop : 0;
  shown = e?.id ?? '';
  side.replaceChildren(...(e ? details(e) : overview()));
  side.scrollTop = top;
  if (!same) side.animate([{ opacity: 0, translate: e ? '14px 0' : '-14px 0' }, { opacity: 1, translate: '0 0' }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160, easing: 'ease-out' });
}

/* ---------- the pad with days left ---------- */

// A tear-off pad; with `tear` the sheet of the previous day comes off first.
function pad(e, tear) {
  const n = until(e), sheet = (v, cls = '') => h('div', { class: `psheet ${cls}` }, v === 0 ? h('b', { class: 'word' }, 'danas') : [h('b', { class: Math.abs(v) > 99 ? 'long' : '' }, Math.abs(v)), h('span', {}, v > 0 ? dan(v) : `${dan(-v)} prošlo`)]);
  return h('div', { class: 'pad', style: `--c:${TYPES[e.type].color}`, 'aria-label': when(n) }, sheet(n), tear && sheet(n + 1, 'off'), h('div', { class: 'strip' }));
}
const kind = e => h('span', { class: 'kind', style: `--c:${TYPES[e.type].color}`, html: icon(TYPES[e.type].icon) }, TYPES[e.type].label);
const bar = e => { const p = progress(e); return p === null ? null : h('div', { class: 'bar', style: `--p:${p};--c:${TYPES[e.type].color}`, title: `Pređeno ${e.topics.filter(t => t.d).length} od ${e.topics.length}` }, h('i')); };

/* ---------- list ---------- */

function overview() {
  const all = items(), ahead = all.filter(e => e.date >= S.today), next = ahead.find(e => !e.done);
  const late = all.filter(e => e.date < S.today && !e.done && (ticks(e) || (!hasResult(e) && left(S.today, e.date) <= 30)));
  const past = all.filter(e => e.date < S.today && !late.includes(e)).reverse();
  const tear = next && localStorage.getItem('cepanje') !== S.today;
  if (tear) localStorage.setItem('cepanje', S.today);
  return [
    next ? hero(next, tear) : h('div', { class: 'hero empty' }, h('b', {}, all.length ? 'Nema ničega na vidiku' : 'Ovde će stajati obaveze'),
      h('p', {}, all.length ? 'Sve je iza tebe. Nova obaveza se ukuca gore.' : 'Ukucaj gore prvu, na primer „29. decembar kolokvijum iz Algebre“, ili klikni na dan u kalendaru.')),
    h('div', { id: 'offer' }),
    late.length ? section('Čeka te', late) : null,
    ...[...Map.groupBy(ahead, e => e.date.slice(0, 7))].map(([m, list]) => section(monthName(m + '-01'), list, duties(list.length), crowds(m))),
    past.length ? h('details', { class: 'past', open: pastOpen, ontoggle: e => { pastOpen = e.target.open; } }, h('summary', {}, h('h2', {}, 'Prošlo'), h('small', {}, past.length)), past.map(row)) : null,
  ].filter(Boolean);
}
const monthName = k => { const [y, m] = parts(k); return up(MONTHS[m]) + (y !== parts(S.today)[0] ? ` ${y}.` : ''); };
const section = (name, list, note, extra = []) => h('section', {}, h('header', {}, h('h2', {}, name), note && h('small', {}, note)), extra, list.map(row));

function crowds(month) { // busy weeks, told under the month in which they start
  const seen = new Set(items().filter(e => e.date >= S.today && !e.done).map(e => monday(e.date)));
  return [...seen].filter(m => inWeek(m).length >= FULL && inWeek(m)[0].date.slice(0, 7) === month)
    .map(m => h('p', { class: 'warn' }, h('span', { html: icon('heat') }), `Gužva ${span(m, add(m, 6))}: ${duties(inWeek(m).length)}`));
}

const hero = (e, tear) => h('button', { type: 'button', class: 'hero', 'data-id': e.id, onclick: () => emit('open', e.id) }, pad(e, tear),
  h('span', { class: 'what' }, h('small', {}, 'Sledeće'), h('b', {}, e.period ? `Prijava: ${title(e)}` : title(e)), kind(e),
    h('span', { class: 'at' }, up(long(e.date, S.today)) + (e.time ? ` u ${e.time}` : '') + (e.place ? `, ${e.place}` : '')), bar(e)));

function row(e) {
  const n = until(e), t = TYPES[e.type], over = n < 0;
  const tile = ticks(e)
    ? button(e.done ? 'check' : t.icon, e.done ? 'Vrati na neurađeno' : 'Označi kao gotovo', () => setDone(e, !e.done), { class: 'tile tick', 'aria-pressed': String(e.done), style: `--c:${t.color}` })
    : h('span', { class: 'tile', style: `--c:${t.color}`, html: icon(t.icon) });
  const end = e.done ? h('span', { class: 'end' }, 'gotovo')
    : over ? (ticks(e) ? h('span', { class: 'end late' }, `kasni ${-n} ${dan(n)}`) : hasResult(e) ? h('span', { class: 'end res' }, result(e)) : h('span', { class: 'end ask' }, 'upiši rezultat'))
      : n > 1 ? h('span', { class: `end days${n <= 3 ? ' soon' : ''}` }, h('b', {}, n), dan(n)) : h('span', { class: 'end days soon word' }, when(n));
  return h('div', { class: `row${e.done ? ' done' : ''}${e.id === S.fresh ? ' fresh' : ''}`, 'data-id': e.id, onmouseenter: () => glow(e.date, true), onmouseleave: () => glow(e.date, false) }, tile,
    h('button', { type: 'button', class: 'body', onclick: () => emit('open', e.id) },
      h('span', { class: 'what' }, h('b', {}, title(e)), h('span', { class: 'at' }, `${t.label}, ${short(e.date, S.today)}${e.time ? ` u ${e.time}` : ''}`), bar(e)), end));
}
const glow = (k, on) => document.querySelector(`#view [data-day="${k}"]`)?.classList.toggle('glow', on);

/* ---------- details ---------- */

let refresh = () => {};
const grow = t => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
const amount = v => { const n = parseFloat(v.replace(',', '.')); return isNaN(n) ? null : n; };

function details(first) {
  let e = first;
  const save = (p, key) => patch(e.id, p, key);
  const field = (label, el) => h('label', { class: 'field' }, h('span', {}, label), el);
  const input = (type, name, props = {}) => h('input', { type, value: e[name], oninput: ev => {
    if (type === 'date') {
      if (!ev.target.value || !ev.target.validity.valid) return; // half-typed
      if (S.view !== 'ocene') reveal(ev.target.value);
    }
    save({ [name]: ev.target.value }, name);
  }, ...props });

  const top = h('div', { class: 'top' }), types = h('div'), topics = h('div', { class: 'topics' }), gradivo = h('h3'), meter = h('div');
  const name = h('input', { type: 'text', class: 'title', value: e.name, placeholder: 'Naziv predmeta', 'aria-label': 'Naziv', maxlength: 120, oninput: ev => save({ name: ev.target.value }, 'name') });
  const note = h('textarea', { rows: 2, placeholder: 'Šta treba poneti, šta dolazi, linkovi…', 'aria-label': 'Beleška', oninput: ev => { save({ note: ev.target.value }, 'note'); grow(note); } });
  note.value = e.note;

  const fresh = h('input', { type: 'text', placeholder: 'Dodaj oblast, pa Enter', 'aria-label': 'Nova oblast', maxlength: 160,
    onkeydown: ev => { if (ev.key === 'Enter') { ev.preventDefault(); more(fresh.value); } },
    onpaste: ev => { const text = ev.clipboardData.getData('text/plain'); if (/\n/.test(text.trim())) { ev.preventDefault(); more(text); } } });
  function more(text) { // one topic, or a pasted list with one per line
    const list = text.split(/\n/).map(t => t.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim()).filter(Boolean).map(t => ({ t, d: false }));
    fresh.value = '';
    if (list.length) save({ topics: [...e.topics, ...list] });
  }
  const set = (i, v) => save({ topics: v ? e.topics.map((t, j) => (j === i ? { ...t, ...v } : t)) : e.topics.filter((_, j) => j !== i) }, v && 't' in v ? `topic${i}` : '');

  const drawn = {};
  const fresher = (key, value, draw) => { if (drawn[key] !== value) { drawn[key] = value; draw(); } };
  refresh = v => {
    e = v;
    fresher('top', [e.date, e.type, S.today].join(), () => top.replaceChildren(pad(e), h('div', {}, name, h('span', { class: 'at' }, up(long(e.date, S.today))))));
    fresher('types', e.type + e.done, () => types.replaceChildren(...[chips(e.type, t => save({ type: t })), ticks(e) && h('button', { type: 'button', class: 'finish', 'aria-pressed': String(e.done), html: icon('check'), onclick: () => setDone(e, !e.done) }, h('span', {}, e.done ? 'Gotovo' : 'Označi kao gotovo'))].filter(Boolean)));
    // rows are rebuilt only when their number changes, so typing and ticking keep the focus
    fresher('topics', e.topics.length, () => topics.replaceChildren(...e.topics.map((t, i) => h('div', { class: 'topic' },
      h('button', { type: 'button', class: 'tickbox', role: 'checkbox', 'aria-label': t.t, html: icon('check'), onclick: () => set(i, { d: !e.topics[i].d }) }),
      h('input', { type: 'text', value: t.t, 'aria-label': 'Oblast', maxlength: 160, oninput: ev => set(i, { t: ev.target.value }), onblur: ev => { if (!ev.target.value.trim()) set(i, null); } }),
      button('close', 'Ukloni oblast', () => set(i, null), { class: 'ib tiny', 'data-tip': null })))));
    [...topics.children].forEach((line, i) => {
      line.classList.toggle('on', e.topics[i].d);
      line.firstChild.setAttribute('aria-checked', e.topics[i].d);
    });
    const n = e.topics.filter(t => t.d).length;
    gradivo.replaceChildren(...['Gradivo', e.topics.length && h('small', {}, `${n} od ${e.topics.length}, ${Math.round(n / e.topics.length * 100)}%`)].filter(Boolean));
    meter.replaceChildren(...[bar(e)].filter(Boolean));
    end.hidden = e.date > S.today && !hasResult(e);
    for (const g of picks) g.setAttribute('aria-checked', e.grade === +g.textContent);
    skip.hidden = hasResult(e) || ticks(e);
    skip.textContent = e.done ? 'Ipak čekam rezultat' : 'Nema rezultata, skloni sa liste';
  };

  const pts = (key, label) => h('input', { type: 'text', inputmode: 'decimal', value: e[key] === null ? '' : num(e[key]), 'aria-label': label, placeholder: '–', maxlength: 7, oninput: ev => save({ [key]: amount(ev.target.value) }, key) });
  const picks = [5, 6, 7, 8, 9, 10].map(g => h('button', { type: 'button', role: 'radio', class: g === 5 ? 'fail' : '', onclick: () => save({ grade: e.grade === g ? null : g }) }, g));
  const skip = h('button', { type: 'button', class: 'skip', onclick: () => setDone(e, !e.done) });
  const end = h('div', {}, h('h3', {}, 'Rezultat'),
    h('div', { class: 'points' }, pts('pts', 'Osvojeni bodovi'), h('span', {}, 'od'), pts('max', 'Najviše bodova'), h('span', {}, 'bodova')),
    h('div', { class: 'gradepick', role: 'radiogroup', 'aria-label': 'Ocena' }, h('span', {}, 'Ocena'), picks), skip);

  const out = [
    h('div', { class: 'dhead' }, h('button', { type: 'button', class: 'backto', html: icon('back'), onclick: () => emit('open', null) }, h('span', {}, 'Sve obaveze')),
      button('copy', 'Kopiraj za Discord', () => emit('copy', toText([e]), 1)),
      button('trash', 'Obriši', () => { remove(e.id); emit('open', null); toast(`Obrisano: ${title(e)}.`, 'Vrati', undo); })),
    top, types,
    h('div', { class: 'pair' }, field('Datum', input('date', 'date', RANGE)), field('Vreme', input('time', 'time'))),
    field('Mesto', input('text', 'place', { placeholder: 'sala, učionica…', maxlength: 80 })),
    end,
    gradivo, meter, topics, h('div', { class: 'topic new' }, h('span', { html: icon('plus') }), fresh),
    h('h3', {}, 'Beleška'), note,
  ];
  refresh(e);
  requestAnimationFrame(() => grow(note));
  return out;
}
