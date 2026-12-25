/* schedule/08-interactive.js — Rich hovercard, quick context menu, crosshair, filter bar & spotlight */

/* ---- Filter & Collapse state ---- */
var _scheduleFilters = {
  query: '',
  team: '',
  projectId: '',
  capacity: 'all'
};
var _collapsedTeams = Object.create(null);

function computeResourceUtilization(r, days, bMap) {
  var capPerDay = Number(r.hours_per_day) || 8;
  var workdays = 0;
  var booked = 0;
  var hasOverbookedDay = false;
  var hasAvailableWorkday = false;

  for (var i = 0; i < days.length; i++) {
    var d = days[i];
    var dateStr = fmt(d);
    var list = bMap[r.id + '_' + dateStr] || [];
    var dayH = 0;
    for (var j = 0; j < list.length; j++) {
      dayH += Number(list[j].hours) || 0;
    }
    booked += dayH;
    if (dayH > capPerDay) hasOverbookedDay = true;
    if (isScheduleWorkday(d)) {
      workdays++;
      if (dayH < capPerDay && !hasLeaveOnDate(r.id, dateStr)) {
        hasAvailableWorkday = true;
      }
    }
  }
  var totalCap = workdays * capPerDay;
  var pct = totalCap > 0 ? Math.round((booked / totalCap) * 100) : 0;
  return {
    booked: Math.round(booked * 10) / 10,
    capacity: totalCap,
    pct: pct,
    hasOverbookedDay: hasOverbookedDay,
    hasAvailableWorkday: hasAvailableWorkday
  };
}

function matchesScheduleFilters(r, util) {
  if (_scheduleFilters.team && teamNameOf(r) !== _scheduleFilters.team) return false;
  var q = (_scheduleFilters.query || '').trim();
  if (q && !window.CrewNameSearch.matchesText(q, [r.name, r.team, r.role])) return false;
  if (_scheduleFilters.capacity === 'available') return util.hasAvailableWorkday;
  if (_scheduleFilters.capacity === 'overloaded') return util.hasOverbookedDay || util.pct > 100;
  return true;
}

/** Ids of the people the current filters let through. */
var _filterMatches = Object.create(null);

function applyScheduleFilters() {
  _filterMatches = Object.create(null);
  (state.resources || []).forEach(function (r) {
    if (_utilById[r.id] && matchesScheduleFilters(r, _utilById[r.id])) _filterMatches[r.id] = true;
  });
  syncScheduleRows();
  syncGridTabStop();
}

/** Show the rows the filters and collapsed teams allow, and refresh the team headings. */
function syncScheduleRows() {
  var grid = document.getElementById('schedule-grid');
  if (!grid) return;
  var teamByRid = Object.create(null);
  var membersByTeam = Object.create(null);
  (state.resources || []).forEach(function (r) {
    var tm = teamNameOf(r);
    teamByRid[r.id] = tm;
    if (_filterMatches[r.id]) (membersByTeam[tm] = membersByTeam[tm] || []).push(r);
  });

  grid.querySelectorAll('tr[data-rid]').forEach(function (tr) {
    tr.hidden = !_filterMatches[tr.dataset.rid] || !!_collapsedTeams[teamByRid[tr.dataset.rid]];
  });
  grid.querySelectorAll('tr[data-team]').forEach(function (tr) {
    var members = membersByTeam[tr.dataset.team];
    var collapsed = !!_collapsedTeams[tr.dataset.team];
    tr.hidden = !members;
    tr.classList.toggle('is-collapsed', collapsed);
    tr.querySelector('button').setAttribute('aria-expanded', String(!collapsed));
    if (members) {
      tr.querySelector('.team-meta').textContent =
        t('schedule.team_members', { count: members.length }) + ' · ' + teamUtilizationPct(members) + '%';
    }
  });

  var noMatch = (state.resources || []).length > 0 && Object.keys(membersByTeam).length === 0;
  var empty = grid.querySelector('.sched-empty-state');
  if (empty) empty.hidden = !noMatch;
  grid.querySelectorAll('.schedule-table, .month-scroll').forEach(function (el) { el.hidden = noMatch; });
}

