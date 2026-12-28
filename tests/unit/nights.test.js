import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  addDays, barDay, buildListings, escapeHtml, filterListings, groupByWeek, openStatus, seattleNow, toIcs, weekStart,
} from '../../js/nights.js';
import { WEEKLY } from '../../js/venue.js';

const MONDAY = '2026-12-28';

test('dates do not depend on the visitor time zone', () => {
  assert.deepEqual(seattleNow(new Date('2026-12-28T06:30:00Z')), { today: '2026-12-27', hour: 22.5 });
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-13', 2), '2027-03-15'); // across the clock change
  assert.equal(weekStart('2027-01-03'), MONDAY); // Sunday belongs to the week before
});

test('open status covers after midnight', () => {
  assert.deepEqual(openStatus({ today: MONDAY, hour: 12 }), { open: false, text: 'Opens today at 3 PM' });
  assert.deepEqual(openStatus({ today: MONDAY, hour: 20 }), { open: true, text: 'Open now until midnight' });
  assert.equal(openStatus({ today: MONDAY, hour: 0.5 }).open, false); // Sunday closes at midnight
  assert.equal(openStatus({ today: '2026-12-31', hour: 1 }).text, 'Open now until 1:30 AM');
  assert.equal(openStatus({ today: '2027-01-02', hour: 1.9 }).text, 'Open now until 2 AM');
});

test('last night stays "tonight" until closing', () => {
  assert.equal(barDay({ today: '2027-01-02', hour: 1 }), '2027-01-01');
  assert.equal(barDay({ today: '2027-01-02', hour: 3 }), '2027-01-02');
});

test('every night has a listing, and a booked show replaces the regular one', () => {
  const plain = buildListings({ from: MONDAY, days: 7 });
  assert.equal(plain.length, 7);
  const listings = buildListings({
    from: MONDAY, days: 7,
    shows: [
      { id: 'a', date: '2027-01-01', bandName: 'Test Band' },
      { id: 'old', date: '2026-02-05', bandName: 'Past Band' },
      { id: 'bad', date: 'soon' },
    ],
  });
  assert.equal(listings.length, 7);
  assert.equal(listings.find(({ date }) => date === '2027-01-01').name, 'Test Band');
  assert.ok(!listings.some(({ name }) => name === 'Past Band'));
});

test('filters by night, week, month and words', () => {
  const listings = buildListings({ from: MONDAY, days: 14 });
  const count = (options) => filterListings(listings, { today: MONDAY, ...options }).length;
  assert.equal(count({ filter: 'tonight' }), 1);
  assert.equal(count({ filter: 'week' }), 7);
  assert.equal(count({ filter: 'month' }), 4);
  assert.equal(count({ query: ' KARAOKE ' }), 2);
  assert.deepEqual(groupByWeek(listings, MONDAY).map(({ label }) => label), ['This Week', 'Next Week']);
});

test('text from the database cannot add markup', () => {
  assert.equal(escapeHtml('<img src=x onerror="a">'), '&lt;img src=x onerror=&quot;a&quot;&gt;');
});

test('calendar files are timed when the start is known and all-day when not', () => {
  const entry = { id: '1', date: MONDAY, name: 'Jam, etc; more', time: '', cover: '', starts: '19:30' };
  const ics = toIcs(entry);
  assert.match(ics, /DTSTART;TZID=America\/Los_Angeles:20261228T193000\r\n/);
  assert.match(ics, /SUMMARY:Jam\\, etc\\; more at/);
  assert.match(toIcs({ ...entry, starts: '' }), /DTSTART;VALUE=DATE:20261228/);
});

test('the page HTML shows the same weekly schedule as venue.js', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  for (const { name, time } of WEEKLY) {
    assert.ok(html.includes(escapeHtml(name)), name);
    assert.ok(html.includes(escapeHtml(time)), time);
  }
});
