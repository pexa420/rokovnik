// Points, grades and the average, by subject.
import { plural, short } from './dates.js';
import { TYPES } from './parse.js';
import { emit, grades, num, result, S } from './store.js';
import { h, icon } from './ui.js';

export function drawGrades(box) {
  const { all, passed, average } = grades();
  box.replaceChildren(h('div', { class: 'sheet grades' }, !all.length
    ? h('div', { class: 'none' }, h('b', {}, 'Još nema rezultata'), h('p', {}, 'Kad prođe kolokvijum ili ispit, klikni na njega i upiši bodove ili ocenu. Ovde će stajati zbir po predmetima i prosek.'))
    : [h('div', { class: 'sum' },
      h('div', {}, h('b', {}, average === null ? '–' : num(average.toFixed(2))), h('span', {}, 'prosek')),
      h('div', {}, h('b', {}, passed.length), h('span', {}, plural(passed.length, 'položen predmet', 'položena predmeta', 'položenih predmeta')))),
    h('div', { class: 'subjects' }, [...all].sort((a, b) => (b.grade ?? 0) - (a.grade ?? 0) || a.name.localeCompare(b.name, 'sr')).map(subject))]));
}

const subject = s => h('section', { class: 'subject' },
  h('div', { class: `grade${s.grade === 5 ? ' fail' : ''}` }, s.grade ?? '–'),
  h('div', { class: 'what' }, h('h2', {}, s.name),
    h('div', { class: 'results' }, s.list.map(e => h('button', { type: 'button', class: 'res', style: `--c:${TYPES[e.type].color}`, html: icon(TYPES[e.type].icon), title: short(e.date, S.today), onclick: () => emit('open', e.id) },
      h('span', {}, TYPES[e.type].label), h('b', {}, result(e)))))),
  s.max ? h('div', { class: 'total' }, h('b', {}, num(s.pts)), h('span', {}, `od ${num(s.max)}`), h('div', { class: 'bar', style: `--p:${Math.min(1, s.pts / s.max)};--c:var(--ink)` }, h('i'))) : null);