function populateScheduleFilterOptions(resources, bookings) {
  var teamSel = document.getElementById('schedule-filter-team');
  if (teamSel) {
    var teamSet = Object.create(null);
    (resources || []).forEach(function (r) {
      var tm = r.team || t('manage.ungrouped');
      teamSet[tm] = true;
    });
    var teams = Object.keys(teamSet);
    if (_scheduleFilters.team && !teamSet[_scheduleFilters.team]) {
      _scheduleFilters.team = '';
    }
    var curTeam = _scheduleFilters.team || '';
    var html = '<option value="">' + esc(t('schedule.filter_all_teams')) + '</option>';
    teams.forEach(function (tm) {
      html += '<option value="' + escAttr(tm) + '"' + (tm === curTeam ? ' selected' : '') + '>' + esc(tm) + '</option>';
    });
    teamSel.innerHTML = html;
  }

  var projSel = document.getElementById('schedule-filter-project');
  if (projSel) {
    var projMap = Object.create(null);
    (bookings || []).forEach(function (b) {
      if (!b.project_id || projMap[b.project_id]) return;
      projMap[b.project_id] = {
        id: b.project_id,
        name: b.project_name || ('#' + b.project_id),
        client: b.client_name || ''
      };
    });
    var projs = Object.keys(projMap).map(function (k) { return projMap[k]; }).sort(function (a, b) {
      return a.name.localeCompare(b.name);
    });
    if (_scheduleFilters.projectId && !projMap[_scheduleFilters.projectId]) {
      _scheduleFilters.projectId = '';
    }
    var curProj = String(_scheduleFilters.projectId || '');
    var pHtml = '<option value="">' + esc(t('schedule.filter_all_projects')) + '</option>';
    projs.forEach(function (p) {
      var label = p.name + (p.client ? ' · ' + p.client : '');
      pHtml += '<option value="' + p.id + '"' + (String(p.id) === curProj ? ' selected' : '') + '>' + esc(label) + '</option>';
    });
    projSel.innerHTML = pHtml;
  }

  syncScheduleFilterChrome();
}

function syncScheduleFilterChrome() {
  var hasAny = !!(
    (_scheduleFilters.query || '').trim() ||
    _scheduleFilters.team ||
    _scheduleFilters.projectId ||
    (_scheduleFilters.capacity && _scheduleFilters.capacity !== 'all')
  );
  var clearBtn = document.getElementById('schedule-filter-clear');
  if (clearBtn) clearBtn.hidden = !hasAny;

  // On phones the selects sit behind a button, so say how many are in use
  var toggle = document.getElementById('schedule-filter-toggle');
  if (toggle) {
    var inUse = [_scheduleFilters.team, _scheduleFilters.projectId, _scheduleFilters.capacity !== 'all'].filter(Boolean).length;
    toggle.querySelector('.sched-filter-count').textContent = inUse || '';
  }

  var searchClear = document.getElementById('schedule-search-clear');
  if (searchClear) searchClear.hidden = !((_scheduleFilters.query || '').trim());

  var projSel = document.getElementById('schedule-filter-project');
  if (projSel) projSel.classList.toggle('is-active', !!_scheduleFilters.projectId);

  var teamSel = document.getElementById('schedule-filter-team');
  if (teamSel) teamSel.classList.toggle('is-active', !!_scheduleFilters.team);

  document.querySelectorAll('#schedule-filter-cap .sched-cap-pill').forEach(function (btn) {
    btn.classList.toggle('active', btn.dataset.cap === _scheduleFilters.capacity);
  });
}

function applyProjectSpotlight() {
  var grid = document.getElementById('schedule-grid');
  if (!grid) return;
  var pid = _scheduleFilters.projectId ? String(_scheduleFilters.projectId) : '';
  if (!pid && !grid.classList.contains('schedule-spotlight-active')) return;
  grid.classList.toggle('schedule-spotlight-active', !!pid);
  grid.querySelectorAll('.booking-block, .m-booking').forEach(function (el) {
    if (!pid) {
      el.classList.remove('spotlight-match');
    } else {
      el.classList.toggle('spotlight-match', el.dataset.projectId === pid);
    }
  });
}

function resetScheduleFilters() {
  _scheduleFilters.query = '';
  _scheduleFilters.team = '';
  _scheduleFilters.projectId = '';
  _scheduleFilters.capacity = 'all';
  var searchEl = document.getElementById('schedule-filter-search');
  if (searchEl) searchEl.value = '';
  var teamSel = document.getElementById('schedule-filter-team');
  if (teamSel) teamSel.value = '';
  var projSel = document.getElementById('schedule-filter-project');
  if (projSel) projSel.value = '';
  syncScheduleFilterChrome();
  applyProjectSpotlight();
  applyScheduleFilters();
}

