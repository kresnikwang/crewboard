/* schedule/02-load-render.js — part of schedule module (bundled into schedule.js) */
var _lastHolidaysMap = {};

/** Same rule as Reports: public holidays are off, make-up weekends are working days. */
function isScheduleWorkday(d) {
  var holiday = _lastHolidaysMap[fmt(d)];
  return holiday ? holiday.type === 'workday' : !isWeekend(d);
}

/** Booked ÷ capacity over the whole team, as in Reports (not a mean of percentages). */
function teamUtilizationPct(members, utilById) {
  var booked = 0;
  var capacity = 0;
  members.forEach(function (m) {
    var util = utilById && utilById[m.id];
    if (!util) return;
    booked += util.booked;
    capacity += util.capacity;
  });
  return capacity > 0 ? Math.round((booked / capacity) * 100) : 0;
}

function buildResourceUtilHTML(util) {
  if (!util) return '';
  var pct = util.pct || 0;
  var widthPct = Math.min(pct, 100);
  var tone = pct > 100 ? 'over' : (pct >= 80 ? 'high' : (pct > 0 ? 'ok' : 'idle'));
  return '<div class="res-util-row" title="' + escAttr(util.booked + 'h / ' + util.capacity + 'h') + '">' +
    '<div class="res-util-bar"><div class="res-util-fill ' + tone + '" style="width:' + widthPct + '%"></div></div>' +
    '<span class="res-util-pct ' + tone + '">' + pct + '%</span>' +
  '</div>';
}

function getCurrentViewDays() {
  var start = state.scheduleWeekStart || getMonday(new Date());
  if (state.scheduleView === 'month') {
    var days = [];
    for (var w = 0; w < MONTH_WEEKS; w++) {
      for (var d = 0; d < 7; d++) days.push(addDays(start, w * 7 + d));
    }
    return days;
  }
  return weekDates(start);
}

function renderCurrentScheduleGrid(days, resources, bookings, leave, hMap, opts) {
  opts = opts || {};
  var isMonth = state.scheduleView === 'month';

  var bMap = {};
  bookings.forEach(function (b) {
    var key = b.resource_id + '_' + b.date;
    if (!bMap[key]) bMap[key] = [];
    bMap[key].push(b);
  });

  var lMap = {};
  leave.forEach(function (l) {
    var key = l.resource_id + '_' + l.date;
    lMap[key] = l;
  });

  var filterRes = typeof getFilteredResources === 'function'
    ? getFilteredResources(resources, days, bMap)
    : { resources: resources, utilById: Object.create(null) };
  var visibleResources = filterRes.resources;
  var utilById = filterRes.utilById;

  var teams = {};
  visibleResources.forEach(function (r) {
    var tm = r.team || t('manage.ungrouped');
    if (!teams[tm]) teams[tm] = [];
    teams[tm].push(r);
  });

  var html;
  if (visibleResources.length === 0 && (resources || []).length > 0) {
    html = '<div class="sched-empty-state">' +
      '<p>' + esc(t('schedule.no_filter_match')) + '</p>' +
      '<button type="button" class="btn btn-outline btn-sm sched-empty-reset">' + esc(t('schedule.filter_clear')) + '</button>' +
    '</div>';
  } else if (isMonth) {
    html = buildMonthView(days, teams, bMap, lMap, hMap, visibleResources, utilById);
  } else {
    html = buildHeaderHTML(days, hMap);
    html += buildBodyHTML(days, teams, bMap, lMap, utilById);
    html += '</tbody></table>';
  }

  var grid = document.getElementById('schedule-grid');
  if (!grid) return;

  var prevScrollTop = grid.scrollTop || 0;
  var prevScrollLeft = grid.scrollLeft || 0;
  var monthScrollEl = grid.querySelector('.month-scroll');
  var prevMonthTop = monthScrollEl ? monthScrollEl.scrollTop : 0;
  var prevMonthLeft = monthScrollEl ? monthScrollEl.scrollLeft : 0;

  grid.innerHTML = html;
  grid.style.overflow = isMonth ? 'hidden' : '';

  if (typeof applyProjectSpotlight === 'function') {
    applyProjectSpotlight();
  }

  requestAnimationFrame(function () {
    if (!grid) return;
    if (isMonth) {
      var ms = grid.querySelector('.month-scroll');
      if (ms) {
        ms.scrollTop = prevMonthTop;
        ms.scrollLeft = prevMonthLeft;
      }
    } else {
      grid.scrollTop = prevScrollTop;
      grid.scrollLeft = prevScrollLeft;
      if (window.innerWidth <= 768 && (opts.changedView || grid._mobileTodayView !== opts.viewKey)) {
        var today = grid.querySelector('.schedule-table th.today');
        var firstColumn = grid.querySelector('.schedule-table th:first-child');
        grid.scrollLeft = today && firstColumn ? Math.max(0, today.offsetLeft - firstColumn.offsetWidth) : 0;
        grid._mobileTodayView = opts.viewKey;
      }
    }
  });
}

