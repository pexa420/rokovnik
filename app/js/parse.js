// Reads what people type ("29. decembar kolokvijum iz Algebre u 10h") and the lists they send each other.
import { add, addMonths, dots, dow, key, left, monday, MONTHS, parts, up, valid } from './dates.js';

// Words of each kind of obligation, without diacritics. "say" words also stay in the name ("Sociologija, seminarski").
export const TYPES = {
  ispit: { label: 'Ispit', color: '#c2412d', icon: 'cap', word: 'ispit(?:a|u|om|i|e)?' },
  kolokvijum: { label: 'Kolokvijum', color: '#2f62b5', icon: 'filepen', word: 'kolokvijum(?:a|u|om|i|e)?|kolokvij(?:a|u)?|kolokv?|kol\\.?' },
  test: { label: 'Test', color: '#2e8558', icon: 'checks', word: 'test(?:a|u|om|ic|ica)?' },
  usmeni: { label: 'Usmeni', color: '#b3478a', icon: 'speech', word: 'usmen(?:i|og|om)(?:\\s+(?:ispita?|dela?|deo))?' },
  domaci: { label: 'Domaći', color: '#b9791a', icon: 'book', word: '(?:domac(?:i|eg|em|a)|dz)(?:\\s+zada(?:tak|tka|tke|ci))?|zadac(?:a|u|e)' },
  projekat: { label: 'Projekat', color: '#7550b3', icon: 'layers', word: 'projek(?:at|t|ta|tu)',
    say: { 'seminarsk(?:i|og)(?:\\s+rada?)?': 'seminarski', 'odbran(?:a|e|u)': 'odbrana', 'predaj(?:a|e|u)': 'predaja', 'prezentacij(?:a|e|u)': 'prezentacija', 'eseja?': 'esej' } },
  vezbe: { label: 'Vežbe', color: '#1f8494', icon: 'flask', word: 'vezb(?:e|a|i|u)|lab' },
  prijava: { label: 'Prijava', color: '#8b5e3c', icon: 'clip', word: 'prijav(?:a|e|u|iti)' },
  ostalo: { label: 'Ostalo', color: '#5f6670', icon: 'mark' },
};
const ORDER = ['prijava', 'usmeni', 'kolokvijum', 'domaci', 'projekat', 'ispit', 'test', 'vezbe'];

const CYR = 'абвгдђежзијклљмнњопрстћуфхцчџш';
const LAT = ['a', 'b', 'v', 'g', 'd', 'đ', 'e', 'ž', 'z', 'i', 'j', 'k', 'l', 'lj', 'm', 'n', 'nj', 'o', 'p', 'r', 's', 't', 'ć', 'u', 'f', 'h', 'c', 'č', 'dž', 'š'];
const latin = s => s.replace(/[Ѐ-ӿ]/g, c => {
  const low = c.toLowerCase(), to = LAT[CYR.indexOf(low)] ?? c;
  return low === c ? to : up(to);
});
// Same length as the original, so positions found here are valid in the original text.
export const fold = s => s.toLowerCase().replace(/[čć]/g, 'c').replace(/š/g, 's').replace(/ž/g, 'z').replace(/đ/g, 'd');

const word = re => `(?<![a-z0-9])(?:${re})(?![a-z0-9])`;

/* ---------- dates ---------- */

