// node rokovnik/test/e2e.mjs   (about a minute; a screenshot of a failure lands in %TEMP%\rokovnik-pad.png)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sleep, start } from './drive.mjs';

let settings = null;
const b = await start({ port: 9391, app: path.join(import.meta.dirname, '../app'), origin: 'https://rokovnik.example', hostToo: { settings: () => settings, set: s => { settings = s; } } });
// the app lives on Tuesday, December 1, 2026, whatever day the test runs, and has a clipboard of its own
await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const R = Date; window.__now = R.UTC(2026, 11, 1, 9);
  window.Date = class extends R { constructor(...a) { super(...(a.length ? a : [window.__now + performance.now()])); } static now() { return window.__now + performance.now(); } };
  let clip = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { clip = t; }, readText: async () => clip } }); }` });

const done = name => console.log('ok  ' + name);
const store = e => b.ev(`import('/js/store.js').then(m => (${e}))`);
const events = () => store('m.S.data.events');
const at = async name => (await events()).find(e => e.name === name);
const text = sel => b.ev(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`);
const has = sel => b.ev(`!!document.querySelector(${JSON.stringify(sel)})`);
const type = async (t, enter = true) => { await b.press('#compose input'); await b.type(t); if (enter) { await b.key('Enter'); await sleep(250); } };
const view = async n => { await b.press(`.seg button:nth-child(${n})`); await sleep(250); };
const pressText = async (sel, t) => { // the element whose text starts with t
  const p = await b.ev(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.textContent.trim().startsWith(${JSON.stringify(t)})); el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await b.click(p.x, p.y);
  await sleep(200);
};
const disk = () => JSON.parse(fs.readFileSync(path.join(b.data, 'rokovnik.json'), 'utf8'));