window.rerenderScheduleFromCache = function rerenderScheduleFromCache() {
  if (state.currentPage !== 'schedule') return;
  var days = getCurrentViewDays();
  renderCurrentScheduleGrid(
    days,
    state.resources || [],
    _allBookings || [],
    _allLeave || [],
    _lastHolidaysMap || {},
    { changedView: false, viewKey: _renderedScheduleKey }
  );
};

window.loadSchedule = async function loadSchedule() {
  if (loadSchedule._isLoading) return;
  loadSchedule._isLoading = true;

  if (!state.scheduleWeekStart) {
    state.scheduleWeekStart = getMonday(new Date());
  }
  if (state.currentPage === 'schedule') window.syncPageUrl(true);

  var isMonth = state.scheduleView === 'month';
  var days;
  if (isMonth) {
    days = [];
    for (var w = 0; w < MONTH_WEEKS; w++) {
      for (var d = 0; d < 7; d++) {
        days.push(addDays(state.scheduleWeekStart, w * 7 + d));
      }
    }
  } else {
    days = weekDates(state.scheduleWeekStart);
  }

  var startStr = fmt(days[0]);
  var endStr   = fmt(days[days.length - 1]);
  var viewKey = scheduleViewKey();
  ++_scheduleRenderGeneration;

  /* Update range label */
  var rangeEl = document.getElementById('schedule-range');
  if (rangeEl) {
    rangeEl.textContent = fmtRange(days[0], days[days.length - 1]);
  }

  /* Update today button label */
  var todayBtn = document.getElementById('schedule-today');
  if (todayBtn) todayBtn.textContent = isMonth ? t('schedule.this_month') : t('schedule.this_week');
  ['prev', 'next'].forEach(function (direction) {
    var button = document.getElementById('schedule-' + direction);
    if (!button) return;
    var key = 'common.' + (direction === 'prev' ? 'previous_' : 'next_') + (isMonth ? 'month' : 'week');
    button.dataset.i18nAriaLabel = key;
    button.setAttribute('aria-label', t(key));
  });

  /* Single aggregated request with SWR caching.
     Returns cached data instantly on view/page switches;
     revalidates in background and re-renders if data changed. */
  var _scheduleUrl = '/api/schedule-data?start=' + startStr + '&end=' + endStr;
  var schedData;
  try {
    schedData = await cachedApi(_scheduleUrl, {
      maxAge: 30000,
      onRevalidate: function (freshData) {
        // Background refresh — cheap signature; full reload only if data changed
        var oldSig = scheduleDataSignature(_allBookings, _allLeave);
        var newSig = scheduleDataSignature(freshData.bookings, freshData.leave);
        if (oldSig !== newSig) {
          scheduleLoadSchedule({ immediate: true });
        }
      }
    });
  } catch (err) {
    console.error('[loadSchedule] API error:', err);
    if (window.showToast) window.showToast(t('schedule.load_failed') + ': ' + (err.message || t('schedule.unknown_error')), 'error');
    loadSchedule._isLoading = false;
    return;
  }

  if (viewKey !== scheduleViewKey() || state.currentPage !== 'schedule') {
    loadSchedule._isLoading = false;
    if (state.currentPage === 'schedule') scheduleLoadSchedule({ immediate: true });
    return;
  }
  var changedView = _renderedScheduleKey !== viewKey;
  _renderedScheduleKey = viewKey;

  var resources = schedData.resources;
  var bookings  = schedData.bookings;
  var leave     = schedData.leave;
  var holidays  = schedData.holidays;

  state.resources = resources;
  _allBookings = bookings;
  _allLeave    = leave;
  _lastHolidaysMap = holidays || {};
  rebuildBookingIndex(bookings);

  if (typeof populateScheduleFilterOptions === 'function') {
    populateScheduleFilterOptions(resources, bookings);
  }

  renderCurrentScheduleGrid(days, resources, bookings, leave, _lastHolidaysMap, {
    changedView: changedView,
    viewKey: viewKey
  });

  var addBtn = document.getElementById('btn-add-booking');
  if (addBtn) {
    var perms = window.state.permissions || {};
    addBtn.style.display = perms.book_others ? '' : 'none';
  }

  /* One-time event delegation on the grid (cells / leave / resize / move / split / edit).
     Multi-tenant: avoid O(cells+bookings) addEventListener on every full re-render. */
  var scheduleGrid = document.getElementById('schedule-grid');
  if (scheduleGrid) {
    initDragSelection(scheduleGrid);
    ensureSchedulePointerDelegation(scheduleGrid);
  }

  loadSchedule._isLoading = false;
};

