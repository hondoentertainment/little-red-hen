// Dates, listings and calendar files. No page access here, so it can all be tested in Node.
import { ADDRESS, HOURS, TIME_ZONE, WEEKLY } from './venue.js';

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Calendar dates are "YYYY-MM-DD" strings, handled in UTC so no visitor's time zone can shift them. */
const toDate = (day) => new Date(`${day}T00:00:00Z`);
const toDay = (date) => date.toISOString().slice(0, 10);

export function addDays(day, count) {
  const date = toDate(day);
  date.setUTCDate(date.getUTCDate() + count);
  return toDay(date);
}
export const weekdayIndex = (day) => toDate(day).getUTCDay();
export const weekdayOf = (day) => WEEKDAYS[weekdayIndex(day)];
export const monthOf = (day) => MONTHS[toDate(day).getUTCMonth()];
export const dayNumber = (day) => String(toDate(day).getUTCDate());
export const shortDate = (day) => `${monthOf(day)} ${dayNumber(day)}`;
export const longDate = (day) => `${weekdayOf(day)}, ${shortDate(day)}, ${day.slice(0, 4)}`;
/** Monday of the week that holds `day`. */
export const weekStart = (day) => addDays(day, -((weekdayIndex(day) + 6) % 7));

/** The date and decimal hour in Seattle, wherever the visitor is. */
export function seattleNow(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return { today: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) + Number(parts.minute) / 60 };
}

const clock = (hour) => {
  const h = Math.floor(hour) % 24;
  if (h === 0 && hour % 1 === 0) return 'midnight';
  const minutes = hour % 1 ? `:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}` : '';
  return `${h % 12 || 12}${minutes} ${h < 12 ? 'AM' : 'PM'}`;
};

export function openStatus({ today, hour }) {
  const index = weekdayIndex(today);
  const lastNight = HOURS[(index + 6) % 7];
  if (hour + 24 < lastNight.closes) return { open: true, text: `Open now until ${clock(lastNight.closes)}` };
  const { opens, closes } = HOURS[index];
  if (hour >= opens) return { open: true, text: `Open now until ${clock(closes)}` };
  return { open: false, text: `Opens today at ${clock(opens)}` };
}

/** Until the clock passes closing, last night is still "tonight". */
export function barDay({ today, hour }) {
  const yesterday = addDays(today, -1);
  return hour + 24 < HOURS[weekdayIndex(yesterday)].closes ? yesterday : today;
}

const cleanBadge = (type) => (type === 'gold' ? 'gold' : 'special');

/** One entry per night from `from`: booked shows where there are any, otherwise the weekly regular. */
export function buildListings({ shows = [], weekly = WEEKLY, from, days = 21 }) {
  const until = addDays(from, days);
  const booked = shows
    .filter((show) => /^\d{4}-\d{2}-\d{2}$/.test(show.date) && show.date >= from)
    .map((show) => ({
      id: `show-${show.id}`,
      date: show.date,
      name: show.bandName || 'To be announced',
      time: show.time || '',
      cover: show.cover || '',
      badge: show.badge || '',
      badgeType: cleanBadge(show.badgeType),
      starts: '',
      regular: false,
    }));
  const taken = new Set(booked.map(({ date }) => date));
  const regulars = [];
  for (let date = from; date < until; date = addDays(date, 1)) {
    if (taken.has(date)) continue;
    weekly
      .filter((event) => event.day === weekdayOf(date))
      .forEach((event, i) =>
        regulars.push({
          id: `weekly-${date}-${i}`, date, name: event.name, time: event.time, cover: event.tag || '',
          badge: '', badgeType: 'special', starts: event.starts || '', regular: true,
        }),
      );
  }
  return [...booked, ...regulars].sort((a, b) => a.date.localeCompare(b.date));
}

export function filterListings(listings, { filter = 'all', query = '', today }) {
  const words = query.trim().toLowerCase();
  const thisWeek = weekStart(today);
  return listings.filter((entry) => {
    if (filter === 'tonight' && entry.date !== today) return false;
    if (filter === 'week' && weekStart(entry.date) !== thisWeek) return false;
    if (filter === 'month' && entry.date.slice(0, 7) !== today.slice(0, 7)) return false;
    return !words || `${entry.name} ${entry.time}`.toLowerCase().includes(words);
  });
}

