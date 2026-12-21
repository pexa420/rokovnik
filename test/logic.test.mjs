// node --test rokovnik/test/logic.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { dan, duties, holiday, long, short, span, when } from '../app/js/dates.js';
import { fromText, parse, toText } from '../app/js/parse.js';

const now = '2026-11-30'; // a Monday
const read = (text, o = {}) => parse(text, { now, ...o });
const is = (text, date, type, name, more = {}, o) => {
  const p = read(text, o);
  assert.deepEqual({ date: p.date, type: p.type, name: p.name, time: p.time, place: p.place, to: p.to },
    { date, type, name, time: '', place: '', to: null, ...more }, text);
};

test('datum na razne nacine', () => {
  is('29. decembar kolokvijum iz Algebre', '2026-12-29', 'kolokvijum', 'Algebra');
  is('29 decembra imam kolokvijum iz algebre', '2026-12-29', 'kolokvijum', 'Algebra');
  is('imam 29.decembra nešto', '2026-12-29', 'ostalo', 'Nešto');
  is('29-og decembra test Fizika', '2026-12-29', 'test', 'Fizika');
  is('29og dec test Fizika', '2026-12-29', 'test', 'Fizika');
  is('29.12. ispit OIS', '2026-12-29', 'ispit', 'OIS');
  is('29.12 ispit OIS', '2026-12-29', 'ispit', 'OIS');
  is('29/12 ispit OIS', '2026-12-29', 'ispit', 'OIS');
  is('29. 12. 2026. ispit OIS', '2026-12-29', 'ispit', 'OIS');
  is('29.12.26 ispit OIS', '2026-12-29', 'ispit', 'OIS');
  is('2026-12-29 ispit OIS', '2026-12-29', 'ispit', 'OIS');
  is('ispit OIS 15. januar 2028.', '2028-01-15', 'ispit', 'OIS');
  is('15.1. ispit OIS', '2027-01-15', 'ispit', 'OIS');
  is('20.11. kolokvijum Fizika', '2026-11-20', 'kolokvijum', 'Fizika'); // just passed: for the result
  is('1.9. ispit Fizika', '2027-09-01', 'ispit', 'Fizika');
  is('15. kolokvijum Fizika', '2026-12-15', 'kolokvijum', 'Fizika');
  is('31. test Fizika', '2026-12-31', 'test', 'Fizika');
  is('29. decembar 2026. godine ispit OIS', '2026-12-29', 'ispit', 'OIS');
  is('Algebra 1 - 29.12.', '2026-12-29', 'ostalo', 'Algebra 1');
  is('Kolokvijum - Algebra - 29.12.2026 - 10:00', '2026-12-29', 'kolokvijum', 'Algebra', { time: '10:00' });
  is('test poglavlje 3.2 Fizika 10.12.', '2026-12-10', 'test', 'Poglavlje 3.2 Fizika');
  is('3.12. 14:15 test fizika', '2026-12-03', 'test', 'Fizika', { time: '14:15' });
  is('u četvrtak 3.12. u 14:15 test iz Fizike, amfiteatar A2', '2026-12-03', 'test', 'Fizika', { time: '14:15', place: 'amfiteatar A2' });
  assert.equal(read('31.2. test').date, null);
  assert.equal(read('kolokvijum Algebra 1').date, null);
  assert.equal(read('29.02. test').date, null);
});