/**
 * Fetch fresh schedule-data and re-render only the given resource rows.
 * Event handlers stay on #schedule-grid (delegation) — no rebind needed.
 */
window.refreshScheduleRows = async function refreshScheduleRows(resourceIds) {
  if (!resourceIds || !resourceIds.length) {
    scheduleLoadSchedule({ immediate: true });
    return;
  }
  if (!state.scheduleWeekStart) {
    state.scheduleWeekStart = getMonday(new Date());
  }
  var isMonth = state.scheduleView === 'month';
  var days;
  if (isMonth) {
    days = [];
    for (var w = 0; w < MONTH_WEEKS; w++) {
      for (var d = 0; d < 7; d++) days.push(addDays(state.scheduleWeekStart, w * 7 + d));
    }
  } else {
    days = weekDates(state.scheduleWeekStart);
  }
  var startStr = fmt(days[0]);
  var endStr = fmt(days[days.length - 1]);
  var url = '/api/schedule-data?start=' + startStr + '&end=' + endStr;

  var viewKey = scheduleViewKey();
  var generation = _scheduleRenderGeneration;
  if (_renderedScheduleKey !== viewKey || window.loadSchedule._isLoading) {
    scheduleLoadSchedule({ immediate: true });
    return;
  }
  var uniq = Object.create(null);
  resourceIds.forEach(function (id) { uniq[Number(id)] = true; });
  var rids = Object.keys(uniq).map(Number);
  if (rids.length > 500) { scheduleLoadSchedule({ immediate: true }); return; }
  var partial = await api(url + '&resource_ids=' + rids.join(','));
  // A full render, navigation, or account switch may have happened while awaiting.
  if (viewKey !== scheduleViewKey() || generation !== _scheduleRenderGeneration || state.currentPage !== 'schedule') {
    if (state.currentPage === 'schedule') scheduleLoadSchedule({ immediate: true });
    return;
  }
  function keepOtherRows(row) { return !uniq[row.resource_id]; }
  var bookings = _allBookings.filter(keepOtherRows).concat(partial.bookings);
  var leave = _allLeave.filter(keepOtherRows).concat(partial.leave);
  var resources = (state.resources || []).map(function (row) {
    return partial.resources.find(function (fresh) { return fresh.id === row.id; }) || row;
  });
  var holidays = partial.holidays || {};
  state.resources = resources;
  _allBookings = bookings;
  _allLeave = leave;
  rebuildBookingIndex(bookings);
  // The cache contains a complete view, never just the refreshed subset.
  if (window.apiCache) window.apiCache.set(url, { resources: resources, bookings: bookings, leave: leave, holidays: holidays });

  var bMap = {};
  bookings.forEach(function (b) {
    var key = b.resource_id + '_' + b.date;
    if (!bMap[key]) bMap[key] = [];
    bMap[key].push(b);
  });
  var lMap = {};
  leave.forEach(function (l) {
    lMap[l.resource_id + '_' + l.date] = l;
  });

  var missing = false;
  rids.forEach(function (rid) {
    var r = partial.resources.find(function (x) { return x.id === rid; });
    if (!r) {
      missing = true;
      return;
    }
    var util = typeof computeResourceUtilization === 'function'
      ? computeResourceUtilization(r, days, bMap)
      : null;
    var rowHtml = isMonth
      ? buildMonthResourceRow(r, days, bMap, lMap, util)
      : buildResourceRow(r, days, bMap, lMap, util);

    var sel = isMonth
      ? '.m-day-cell[data-resource="' + rid + '"]'
      : '.booking-cell[data-resource="' + rid + '"]';
    var cell = document.querySelector(sel);
    var tr = cell && cell.closest('tr');
    if (!tr) {
      missing = true;
      return;
    }
    tr.outerHTML = rowHtml;
  });

  if (typeof applyProjectSpotlight === 'function') applyProjectSpotlight();

  if (missing) {
    // Missing/new/inactive rows require a fresh complete resource list.
    if (window.apiCache) window.apiCache.invalidate(url);
    scheduleLoadSchedule({ immediate: true });
  }
};

