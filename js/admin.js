// Admin panel: sign in, then manage booked shows and weekly events.
import { barDay, escapeHtml, filterListings, seattleNow, startOf, weekdayOf } from './nights.js';
import { WEEKLY } from './venue.js';
import { isConfigured, openAuth, openStore } from './store.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);
const today = barDay(seattleNow());
const DAY_ORDER = Object.fromEntries(WEEKLY.map(({ day }, i) => [day, i + 1]));
const state = { shows: [], events: [], filter: 'all', query: '', pendingDelete: null };
let store;

function toast(message, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.textContent = message;
  $('#toastContainer').append(el);
  setTimeout(() => el.remove(), 5000);
}
const openModal = (id) => {
  $(`#${id}`).classList.add('open');
  $(`#${id}`).querySelector('input:not([type=hidden]), select, button:not(.modal-close)')?.focus();
};
const closeModal = (id) => $(`#${id}`).classList.remove('open');

const upcoming = () => state.shows.filter((show) => show.date >= today);
const visible = (filter, query = '') => {
  const kept = new Set(
    filterListings(upcoming().map((show) => ({ ...show, name: show.bandName ?? '', time: show.time ?? '' })), { filter, query, today })
      .map(({ id }) => id),
  );
  return upcoming().filter(({ id }) => kept.has(id));
};
const cells = (show) => `
  <td>${escapeHtml(show.date)}</td><td class="cell-day">${weekdayOf(show.date)}</td>
  <td class="cell-band">${escapeHtml(show.bandName)}</td><td>${escapeHtml(show.time)}</td><td>${escapeHtml(show.cover)}</td>`;
const actions = (kind, id, name) => `
  <button type="button" class="btn btn-ghost btn-sm" data-edit="${kind}" data-id="${escapeHtml(id)}" aria-label="Edit ${escapeHtml(name)}">Edit</button>
  <button type="button" class="btn btn-danger btn-sm" data-delete="${kind}" data-id="${escapeHtml(id)}" aria-label="Delete ${escapeHtml(name)}">Delete</button>`;

function render() {
  const all = upcoming();
  $('#statTotal').textContent = all.length;
  $('#statWeek').textContent = visible('week').length;
  $('#statMonth').textContent = visible('month').length;
  $('#statNext').textContent = all[0]?.bandName ?? '—';
  $('#statNextDate').textContent = all[0] ? `${weekdayOf(all[0].date)}, ${all[0].date}` : '';
  const week = visible('week');
  $('#dashWeekBody').innerHTML = week.length
    ? week.map((show) => `<tr>${cells(show)}</tr>`).join('')
    : '<tr><td colspan="5" class="table-empty">No shows booked this week</td></tr>';

  const rows = visible(state.filter, state.query);
  $('#showsTableContainer').hidden = rows.length === 0;
  $('#showsEmpty').hidden = rows.length > 0;
  $('#showsBody').innerHTML = rows.map((show) => `
    <tr>${cells(show)}
      <td>${show.date === today ? '<span class="badge badge--tonight">Tonight</span>' : show.badge ? `<span class="badge badge--special">${escapeHtml(show.badge)}</span>` : '—'}</td>
      <td><div class="cell-actions">${actions('shows', show.id, show.bandName)}</div></td>
    </tr>`).join('');

  // Saved events replace the whole built-in week, so a single one must not be added on its own.
  $('#addWeekly').hidden = state.events.length === 0;
  $('#eventsGrid').innerHTML = state.events.length
    ? [...state.events].sort((a, b) => DAY_ORDER[a.day] - DAY_ORDER[b.day]).map((event) => `
      <div class="event-card">
        <div class="event-card-header">
          <div class="event-card-day">${escapeHtml(event.day)}</div>
          <div class="event-card-actions">${actions('weeklyEvents', event.id, event.name)}</div>
        </div>
        <div class="event-card-name">${escapeHtml(event.name)}</div>
        <div class="event-card-time">${escapeHtml(event.time)}</div>
        <div class="event-card-desc">${escapeHtml(event.description)}</div>
        ${event.tag ? `<span class="event-card-tag">${escapeHtml(event.tag)}</span>` : ''}
      </div>`).join('')
    : `<div class="table-empty"><p>The site is using its built-in weekly schedule. Copy it here to edit it.</p>
       <button type="button" class="btn btn-sm btn-primary" id="importWeekly">Copy the built-in schedule</button></div>`;
}

async function load() {
  try {
    [state.shows, state.events] = await Promise.all([store.listShows(today), store.listWeekly()]);
    render();
  } catch (error) {
    toast(`Could not load the schedule: ${error.message}`, 'error');
  }
}

