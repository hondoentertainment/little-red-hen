// Draws the listings on the public page.
import {
  barDay, buildListings, dayNumber, escapeHtml, filterListings, groupByWeek, longDate, monthOf, openStatus,
  seattleNow, shortDate, toIcs, weekdayOf,
} from './nights.js';
import { WEEKLY } from './venue.js';
import { isConfigured, openStore } from './store.js';
import { applyRevealAnimations } from './site.js';

const $ = (selector) => document.querySelector(selector);
const now = seattleNow();
const today = barDay(now);
const filters = { filter: 'all', query: '', today };
let listings = [];
let opener = null;
let calendarUrl = '';

const badge = (entry, base) => {
  if (entry.date === today) return `<span class="${base} ${base}--tonight">Tonight</span>`;
  return entry.badge ? `<span class="${base} ${base}--${entry.badgeType}">${escapeHtml(entry.badge)}</span>` : '';
};

const heroCard = (entry) => `
  <button type="button" data-night="${escapeHtml(entry.id)}" class="hero-show ${entry.date === today ? 'hero-show--tonight' : entry.badge ? 'hero-show--special' : ''}">
    ${badge(entry, 'hero-show-badge')}
    <span class="hero-show-date">
      <span class="hero-show-weekday">${weekdayOf(entry.date)}</span>
      <span class="hero-show-daynum">${shortDate(entry.date)}</span>
    </span>
    <span class="hero-show-name">${escapeHtml(entry.name)}</span>
    <span class="hero-show-meta">${escapeHtml([entry.time, entry.cover].filter(Boolean).join(' • '))}</span>
  </button>`;

const showCard = (entry) => `
  <button type="button" data-night="${escapeHtml(entry.id)}" class="show-card ${entry.date === today ? 'show-card--tonight' : entry.badge ? 'show-card--valentine' : ''}">
    <span class="show-date">
      <span class="show-date-day">${dayNumber(entry.date)}</span>
      <span class="show-date-month">${monthOf(entry.date)}</span>
      <span class="show-date-weekday">${weekdayOf(entry.date)}</span>
    </span>
    <span class="show-info">
      ${badge(entry, 'show-badge')}
      <span class="show-name">${escapeHtml(entry.name)}</span>
      <span class="show-time">${escapeHtml(entry.time)}</span>
    </span>
    <span class="show-cover">${escapeHtml(entry.cover || (entry.regular ? 'Weekly' : ''))}</span>
  </button>`;

function renderGrid() {
  const weeks = groupByWeek(filterListings(listings, filters), today);
  $('.upcoming-grid').innerHTML = weeks.length
    ? weeks.map(({ label, entries }) => `
        <div class="upcoming-week">
          <h3 class="upcoming-week-label">${label}</h3>
          <div class="upcoming-shows">${entries.map(showCard).join('')}</div>
        </div>`).join('')
    : '<p class="upcoming-loading">Nothing matches. Try another filter or search.</p>';
  applyRevealAnimations();
}

/** Nights with a lesson link to the practice page. */
function practiceLink(name) {
  const [, id, label] = [[/line danc/i, 'electric-slide', 'Electric Slide'], [/two.?step/i, 'two-step', 'two-step']].find(([words]) => words.test(name)) ?? [];
  return id ? `<a class="schedule-practice" href="dance.html#${id}">Practice the ${label}</a>` : '';
}

function renderWeekly(events) {
  $('.schedule-grid').innerHTML = events.map((event) => `
    <div class="schedule-card">
      <div class="schedule-day">${escapeHtml(event.day)}</div>
      <div class="schedule-event">
        <h3>${escapeHtml(event.name)}</h3>
        <p class="schedule-time">${escapeHtml(event.time)}</p>
        <p class="schedule-desc">${escapeHtml(event.description)}</p>${practiceLink(event.name)}
      </div>
      ${event.tag ? `<div class="schedule-tag">${escapeHtml(event.tag)}</div>` : ''}
    </div>`).join('');
}

function render({ shows, weekly }) {
  listings = buildListings({ shows, weekly, from: today });
  $('.hero-shows-grid').innerHTML = listings.slice(0, 3).map(heroCard).join('');
  const tonight = listings.find((entry) => entry.date === today);
  const banner = $('#mobileTonightBanner');
  banner.hidden = !tonight;
  if (tonight) banner.textContent = `Tonight: ${tonight.name} • ${tonight.time}`;
  renderWeekly(weekly);
  renderGrid();
}

function openNight(id, trigger) {
  const entry = listings.find((item) => item.id === id);
  if (!entry) return;
  $('#showModalDate').textContent = longDate(entry.date);
  $('#showModalTitle').textContent = entry.name;
  $('#showModalTime').textContent = entry.time;
  $('#showModalCover').textContent = entry.cover;
  $('#showModalBadge').textContent = entry.badge;
  $('#showModalBadge').hidden = !entry.badge;
  $('#showModalNote').hidden = !entry.regular;
  const link = $('#showModalCalendar');
  // A blob, because phones ignore the file name on a data: address.
  URL.revokeObjectURL(calendarUrl);
  calendarUrl = URL.createObjectURL(new Blob([toIcs(entry)], { type: 'text/calendar' }));
  link.href = calendarUrl;
  link.download = `little-red-hen-${entry.date}.ics`;
  opener = trigger;
  $('#showModal').showModal();
}

document.addEventListener('click', (event) => {
  const card = event.target.closest('[data-night]');
  if (card) openNight(card.dataset.night, card);
  if (event.target.closest('[data-modal-close]') || event.target === $('#showModal')) $('#showModal').close();
});
$('#showModal').addEventListener('close', () => opener?.focus());
$('#showSearch').addEventListener('input', (event) => {
  filters.query = event.target.value;
  renderGrid();
});
document.querySelectorAll('.filter-btn').forEach((button) =>
  button.addEventListener('click', () => {
    filters.filter = button.dataset.filter;
    document.querySelectorAll('.filter-btn').forEach((other) => {
      other.classList.toggle('is-active', other === button);
      other.setAttribute('aria-pressed', String(other === button));
    });
    renderGrid();
  }),
);

// webcal: asks the calendar app to subscribe, so a changed schedule reaches people who added it.
$('#subscribe').href = new URL('weekly.ics', location.href).href.replace(/^https?:/, 'webcal:');

const status = openStatus(now);
$('#openStatus').textContent = status.text;
$('#openStatus').classList.toggle('is-open', status.open);

// The weekly schedule is always right to show, so draw it first and add booked shows if they load.
render({ shows: [], weekly: WEEKLY });
if (isConfigured) {
  try {
    const store = await openStore();
    const [shows, weekly] = await Promise.all([store.listShows(today), store.listWeekly()]);
    const order = (event) => WEEKLY.findIndex(({ day }) => day === event.day);
    render({ shows, weekly: weekly.length ? weekly.sort((a, b) => order(a) - order(b)) : WEEKLY });
  } catch (error) {
    console.warn('Booked shows could not be loaded; showing the weekly schedule.', error);
  }
}