/**
 * Synchronously patch one or more resource rows from local `_allBookings` / `_allLeave`
 * for zero-latency Optimistic UI updates (drag-move, resize, split, delete, undo).
 * @param {number|number[]} resourceIds
 * @param {{ highlightIds?: number[] }} [opts]
 */
function renderScheduleRowsOptimistic(resourceIds, opts) {
  opts = opts || {};
  var ids = Array.isArray(resourceIds) ? resourceIds : [resourceIds];
  var uniq = Object.create(null);
  ids.forEach(function (id) {
    var n = Number(id);
    if (Number.isSafeInteger(n) && n > 0) uniq[n] = true;
  });
  var rids = Object.keys(uniq).map(Number);
  if (!rids.length || state.currentPage !== 'schedule') return;

  rebuildBookingIndex(_allBookings);

  var isMonth = state.scheduleView === 'month';
  var start = state.scheduleWeekStart || getMonday(new Date());
  var days;
  if (isMonth) {
    days = [];
    for (var w = 0; w < MONTH_WEEKS; w++) {
      for (var d = 0; d < 7; d++) days.push(addDays(start, w * 7 + d));
    }
  } else {
    days = weekDates(start);
  }

  var bMap = {};
  _allBookings.forEach(function (b) {
    var key = b.resource_id + '_' + b.date;
    if (!bMap[key]) bMap[key] = [];
    bMap[key].push(b);
  });
  var lMap = {};
  _allLeave.forEach(function (l) {
    lMap[l.resource_id + '_' + l.date] = l;
  });

  var resources = state.resources || [];
  rids.forEach(function (rid) {
    var r = resources.find(function (x) { return x.id === rid; });
    if (!r) return;
    var sel = isMonth
      ? '.m-day-cell[data-resource="' + rid + '"]'
      : '.booking-cell[data-resource="' + rid + '"]';
    var cell = document.querySelector(sel);
    var tr = cell && cell.closest('tr');
    if (!tr) return;
    var util = typeof computeResourceUtilization === 'function'
      ? computeResourceUtilization(r, days, bMap)
      : null;
    tr.outerHTML = isMonth
      ? buildMonthResourceRow(r, days, bMap, lMap, util)
      : buildResourceRow(r, days, bMap, lMap, util);
  });

  if (typeof applyProjectSpotlight === 'function') applyProjectSpotlight();

  var highlightIds = opts.highlightIds;
  if (highlightIds && highlightIds.length) {
    highlightIds.forEach(function (bid) {
      var el = document.querySelector(
        '.booking-block[data-booking-id="' + bid + '"], .m-booking[data-booking-id="' + bid + '"]'
      );
      if (el) {
        el.classList.add('booking-just-updated');
        setTimeout(function () {
          el.classList.remove('booking-just-updated');
        }, 620);
      }
    });
  }
}