/* ---- Rich Hover Card ---- */
var bookingHoverCard = (function () {
  var el = null;
  var openTimer = null;
  var hideTimer = null;
  var currentBookingId = null;
  var isOpen = false;

  function ensureEl() {
    if (el && el.isConnected) return el;
    el = document.createElement('div');
    el.className = 'schedule-hovercard';
    el.setAttribute('role', 'tooltip');
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    return el;
  }

  function clearTimers() {
    if (openTimer) { clearTimeout(openTimer); openTimer = null; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
  }

  function renderCard(booking) {
    var card = ensureEl();
    card.textContent = '';

    var span = findBookingSpanSegment(booking);
    if (!span || !span.length) span = [booking];
    var spanStart = span[0].date;
    var spanEnd = span[span.length - 1].date;
    var spanDays = span.length;
    var projColor = booking.project_color || '#2563EB';

    // Header: color dot + project name + status pill
    var head = document.createElement('div');
    head.className = 'shc-head';

    var dot = document.createElement('span');
    dot.className = 'shc-dot';
    dot.style.background = projColor;
    head.appendChild(dot);

    var titleWrap = document.createElement('div');
    titleWrap.className = 'shc-title-wrap';
    var titleEl = document.createElement('div');
    titleEl.className = 'shc-title';
    titleEl.textContent = booking.project_name || '';
    titleWrap.appendChild(titleEl);

    if (booking.client_name || booking.scope_name) {
      var subEl = document.createElement('div');
      subEl.className = 'shc-sub';
      subEl.textContent = [booking.client_name, booking.scope_name].filter(Boolean).join(' · ');
      titleWrap.appendChild(subEl);
    }
    head.appendChild(titleWrap);

    var statusPill = document.createElement('span');
    statusPill.className = 'shc-status' + (booking.is_tentative ? ' is-tentative' : '');
    statusPill.textContent = booking.is_tentative ? t('schedule.tentative') : t('schedule.confirmed');
    head.appendChild(statusPill);
    card.appendChild(head);

    // Metrics row: date span + hours
    var meta = document.createElement('div');
    meta.className = 'shc-meta';

    var rangeChip = document.createElement('span');
    rangeChip.className = 'shc-chip';
    rangeChip.textContent = formatDateRangeShort(spanStart, spanEnd) + ' · ' + spanDays + t('schedule.days');
    meta.appendChild(rangeChip);

    var hoursChip = document.createElement('span');
    hoursChip.className = 'shc-chip shc-chip-strong';
    var totalH = Math.round((Number(booking.hours) || 0) * spanDays * 10) / 10;
    hoursChip.textContent = spanDays > 1
      ? (booking.hours + 'h/' + t('schedule.days') + ' · ' + totalH + 'h')
      : (booking.hours + 'h');
    meta.appendChild(hoursChip);

    card.appendChild(meta);

    // Details: booker + notes
    if (booking.created_by_name) {
      var row = document.createElement('div');
      row.className = 'shc-detail';
      row.textContent = t('schedule.booker') + ': ' + booking.created_by_name;
      card.appendChild(row);
    }
    if (booking.notes) {
      var notesEl = document.createElement('div');
      notesEl.className = 'shc-notes';
      notesEl.textContent = booking.notes;
      card.appendChild(notesEl);
    }

    var footer = document.createElement('div');
    footer.className = 'shc-footer';
    footer.textContent = t('schedule.hover_hint');
    card.appendChild(footer);
  }

  function positionNear(anchorEl) {
    if (!el || !anchorEl) return;
    var r = anchorEl.getBoundingClientRect();
    var cardRect = el.getBoundingClientRect();
    var w = cardRect.width || 260;
    var h = cardRect.height || 110;
    var pad = 10;

    var left = r.left + r.width / 2 - w / 2;
    left = Math.max(pad, Math.min(window.innerWidth - w - pad, left));

    var top = r.bottom + 8;
    if (top + h + pad > window.innerHeight) {
      top = Math.max(pad, r.top - h - 8);
    }
    el.style.transform = 'translate3d(' + Math.round(left) + 'px,' + Math.round(top) + 'px,0)';
  }

  function showForBlock(block) {
    if (!block || !block.isConnected) return;
    if (bookingContextMenu.isOpen()) return;
    var bid = parseInt(block.dataset.bookingId, 10);
    if (!bid || bid < 0) return;
    var booking = lookupBookingById(bid);
    if (!booking) return;

    currentBookingId = bid;
    renderCard(booking);
    el.classList.add('visible');
    el.setAttribute('aria-hidden', 'false');
    isOpen = true;
    positionNear(block);
  }

  return {
    scheduleOpen: function (block) {
      clearTimers();
      var bid = parseInt(block.dataset.bookingId, 10);
      if (!bid || bid < 0) return;
      if (isOpen && currentBookingId === bid) return;
      // 0ms delay when moving across booking blocks, 260ms on initial hover
      var delay = isOpen ? 0 : 260;
      openTimer = setTimeout(function () {
        showForBlock(block);
      }, delay);
    },
    scheduleHide: function () {
      if (openTimer) { clearTimeout(openTimer); openTimer = null; }
      if (!isOpen) return;
      hideTimer = setTimeout(function () {
        bookingHoverCard.hide();
      }, 120);
    },
    hide: function () {
      clearTimers();
      currentBookingId = null;
      isOpen = false;
      if (el) {
        el.classList.remove('visible');
        el.setAttribute('aria-hidden', 'true');
      }
    },
    isOpen: function () { return isOpen; }
  };
})();

/* ---- Quick-Action Context Menu (Right-click on booking) ---- */
var bookingContextMenu = (function () {
  var menuEl = null;
  var activeBookingId = null;
  var open = false;

  function ensureMenu() {
    if (menuEl && menuEl.isConnected) return menuEl;
    menuEl = document.createElement('div');
    menuEl.className = 'schedule-context-menu';
    menuEl.setAttribute('role', 'menu');
    menuEl.tabIndex = -1;
    menuEl.hidden = true;
    document.body.appendChild(menuEl);

    menuEl.addEventListener('keydown', function (e) {
      if (!open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close(true);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        var items = Array.prototype.slice.call(menuEl.querySelectorAll('button:not(:disabled)'));
        if (!items.length) return;
        var idx = items.indexOf(document.activeElement);
        var next = e.key === 'ArrowDown'
          ? (idx + 1) % items.length
          : (idx - 1 + items.length) % items.length;
        items[next].focus();
      }
    });
    return menuEl;
  }

  function close(restoreFocus) {
    if (!open) return;
    open = false;
    activeBookingId = null;
    var returnFocus = restoreFocus || menuEl.contains(document.activeElement);
    menuEl.classList.remove('open');
    menuEl.hidden = true;
    if (returnFocus) syncGridTabStop(true);
  }

  /** Change a few fields of one booking at once, sending only those fields. */
  async function quickUpdateBookingField(booking, patch, undoLabel) {
    var rid = booking.resource_id;
    var bid = booking.id;
    var prev = {};
    Object.keys(patch).forEach(function (field) { prev[field] = booking[field]; });

    function applyLocal(values, highlight) {
      var cur = lookupBookingById(bid);
      if (cur) Object.assign(cur, values);
      renderScheduleRowsOptimistic(rid, highlight ? { highlightIds: [bid] } : null);
    }

    applyLocal(patch, true);
    try {
      await (window.apiBookingWithConflictConfirm || api)('/api/bookings/' + bid, { method: 'PUT', body: patch });
      invalidateScheduleApiCaches();
      pushScheduleUndo(undoLabel, async function () {
        applyLocal(prev, true);
        try {
          await api('/api/bookings/' + bid, {
            method: 'PUT',
            body: Object.assign({}, prev, { expected: patch, force: true })
          });
          invalidateScheduleApiCaches();
        } catch (err) {
          applyLocal(patch);
          throw err;
        }
      });
    } catch (err) {
      applyLocal(prev);
      toast(t('schedule.update_failed') + (err && err.message ? ': ' + err.message : ''), 'error');
    }
  }

  function quickDuplicateNextDay(booking) {
    var rid = booking.resource_id;
    var span = findBookingSpanSegment(booking);
    var lastDate = (span && span.length) ? span[span.length - 1].date : booking.date;
    var nextDate = addDaysYmd(lastDate, 1);

    var tempBookings = createOptimisticBookingsForRange(booking, nextDate, nextDate);
    if (!tempBookings.length) {
      toast(t('schedule.duplicate_booking'), 'info');
      return;
    }
    var tempIds = tempBookings.map(function (c) { return c.id; });
    renderScheduleRowsOptimistic(rid, { highlightIds: tempIds });

    (window.apiBookingWithConflictConfirm || api)('/api/bookings', {
      method: 'POST',
      body: {
        resource_id: rid,
        project_id: booking.project_id,
        project_scope_id: booking.project_scope_id || null,
        date: nextDate,
        end_date: nextDate,
        hours: booking.hours,
        notes: booking.notes || '',
        is_tentative: booking.is_tentative ? 1 : 0
      }
    })
      .then(function (res) {
        reconcileOptimisticExtend(rid, tempBookings, res, t('schedule.booking_copied'));
      })
      .catch(function (err) {
        removeBookingsByIds(tempIds);
        renderScheduleRowsOptimistic(rid);
        toast(t('schedule.copy_failed') + (err && err.message ? ': ' + err.message : ''), 'error');
      });
  }

  function quickDeleteBookings(bookingsToDelete, label) {
    if (!bookingsToDelete || !bookingsToDelete.length) return;
    var snapshots = bookingsToDelete.map(function (b) { return Object.assign({}, b); });
    var ids = snapshots.map(function (b) { return b.id; });
    var rid = snapshots[0].resource_id;

    removeBookingsByIds(ids);
    renderScheduleRowsOptimistic(rid);

    var req = ids.length === 1
      ? api('/api/bookings/' + ids[0], { method: 'DELETE' })
      : api('/api/bookings/batch-delete', { method: 'POST', body: { ids: ids } });

    req
      .then(function () {
        invalidateScheduleApiCaches();
        pushScheduleUndo(label, function () {
          return restoreDeletedBookings(snapshots);
        });
      })
      .catch(function (err) {
        _allBookings = _allBookings.concat(snapshots);
        renderScheduleRowsOptimistic(rid);
        toast((err && err.message) || t('common.delete_failed'), 'error');
      });
  }

  function openForBooking(booking, clientX, clientY, triggerEl) {
    bookingHoverCard.hide();
    var m = ensureMenu();
    m.textContent = '';
    activeBookingId = booking.id;
    if (triggerEl) rememberGridStop(triggerEl);

    var canEdit = canBookForResource(booking.resource_id);
    var span = findBookingSpanSegment(booking);
    if (!span || !span.length) span = [booking];
    var idxInSpan = -1;
    for (var i = 0; i < span.length; i++) {
      if (span[i].id === booking.id) { idxInSpan = i; break; }
    }
    var canSplitHere = canEdit && span.length > 1 && idxInSpan >= 0 && idxInSpan < span.length - 1;

    // Header summary
    var header = document.createElement('div');
    header.className = 'scm-header';
    var dot = document.createElement('span');
    dot.className = 'shc-dot';
    dot.style.background = booking.project_color || '#2563EB';
    header.appendChild(dot);
    var hText = document.createElement('span');
    hText.className = 'scm-header-title';
    hText.textContent = (booking.project_name || '') + ' · ' + shortYmd(booking.date);
    header.appendChild(hText);
    m.appendChild(header);

    if (canEdit) {
      // Quick hours pills
      var hoursRow = document.createElement('div');
      hoursRow.className = 'scm-hours-row';
      var hoursLbl = document.createElement('span');
      hoursLbl.className = 'scm-hours-label';
      hoursLbl.textContent = t('schedule.ctx_hours');
      hoursRow.appendChild(hoursLbl);

      var pillsWrap = document.createElement('div');
      pillsWrap.className = 'scm-hours-pills';
      [2, 4, 6, 8].forEach(function (h) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'scm-hour-pill' + (parseFloat(booking.hours) === h ? ' active' : '');
        btn.setAttribute('role', 'menuitem');
        btn.textContent = h + 'h';
        btn.addEventListener('click', function () {
          close(false);
          if (parseFloat(booking.hours) === h) return;
          quickUpdateBookingField(booking, { hours: h }, t('schedule.hours_changed', { hours: h }));
        });
        pillsWrap.appendChild(btn);
      });
      hoursRow.appendChild(pillsWrap);
      m.appendChild(hoursRow);

      var div1 = document.createElement('div');
      div1.className = 'scm-divider';
      m.appendChild(div1);

      // Toggle tentative
      var tentBtn = document.createElement('button');
      tentBtn.type = 'button';
      tentBtn.className = 'scm-item';
      tentBtn.setAttribute('role', 'menuitem');
      tentBtn.textContent = booking.is_tentative ? t('schedule.ctx_confirm') : t('schedule.ctx_tentative');
      tentBtn.addEventListener('click', function () {
        close(false);
        var nextTent = booking.is_tentative ? 0 : 1;
        quickUpdateBookingField(
          booking,
          { is_tentative: nextTent },
          nextTent ? t('schedule.status_tentative') : t('schedule.status_confirmed')
        );
      });
      m.appendChild(tentBtn);

      // Move: pick the destination next. Works by touch and keyboard, and across weeks.
      var moveBtn = document.createElement('button');
      moveBtn.type = 'button';
      moveBtn.className = 'scm-item';
      moveBtn.setAttribute('role', 'menuitem');
      moveBtn.textContent = t('schedule.ctx_move');
      moveBtn.addEventListener('click', function () {
        close(false);
        bookingMover.start(booking);
      });
      m.appendChild(moveBtn);

      // Duplicate next day
      var dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'scm-item';
      dupBtn.setAttribute('role', 'menuitem');
      dupBtn.textContent = t('schedule.ctx_dup_next');
      dupBtn.addEventListener('click', function () {
        close(false);
        quickDuplicateNextDay(booking);
      });
      m.appendChild(dupBtn);

      // Split if applicable
      if (canSplitHere) {
        var splitBtn = document.createElement('button');
        splitBtn.type = 'button';
        splitBtn.className = 'scm-item';
        splitBtn.setAttribute('role', 'menuitem');
        splitBtn.textContent = t('schedule.ctx_split');
        splitBtn.addEventListener('click', function () {
          close(false);
          window.splitBooking(booking.id);
        });
        m.appendChild(splitBtn);
      }

      // Full edit
      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'scm-item';
      editBtn.setAttribute('role', 'menuitem');
      editBtn.textContent = t('schedule.ctx_edit');
      editBtn.addEventListener('click', function () {
        close(false);
        window.editBooking(booking.id);
      });
      m.appendChild(editBtn);

      var div2 = document.createElement('div');
      div2.className = 'scm-divider';
      m.appendChild(div2);

      // Delete day
      var delDayBtn = document.createElement('button');
      delDayBtn.type = 'button';
      delDayBtn.className = 'scm-item scm-danger';
      delDayBtn.setAttribute('role', 'menuitem');
      delDayBtn.textContent = t('schedule.ctx_delete_day');
      delDayBtn.addEventListener('click', function () {
        close(false);
        quickDeleteBookings([booking], t('schedule.booking_deleted'));
      });
      m.appendChild(delDayBtn);

      // Delete whole span if multi-day
      if (span.length > 1) {
        var delSpanBtn = document.createElement('button');
        delSpanBtn.type = 'button';
        delSpanBtn.className = 'scm-item scm-danger';
        delSpanBtn.setAttribute('role', 'menuitem');
        delSpanBtn.textContent = t('schedule.ctx_delete_span', { count: span.length });
        delSpanBtn.addEventListener('click', function () {
          close(false);
          quickDeleteBookings(span, t('schedule.batch_deleted'));
        });
        m.appendChild(delSpanBtn);
      }
    } else {
      var noPerm = document.createElement('div');
      noPerm.className = 'scm-readonly';
      noPerm.textContent = t('schedule.no_edit_permission');
      m.appendChild(noPerm);
    }

    m.hidden = false;
    m.classList.add('open');
    open = true;

    // Position inside viewport
    var rect = m.getBoundingClientRect();
    var pad = 8;
    var x = Math.min(clientX, window.innerWidth - (rect.width || 210) - pad);
    var y = Math.min(clientY, window.innerHeight - (rect.height || 240) - pad);
    x = Math.max(pad, x);
    y = Math.max(pad, y);
    m.style.left = Math.round(x) + 'px';
    m.style.top = Math.round(y) + 'px';

    var firstItem = m.querySelector('button:not(:disabled)');
    if (firstItem) firstItem.focus();
  }

  return {
    open: openForBooking,
    close: close,
    isOpen: function () { return open; },
    isOpenFor: function (bookingId) { return open && activeBookingId === bookingId; },
    contains: function (node) { return !!(menuEl && menuEl.contains(node)); }
  };
})();