export function groupByWeek(listings, today) {
  const groups = new Map();
  for (const entry of listings) {
    const key = weekStart(entry.date);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  const current = weekStart(today);
  return [...groups].map(([key, entries]) => ({
    label:
      key === current ? 'This Week' : key === addDays(current, 7) ? 'Next Week' : `${shortDate(key)} – ${shortDate(addDays(key, 6))}`,
    entries,
  }));
}

export const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** The first clock time, other than when the cover charge starts, in text such as "5–7 PM" or "Doors 7:30 PM", as "HH:MM". Empty when there is none. */
export function startOf(text) {
  const match = /(\d{1,2})(?::(\d{2}))?\s*(?:[–-]\s*(\d{1,2})(?::\d{2})?\s*)?(AM|PM)\b/i.exec(
    String(text ?? '').replace(/\bcover (from|after|starts)\b[^•]*/gi, ''),
  );
  if (!match || match[1] < 1 || match[1] > 12) return '';
  const [, hour, minutes = '00', endHour, half] = match;
  let afternoon = half.toUpperCase() === 'PM';
  // In "11–1 AM" the AM belongs to the end; the start is on the other side of twelve.
  if (endHour && Number(hour) % 12 > Number(endHour) % 12) afternoon = !afternoon;
  return `${String((Number(hour) % 12) + (afternoon ? 12 : 0)).padStart(2, '0')}:${minutes}`;
}

const icsText = (value) => value.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

const calendar = (events, extra = []) =>
  [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Little Red Hen//Nights//EN', ...extra,
    'BEGIN:VTIMEZONE', `TZID:${TIME_ZONE}`,
    'BEGIN:DAYLIGHT', 'DTSTART:20070311T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'TZOFFSETFROM:-0800', 'TZOFFSETTO:-0700', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'DTSTART:20071104T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'TZOFFSETFROM:-0700', 'TZOFFSETTO:-0800', 'END:STANDARD',
    'END:VTIMEZONE', ...events.flat(), 'END:VCALENDAR', '',
  ].join('\r\n');

const calendarEvent = (entry, stamp, extra = []) => {
  const day = entry.date.replaceAll('-', '');
  const start = entry.starts
    ? [`DTSTART;TZID=${TIME_ZONE}:${day}T${entry.starts.replace(':', '')}00`, 'DURATION:PT3H']
    : [`DTSTART;VALUE=DATE:${day}`];
  return [
    'BEGIN:VEVENT', `UID:${entry.id}@little-red-hen`,
    `DTSTAMP:${stamp.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    ...start, ...extra,
    `SUMMARY:${icsText(`${entry.name} at The Little Red Hen`)}`,
    `DESCRIPTION:${icsText([entry.time, entry.cover].filter(Boolean).join(' • '))}`,
    `LOCATION:${icsText(ADDRESS)}`,
    'END:VEVENT',
  ];
};

/** A calendar file: timed when the start is known, otherwise an all-day entry. */
export const toIcs = (entry, stamp = new Date()) => calendar([calendarEvent(entry, stamp)]);

/** Every weekly regular, repeating, as one calendar people can subscribe to. `npm run calendar` writes it to weekly.ics. */
export function weeklyIcs(weekly = WEEKLY) {
  const monday = '2026-12-28'; // any past Monday: each night repeats from there
  const events = weekly.map((event) => {
    const offset = (WEEKDAYS.indexOf(event.day) + 6) % 7;
    return calendarEvent(
      { ...event, id: `every-${event.day.toLowerCase()}`, date: addDays(monday, offset), time: `${event.time}. Holidays can change it, so call ahead.` },
      new Date(`${monday}T00:00:00Z`), ['RRULE:FREQ=WEEKLY'],
    );
  });
  return calendar(events, ['X-WR-CALNAME:The Little Red Hen', 'REFRESH-INTERVAL;VALUE=DURATION:P1D']);
}