/* --------------------------------------------------
   Table header builder
   -------------------------------------------------- */
function buildHeaderHTML(days, hMap) {
  var html = '<table class="schedule-table"><thead><tr><th>' + t('schedule.resource') + '</th>';
  days.forEach(function (d) {
    var cls = [];
    if (isToday(d))   cls.push('today');
    if (isWeekend(d))  cls.push('weekend');
    var dateStr = fmt(d);
    var holiday = hMap[dateStr];
    var holidayHTML = '';
    if (holiday) {
      if (holiday.type === 'workday') {
        holidayHTML = '<br><span class="holiday-marker workday">' + t('schedule.leave_makeup') + '</span>';
      } else {
        holidayHTML = '<br><span class="holiday-marker holiday">' + holiday.name + '</span>';
      }
    }
    html += '<th class="' + cls.join(' ') + '" data-date="' + dateStr + '">' +
      shortDay(d) + '<br>' + fmtDate(d) + holidayHTML + '</th>';
  });
  html += '</tr></thead><tbody>';
  return html;
}

/* --------------------------------------------------
   Table body builder
   -------------------------------------------------- */
function buildBodyHTML(days, teams, bMap, lMap, utilById) {
  var html = '';

  Object.keys(teams).forEach(function (teamName) {
    var members = teams[teamName];
    var collapsed = !!(typeof _collapsedTeams !== 'undefined' && _collapsedTeams[teamName]);
    html += '<tr class="team-divider is-collapsible' + (collapsed ? ' is-collapsed' : '') + '" data-team="' + escAttr(teamName) + '"><td>' +
      '<div class="team-header-inner">' +
        '<svg class="team-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '<span class="team-label">' + esc(teamName) + '</span>' +
        '<span class="team-meta">' + esc(t('schedule.team_members', { count: members.length })) + ' · ' + teamUtilizationPct(members, utilById) + '%</span>' +
      '</div></td>';
    for (var di = 0; di < days.length; di++) html += '<td></td>';
    html += '</tr>';
    if (!collapsed) {
      members.forEach(function (r) {
        html += buildResourceRow(r, days, bMap, lMap, utilById ? utilById[r.id] : null);
      });
    }
  });

  return html;
}

/* --------------------------------------------------
   Continuous bars and their lanes
   -------------------------------------------------- */

/** Bookings on neighbouring days that belong to one continuous bar. */
function isSameTrack(a, b) {
  return a.project_id === b.project_id &&
    (a.project_scope_id || null) === (b.project_scope_id || null) &&
    parseFloat(a.hours) === parseFloat(b.hours) &&
    !!a.is_tentative === !!b.is_tentative;
}

/**
 * The continuous bar containing `booking`, first day to last. Only consecutive
 * calendar days join up, and a split marker ends the bar. Rendering, dragging,
 * splitting and span deletes all use this, so they agree on what a bar is.
 */
function findBookingSpanSegment(booking) {
  if (!booking) return [];
  var sameTrack = function (other) { return isSameTrack(booking, other); };
  var segment = [booking];
  var other;
  while ((other = findBookingOnDate(booking.resource_id, addDaysYmd(segment[0].date, -1), sameTrack)) && !other.split_after) {
    segment.unshift(other);
  }
  var last = booking;
  while (!last.split_after && (other = findBookingOnDate(booking.resource_id, addDaysYmd(last.date, 1), sameTrack))) {
    segment.push(other);
    last = other;
  }
  return segment;
}

/**
 * Lay out one person's bars. Returns bookingId -> { cls, lane, labelDays }:
 *   cls       span-s / span-m / span-e, or '' for a single day
 *   lane      vertical slot; a bar keeps the same one on every day it covers
 *   labelDays days the name can spread over, on the bar's first visible day only
 */