test('danas, sutra, dani u nedelji, za koliko dana', () => {
  is('sutra test fizika', '2026-12-01', 'test', 'Fizika');
  is('test fizika prekosutra', '2026-12-02', 'test', 'Fizika');
  is('u petak domaći Programiranje 2', '2026-12-04', 'domaci', 'Programiranje 2');
  is('petak domaći Programiranje 2', '2026-12-04', 'domaci', 'Programiranje 2');
  is('u ponedeljak test Fizika', '2026-12-07', 'test', 'Fizika');
  is('sledeći petak test Fizika', '2026-12-11', 'test', 'Fizika');
  is('u sledeću sredu test Fizika', '2026-12-09', 'test', 'Fizika');
  is('ovaj petak test Fizika', '2026-12-04', 'test', 'Fizika');
  is('sledeće nedelje u petak test Fizika', '2026-12-11', 'test', 'Fizika');
  is('u petak sledeće nedelje test Fizika', '2026-12-11', 'test', 'Fizika');
  is('domaći za nedelju Fizika', '2026-12-06', 'domaci', 'Fizika');
  is('za 10 dana ispit OIS', '2026-12-10', 'ispit', 'OIS');
  is('za nedelju dana ispit OIS', '2026-12-07', 'ispit', 'OIS');
  is('za dve nedelje ispit OIS', '2026-12-14', 'ispit', 'OIS');
  is('kroz mesec dana ispit OIS', '2026-12-30', 'ispit', 'OIS');
  is('ponedeljak, 7. decembar, test Fizika', '2026-12-07', 'test', 'Fizika');
  assert.equal(parse('za mesec dana ispit', { now: '2027-01-31' }).date, '2027-02-28');
});

test('vreme i mesto', () => {
  is('29. decembar kolokvijum iz Algebre u 10h sala 102', '2026-12-29', 'kolokvijum', 'Algebra', { time: '10:00', place: 'sala 102' });
  is('29.12. kolokvijum Algebra u 10', '2026-12-29', 'kolokvijum', 'Algebra', { time: '10:00' });
  is('29.12. kolokvijum Algebra 10:30', '2026-12-29', 'kolokvijum', 'Algebra', { time: '10:30' });
  is('29.12. 10h kolokvijum Algebra', '2026-12-29', 'kolokvijum', 'Algebra', { time: '10:00' });
  is('29.12. u 10.30 kolokvijum Algebra', '2026-12-29', 'kolokvijum', 'Algebra', { time: '10:30' });
  is('kolokvijum Algebra u 10.10 29.12.', '2026-12-29', 'kolokvijum', 'Algebra', { time: '10:10' });
  is('29.12. 18.15h kolokvijum Algebra u amfiteatru A1', '2026-12-29', 'kolokvijum', 'Algebra', { time: '18:15', place: 'amfiteatar A1' });
  is('29.12. test Fizika u 3 popodne u učionici 5a', '2026-12-29', 'test', 'Fizika', { time: '15:00', place: 'učionica 5A' });
  is('8.12. vežbe Fizika u 8:15 amf A1', '2026-12-08', 'vezbe', 'Fizika', { time: '08:15', place: 'amfiteatar A1' });
  is('8.12. vežbe Fizika lab 3', '2026-12-08', 'vezbe', 'Fizika', { place: 'laboratorija 3' });
  is('8.12. lab vežbe Fizika', '2026-12-08', 'vezbe', 'Fizika');
  is('8.12. salata 5', '2026-12-08', 'ostalo', 'Salata 5');
  is('29.12. test Fizika u 6 ujutru', '2026-12-29', 'test', 'Fizika', { time: '06:00' });
  is('29.12. test Fizika u 5', '2026-12-29', 'test', 'Fizika', { time: '17:00' });
  is('29.12. test Fizika u 8', '2026-12-29', 'test', 'Fizika', { time: '08:00' });
  is('29.12. 10-12h test Fizika', '2026-12-29', 'test', 'Fizika', { time: '10:00' });
  is('29.12. od 10 do 12 test Fizika', '2026-12-29', 'test', 'Fizika', { time: '10:00' });
  is('29.12. test Algebra 2 u 9 casova', '2026-12-29', 'test', 'Algebra 2', { time: '09:00' });
});