/* ---- Crosshair Highlight (Row + Column) ---- */
var _crosshairLastTh = null;
var _crosshairLastRowTd = null;

function clearCrosshairHighlight() {
  if (_crosshairLastTh) {
    _crosshairLastTh.classList.remove('col-hover');
    _crosshairLastTh = null;
  }
  if (_crosshairLastRowTd) {
    _crosshairLastRowTd.classList.remove('row-hover');
    _crosshairLastRowTd = null;
  }
}

function updateCrosshairForCell(grid, cell) {
  if (!cell) {
    clearCrosshairHighlight();
    return;
  }
  var dateStr = cell.dataset.date;
  var tr = cell.closest('tr');
  var rowFirstTd = tr ? tr.querySelector('td:first-child') : null;
  var colTh = dateStr ? grid.querySelector('th[data-date="' + dateStr + '"]') : null;

  if (_crosshairLastTh !== colTh) {
    if (_crosshairLastTh) _crosshairLastTh.classList.remove('col-hover');
    if (colTh) colTh.classList.add('col-hover');
    _crosshairLastTh = colTh;
  }
  if (_crosshairLastRowTd !== rowFirstTd) {
    if (_crosshairLastRowTd) _crosshairLastRowTd.classList.remove('row-hover');
    if (rowFirstTd) rowFirstTd.classList.add('row-hover');
    _crosshairLastRowTd = rowFirstTd;
  }
}