const MONTH = 'jan(?:uar[au]?)?|feb(?:ruar[au]?)?|mar(?:t[au]?)?|apr(?:il[au]?)?|maj[au]?|jun[aiu]?|jul[aiu]?|avg(?:ust[au]?)?|sep(?:t(?:embar|embr[au])?)?|okt(?:obar|obr[au])?|nov(?:embar|embr[au])?|dec(?:embar|embr[au])?';
const NUMBERS = { jedan: 1, jednu: 1, dva: 2, dve: 2, tri: 3, cetiri: 4, pet: 5, sest: 6, sedam: 7, osam: 8, devet: 9, deset: 10, petnaest: 15, dvadeset: 20 };
const ISO = /(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g;
const NAMED = new RegExp(`(?<![\\d.:])(\\d{1,2})(?:\\.|-?(?:og|tog|ti|eg|teg))?\\s*(${MONTH})(?![a-z0-9])\\.?(?:\\s*(\\d{4})(?!\\d)\\.?)?`, 'g');
const NUMERIC = /(?<![\d.:,/]|(?<![a-z])u\s+)(\d{1,2})\s?[./]\s?(\d{1,2})(?!\d)(?:\s?[./]\s?(\d{4})(?!\d)|[./](\d{2})(?![\d:]|\s*(?:h|cas|sat)))?\.?(?![\d:]|\s*(?:h|cas\w*|sat[ai])(?![a-z]))/g;
const IN = new RegExp(word(`(?:za|kroz)\\s+(?:(\\d{1,3}|${Object.keys(NUMBERS).join('|')})\\s*(dan|nedelj|sedmic|mesec)[a-z]*|(nedelj|sedmic|mesec)u?\\s+dana)(?:\\s+dana)?`));
const FORMS = ['ponedelj(?:ak|ka|ku|kom)', 'utor(?:ak|ka|ku|kom)', 'sred(?:a|e|u|om)', 'cetvrt(?:ak|ka|ku|kom)', 'pet(?:ak|ka|ku|kom)', 'subot(?:a|e|u|om)', 'nedelj(?:a|e|u|om)'];
const NEXT = '(?:sledec|iduc|naredn)[a-z]*';
const NEXT_WEEK = new RegExp(word(`${NEXT}\\s+(?:nedelj|sedmic)[eu]`));
const WEEKDAY = new RegExp(word(`(?:(${NEXT}|ov[a-z]+)\\s+)?(?:u\\s+)?(?:${FORMS.map(f => `(${f})`).join('|')})`));

const near = (m, d, now) => { // no year typed: the next such day, unless it has only just passed
  const y = parts(now)[0];
  return [y - 1, y, y + 1].map(v => valid(v, m, d)).find(k => k && left(k, now) >= -60) ?? null;
};
const monthAfter = (k, n) => { const d = parts(k)[2]; let r = addMonths(k, n); while (parts(r)[2] < d && parts(add(r, 1))[1] === parts(r)[1]) r = add(r, 1); return r; };

// The first date in the text, as { day, a, b } with its position. `bare` also accepts a lone "15." as a day of the month.
function findDate(f, now, bare) {
  const at = (x, k) => k && { day: k, a: x.index, b: x.index + x[0].length };
  for (const x of f.matchAll(ISO)) { const r = at(x, valid(+x[1], x[2] - 1, +x[3])); if (r) return r; }
  for (const x of f.matchAll(NAMED)) {
    const m = MONTHS.findIndex(n => n.startsWith(x[2].slice(0, 3)));
    const r = at(x, x[3] ? valid(+x[3], m, +x[1]) : near(m, +x[1], now));
    if (r) return r;
  }
  let best = null; // "10.12." is more of a date than "3.2" in "poglavlje 3.2"
  for (const x of f.matchAll(NUMERIC)) {
    if (x[2] < 1 || x[2] > 12) continue;
    const y = x[3] ?? (x[4] && `20${x[4]}`), sure = y ? 2 : +x[0].endsWith('.');
    const r = at(x, y ? valid(+y, x[2] - 1, +x[1]) : near(x[2] - 1, +x[1], now));
    if (r && !(best?.sure >= sure)) best = { ...r, sure };
  }
  if (best) return best;
  for (const [w, n] of [['danas', 0], ['veceras', 0], ['prekosutra', 2], ['sutra', 1]]) {
    const x = new RegExp(word(w)).exec(f);
    if (x) return at(x, add(now, n));
  }
  let x = IN.exec(f);
  if (x) {
    const n = x[1] ? NUMBERS[x[1]] ?? +x[1] : 1, unit = x[2] ?? x[3];
    return at(x, unit === 'dan' ? add(now, n) : unit === 'mesec' ? monthAfter(now, n) : add(now, 7 * n));
  }
  const week = NEXT_WEEK.exec(f);
  x = week && WEEKDAY.exec(f.slice(0, week.index) + ' '.repeat(week[0].length) + f.slice(week.index + week[0].length));
  if (x) { // "sledeće nedelje u petak", in any order
    const r = at(x, add(monday(now), 7 + x.slice(2).findIndex(Boolean)));
    return { ...r, more: [[week.index, week.index + week[0].length]] };
  }
  x = WEEKDAY.exec(f);
  if (x) {
    const d = x.slice(2).findIndex(Boolean), next = new RegExp(`^${NEXT}$`).test(x[1] ?? '');
    return at(x, next ? add(monday(now), 7 + d) : add(now, (d - dow(now) + 6) % 7 + 1));
  }
  x = bare && (/(?<![a-z0-9.])(\d{1,2})\.(?=\s|$)/.exec(f) ?? /^\s*(\d{1,2})(?=\s+[a-z])/.exec(f));
  if (x && x[1] >= 1 && x[1] <= 31) {
    const [y, m] = parts(now);
    return at(x, [0, 1, 2].map(n => valid(y, m + n, +x[1]) ?? valid(y + 1, m + n - 12, +x[1])).find(k => k && k >= now) ?? null) || null;
  }
  return null;
}

const DASH = '\\s*(?:-|–|—|(?<![a-z])do(?![a-z]))\\s*';
// A date or a range of dates ("18.1. - 7.2.", "18. do 25. januara").
function findDates(f, now, bare) {
  const one = findDate(f, now, bare);
  if (!one) return null;
  const after = new RegExp('^' + DASH).exec(f.slice(one.b));
  const second = after && findDate(f.slice(one.b + after[0].length), now, false);
  let from = one, to = null;
  if (second && second.a === 0) to = { ...second, a: one.b, b: one.b + after[0].length + second.b };
  else {
    const before = new RegExp(DASH + '$').exec(f.slice(0, one.a));
    const head = before && f.slice(0, before.index), first = before && findDate(head, now, false);
    // "18. do 25.1.", "od 18 do 25.1.", "18-25.1.", but not "Algebra 1 - 25.1."
    const lone = before && (/(?<![a-z])od\s+(\d{1,2})\.?$/.exec(head) ?? /(?<![a-z0-9.])(\d{1,2})\.$/.exec(head) ?? (/\s/.test(before[0]) ? null : /(?<![a-z0-9.])(\d{1,2})$/.exec(head)));
    if (first && first.b === head.length) [from, to] = [first, { ...one, a: first.b }];
    else if (lone) {
      const [y, m] = parts(one.day), k = valid(y, m, +lone[1]);
      if (k && k < one.day) [from, to] = [{ day: k, a: lone.index, b: lone.index + lone[0].length }, { ...one, a: lone.index + lone[0].length }];
    }
  }
  if (!to) return { day: one.day, cuts: [[one.a, one.b], ...(one.more ?? [])] };
  let end = to.day;
  if (end < from.day) end = key(parts(end)[0] + 1, parts(end)[1], parts(end)[2]);
  return { day: from.day, to: end, cuts: [[from.a, from.b], [to.a, to.b]] };
}

/* ---------- time and place ---------- */

const TIMES = [
  /(?<![a-z0-9.:])(?:od\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*h?\s*(?:-|–|do)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:h|cas[a-z]*|sat[ai])(?![a-z0-9])/, // 10-12h
  /(?<![a-z0-9.])od\s+(\d{1,2})(?:[:.](\d{2}))?\s*h?\s*do\s+\d{1,2}(?:[:.]\d{2})?\s*h?(?![a-z0-9.:])/,
  /(?<![a-z0-9.])(?:u|od)\s+(\d{1,2})(?:[:.](\d{2}))?\s*(?:h|cas[a-z]*|sat[a-z]*)?(?![a-z0-9]|[:.]\d|\.\s*[a-z])/,
  /(?<![a-z0-9.:])(\d{1,2}):(\d{2})\s*h?(?![a-z0-9])/,
  /(?<![a-z0-9.:])(\d{1,2})(?:\.(\d{2}))?\s*(?:h|cas[a-z]*|sat[ai])(?![a-z0-9])/,
];
const DAYTIME = /^\s*(ujutr[ou]|prepodne|pre podne|popodne|posle podne|uvece)(?![a-z])/;
const ROOM = /(?<![a-z0-9])(?:u\s+)?(sal(?=[aeiu]\s)|ucionic|amf|kabinet|lab(?=\.?\s+\d|oratorij))[a-z]*\.?\s+((?=[a-z]*[-.]?\d)[a-z0-9][a-z0-9./-]*|[a-z](?![a-z0-9]))/;
const HALL = /(?<![a-z0-9])(?:u\s+)?(amf)iteat[a-z]+/;
const ROOMS = { sal: 'sala', ucionic: 'učionica', amf: 'amfiteatar', kabinet: 'kabinet', lab: 'laboratorija' };

/* ---------- the name ---------- */

const stem = w => (w.length > 3 ? fold(w).replace(/(?:og|eg|ih|im|om|em|[aeiou])$/, '') : fold(w));
const stems = s => s.split(/\s+/).map(stem).join(' ');

// "iz Algebre" -> "Algebra". Covers the usual endings; anything else stays as typed.
function nominative(words) {
  const [first, second, ...rest] = words;
  const a = s => s.replace(/e$/, 'a');
  if (/(?:og|eg)$/.test(first)) return [first.replace(/(?:og|eg)$/, 'i'), ...(second ? [second.replace(/([^aeiou])a$/, '$1')] : []), ...rest];
  if (/(?:n|sk|čk|ck|šk)e$/.test(first) && second && /e$/.test(second)) return [a(first), a(second), ...rest]; // adjective and noun
  const fixed = /nja$/.test(first) ? first.replace(/a$/, 'e') : /stva$/.test(first) ? first.replace(/a$/, 'o')
    : /(?:ing|ment)a$/.test(first) ? first.slice(0, -1) : /[^aeiou]e$/.test(first) || /[ij]e$/.test(first) ? a(first) : first;
  return [fixed, ...words.slice(1)];
}

const FILLER = /^(?:imam|imamo|mi|nam|je|bice|jedan|neki|predmeta?|godine|god\.?)$/;
const LINK = /^(?:za|na|u|od|do|i|sa|dana|iz|[-–—,;:.|]+)$/;
const ORDINAL = /(?<![a-z0-9.])(\d\.|prvi|drugi|treci|cetvrti)\s*$/;

// What one line of text says. `date` is the day to use when the text names none.
export function parse(text, { now, subjects = [], date = null }) {
  let raw = latin(text).replace(/\s+/g, ' '), f = fold(raw);
  const cut = (a, b) => { const gap = ' '.repeat(b - a); raw = raw.slice(0, a) + gap + raw.slice(b); f = f.slice(0, a) + gap + f.slice(b); };
  const r = { date, to: null, time: '', place: '', type: null, name: '' };

  const found = findDates(f, now, !date);
  if (found) {
    r.date = found.day;
    r.to = found.to ?? null;
    for (const c of found.cuts) cut(...c);
    const extra = WEEKDAY.exec(f); // "ponedeljak, 7. decembar" names the same day twice
    if (extra && !r.to && extra.slice(2).findIndex(Boolean) === dow(r.date)) cut(extra.index, extra.index + extra[0].length);
  }

  for (const re of TIMES) {
    const x = re.exec(f);
    if (!x || x[1] > 23 || (x[2] ?? 0) > 59) continue;
    const b = x.index + x[0].length, part = DAYTIME.exec(f.slice(b));
    let h = +x[1];
    if (h < 12 && (/^(?:pop|pos|uve)/.test(part?.[1] ?? '') || (h >= 1 && h <= 6 && !part))) h += 12; // nobody has an exam at 3 in the morning
    r.time = `${String(h).padStart(2, '0')}:${x[2] ?? '00'}`;
    cut(x.index, b + (part?.[0].length ?? 0));
    break;
  }

  const room = ROOM.exec(f) ?? HALL.exec(f);
  if (room) {
    const end = room.index + room[0].length;
    r.place = [ROOMS[room[1]], room[2] && raw.slice(end - room[2].length, end).toUpperCase()].filter(Boolean).join(' ');
    cut(room.index, end);
  }

  let said = '';
  for (const t of ORDER) {
    const { word: w, say = {} } = TYPES[t];
    for (const [re, name] of [...Object.entries(say), [w, '']]) {
      let x;
      while ((x = new RegExp(word(re)).exec(f))) {
        const nth = !r.to && ORDINAL.exec(f.slice(0, x.index));
        if (nth) {
          said ||= `${raw.slice(nth.index, nth.index + nth[0].length).trim()} ${name || TYPES[t].label.toLowerCase()}`;
          cut(nth.index, nth.index + nth[0].length);
        }
        if (r.type === null || r.type === t) said ||= name;
        cut(x.index, x.index + x[0].length);
        r.type ??= t;
      }
    }
    if (r.type) break;
  }
  if (r.type === 'prijava' || r.type === 'usmeni') { // "prijava ispita", "ispit usmeni"
    const x = new RegExp(word(TYPES.ispit.word)).exec(f);
    if (x) cut(x.index, x.index + x[0].length);
  }

  let words = raw.trim().split(/\s+/).map(w => w.replace(/^[,;:|–—-]+|[,;:|–—-]+$/g, '')).filter(w => w && !FILLER.test(fold(w)));
  words = words.map(w => w.replace(/^([A-ZČĆŠŽĐ\d]{2,})-(?:a|u|om|em|e|i)$/, '$1')); // OIS-a
  const iz = words.findIndex(w => fold(w) === 'iz');
  const trim = list => { while (list.length && LINK.test(fold(list[0]))) list.shift(); while (list.length && LINK.test(fold(list.at(-1)))) list.pop(); return list; };
  let subject = iz >= 0 ? trim(words.slice(iz + 1)) : trim(words);
  const before = iz >= 0 ? trim(words.slice(0, iz)) : [];
  const typed = subject.join(' ');
  const known = typed && subjects.find(s => stems(s) === stems(typed));
  if (!known && iz >= 0 && subject.length && !/predmet/.test(f)) subject = nominative(subject); // "iz predmeta Baze podataka" already is
  r.name = up([known || subject.join(' '), [...before, said].filter(Boolean).join(' ')].filter(Boolean).join(', '));
  r.type ??= 'ostalo';
  return r;
}

/* ---------- lists for friends ---------- */

const LABELS = Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [fold(t.label), k]));
const clean = s => s.replace(/[|\n\r`]/g, ' ').trim();

export function toText(events, periods = []) {
  const lines = [
    ...events.map(e => [`${dots(e.date)}${e.time ? ` u ${e.time}` : ''}`, TYPES[e.type].label, clean(e.name), clean(e.place ?? '')].join(' | ').replace(/[ |]+$/, '')
      + (e.topics ?? []).map(t => `\n   - ${clean(t.t)}`).join('')),
    ...periods.map(p => [`${dots(p.from)} - ${dots(p.to)}`, 'Rok', clean(p.name), p.reg ? `prijava do ${dots(p.reg)}` : ''].filter(Boolean).join(' | ')),
  ];
  return '```\n' + lines.join('\n') + '\n```';
}

// Every line that names a date becomes an event or a period; "- ..." lines under an event are its topics.
export function fromText(text, opts) {
  const events = [], periods = [];
  let last = null;
  for (const line of text.replace(/```/g, '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const topic = /^\s*[-•*]\s+(.+)/.exec(line);
    const f = fold(latin(line));
    const date = findDates(f, opts.now, false);
    if (!date) {
      if (topic && last) last.topics.push({ t: topic[1].trim(), d: false });
      else last = null;
      continue;
    }
    const cells = line.split('|').map(s => s.trim());
    if (date.to) {
      const reg = cells.length > 3 || /prijav/.test(f) ? findDate(fold(cells.slice(1).join(' ')), opts.now, false)?.day ?? '' : '';
      periods.push({ name: cells.length > 2 ? cells[2] : parse(cells[0], opts).name || 'Ispitni rok', from: date.day, to: date.to, reg });
      last = null;
      continue;
    }
    const p = parse(cells.length > 1 ? cells[0] : line.replace(/^\s*[-•*]\s+/, ''), opts);
    const strict = cells.length > 2 && LABELS[fold(cells[1])];
    last = { date: date.day, time: p.time, type: strict || p.type, name: strict ? cells[2] : p.name, place: strict ? cells[3] ?? '' : p.place, topics: [] };
    if (!strict && cells.length > 1) Object.assign(last, (({ type, name, time, place }) => ({ type, name, time, place }))(parse(line.replaceAll('|', ' '), opts)));
    if (last.name || last.type !== 'ostalo') events.push(last);
    else last = null;
  }
  return { events, periods };
}