test('vrste i nazivi', () => {
  is('15.1. usmeni iz Engleskog', '2027-01-15', 'usmeni', 'Engleski');
  is('15.1. usmeni ispit iz Engleskog jezika', '2027-01-15', 'usmeni', 'Engleski jezik');
  is('15.1. ispit usmeni OIS', '2027-01-15', 'usmeni', 'OIS');
  is('15.1. prijava ispita', '2027-01-15', 'prijava', '');
  is('15.1. 2. kolokvijum iz Algebre', '2027-01-15', 'kolokvijum', 'Algebra, 2. kolokvijum');
  is('drugi kolokvijum Fizika 15.1.', '2027-01-15', 'kolokvijum', 'Fizika, drugi kolokvijum');
  is('15.1. kolok Fizika', '2027-01-15', 'kolokvijum', 'Fizika');
  is('15.1. fizika kol', '2027-01-15', 'kolokvijum', 'Fizika');
  is('imam test iz OIS-a 5. januara', '2027-01-05', 'test', 'OIS');
  is('15.1. ispit', '2027-01-15', 'ispit', '');
  is('15.1. domaći zadatak iz Fizike', '2027-01-15', 'domaci', 'Fizika');
  is('15.1. odbrana projekta Baze podataka', '2027-01-15', 'projekat', 'Baze podataka, odbrana');
  is('15.1. predaja projekta iz predmeta Baze podataka', '2027-01-15', 'projekat', 'Baze podataka, predaja');
  is('15.1. seminarski rad iz Sociologije', '2027-01-15', 'projekat', 'Sociologija, seminarski');
  is('15.1. ispit Testiranje softvera', '2027-01-15', 'ispit', 'Testiranje softvera');
  is('15.1. ispit Projektovanje sistema', '2027-01-15', 'ispit', 'Projektovanje sistema');
  is('15.1. ispit iz Programiranja', '2027-01-15', 'ispit', 'Programiranje');
  is('15.1. ispit iz Diskretne matematike', '2027-01-15', 'ispit', 'Diskretna matematika');
  is('15.1. ispit iz Teorije verovatnoće', '2027-01-15', 'ispit', 'Teorija verovatnoće');
  is('15.1. ispit iz Marketinga', '2027-01-15', 'ispit', 'Marketing');
  is('15.1. ispit iz Računarstva', '2027-01-15', 'ispit', 'Računarstvo');
  is('15.1. ispit iz Elektronike', '2027-01-15', 'ispit', 'Elektronika');
  is('29. децембар колоквијум из Алгебре', '2026-12-29', 'kolokvijum', 'Algebra');
  is('29. decembar', '2026-12-29', 'ostalo', '');
});

test('poznati predmeti se prepoznaju u svakom obliku', () => {
  const o = { subjects: ['Algebra 1', 'Osnovi informacionih sistema', 'Engleski jezik', 'Programiranje 2'] };
  is('29.12. kolokvijum iz algebre 1', '2026-12-29', 'kolokvijum', 'Algebra 1', {}, o);
  is('29.12. ispit iz osnova informacionih sistema', '2026-12-29', 'ispit', 'Osnovi informacionih sistema', {}, o);
  is('29.12. usmeni iz engleskog jezika', '2026-12-29', 'usmeni', 'Engleski jezik', {}, o);
  is('29.12. domaći programiranje 2', '2026-12-29', 'domaci', 'Programiranje 2', {}, o);
  is('29.12. kolokvijum iz algebre', '2026-12-29', 'kolokvijum', 'Algebra', {}, o);
});

test('unos na izabrani dan', () => {
  const o = { date: '2026-12-24' };
  is('2. kolokvijum iz Fizike', '2026-12-24', 'kolokvijum', 'Fizika, 2. kolokvijum', {}, o);
  is('test fizika u 10h', '2026-12-24', 'test', 'Fizika', { time: '10:00' }, o);
  is('29.12. test fizika', '2026-12-29', 'test', 'Fizika', {}, o);
});

