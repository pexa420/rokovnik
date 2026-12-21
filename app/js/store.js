// The planner's data, undo, and everything computed from it.
import { call, saveLater } from './host.js';
import { add, addMonths, left, monday, today } from './dates.js';
import { fold, TYPES } from './parse.js';

export const S = {
  data: { events: [], periods: [] },
  view: 'mesec',     // mesec, semestar, ocene
  at: '',            // first day of the shown month
  open: null,        // id of the event shown in the side panel
  fresh: null,       // id of an event that has just been added or moved
  dark: false,
  today: today(),
};
export const go = k => { S.at = k.slice(0, 8) + '01'; };
go(S.today);
// Turns the calendar so that a day can be seen.
export function reveal(k) {
  if (S.view === 'ocene') S.view = 'mesec';
  if (S.view === 'mesec' || k < S.at || k >= addMonths(S.at, 6)) go(k);
}

const heard = {};
export const on = (name, fn) => { (heard[name] ??= []).push(fn); };
export const emit = (name, ...a) => heard[name]?.forEach(fn => fn(...a));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- file ---------- */

const FILE = 'rokovnik.json', SPARE = 'rezerva.json';
const EVENT = { date: '', time: '', type: 'ostalo', name: '', place: '', note: '', topics: [], done: false, pts: null, max: null, grade: null, set: '' };
const isDay = k => /^20\d\d-\d\d-\d\d$/.test(k) && !isNaN(Date.parse(k));
const tidy = d => ({
  events: (d.events ?? []).filter(e => e.id && isDay(e.date)).map(e => ({ ...EVENT, ...e, type: TYPES[e.type] ? e.type : 'ostalo' })),
  periods: (d.periods ?? []).filter(p => p.id && isDay(p.from) && isDay(p.to)).map(p => ({ name: '', reg: '', done: false, set: '', ...p })),
});

// Returns a message when the file was damaged.
export async function load() {
  const text = await call('read', FILE);
  if (text === null) return '';
  try {
    S.data = tidy(JSON.parse(text));
    await call('write', SPARE, text);
    return '';
  } catch {
    await call('copy', FILE, `rokovnik-ostecen-${Date.now()}.json`);
    try { S.data = tidy(JSON.parse(await call('read', SPARE))); } catch { return 'Fajl sa obavezama je oštećen. Njegova kopija je sačuvana u istom folderu.'; }
    return 'Fajl sa obavezama je bio oštećen, pa je vraćena poslednja ispravna verzija.';
  }
}

/* ---------- changes ---------- */

const past = [], future = [];
let merge = { key: '', at: 0 };
const put = data => { S.data = data; saveLater(() => JSON.stringify(S.data, null, 1)); emit('data'); };
// Quick successive edits with the same key are one undo step.
function commit(data, mergeKey = '') {
  if (!mergeKey || merge.key !== mergeKey || Date.now() - merge.at > 2500) past.push(S.data);
  merge = { key: mergeKey, at: Date.now() };
  future.length = 0;
  put(data);
}
const step = (from, to) => {
  if (!from.length) return;
  to.push(S.data);
  merge.key = '';
  put(from.pop());
  emit('rebuild');
};
export const undo = () => step(past, future);
export const redo = () => step(future, past);

export function addAll(events, periods = []) {
  const e = events.map(v => ({ ...EVENT, ...v, id: newId(), set: S.today })), p = periods.map(v => ({ reg: '', done: false, ...v, id: newId(), set: S.today }));
  S.fresh = (e[0] ?? p[0]).id;
  commit({ events: [...S.data.events, ...e], periods: [...S.data.periods, ...p] });
}
const change = (list, id, p) => list.map(v => (v.id === id ? { ...v, ...p } : v));
// `set` is the day a date was written down; reminders that would have come before it are skipped.
export const patch = (id, p, mergeKey) => commit({ ...S.data, events: change(S.data.events, id, 'date' in p ? { ...p, set: S.today } : p) }, mergeKey && id + mergeKey);
export const patchPeriod = (id, p) => commit({ ...S.data, periods: change(S.data.periods, id, 'reg' in p ? { ...p, set: S.today } : p) });
export const remove = id => commit({ events: S.data.events.filter(e => e.id !== id), periods: S.data.periods.filter(p => p.id !== id) });

/* ---------- what it all means ---------- */

let memo = {};
// Events and the registration deadlines of the exam periods, by date.
export function items() {
  if (memo.data === S.data) return memo.list;
  const regs = S.data.periods.filter(p => p.reg).map(p => ({ ...EVENT, id: 'rok-' + p.id, date: p.reg, type: 'prijava', name: p.name, done: p.done, period: p }));
  const order = e => e.date + (e.time || '24');
  memo = { data: S.data, list: [...S.data.events, ...regs].sort((a, b) => (order(a) < order(b) ? -1 : 1)) };
  return memo.list;
}
export const find = id => items().find(e => e.id === id);
export const until = e => left(e.date, S.today);
export const title = e => e.name || TYPES[e.type].label;
export const ticks = e => ['domaci', 'projekat', 'vezbe', 'prijava', 'ostalo'].includes(e.type); // finished by doing it, not by a result
export const setDone = (e, done) => (e.period ? patchPeriod(e.period.id, { done }) : patch(e.id, { done }));
export function moveTo(e, date) {
  S.fresh = e.id;
  if (e.period) patchPeriod(e.period.id, { reg: date });
  else patch(e.id, { date });
}
export const hasResult = e => e.grade !== null || e.pts !== null;
export const result = e => [e.pts !== null && `${num(e.pts)}${e.max ? ` / ${num(e.max)}` : ''}`, e.grade !== null && `ocena ${e.grade}`].filter(Boolean).join(', ');
export const progress = e => (e.topics.length ? e.topics.filter(t => t.d).length / e.topics.length : null);
export const num = n => String(n).replace('.', ',');
const subject = e => title(e).split(',')[0]; // "Algebra, 2. kolokvijum" belongs to Algebra
export const subjects = () => [...new Map(S.data.events.filter(e => e.name).map(e => [fold(subject(e)), subject(e)])).values()];
export const periodsIn = (a, b) => S.data.periods.filter(p => p.from <= b && p.to >= a);
export const FULL = 3; // this many obligations make a busy week
export const inWeek = k => { const m = monday(k), end = add(m, 6); return items().filter(e => e.date >= m && e.date <= end && !e.done); };

export function grades() {
  const by = new Map();
  for (const e of items()) {
    if (!hasResult(e)) continue;
    const k = fold(subject(e));
    if (!by.has(k)) by.set(k, { name: subject(e), list: [], pts: 0, max: 0, grade: null });
    const s = by.get(k);
    s.list.push(e);
    if (e.pts !== null && e.max) { s.pts += e.pts; s.max += e.max; }
    if (e.grade !== null) s.grade = e.grade; // the latest one counts
  }
  const all = [...by.values()], passed = all.filter(s => s.grade >= 6);
  return { all, passed, average: passed.length ? passed.reduce((n, s) => n + s.grade, 0) / passed.length : null };
}