/* ---- Shortcuts Cheat-Sheet Popover ---- */
function renderShortcutsPopover() {
  var pop = document.getElementById('schedule-shortcuts-popover');
  if (!pop) return;
  var modKey = isMacPlatform() ? '⌘' : 'Ctrl';
  var rows = [
    { keys: '← / →', label: t('schedule.sc_prev_next') },
    { keys: 'T', label: t('schedule.sc_today') },
    { keys: 'W / M', label: t('schedule.sc_views') },
    { keys: 'N', label: t('schedule.sc_new') },
    { keys: modKey + ' + Z', label: t('schedule.sc_undo') },
    { keys: 'Alt + Drag', label: t('schedule.sc_copy') },
    { keys: 'Right Click', label: t('schedule.sc_context') },
    { keys: 'Tab, ↑ ↓ ← →', label: t('schedule.sc_grid') },
    { keys: 'Enter', label: t('schedule.sc_open') },
    { keys: 'Shift + F10', label: t('schedule.sc_menu') }
  ];
  pop.textContent = '';
  var title = document.createElement('div');
  title.className = 'ssp-title';
  title.textContent = t('schedule.shortcuts_title');
  pop.appendChild(title);

  rows.forEach(function (r) {
    var row = document.createElement('div');
    row.className = 'ssp-row';
    var k = document.createElement('kbd');
    k.textContent = r.keys;
    var lbl = document.createElement('span');
    lbl.textContent = r.label;
    row.appendChild(lbl);
    row.appendChild(k);
    pop.appendChild(row);
  });
}