const FORMS = {
  shows: {
    form: '#showForm', modal: 'showModal', title: '#showFormTitle', id: '#showId', label: 'Show',
    fields: { date: '#showDate', bandName: '#showBand', time: '#showTime', cover: '#showCover', badge: '#showBadge', badgeType: '#showBadgeType' },
    list: () => state.shows,
    extra: (data) => ({ weekday: weekdayOf(data.date) }),
  },
  weeklyEvents: {
    form: '#eventForm', modal: 'eventModal', title: '#eventFormTitle', id: '#eventId', label: 'Weekly Event',
    fields: { day: '#eventDay', name: '#eventName', time: '#eventTime', description: '#eventDesc', tag: '#eventTag' },
    list: () => state.events,
    // Calendar files need the start on its own. An untouched time keeps the start it had.
    extra: (data, before) => ({
      sortOrder: DAY_ORDER[data.day],
      starts: before?.starts && before.time === data.time ? before.starts : startOf(data.time),
    }),
  },
};

function openForm(kind, id = '') {
  const { form, modal, title, id: idField, label, fields, list } = FORMS[kind];
  $(form).reset();
  $(idField).value = id;
  $(title).textContent = `${id ? 'Edit' : 'Add'} ${label}`;
  const record = id ? list().find((item) => item.id === id) : null;
  if (record) for (const [name, selector] of Object.entries(fields)) $(selector).value = record[name] ?? '';
  openModal(modal);
}

for (const [kind, { form, modal, id, label, fields, extra, list }] of Object.entries(FORMS)) {
  $(form).addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(Object.entries(fields).map(([name, selector]) => [name, $(selector).value.trim() || null]));
    const button = $(form).querySelector('[type="submit"]');
    button.disabled = true;
    try {
      await store.save(kind, $(id).value, { ...data, ...extra(data, list().find((item) => item.id === $(id).value)) });
      closeModal(modal);
      toast(`${label} saved`);
      await load();
    } catch (error) {
      toast(`Could not save: ${error.message}`, 'error');
    } finally {
      button.disabled = false;
    }
  });
}

document.addEventListener('click', async (event) => {
  const target = event.target.closest('button, [data-close-modal]');
  if (!target) return;
  const { tab, edit, delete: remove, id, closeModal: close, add, showFilter } = target.dataset;
  if (tab) {
    $$('.sidebar [data-tab]').forEach((el) => el.classList.toggle('active', el.dataset.tab === tab));
    $$('.tab-page').forEach((el) => el.classList.toggle('active', el.id.toLowerCase() === `tab${tab}`));
    $('#sidebar').classList.remove('open');
  }
  if (add) openForm(add);
  if (edit) openForm(edit, id);
  if (close) closeModal(close);
  if (showFilter) {
    state.filter = showFilter;
    $$('[data-show-filter]').forEach((el) => el.classList.toggle('active', el === target));
    render();
  }
  if (remove) {
    const record = FORMS[remove].list().find((item) => item.id === id);
    state.pendingDelete = { kind: remove, id };
    $('#deleteMessage').textContent = `Delete "${record.bandName ?? record.name}"? This cannot be undone.`;
    openModal('deleteModal');
  }
  if (target.id === 'importWeekly') {
    target.disabled = true;
    try {
      await store.addAll('weeklyEvents', WEEKLY.map((weekly) => ({ ...weekly, tag: null, sortOrder: DAY_ORDER[weekly.day] })));
    } catch (error) {
      toast(`Could not copy the schedule: ${error.message}`, 'error');
    }
    await load();
  }
});

$('#confirmDeleteBtn').addEventListener('click', async () => {
  const pending = state.pendingDelete;
  if (!pending) return;
  state.pendingDelete = null;
  closeModal('deleteModal');
  try {
    await store.remove(pending.kind, pending.id);
    toast('Deleted');
    await load();
  } catch (error) {
    toast(`Could not delete: ${error.message}`, 'error');
  }
});
$('#showSearchInput').addEventListener('input', (event) => {
  state.query = event.target.value;
  render();
});
$('#mobileMenuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') $$('.modal-overlay.open').forEach((el) => closeModal(el.id));
});

function loginMessage(text) {
  $('#loginError').textContent = text;
  $('#loginError').hidden = false;
}

if (!isConfigured) {
  loginMessage('Sign-in is not set up yet. Follow “Turn on the admin page” in the README.');
  $('#loginForm').querySelectorAll('input, button').forEach((el) => (el.disabled = true));
} else {
  try {
    store = await openStore();
    const auth = await openAuth(store.app);
    $('#logoutBtn').addEventListener('click', () => auth.signOut());
    $('#loginForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = $('#loginForm [type="submit"]');
      $('#loginError').hidden = true;
      button.disabled = true;
      try {
        await auth.signIn($('#email').value.trim(), $('#password').value);
      } catch {
        loginMessage('That email and password did not work.');
      } finally {
        button.disabled = false;
      }
    });
    auth.onChange((user) => {
      $('#loginScreen').hidden = Boolean(user);
      $('#appLayout').hidden = !user;
      if (user) load();
    });
  } catch (error) {
    console.error(error);
    loginMessage('The schedule service could not be reached. Check your connection and reload.');
  }
}