function layoutResourceBars(resourceId, days, bMap, lMap) {
  var info = {};
  var dates = days.map(fmt);
  var bars = [];
  dates.forEach(function (dateStr, dayIdx) {
    (bMap[resourceId + '_' + dateStr] || []).forEach(function (b) {
      if (info[b.id]) return;
      // From this day to the end of the bar or the view. A day already laid out
      // belongs to another bar (possible with old duplicate rows).
      var visible = [];
      findBookingSpanSegment(b).every(function (x) {
        if (x.date < dateStr) return true;
        if (x.date > dates[dates.length - 1] || info[x.id]) return false;
        visible.push(x);
        return true;
      });
      visible.forEach(function (x, i) {
        var cls = '';
        if (visible.length > 1) cls = i === 0 ? 'span-s' : (i === visible.length - 1 ? 'span-e' : 'span-m');
        info[x.id] = { cls: cls, lane: 0, labelDays: i === 0 ? visible.length : 0 };
      });
      bars.push({ start: dayIdx, bookings: visible, first: b });
    });
  });

  // Longest first within a day, then a fixed order, so a redraw never reshuffles
  bars.sort(function (a, b) {
    return a.start - b.start || b.bookings.length - a.bookings.length ||
      a.first.project_id - b.first.project_id || a.first.id - b.first.id;
  });
  // Leave is always drawn first, so it owns the top lane on its days
  var taken = dates.map(function (dateStr) { return lMap[resourceId + '_' + dateStr] ? [true] : []; });
  var laneOfProject = {};
  bars.forEach(function (bar) {
    var isFree = function (lane) {
      return bar.bookings.every(function (_, i) { return !taken[bar.start + i][lane]; });
    };
    // Prefer the lane this project already uses in the row
    var lane = laneOfProject[bar.first.project_id];
    if (lane === undefined || !isFree(lane)) {
      lane = 0;
      while (!isFree(lane)) lane++;
    }
    if (laneOfProject[bar.first.project_id] === undefined) laneOfProject[bar.first.project_id] = lane;
    bar.bookings.forEach(function (b, i) {
      taken[bar.start + i][lane] = true;
      info[b.id].lane = lane;
    });
  });
  return info;
}

/** One day's blocks in lane order, with spacers holding the empty lanes above them. */
function buildLanesHTML(dayBookings, layout, hasLeave, buildBlock) {
  var html = '';
  var nextLane = hasLeave ? 1 : 0;
  dayBookings.slice().sort(function (a, b) {
    return layout[a.id].lane - layout[b.id].lane;
  }).forEach(function (b) {
    for (; nextLane < layout[b.id].lane; nextLane++) html += '<div class="lane-spacer"></div>';
    html += buildBlock(b, layout[b.id]);
    nextLane++;
  });
  return html;
}

/** Hours and project, written once and spread along the whole bar. */
function buildBarLabelHTML(b, bar) {
  if (!bar.labelDays) return '';
  return '<div class="bar-label" style="--bar-days:' + bar.labelDays + '"><span class="bar-label-text">' +
    '<span class="booking-hours">' + b.hours + 'h</span> ' +
    '<span class="booking-project">' + esc(b.project_name + (b.scope_name ? ' - ' + b.scope_name : '')) + '</span>' +
  '</span></div>';
}

/** Resize handles on the bar's ends, scissors on the seams between its days. */
function buildBarHandlesHTML(b, bar) {
  var isStart = !bar.cls || bar.cls === 'span-s';
  var isEnd = !bar.cls || bar.cls === 'span-e';
  return (isStart ? '<div class="resize-handle-left"></div>' : '') +
    (isEnd
      ? '<div class="resize-handle"></div>'
      : '<div class="split-handle" data-booking-id="' + b.id + '" title="' + escAttr(t('schedule.split_booking')) + '"></div>');
}

/* --------------------------------------------------
   Single resource row
   -------------------------------------------------- */