function toggleShortcutsPopover(forceState) {
  var pop = document.getElementById('schedule-shortcuts-popover');
  var btn = document.getElementById('btn-schedule-shortcuts');
  if (!pop || !btn) return;
  var nextOpen = typeof forceState === 'boolean' ? forceState : pop.hidden;
  if (nextOpen) {
    renderShortcutsPopover();
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
  } else {
    pop.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  }
}

/* ---- One-time wiring for schedule interactive enhancements ---- */
document.addEventListener('DOMContentLoaded', function () {
  var grid = document.getElementById('schedule-grid');

  // Filter bar events
  var searchInput = document.getElementById('schedule-filter-search');
  var searchClear = document.getElementById('schedule-search-clear');
  var teamSelect = document.getElementById('schedule-filter-team');
  var projSelect = document.getElementById('schedule-filter-project');
  var capGroup = document.getElementById('schedule-filter-cap');
  var clearAllBtn = document.getElementById('schedule-filter-clear');
  var shortcutsBtn = document.getElementById('btn-schedule-shortcuts');

  if (searchInput) {
    var searchTimer = null;
    function applySearch(val) {
      _scheduleFilters.query = val || '';
      syncScheduleFilterChrome();
      applyScheduleFilters();
    }
    if (window.CrewNameSearch && typeof window.CrewNameSearch.bindInput === 'function') {
      window.CrewNameSearch.bindInput(searchInput, function (val) {
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = setTimeout(function () { applySearch(val); }, 90);
      });
    } else {
      var composing = false;
      searchInput.addEventListener('compositionstart', function () { composing = true; });
      searchInput.addEventListener('compositionend', function () {
        composing = false;
        applySearch(searchInput.value);
      });
      searchInput.addEventListener('input', function () {
        if (composing) return;
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = setTimeout(function () { applySearch(searchInput.value); }, 90);
      });
    }
  }

  if (searchClear) {
    searchClear.addEventListener('click', function () {
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      _scheduleFilters.query = '';
      syncScheduleFilterChrome();
      applyScheduleFilters();
    });
  }

  if (teamSelect) {
    teamSelect.addEventListener('change', function () {
      _scheduleFilters.team = teamSelect.value || '';
      syncScheduleFilterChrome();
      applyScheduleFilters();
    });
  }

  if (projSelect) {
    projSelect.addEventListener('change', function () {
      _scheduleFilters.projectId = projSelect.value || '';
      syncScheduleFilterChrome();
      applyProjectSpotlight();
    });
  }

  if (capGroup) {
    capGroup.addEventListener('click', function (e) {
      var btn = e.target.closest('.sched-cap-pill');
      if (!btn) return;
      _scheduleFilters.capacity = btn.dataset.cap || 'all';
      syncScheduleFilterChrome();
      applyScheduleFilters();
    });
  }

  var filterToggle = document.getElementById('schedule-filter-toggle');
  if (filterToggle) {
    filterToggle.addEventListener('click', function () {
      var open = document.getElementById('schedule-filter-more').classList.toggle('is-open');
      filterToggle.setAttribute('aria-expanded', String(open));
    });
  }

  if (clearAllBtn) {
    clearAllBtn.addEventListener('click', resetScheduleFilters);
  }

  if (shortcutsBtn) {
    shortcutsBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleShortcutsPopover();
    });
  }

  // Close popovers on outside click / Escape / scroll
  document.addEventListener('pointerdown', function (e) {
    if (bookingContextMenu.isOpen() && !bookingContextMenu.contains(e.target)) {
      bookingContextMenu.close(false);
    }
    var pop = document.getElementById('schedule-shortcuts-popover');
    var wrap = e.target && e.target.closest && e.target.closest('.sched-shortcuts-wrap');
    if (pop && !pop.hidden && !wrap) {
      toggleShortcutsPopover(false);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      bookingHoverCard.hide();
      if (bookingContextMenu.isOpen()) bookingContextMenu.close(true);
      toggleShortcutsPopover(false);
    }
  });

  if (grid) {
    // Rich hovercard + crosshair highlight
    grid.addEventListener('mouseover', function (e) {
      var block = e.target && e.target.closest && e.target.closest('.booking-block:not(.leave-block), .m-booking:not(.m-leave)');
      if (block && grid.contains(block)) {
        bookingHoverCard.scheduleOpen(block);
      } else {
        bookingHoverCard.scheduleHide();
      }

      var cell = e.target && e.target.closest && e.target.closest('.booking-cell, .m-day-cell');
      updateCrosshairForCell(grid, cell && grid.contains(cell) ? cell : null);
    });

    grid.addEventListener('mouseleave', function () {
      bookingHoverCard.hide();
      clearCrosshairHighlight();
    });

    grid.addEventListener('mousedown', function () {
      bookingHoverCard.hide();
    }, true);

    grid.addEventListener('scroll', function () {
      if (bookingHoverCard.isOpen()) bookingHoverCard.hide();
      if (bookingContextMenu.isOpen()) bookingContextMenu.close(false);
    }, true);

    // Right-click quick-action context menu on booking blocks
    grid.addEventListener('contextmenu', function (e) {
      var block = e.target && e.target.closest && e.target.closest('.booking-block:not(.leave-block), .m-booking:not(.m-leave)');
      if (!block || !grid.contains(block)) return;
      var bid = parseInt(block.dataset.bookingId, 10);
      if (!bid || bid < 0) return;
      var booking = lookupBookingById(bid);
      if (!booking) return;
      e.preventDefault();
      e.stopPropagation();
      if (bookingContextMenu.isOpenFor(bid)) return; // a long press already opened it
      bookingContextMenu.open(booking, e.clientX, e.clientY, block);
    });

    // Click team divider row to collapse/expand team
    grid.addEventListener('click', function (e) {
      var teamRow = e.target && e.target.closest && e.target.closest('tr.team-divider[data-team], tr.m-team-row[data-team]');
      if (!teamRow || !grid.contains(teamRow)) return;
      var tm = teamRow.dataset.team;
      if (!tm) return;
      _collapsedTeams[tm] = !_collapsedTeams[tm];
      applyScheduleFilters();
    });

    // Empty-state reset button inside grid
    grid.addEventListener('click', function (e) {
      var resetBtn = e.target && e.target.closest && e.target.closest('.sched-empty-reset');
      if (resetBtn) resetScheduleFilters();
    });
  }
});