try {
  await b.open();
  assert.match(await text('#head h1'), /Decembar 2026/);
  assert.match(await text('#side'), /Ovde će stajati/);

  // typing
  await type('29. decembar kolokvijum iz Algebre u 10h sala 102', false);
  assert.match(await text('.guess'), /Algebra\s+Utorak, 29\. decembar u 10:00, sala 102\s+28\s+dana/);
  await b.key('Enter');
  await sleep(700);
  const alg = await at('Algebra');
  assert.deepEqual([alg.date, alg.type, alg.time, alg.place], ['2026-12-29', 'kolokvijum', '10:00', 'sala 102']);
  assert.equal(disk().events.length, 1, 'odmah na disku');
  assert.match(await text('#side .hero'), /Sledeće\s+Algebra\s+Kolokvijum/);
  assert.match(await text('#offer'), /Da te podsećam/);
  await pressText('.toast button', 'Vrati');
  assert.equal((await events()).length, 0, 'Vrati brise upravo upisano');
  await b.synth('y', { ctrlKey: true });
  assert.equal((await events()).length, 1, 'Ctrl+Y vraca');
  await type('kolokvijum iz Fizike');
  assert.equal((await events()).length, 1, 'bez datuma se ne upisuje');
  assert.match(await text('.guess'), /Kad je to/);
  await b.key('Escape');
  assert.equal(await b.ev(`document.querySelector('#compose input').value`), '');
  await type('10.12. Fizika', false);
  await pressText('.guess .type', 'Test');
  await b.key('Enter');
  await sleep(250);
  assert.equal((await at('Fizika')).type, 'test', 'vrsta izabrana rukom');
  await b.ev('document.activeElement.blur()');
  await b.synth('x');
  assert.equal(await b.ev(`document.activeElement === document.querySelector('#compose input')`), true, 'kucanje bilo gde ide u polje');
  done('unos');

  // the offer turns the background part on
  await pressText('#offer button', 'Uključi');
  assert.deepEqual(JSON.parse(settings), { remind: true, widget: true, days: [7, 3, 1], asked: true });
  assert.equal(await text('#offer'), '');
  await b.press('.tools > .ib:last-child');
  await pressText('.ahead button', '14');
  await pressText('.ahead button', '3');
  assert.deepEqual(JSON.parse(settings).days, [14, 7, 1]);
  await pressText('.menu .item', 'Kartica');
  assert.equal(JSON.parse(settings).widget, false);
  await b.key('Escape');
  done('podsetnici i kartica');

  // the day window
  await b.press('[data-day="2026-12-17"]');
  await sleep(200);
  assert.match(await text('.day-pop'), /Četvrtak, 17\. decembar\s+za 16 dana/);
  await b.type('2. kolokvijum iz Programiranja u 9h');
  await b.key('Enter');
  await sleep(300);
  const prog = await at('Programiranje, 2. kolokvijum');
  assert.deepEqual([prog.date, prog.type, prog.time], ['2026-12-17', 'kolokvijum', '09:00']);
  assert.equal(await has('.day-pop'), false, 'prozorcic se zatvara');

  // dragging to another day
  const from = await b.rect('.cell[data-day="2026-12-17"] .pill'), to = await b.rect('.cell[data-day="2026-12-22"]');
  await b.drag([[from.cx, from.cy], [from.cx + 20, from.cy + 20], [to.cx, to.cy]], { step: 20 });
  await sleep(250);
  assert.equal((await at('Programiranje, 2. kolokvijum')).date, '2026-12-22');
  assert.equal(await has('.day-pop, .pill.ghost'), false);
  await pressText('.toast button', 'Vrati');
  assert.equal((await at('Programiranje, 2. kolokvijum')).date, '2026-12-17');
  done('dan i prevlacenje');

  // exam period with its registration
  await type('januarski rok 18.1. - 7.2.', false);
  await b.ev(`(() => { const i = document.querySelector('.guess .reg input'); i.value = '2027-01-10'; i.dispatchEvent(new Event('change')); })()`);
  await b.press('#compose input');
  await b.key('Enter');
  await sleep(300);
  const [rok] = await store('m.S.data.periods');
  assert.deepEqual([rok.name, rok.from, rok.to, rok.reg], ['Januarski rok', '2027-01-18', '2027-02-07', '2027-01-10']);
  assert.match(await text('#head h1'), /Januar 2027/);
  assert.equal(await b.ev(`document.querySelectorAll('.band').length`), 2, 'rok je obojen u obe nedelje januara');
  const reg = `.row[data-id="rok-${rok.id}"]`;
  assert.match(await text(reg), /Januarski rok\s+Prijava, ned 10\. jan 2027\.\s+40\s+dana/);
  await b.press(`${reg} .tile`);
  assert.equal((await store('m.S.data.periods'))[0].done, true);
  await b.press('.band');
  await sleep(250);
  assert.equal(await b.ev(`document.querySelector('dialog input[type=date]').value`), '2027-01-18');
  await b.key('Escape');
  done('ispitni rok');

  // details
  await pressText('.row .body', 'Algebra');
  await sleep(250);
  assert.match(await text('#head h1'), /Decembar/, 'kalendar ide na taj mesec');
  await b.press('#side .title');
  await b.key('End');
  await b.type(' 1');
  await b.press('.topic.new input');
  for (const t of ['Matrice', 'Determinante']) { await b.type(t); await b.key('Enter'); await sleep(80); }
  await b.ev(`(() => { const d = new DataTransfer(); d.setData('text/plain', '1. Redovi\\n- Integrali\\n'); document.querySelector('.topic.new input').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); })()`);
  await b.press('.topic:nth-child(2) .tickbox');
  assert.equal(await b.ev(`document.activeElement.className`), 'tickbox');
  let a = await at('Algebra 1');
  assert.deepEqual(a.topics, [{ t: 'Matrice', d: false }, { t: 'Determinante', d: true }, { t: 'Redovi', d: false }, { t: 'Integrali', d: false }]);
  assert.match(await text('#side'), /Gradivo\s+1 od 4, 25%/);
  await b.press('.topic:nth-child(1) input');
  await b.type('i ');
  await b.press('#side textarea');
  await b.type('digitron');
  await pressText('#side .type', 'Ispit');
  a = await at('Algebra 1');
  assert.deepEqual([a.note, a.type, a.topics[0].t.length], ['digitron', 'ispit', 9]);
  await b.ev(`(() => { const i = document.querySelector('#side input[type=date]'); i.value = '2027-01-20'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(300);
  assert.equal((await at('Algebra 1')).date, '2027-01-20');
  assert.match(await text('#head h1'), /Januar/);
  assert.equal(await has('.pill.sel'), true);
  for (let i = 0; i < 3; i++) await b.ev(`import('/js/store.js').then(m => m.undo())`);
  a = await at('Algebra 1');
  assert.deepEqual([a.date, a.type, a.note], ['2026-12-29', 'kolokvijum', ''], 'tri koraka unazad');
  assert.equal(await b.ev(`document.querySelector('#side textarea').value`), '', 'i polja se vrate');
  await b.press('.dhead .ib:last-child');
  assert.equal(await at('Algebra 1'), undefined);
  await pressText('.toast button', 'Vrati');
  assert.ok(await at('Algebra 1'));
  done('detalji i gradivo');

  // what has passed: points, grade, average
  await type('20.11. kolokvijum iz Matematike');
  assert.match(await text('#side'), /Čeka te\s+Matematika\s+Kolokvijum, pet 20\. nov\s+upiši rezultat/);
  await pressText('.row .body', 'Matematika');
  await b.press('.points input:nth-of-type(1)');
  for (const c of '34,5') await b.type(c); // letter by letter: the field must keep the focus
  await b.press('.points input:nth-of-type(2)');
  await b.type('40');
  await pressText('.gradepick button', '9');
  let m = await at('Matematika');
  assert.deepEqual([m.pts, m.max, m.grade], [34.5, 40, 9]);
  await b.press('.backto');
  await sleep(200);
  await type('25.11. usmeni iz Sociologije');
  await pressText('.row .body', 'Sociologija');
  await pressText('.gradepick button', '10');
  await view(3);
  assert.match(await text('.grades'), /9,50\s+prosek\s+2\s+položena predmeta/);
  assert.match(await text('.grades'), /Matematika\s+Kolokvijum\s+34,5 \/ 40, ocena 9\s+34,5\s*od 40/);
  await view(1);
  await b.press('.backto');
  await sleep(250);
  assert.match(await text('#side .past summary'), /Prošlo\s+2/);
  done('rezultati i prosek');

  // ticking off homework, a busy week
  await type('1.12. domaći iz Fizike');
  assert.match(await text('#side .hero'), /danas/);
  await pressText('.row .body', 'Fizika');
  await pressText('#side .finish', 'Označi');
  assert.equal((await events()).find(e => e.type === 'domaci').done, true);
  await b.press('.backto');
  await sleep(200);
  assert.match(await text('#side .hero'), /Fizika\s+Test/, 'gotovo vise nije sledece');
  await type('15.12. test iz Hemije');
  await type('16.12. test iz Biologije', false);
  assert.match(await text('.guess'), /Gužva: te nedelje već imaš 2 obaveze/);
  await b.key('Enter');
  await sleep(250);
  assert.match(await text('#side'), /Gužva od 14\. do 20\. decembra: 3 obaveze/);
  assert.equal(await b.ev(`document.querySelectorAll('.heat').length`), 1);
  done('gotovo i guzva');

  // half a year
  await view(2);
  assert.match(await text('#head h1'), /Decembar – maj 2026\/27\./);
  assert.equal(await b.ev(`document.querySelectorAll('.mini').length`), 6);
  assert.match(await b.ev(`document.querySelector('.dot[data-day="2026-12-29"]').dataset.tip`), /Kolokvijum, Algebra 1, u 10:00, sala 102/);
  await b.press('.dot[data-day="2027-04-30"]');
  await sleep(200);
  assert.match(await text('.day-pop'), /Petak, 30\. april 2027\.\s+za 150 dana · Veliki petak/);
  await b.key('Escape');
  await pressText('.mname', 'Februar');
  assert.match(await text('#head h1'), /Februar 2027/);
  await pressText('.nav .now', 'Danas');
  await b.key('PageDown');
  assert.match(await text('#head h1'), /Januar 2027/);
  await b.key('PageUp');
  done('semestar');

  // keyboard through the days
  await b.ev(`document.querySelector('.cell[tabindex="0"]').focus()`);
  for (const k of ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowUp']) await b.ev(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: '${k}', bubbles: true, cancelable: true }))`);
  assert.equal(await b.ev('document.activeElement.dataset.day'), '2026-11-25');
  assert.match(await text('#head h1'), /Novembar/);
  await b.key('Enter');
  await sleep(200);
  assert.equal(await has('.day-pop'), true);
  await b.key('Escape');
  await pressText('.nav .now', 'Danas');
  done('tastatura');

  // to a friend and back
  await b.press('.tools > .ib:last-child');
  await pressText('.menu .item', 'Kopiraj');
  await sleep(200);
  const sent = await b.ev('navigator.clipboard.readText()');
  assert.match(sent, /29\.12\.2026\. u 10:00 \| Kolokvijum \| Algebra 1 \| sala 102\n   - /);
  assert.match(sent, /18\.1\.2027\. - 7\.2\.2027\. \| Rok \| Januarski rok \| prijava do 10\.1\.2027\./);
  const mine = await store(`m.S.data.events.filter(e => e.date >= m.S.today && !e.done).map(e => [e.date, e.time, e.type, e.name, e.place, e.topics.length].join('|')).sort()`);
  await store('m.S.data.events.forEach(e => m.remove(e.id))');
  await store('m.S.data.periods.forEach(p => m.remove(p.id))');
  await b.ev('document.activeElement.blur()');
  await b.ev(`(() => { const d = new DataTransfer(); d.setData('text/plain', ${JSON.stringify(sent)}); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); })()`);
  await sleep(250);
  assert.equal(await b.ev(`document.querySelectorAll('.picks input:checked').length`), mine.length + 1);
  await pressText('dialog button', 'Dodaj');
  await sleep(300);
  assert.deepEqual(await store(`m.S.data.events.map(e => [e.date, e.time, e.type, e.name, e.place, e.topics.length].join('|')).sort()`), mine);
  await b.ev(`import('/js/menu.js').then(m => m.importText(${JSON.stringify(sent)}))`);
  await sleep(200);
  assert.equal(await b.ev(`document.querySelectorAll('.picks input:checked').length`), 0, 'sto vec imas nije izabrano');
  await b.key('Escape');
  await sleep(500);
  done('spisak za drugare');

  // saving: a full disk, a damaged file
  b.failWrites = true;
  await type('3.12. test iz Istorije');
  await sleep(700);
  assert.match(await text('#toasts'), /Čuvanje nije uspelo/);
  b.failWrites = false;
  await sleep(2600);
  assert.ok(disk().events.some(e => e.name === 'Istorija'));
  assert.doesNotMatch(await text('#toasts'), /Čuvanje nije uspelo/);
  await b.open();
  const count = (await events()).length;
  fs.writeFileSync(path.join(b.data, 'rokovnik.json'), '{"events": [{"id"');
  await b.open();
  assert.equal((await events()).length, count, 'iz rezerve');
  assert.match(await text('#toasts'), /bio oštećen/);
  assert.equal(fs.readdirSync(b.data).filter(f => f.startsWith('rokovnik-ostecen')).length, 1, 'osteceni fajl je sacuvan');
  done('cuvanje');

  // dark theme, past midnight
  await b.press('.tools > .ib:nth-last-child(2)');
  assert.equal(await b.ev('document.documentElement.dataset.theme'), 'dark');
  const before = +(await text('.row[data-id] .end.days b'));
  await b.ev('window.__now += 864e5');
  await sleep(16000);
  assert.equal(await store('m.S.today'), '2026-12-02');
  assert.equal(await b.ev(`document.querySelector('.cell.today').dataset.day`), '2026-12-02');
  assert.match(await text('#side .hero'), /Istorija/);
  assert.equal(before, 2);
  assert.match(await text('.row .end'), /sutra/);
  done('ponoc');

  assert.deepEqual(b.errors, []);
  console.log('SVE PROLAZI');
} catch (e) {
  await b.shot(path.join(os.tmpdir(), 'rokovnik-pad.png'));
  console.log(b.errors.join('\n'));
  console.log(e);
  process.exitCode = 1;
}
await b.stop();