function buildResourceRow(r, days, bMap, lMap, util) {
  var initial = r.name.charAt(0);
  var avatarHtml = r.avatar
    ? '<img class="resource-avatar" src="' + r.avatar + '" style="object-fit:cover;">'
    : '<div class="resource-avatar" style="background:' + (r.color || '#3B7DDD') + '">' + initial + '</div>';

  var html = '<tr>' +
    '<td><div class="resource-cell">' +
      avatarHtml +
      '<div class="resource-info">' +
        '<div class="resource-name">' + esc(r.name) + '</div>' +
        '<div class="resource-role">' + esc(r.role || '') + '</div>' +
        buildResourceUtilHTML(util) +
      '</div>' +
    '</div></td>';

  var layout = layoutResourceBars(r.id, days, bMap, lMap);
  var canBookRow = typeof canBookForResource === 'function' ? canBookForResource(r.id) : true;
  var capPerDay = r.hours_per_day || 8;

  days.forEach(function (d) {
    var dateStr = fmt(d);
    var key = r.id + '_' + dateStr;
    var dayBookings = bMap[key] || [];
    var dayLeave    = lMap[key];

    var totalH = 0;
    dayBookings.forEach(function (b) { totalH += b.hours; });

    var cellCls = 'booking-cell';
    if (isWeekend(d)) cellCls += ' weekend';
    if (isToday(d)) cellCls += ' today-col';

    var hintAttr = '';
    if (canBookRow && !dayLeave && totalH < capPerDay) {
      var rem = Math.round((capPerDay - totalH) * 10) / 10;
      var hintText = totalH === 0 ? '+' : ('+ ' + t('schedule.rem_hours', { hours: rem }));
      hintAttr = ' data-cell-hint="' + escAttr(hintText) + '"';
    }

    html += '<td class="' + cellCls + '" data-resource="' + r.id + '" data-date="' + dateStr + '"' + hintAttr + '>';

    /* leave block */
    if (dayLeave) {
      var leaveLabel = getLeaveLabel(dayLeave.type);
      var leaveCls = 'booking-block leave-block';
      if (dayLeave.type === 'sick') leaveCls += ' sick';
      else if (dayLeave.type === 'personal') leaveCls += ' personal';
      else if (dayLeave.type === 'holiday') leaveCls += ' holiday';
      html += '<div class="' + leaveCls + '" data-leave-id="' + dayLeave.id + '"' +
        ' title="' + escAttr(leaveLabel + (dayLeave.notes ? ': ' + dayLeave.notes : '') + ' · ' + t('schedule.leave_click_hint')) + '">' +
        leaveLabel + '</div>';
    }

    /* booking blocks */
    html += buildLanesHTML(dayBookings, layout, !!dayLeave, function (b, bar) {
      var projColor = b.project_color || '#6366F1';
      var isStart = !bar.cls || bar.cls === 'span-s';
      var cls = 'booking-block' + (b.is_tentative ? ' tentative' : '') + (bar.cls ? ' ' + bar.cls : '') +
        (bar.labelDays ? ' has-label' : '') + ((b._optimistic || b.id < 0) ? ' booking-syncing' : '');
      return '<div class="' + cls + '"' +
        ' style="background:' + projColor + '30;' + (isStart ? 'border-left:3px solid ' + projColor + ';' : '') + '"' +
        ' data-booking-id="' + b.id + '"' +
        ' data-project-id="' + b.project_id + '"' +
        ' data-resource-id="' + b.resource_id + '"' +
        ' data-date="' + b.date + '">' +
        buildBarLabelHTML(b, bar) + buildBarHandlesHTML(b, bar) +
      '</div>';
    });

    if (totalH > 0) {
      var overCls = totalH > capPerDay ? ' overbooked' : '';
      html += '<span class="day-total' + overCls + '">' + totalH + 'h</span>';
    }

    html += '</td>';
  });

  html += '</tr>';
  return html;
}

function getLeaveLabel(type) {
  var labels = { vacation: t('schedule.leave_label'), sick: t('schedule.leave_sick'), personal: t('schedule.leave_personal'), holiday: t('schedule.leave_holiday'), other: t('schedule.leave_other') };
  return labels[type] || t('schedule.leave_label');
}

/* --------------------------------------------------
   Resize booking duration (ResourceGuru style)
   -------------------------------------------------- */
