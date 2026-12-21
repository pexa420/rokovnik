// The line where you type "29. decembar kolokvijum iz Algebre", with a live guess of what it means.
import { dan, duties, left, long, MONTHS, parts, RANGE, span, up, when } from './dates.js';
import { parse, TYPES } from './parse.js';
import { addAll, emit, FULL, inWeek, reveal, S, subjects, undo } from './store.js';
import { h, icon, toast } from './ui.js';

// `date` is the day the text belongs to when it names none.
export function composer({ date = null, done = () => {} } = {}) {
  let type = null, reg = ''; // chosen by hand
  const input = h('input', { type: 'text', 'aria-label': 'Nova obaveza', autocomplete: 'off', spellcheck: 'false', maxlength: 200,
    placeholder: date ? 'npr. kolokvijum iz Algebre u 10h' : 'Ukucaj, npr. 29. decembar kolokvijum iz Algebre' });
  const panel = h('div', { class: 'guess', hidden: !date });
  const form = h('form', { class: 'compose', onsubmit: submit }, h('span', { class: 'lead', html: icon('plus') }), input, panel);
  const read = () => { const p = parse(input.value, { now: S.today, subjects: subjects(), date }); return { ...p, type: type ?? p.type }; };

  function draw() {
    const text = input.value.trim();
    panel.hidden = !text && !date;
    if (!text) { type = null; reg = ''; }
    if (panel.hidden) return;
    const p = read();
    panel.replaceChildren(...[text && guess(p), !p.to && chips(p.type, t => { type = t; draw(); input.focus(); }), text && p.date && !p.to && crowd(p.date)].filter(Boolean));
  }

  function guess(p) {
    if (!p.date) return h('p', { class: 'ask' }, h('b', {}, 'Kad je to?'), ' Dopiši datum: 29. decembar, 29.12, sutra, u petak, za 10 dana…');
    const n = left(p.date, S.today), [, m, d] = parts(p.date);
    if (p.to) {
      return h('div', { class: 'is' }, leaf(d, m, '--c:#8a7a3a'),
        h('div', { class: 'txt' }, h('b', {}, p.name || 'Ispitni rok'), h('span', {}, `${up(span(p.date, p.to))}, ${left(p.to, p.date) + 1} ${dan(left(p.to, p.date) + 1)}`)),
        h('label', { class: 'reg' }, 'Prijava ispita do', h('input', { type: 'date', ...RANGE, value: reg, onchange: e => { reg = e.target.validity.valid ? e.target.value : ''; } })),
        add('Dodaj'));
    }
    return h('div', { class: 'is' }, leaf(d, m, `--c:${TYPES[p.type].color}`),
      h('div', { class: 'txt' }, h('b', { class: p.name ? '' : 'none' }, p.name || 'Upiši šta imaš'),
        h('span', {}, [up(long(p.date, S.today)) + (p.time ? ` u ${p.time}` : ''), p.place].filter(Boolean).join(', '))),
      h('div', { class: 'in' }, n > 1 ? [h('b', {}, n), dan(n)] : h('b', { class: 'word' }, when(n))),
      add('Dodaj'));
  }
  const leaf = (d, m, style) => h('div', { class: 'leaf', style }, h('small', {}, MONTHS[m].slice(0, 3)), h('b', {}, d));
  const add = text => h('button', { class: 'go' }, text, h('span', { html: icon('enter') }));

  function crowd(k) {
    const n = inWeek(k).length;
    return n + 1 >= FULL ? h('p', { class: 'warn' }, h('span', { html: icon('heat') }), `Gužva: te nedelje već imaš ${duties(n)}.`) : null;
  }

  function submit(e) {
    e.preventDefault();
    const p = read();
    if (!p.date || (!p.to && !p.name && p.type === 'ostalo')) {
      form.classList.remove('no');
      void form.offsetWidth; // restarts the animation
      form.classList.add('no');
      return;
    }
    const name = p.name || (p.to ? 'Ispitni rok' : '');
    reveal(p.date);
    if (p.to) addAll([], [{ name, from: p.date, to: p.to, reg }]);
    else addAll([{ date: p.date, time: p.time, type: p.type, name, place: p.place }]);
    input.value = '';
    draw();
    toast(`Upisano: ${name || TYPES[p.type].label}, ${p.to ? span(p.date, p.to) : long(p.date, S.today)}.`, 'Vrati', undo);
    done();
  }

  input.addEventListener('input', draw);
  input.addEventListener('paste', e => {
    const text = e.clipboardData.getData('text/plain');
    if (text.trim().split(/\n/).length < 2) return;
    e.preventDefault();
    done();
    emit('import', text);
  });
  draw();
  return { form, input, clear: () => { input.value = ''; draw(); } };
}

export const chips = (now, pick) => h('div', { class: 'types', role: 'radiogroup', 'aria-label': 'Vrsta' }, Object.entries(TYPES).map(([k, t]) =>
  h('button', { type: 'button', class: 'type', role: 'radio', 'aria-checked': String(k === now), style: `--c:${t.color}`, html: icon(t.icon), onclick: () => pick(k) }, h('span', {}, t.label))));
