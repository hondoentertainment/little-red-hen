// ============================================
// SHOWS.JS — Firestore → DOM renderer
// Shared by index.html (public) to dynamically
// render hero shows and upcoming shows grid.
// ============================================

const Shows = (() => {

  // --- Helpers ---
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const WEEKDAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

  function parseDate(dateStr) {
    // dateStr = "2026-02-06"
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  function isToday(dateStr) {
    return dateStr === todayStr();
  }

  function formatMonthDay(dateStr) {
    const d = parseDate(dateStr);
    return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  }

  function formatFullDate(dateStr) {
    const d = parseDate(dateStr);
    return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  }

  function getWeekday(dateStr) {
    return WEEKDAYS[parseDate(dateStr).getDay()];
  }

  function getDay(dateStr) {
    return String(parseDate(dateStr).getDate()).padStart(2, '0');
  }

  function getMonth(dateStr) {
    return MONTHS[parseDate(dateStr).getMonth()];
  }

  function isInThisWeek(dateStr) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const day = today.getDay();
    const diff = today.getDate() - day + (day === 0 ? -6 : 1);
    const weekStart = new Date(today);
    weekStart.setDate(diff);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);
    const d = parseDate(dateStr);
    return d >= weekStart && d <= weekEnd;
  }

  function isInThisMonth(dateStr) {
    const today = new Date();
    const d = parseDate(dateStr);
    return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
  }

  // Get ISO week number for grouping
  function getWeekKey(dateStr) {
    const d = parseDate(dateStr);
    // Group by the Monday of the week
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d);
    monday.setDate(diff);
    return `${monday.getFullYear()}-${String(monday.getMonth()+1).padStart(2,'0')}-${String(monday.getDate()).padStart(2,'0')}`;
  }

  // --- Firestore reads ---
  async function getUpcomingShows(db) {
    const today = todayStr();
    const snapshot = await db.collection('shows')
      .where('date', '>=', today)
      .orderBy('date', 'asc')
      .get();
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }

  function getNextNDays(shows, n) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const cutoff = new Date(today);
    cutoff.setDate(cutoff.getDate() + n);

    return shows.filter(s => {
      const d = parseDate(s.date);
      return d >= today && d < cutoff;
    });
  }

  function groupShowsByWeek(shows) {
    const groups = {};
    shows.forEach(show => {
      const key = getWeekKey(show.date);
      if (!groups[key]) groups[key] = [];
      groups[key].push(show);
    });
    return Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0]));
  }

  const state = {
    shows: [],
    showsById: new Map(),
    filters: {
      filter: 'all',
      query: ''
    },
    controlsReady: false,
    showCardHandlerReady: false,
    modalReady: false,
    modalElements: null,
    lastActiveElement: null
  };

  // --- Week label formatting ---
  function formatWeekLabel(shows, weekKey) {
    // Check if any show in this group is today
    if (shows.some(s => isToday(s.date))) return 'This Week';

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const nextWeekStart = new Date(today);
    nextWeekStart.setDate(nextWeekStart.getDate() + (7 - today.getDay()) + 1);
    const nextWeekEnd = new Date(nextWeekStart);
    nextWeekEnd.setDate(nextWeekEnd.getDate() + 6);

    const firstDate = parseDate(shows[0].date);
    if (firstDate >= nextWeekStart && firstDate <= nextWeekEnd) return 'Next Week';

    // Default: show date range
    const first = shows[0].date;
    const last = shows[shows.length - 1].date;
    if (first === last) return formatMonthDay(first);
    return `${formatMonthDay(first)} – ${formatMonthDay(last)}`;
  }

  function setUpcomingLoading(container) {
    if (!container) return;
    const grid = container.querySelector('.upcoming-grid');
    if (!grid) return;
    grid.classList.add('is-loading');
    const cards = Array.from({ length: 6 }).map(() => `
      <div class="show-skeleton-card" aria-hidden="true">
        <div class="show-skeleton-date">
          <span class="show-skeleton-line"></span>
          <span class="show-skeleton-line show-skeleton-line--short"></span>
          <span class="show-skeleton-line show-skeleton-line--short"></span>
        </div>
        <div class="show-skeleton-info">
          <span class="show-skeleton-line show-skeleton-line--wide"></span>
          <span class="show-skeleton-line"></span>
        </div>
        <div class="show-skeleton-cover">
          <span class="show-skeleton-line show-skeleton-line--short"></span>
        </div>
      </div>
    `).join('');
    grid.innerHTML = `<div class="show-skeleton-grid">${cards}</div>`;
  }

  function filterShows(shows, filters) {
    let filtered = shows;
    if (filters.filter === 'tonight') {
      filtered = filtered.filter(show => isToday(show.date));
    } else if (filters.filter === 'week') {
      filtered = filtered.filter(show => isInThisWeek(show.date));
    } else if (filters.filter === 'month') {
      filtered = filtered.filter(show => isInThisMonth(show.date));
    }

    if (filters.query) {
      const query = filters.query.toLowerCase();
      filtered = filtered.filter(show => (show.bandName || '').toLowerCase().includes(query));
    }

    return filtered;
  }

  function setupUpcomingControls(container) {
    if (!container || state.controlsReady) return;
    const searchInput = container.querySelector('#showSearch');
    const filterButtons = container.querySelectorAll('.filter-btn[data-filter]');
    if (!searchInput || !filterButtons.length) return;

    searchInput.addEventListener('input', (event) => {
      state.filters.query = event.target.value.trim();
      applyFiltersAndRender(container);
    });

    filterButtons.forEach(button => {
      button.addEventListener('click', () => {
        state.filters.filter = button.dataset.filter || 'all';
        filterButtons.forEach(btn => {
          const isActive = btn === button;
          btn.classList.toggle('is-active', isActive);
          btn.setAttribute('aria-selected', String(isActive));
        });
        applyFiltersAndRender(container);
      });
    });

    state.controlsReady = true;
  }

  function setupShowCardInteractions(container) {
    if (!container || state.showCardHandlerReady) return;
    container.addEventListener('click', (event) => {
      const card = event.target.closest('.show-card');
      if (!card) return;
      const showId = card.getAttribute('data-show-id');
      if (!showId) return;
      const show = state.showsById.get(showId);
      if (!show) return;
      openShowModal(show, card);
    });
    state.showCardHandlerReady = true;
  }

  function setupModal() {
    if (state.modalReady) return;
    const modal = document.getElementById('showModal');
    if (!modal) return;
    const closeTargets = modal.querySelectorAll('[data-modal-close]');
    const closeModal = () => closeShowModal();

    closeTargets.forEach(target => target.addEventListener('click', closeModal));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && modal.classList.contains('is-open')) {
        closeModal();
      }
    });

    state.modalElements = {
      modal,
      date: modal.querySelector('#showModalDate'),
      title: modal.querySelector('#showModalTitle'),
      time: modal.querySelector('#showModalTime'),
      cover: modal.querySelector('#showModalCover'),
      badge: modal.querySelector('#showModalBadge'),
      closeButton: modal.querySelector('.show-modal__close')
    };
    state.modalReady = true;
  }

  function openShowModal(show, triggerEl) {
    setupModal();
    if (!state.modalElements) return;
    const { modal, date, title, time, cover, badge, closeButton } = state.modalElements;
    if (date) date.textContent = formatFullDate(show.date);
    if (title) title.textContent = show.bandName || 'Upcoming Show';
    if (time) time.textContent = show.time || '';
    if (cover) cover.textContent = show.cover || '';
    if (badge) {
      if (show.badge) {
        badge.textContent = show.badge;
        badge.hidden = false;
      } else {
        badge.textContent = '';
        badge.hidden = true;
      }
    }

    state.lastActiveElement = triggerEl || document.activeElement;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    if (closeButton) closeButton.focus();
  }

  function closeShowModal() {
    if (!state.modalElements) return;
    const { modal } = state.modalElements;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
    if (state.lastActiveElement && typeof state.lastActiveElement.focus === 'function') {
      state.lastActiveElement.focus();
    }
  }

  function applyFiltersAndRender(container) {
    const filtered = filterShows(state.shows, state.filters);
    renderUpcomingShows(container, filtered);
  }

  // --- DOM Rendering: Hero Shows ---
  function renderHeroShows(container, shows) {
    if (!container) return;

    const grid = container.querySelector('.hero-shows-grid');
    const moreLink = container.querySelector('.hero-shows-more a');
    if (!grid) return;

    if (shows.length === 0) {
      grid.innerHTML = '<div class="hero-show"><div class="hero-show-details"><h3 class="hero-show-name">Check back soon for upcoming shows</h3></div></div>';
      return;
    }

    grid.innerHTML = shows.map(show => {
      const tonight = isToday(show.date);
      let cardClass = 'hero-show';
      if (tonight) cardClass += ' hero-show--tonight';
      else if (show.badgeType === 'gold' || show.badgeType === 'special') cardClass += ' hero-show--special';

      let badgeHTML = '';
      if (tonight) {
        badgeHTML = '<div class="hero-show-badge">Tonight</div>';
      } else if (show.badge) {
        const badgeCls = show.badgeType === 'gold' ? ' hero-show-badge--gold' : '';
        badgeHTML = `<div class="hero-show-badge${badgeCls}">${show.badge}</div>`;
      }

      return `
        <a href="#schedule" class="${cardClass}">
          ${badgeHTML}
          <div class="hero-show-date">
            <span class="hero-show-weekday">${getWeekday(show.date)}</span>
            <span class="hero-show-daynum">${formatMonthDay(show.date)}</span>
          </div>
          <div class="hero-show-details">
            <h3 class="hero-show-name">${show.bandName}</h3>
            <p class="hero-show-meta">${show.time} &bull; ${show.cover}</p>
          </div>
        </a>
      `;
    }).join('');

    if (moreLink) {
      const currentMonth = MONTHS[new Date().getMonth()];
      moreLink.textContent = `See full ${currentMonth} lineup →`;
    }
  }

  // --- DOM Rendering: Upcoming Shows Grid ---
  function renderUpcomingShows(container, shows) {
    if (!container) return;

    const label = container.querySelector('.section-label');
    const grid = container.querySelector('.upcoming-grid');
    if (!grid) return;
    grid.classList.remove('is-loading');

    // Update month label
    if (label) {
      const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
      const now = new Date();
      label.textContent = `${months[now.getMonth()]} ${now.getFullYear()}`;
    }

    if (shows.length === 0) {
      grid.innerHTML = '<p style="text-align:center;color:rgba(255,255,255,0.5);padding:40px 0;">No shows match your filters yet. Try another view.</p>';
      return;
    }

    const weeks = groupShowsByWeek(shows);

    grid.innerHTML = weeks.map(([weekKey, weekShows]) => {
      const weekLabel = formatWeekLabel(weekShows, weekKey);

      const cards = weekShows.map(show => {
        const tonight = isToday(show.date);
        let cardClass = 'show-card';
        if (tonight) cardClass += ' show-card--tonight';
        else if (show.badgeType === 'special') cardClass += ' show-card--valentine';

        let badgeHTML = '';
        if (tonight) {
          badgeHTML = '<span class="show-badge show-badge--tonight">Tonight</span>';
        } else if (show.badge) {
          badgeHTML = `<span class="show-badge show-badge--special">${show.badge}</span>`;
        }

        const bandName = show.bandName || 'Upcoming Show';
        const showId = show.id || '';
        const cardAttrs = showId
          ? `data-show-id="${showId}"`
          : 'disabled aria-disabled="true"';

        return `
          <button class="${cardClass}" type="button" ${cardAttrs} aria-label="View details for ${bandName} on ${formatMonthDay(show.date)}">
            <div class="show-date">
              <span class="show-date-day">${getDay(show.date)}</span>
              <span class="show-date-month">${getMonth(show.date)}</span>
              <span class="show-date-weekday">${getWeekday(show.date)}</span>
            </div>
            <div class="show-info">
              ${badgeHTML}
              <h3 class="show-name">${bandName}</h3>
              <p class="show-time">${show.time}</p>
            </div>
            <div class="show-cover">${show.cover}</div>
          </button>
        `;
      }).join('');

      return `
        <div class="upcoming-week">
          <div class="upcoming-week-label">${weekLabel}</div>
          <div class="upcoming-shows">${cards}</div>
        </div>
      `;
    }).join('');

    setupShowCardInteractions(container);
    if (typeof applyRevealAnimations === 'function') {
      applyRevealAnimations();
    }
  }

  // --- DOM Rendering: Weekly Events ---
  async function getWeeklyEvents(db) {
    const snapshot = await db.collection('weeklyEvents').orderBy('sortOrder', 'asc').get();
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }

  function renderWeeklyEvents(events) {
    const grid = document.querySelector('.schedule-grid');
    if (!grid || events.length === 0) return; // Keep hardcoded HTML if no Firestore events

    grid.innerHTML = events.map(evt => `
      <div class="schedule-card">
        <div class="schedule-day">${evt.day}</div>
        <div class="schedule-event">
          <h3>${evt.name}</h3>
          <p class="schedule-time">${evt.time}</p>
          <p class="schedule-desc">${evt.description || ''}</p>
        </div>
        ${evt.tag ? `<div class="schedule-tag">${evt.tag}</div>` : ''}
      </div>
    `).join('');

    if (typeof applyRevealAnimations === 'function') {
      applyRevealAnimations();
    }
  }

  // --- Init: called from index.html after Firebase loads ---
  async function init(db) {
    try {
      const upcomingContainer = document.querySelector('.upcoming');
      setUpcomingLoading(upcomingContainer);

      const [shows, weeklyEvents] = await Promise.all([
        getUpcomingShows(db),
        getWeeklyEvents(db).catch(() => [])
      ]);

      state.shows = shows;
      state.showsById = new Map(shows.filter(show => show.id).map(show => [show.id, show]));

      // Hero: next 3 days
      const heroContainer = document.querySelector('.hero-shows');
      const heroShows = getNextNDays(shows, 3);
      renderHeroShows(heroContainer, heroShows);

      // Mobile tonight banner
      const banner = document.getElementById('mobileTonightBanner');
      if (banner) {
        const tonightShow = shows.find(show => isToday(show.date));
        if (tonightShow) {
          banner.textContent = `Tonight: ${tonightShow.bandName} • ${tonightShow.time} • ${tonightShow.cover}`;
          banner.hidden = false;
        } else {
          banner.hidden = true;
        }
      }

      // Upcoming grid: all future shows
      setupUpcomingControls(upcomingContainer);
      applyFiltersAndRender(upcomingContainer);

      // Weekly events: render from Firestore if available
      if (weeklyEvents.length > 0) {
        renderWeeklyEvents(weeklyEvents);
      }

      // Re-apply scroll reveal to dynamically added elements
      if (typeof applyRevealAnimations === 'function') {
        applyRevealAnimations();
      }
    } catch (err) {
      console.error('Error loading shows from Firestore:', err);
      const upcomingContainer = document.querySelector('.upcoming');
      const grid = upcomingContainer ? upcomingContainer.querySelector('.upcoming-grid') : null;
      if (grid) {
        grid.classList.remove('is-loading');
        grid.innerHTML = '<p style="text-align:center;color:rgba(255,255,255,0.5);padding:40px 0;">Unable to load shows right now. Please check back soon.</p>';
      }
    }
  }

  return {
    init,
    getUpcomingShows,
    getNextNDays,
    groupShowsByWeek,
    renderUpcomingShows,
    renderHeroShows,
    openShowModal,
    closeShowModal,
    setUpcomingLoading,
    filterShows,
    // Expose internals for unit testing
    _test: {
      parseDate,
      todayStr,
      isToday,
      formatMonthDay,
      formatFullDate,
      getWeekday,
      getDay,
      getMonth,
      isInThisWeek,
      isInThisMonth,
      getWeekKey,
      formatWeekLabel,
      filterShows
    }
  };

})();
