// Days are 'YYYY-MM-DD' strings. Arithmetic goes through whole UTC days, so clock changes never matter.
export const num = k => Date.parse(k) / 864e5;
export const day = n => new Date(n * 864e5).toISOString().slice(0, 10);
export const key = (y, m, d) => day(Date.UTC(y, m, d) / 864e5); // months from 0, overflow rolls over
export const today = () => { const t = new Date(); return key(t.getFullYear(), t.getMonth(), t.getDate()); };
export const parts = k => k.split('-').map((v, i) => v - (i === 1)); // [year, month from 0, day]
export const add = (k, n) => day(num(k) + n);
export const addMonths = (k, n) => { const [y, m] = parts(k); return key(y, m + n, 1); };
export const dow = k => (num(k) + 3) % 7; // Monday = 0
export const monday = k => add(k, -dow(k));
export const left = (k, from) => num(k) - num(from);
export const valid = (y, m, d) => { const k = key(y, m, d), p = parts(k); return y >= 2000 && y < 2100 && p[1] === m && p[2] === d ? k : null; };
export const RANGE = { min: '2000-01-01', max: '2099-12-31' }; // for date fields, where a half-typed year reads as 0002

export const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'];
const OF = ['januara', 'februara', 'marta', 'aprila', 'maja', 'juna', 'jula', 'avgusta', 'septembra', 'oktobra', 'novembra', 'decembra'];
export const DAYS = ['ponedeljak', 'utorak', 'sreda', 'četvrtak', 'petak', 'subota', 'nedelja'];
export const DAYS3 = DAYS.map(d => d.slice(0, 3));
export const up = s => s.charAt(0).toUpperCase() + s.slice(1);

export const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
};
export const count = (n, one, few, many) => `${n} ${plural(n, one, few, many)}`;
export const dan = n => plural(n, 'dan', 'dana', 'dana');
export const duties = n => count(n, 'obaveza', 'obaveze', 'obaveza');
export const when = n => (n === 0 ? 'danas' : n === 1 ? 'sutra' : n === -1 ? 'juče' : n > 0 ? `za ${n} ${dan(n)}` : `pre ${-n} ${dan(-n)}`);

const year = (k, now) => (k.slice(0, 4) === now.slice(0, 4) ? '' : ` ${k.slice(0, 4)}.`);
export const long = (k, now) => { const [, m, d] = parts(k); return `${DAYS[dow(k)]}, ${d}. ${MONTHS[m]}${year(k, now)}`; };
export const short = (k, now) => { const [, m, d] = parts(k); return `${DAYS3[dow(k)]} ${d}. ${MONTHS[m].slice(0, 3)}${year(k, now)}`; };
export const span = (a, b) => { // od 14. do 20. decembra
  const [, m, d] = parts(a), [, m2, d2] = parts(b);
  return m === m2 ? `od ${d}. do ${d2}. ${OF[m]}` : `od ${d}. ${OF[m]} do ${d2}. ${OF[m2]}`;
};
export const dots = k => { const [y, m, d] = parts(k); return `${d}.${m + 1}.${y}.`; };

/* ---------- public holidays in Serbia ---------- */

const cache = {};
export function holidays(y) {
  if (cache[y]) return cache[y];
  const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7, s = d + e + 114;
  const easter = key(y, Math.floor(s / 31) - 1, s % 31 + 14); // Julian calendar, 13 days behind until 2099
  const state = { [key(y, 0, 1)]: 'Nova godina', [key(y, 0, 2)]: 'Nova godina', [key(y, 1, 15)]: 'Dan državnosti', [key(y, 1, 16)]: 'Dan državnosti',
    [key(y, 4, 1)]: 'Praznik rada', [key(y, 4, 2)]: 'Praznik rada', [key(y, 10, 11)]: 'Dan primirja' };
  const all = { ...state, [key(y, 0, 7)]: 'Božić', [key(y, 0, 27)]: 'Savindan', [add(easter, -2)]: 'Veliki petak', [add(easter, -1)]: 'Velika subota',
    [easter]: 'Vaskrs', [add(easter, 1)]: 'Vaskršnji ponedeljak' };
  for (const k of Object.keys(state)) { // a state holiday on a Sunday also takes the first working day after it
    if (dow(k) !== 6) continue;
    let n = add(k, 1);
    while (all[n] || dow(n) > 4) n = add(n, 1);
    all[n] = 'Neradan dan';
  }
  return (cache[y] = all);
}
export const holiday = k => holidays(+k.slice(0, 4))[k];