test('rokovi', () => {
  is('januarski rok 18.1. - 7.2.', '2027-01-18', 'ostalo', 'Januarski rok', { to: '2027-02-07' });
  is('januarski rok od 18. januara do 7. februara', '2027-01-18', 'ostalo', 'Januarski rok', { to: '2027-02-07' });
  is('januarski rok 18. do 25. januara', '2027-01-18', 'ostalo', 'Januarski rok', { to: '2027-01-25' });
  is('raspust 28.12-5.1.', '2026-12-28', 'ostalo', 'Raspust', { to: '2027-01-05' });
  is('kolokvijumska nedelja 7-12.12.', '2026-12-07', 'ostalo', 'Kolokvijumska nedelja', { to: '2026-12-12' });
  is('rok od 18 do 25. januara', '2027-01-18', 'ostalo', 'Rok', { to: '2027-01-25' });
  is('domaći iz Fizike do 15.12.', '2026-12-15', 'domaci', 'Fizika');
});

test('spisak za drugare ide u krug', () => {
  const events = [
    { date: '2026-12-29', time: '10:00', type: 'kolokvijum', name: 'Algebra 1', place: 'sala 102', topics: [{ t: 'Integrali', d: true }, { t: 'Redovi 1-5', d: false }] },
    { date: '2027-01-15', time: '', type: 'ispit', name: 'Osnovi informacionih sistema', place: '', topics: [] },
    { date: '2027-01-16', time: '', type: 'domaci', name: 'Fizika', place: 'kabinet 3', topics: [] },
  ];
  const periods = [{ name: 'Januarski rok', from: '2027-01-18', to: '2027-02-07', reg: '2027-01-10' }, { name: 'Raspust', from: '2026-12-31', to: '2027-01-11', reg: '' }];
  const back = fromText(toText(events, periods), { now });
  assert.deepEqual(back.events, events.map(e => ({ ...e, topics: e.topics.map(t => ({ ...t, d: false })) })));
  assert.deepEqual(back.periods, periods);
  // and pasted chat, without our format
  const chat = fromText('e ljudi raspored\n15.1. ispit iz Fizike u 9h sala 203\n - Optika\nnema veze\n- sutra test Algebra\nsrecno!', { now });
  assert.deepEqual(chat.events.map(e => [e.date, e.type, e.name, e.time, e.place, e.topics.length]),
    [['2027-01-15', 'ispit', 'Fizika', '09:00', 'sala 203', 1], ['2026-12-01', 'test', 'Algebra', '', '', 0]]);
});

test('praznici', () => {
  assert.equal(holiday('2026-04-12'), 'Vaskrs');
  assert.equal(holiday('2027-05-02'), 'Vaskrs');
  assert.equal(holiday('2027-04-30'), 'Veliki petak');
  assert.equal(holiday('2027-05-04'), 'Neradan dan'); // as in 2021: May 2 is a Sunday and Monday is Easter Monday
  assert.equal(holiday('2026-02-17'), 'Neradan dan');
  assert.equal(holiday('2027-01-07'), 'Božić');
  assert.equal(holiday('2027-01-03'), undefined);
});

test('srpski', () => {
  assert.deepEqual([1, 2, 5, 11, 12, 21, 22, 31, 101, 111].map(dan), ['dan', 'dana', 'dana', 'dana', 'dana', 'dan', 'dana', 'dan', 'dan', 'dana']);
  assert.deepEqual([1, 3, 5, 12, 21, 23].map(duties), ['1 obaveza', '3 obaveze', '5 obaveza', '12 obaveza', '21 obaveza', '23 obaveze']);
  assert.deepEqual([0, 1, 2, 21, -1, -5].map(when), ['danas', 'sutra', 'za 2 dana', 'za 21 dan', 'juče', 'pre 5 dana']);
  assert.equal(long('2026-12-29', now), 'utorak, 29. decembar');
  assert.equal(short('2027-01-15', now), 'pet 15. jan 2027.');
  assert.equal(span('2026-12-28', '2027-01-03'), 'od 28. decembra do 3. januara');
});
