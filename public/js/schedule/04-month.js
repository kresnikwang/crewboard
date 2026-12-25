/* schedule/04-month.js — part of schedule module (bundled into schedule.js) */
function buildMonthView(days, teams, bMap, lMap, hMap, resources, utilById) {
  var totalDays = days.length;

  /* --- Column widths (must use inline style on <col> AND explicit
     table width; otherwise long booking content can stretch a body
     cell wider than the corresponding header cell, breaking alignment
     even with table-layout: fixed). --- */
  var RES_COL_W = 220;
  var DAY_COL_W = 60;
  var totalTableW = RES_COL_W + totalDays * DAY_COL_W;

  /* --- Build column group (ensures both tables share exact widths) --- */
  var colgroupHTML = '<colgroup>';
  colgroupHTML += '<col class="m-res-col" style="width:' + RES_COL_W + 'px">';
  for (var ci = 0; ci < totalDays; ci++) colgroupHTML += '<col class="m-day-col" style="width:' + DAY_COL_W + 'px">';
  colgroupHTML += '</colgroup>';

  /* --- Build header row HTML (shared by header table) --- */
  var headerRowHTML = '<tr class="m-day-row">';
  headerRowHTML += '<th class="m-res-hd">' + t('schedule.resource') + '</th>';
  var prevMonth = -1;
  days.forEach(function (d, idx) {
    var cls = [];
    if (isToday(d)) cls.push('m-today');
    if (isWeekend(d)) cls.push('m-weekend');
    var dateStr = fmt(d);
    var holiday = hMap[dateStr];
    if (holiday && holiday.type === 'holiday') cls.push('m-holiday');
    if (holiday && holiday.type === 'workday') cls.push('m-makeup');
    var weekLabel = '';
    if (idx % 7 === 0) {
      var weekNum = getWeekNumber(d);
      weekLabel = '<span class="m-week-label">W' + weekNum + '</span>';
    }
    var holidayDot = '';
    if (holiday) {
      if (holiday.type === 'holiday') {
        holidayDot = '<span class="m-holiday-dot" title="' + holiday.name + '"></span>';
      } else {
        holidayDot = '<span class="m-makeup-dot" title="' + holiday.name + '"></span>';
      }
    }
    /* Show month label inline when month changes */
    var monthLabel = '';
    var m = d.getMonth();
    if (m !== prevMonth) {
      monthLabel = '<span class="m-month-inline">' + MONTH_NAMES[m] + '</span>';
      prevMonth = m;
    }
    var dayNum = '<span class="m-day-num">' + d.getDate() + '</span>';
    headerRowHTML += '<th class="' + cls.join(' ') + '" data-date="' + dateStr + '" style="position:relative">' +
      weekLabel +
      '<span class="m-day-name">' + DAY_SHORT[d.getDay()] + '</span>' +
      monthLabel + dayNum + holidayDot + '</th>';
  });
  headerRowHTML += '</tr>';

  /* --- Build body rows --- */
  var bodyHTML = '';
  Object.keys(teams).forEach(function (teamName) {
    var members = teams[teamName];
    var collapsed = !!(typeof _collapsedTeams !== 'undefined' && _collapsedTeams[teamName]);
    var avgPct = 0;
    if (utilById && members.length) {
      var sumPct = 0;
      members.forEach(function (m) { sumPct += (utilById[m.id] ? utilById[m.id].pct : 0); });
      avgPct = Math.round(sumPct / members.length);
    }
    /* Team divider */
    bodyHTML += '<tr class="m-team-row is-collapsible' + (collapsed ? ' is-collapsed' : '') + '" data-team="' + escAttr(teamName) + '"><td class="m-res-cell m-team-label">' +
      '<div class="team-header-inner">' +
        '<svg class="team-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '<span class="team-label">' + esc(teamName) + '</span>' +
        '<span class="team-meta">' + esc(t('schedule.team_members', { count: members.length })) + ' · ' + avgPct + '%</span>' +
      '</div></td>';
    for (var di = 0; di < totalDays; di++) bodyHTML += '<td></td>';
    bodyHTML += '</tr>';
    if (!collapsed) {
      members.forEach(function (r) {
        bodyHTML += buildMonthResourceRow(r, days, bMap, lMap, utilById ? utilById[r.id] : null);
      });
    }
  });

  /* --- Two-table layout: sticky header + scrollable body --- */
  var tblStyle = ' style="width:' + totalTableW + 'px;table-layout:fixed"';
  var html = '<div class="month-scroll">';
  /* Sticky header table */
  html += '<div class="month-header-sticky">';
  html += '<table class="month-table month-table-header"' + tblStyle + '>';
  html += colgroupHTML;
  html += '<thead>' + headerRowHTML + '</thead>';
  html += '</table></div>';
  /* Body table */
  html += '<table class="month-table month-table-body"' + tblStyle + '>';
  html += colgroupHTML;
  html += '<tbody>' + bodyHTML + '</tbody>';
  html += '</table></div>';
  return html;
}

function buildMonthSpans(days) {
  var spans = [];
  var curMonth = -1, curYear = -1, curSpan = 0;
  days.forEach(function (d) {
    var m = d.getMonth(), y = d.getFullYear();
    if (m === curMonth && y === curYear) {
      curSpan++;
    } else {
      if (curSpan > 0) spans.push({ month: curMonth, year: curYear, span: curSpan });
      curMonth = m; curYear = y; curSpan = 1;
    }
  });
  if (curSpan > 0) spans.push({ month: curMonth, year: curYear, span: curSpan });
  return spans;
}

function getWeekNumber(d) {
  var date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
  var yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
}

function buildMonthResourceRow(r, days, bMap, lMap, util) {
  var initial = r.name.charAt(0);
  var avatarHtml = r.avatar
    ? '<img class="m-res-avatar" src="' + r.avatar + '" style="object-fit:cover;">'
    : '<div class="m-res-avatar" style="background:' + (r.color || '#3B7DDD') + '">' + initial + '</div>';

  var html = '<tr>';
  html += '<td class="m-res-cell"><div class="m-res-inner">' +
    avatarHtml +
    '<div class="m-res-info"><div class="m-res-name">' + esc(r.name) + '</div>' +
    '<div class="m-res-role">' + esc(r.role || '') + '</div>' +
    buildResourceUtilHTML(util) +
    '</div>' +
  '</div></td>';

  // Detect spans for continuous bar rendering
  var spanInfo = detectSpans(r.id, days, bMap);
  var canBookRow = typeof canBookForResource === 'function' ? canBookForResource(r.id) : true;
  var maxH = r.hours_per_day || 8;

  days.forEach(function (d) {
    var dateStr = fmt(d);
    var key = r.id + '_' + dateStr;
    var dayBookings = (bMap[key] || []).slice().sort(function (a, b) {
      // sortIdx = stable lane across the whole resource row (no mid-week crossing)
      var idxA = (spanInfo[a.id] && spanInfo[a.id].sortIdx !== undefined) ? spanInfo[a.id].sortIdx : 999;
      var idxB = (spanInfo[b.id] && spanInfo[b.id].sortIdx !== undefined) ? spanInfo[b.id].sortIdx : 999;
      return idxA - idxB;
    });
    var dayLeave = lMap[key];
    var weekend = isWeekend(d);

    var totalH = 0;
    dayBookings.forEach(function (b) { totalH += b.hours; });

    var cellCls = 'm-day-cell';
    if (weekend) cellCls += ' m-weekend';
    if (isToday(d)) cellCls += ' today-col';
    var hintAttr = (canBookRow && !dayLeave && totalH === 0) ? ' data-cell-hint="+"' : '';

    html += '<td class="' + cellCls + '" data-resource="' + r.id + '" data-date="' + dateStr + '"' + hintAttr + '>';

    /* Leave block */
    if (dayLeave) {
      var leaveCls = 'm-leave';
      if (dayLeave.type === 'sick') leaveCls += ' sick';
      else if (dayLeave.type === 'personal') leaveCls += ' personal';
      else if (dayLeave.type === 'holiday') leaveCls += ' holiday';
      var leaveLabel = getLeaveLabel(dayLeave.type);
      html += '<div class="' + leaveCls + '" data-leave-id="' + dayLeave.id + '"' +
        ' title="' + escAttr(leaveLabel + (dayLeave.notes ? ': ' + dayLeave.notes : '') + ' · ' + t('schedule.leave_click_hint')) + '">' +
        leaveLabel + '</div>';
    }

    /* Booking blocks */
    dayBookings.forEach(function (b) {
      var projColor = b.project_color || '#6366F1';
      var bgColor = projColor + '30';
      var syncCls = (b._optimistic || b.id < 0) ? ' booking-syncing' : '';

      var si = spanInfo[b.id];
      var spanCls = si && si.cls ? ' ' + si.cls : '';
      var showText = si ? si.showText : true;
      var hasBorderLeft = !si || si.cls === 'span-s' || !si.cls;
      var borderStyle = hasBorderLeft ? 'border-left:2px solid ' + projColor + ';' : '';

      html += '<div class="m-booking' + spanCls + syncCls + '" data-booking-id="' + b.id + '"' +
        ' data-project-id="' + b.project_id + '"' +
        ' data-resource-id="' + b.resource_id + '"' +
        ' data-date="' + b.date + '"' +
        ' style="background:' + bgColor + ';' + borderStyle + '">';

      if (hasBorderLeft) {
        html += '<div class="resize-handle-left"></div>';
      }
      if (showText) {
        var displayName = b.client_name || b.project_name;
        var displayProj = displayName + (b.scope_name ? ' - ' + b.scope_name : '');
        html += '<span class="m-booking-hours">' + b.hours + 'h</span> ' +
          '<span class="booking-project">' + esc(truncate(displayProj, 18)) + '</span>';
      }
      if (!si || si.cls === 'span-e' || !si.cls) {
        html += '<div class="resize-handle"></div>';
      }
      if (si && (si.cls === 'span-s' || si.cls === 'span-m')) {
        html += '<div class="split-handle" data-booking-id="' + b.id + '" title="' + escAttr(t('schedule.split_booking')) + '"></div>';
      }
      html += '</div>';
    });

    /* Utilization bar */
    if (totalH > 0 && !weekend) {
      var pct = Math.min(Math.round((totalH / maxH) * 100), 100);
      var barCls = pct >= 100 ? 'red' : (pct >= 75 ? 'yellow' : 'green');
      html += '<div class="m-util-bar"><div class="m-util-fill ' + barCls + '" style="width:' + pct + '%"></div></div>';
    }

    html += '</td>';
  });

  html += '</tr>';
  return html;
}

/* --------------------------------------------------
   2. Navigation buttons
   -------------------------------------------------- */
document.addEventListener('DOMContentLoaded', function () {
  var prevBtn  = document.getElementById('schedule-prev');
  var nextBtn  = document.getElementById('schedule-next');
  var todayBtn = document.getElementById('schedule-today');
  var addBtn   = document.getElementById('btn-add-booking');

  /* Jump to the Monday of the week containing the 1st of a given month */
  function monthFirstMonday(year, month) {
    var first = new Date(year, month, 1);
    return getMonday(first);
  }

  /* Derive the "represented" month for a week-start Monday.
     When a month's 1st falls on Tue-Sun, its first Monday lands in the
     previous calendar month (e.g. July's first Monday is June 29).
     We detect this by checking whether the Sunday of that week has moved
     into the next month; if so, and the Monday is late in the month (>20),
     the week represents the next month. */
  function getRepresentedMonth(d) {
    var sunday = addDays(d, 6);
    if ((sunday.getMonth() !== d.getMonth() || sunday.getFullYear() !== d.getFullYear()) && d.getDate() > 20) {
      return { year: sunday.getFullYear(), month: sunday.getMonth() };
    }
    return { year: d.getFullYear(), month: d.getMonth() };
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', function () {
      if (state.scheduleView === 'month') {
        var rep = getRepresentedMonth(state.scheduleWeekStart);
        var y = rep.year;
        var m = rep.month - 1;
        if (m < 0) { m = 11; y--; }
        state.scheduleWeekStart = monthFirstMonday(y, m);
      } else {
        state.scheduleWeekStart = addDays(state.scheduleWeekStart, -7);
      }
      window.syncPageUrl();
      window.loadSchedule();
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener('click', function () {
      if (state.scheduleView === 'month') {
        var rep = getRepresentedMonth(state.scheduleWeekStart);
        var y = rep.year;
        var m = rep.month + 1;
        if (m > 11) { m = 0; y++; }
        state.scheduleWeekStart = monthFirstMonday(y, m);
      } else {
        state.scheduleWeekStart = addDays(state.scheduleWeekStart, 7);
      }
      window.syncPageUrl();
      window.loadSchedule();
    });
  }
  if (todayBtn) {
    todayBtn.addEventListener('click', function () {
      if (state.scheduleView === 'month') {
        var now = new Date();
        state.scheduleWeekStart = monthFirstMonday(now.getFullYear(), now.getMonth());
      } else {
        state.scheduleWeekStart = getMonday(new Date());
      }
      window.syncPageUrl();
      window.loadSchedule();
    });
  }
  if (addBtn) {
    addBtn.addEventListener('click', function () {
      showBookingModal();
    });
  }

  /* View toggle (week / month) */
  var viewToggle = document.getElementById('view-toggle');
  if (viewToggle) {
    viewToggle.addEventListener('click', function (e) {
      var btn = e.target.closest('.view-btn');
      if (!btn) return;
      var view = btn.getAttribute('data-view');
      if (view === state.scheduleView) return;
      state.scheduleView = view;
      viewToggle.querySelectorAll('.view-btn').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      /* Update the "today" button label */
      if (todayBtn) todayBtn.textContent = view === 'month' ? t('schedule.this_month') : t('schedule.this_week');
      /* Reset to current week's Monday */
      state.scheduleWeekStart = getMonday(new Date());
      /* Invalidate schedule cache so the new view fetches fresh data
         for its own date range (week vs month have different end dates) */
      if (window.apiCache) window.apiCache.invalidatePrefix('/api/schedule-data');
      window.syncPageUrl();
      window.loadSchedule();
    });
  }

  // Highlight the full contiguous span on hover (resize handles on both ends).
  // Scissors (.hover-active) only appear near a day seam, and always on the day
  // that OWNS that seam (the earlier day): so approaching day2 from the left
  // lights day1's right scissors (cut between day1|day2), not day2's right scissors.
  var lastHoveredSpanIds = null; // array of string ids, or null
  var lastActiveBlock = null;
  var lastSpanSegment = null; // booking objects for current span
  var hoverClearTimer = null;

  function cancelHoverClear() {
    if (hoverClearTimer) {
      clearTimeout(hoverClearTimer);
      hoverClearTimer = null;
    }
  }

  function scheduleHoverClear() {
    if (hoverClearTimer) return;
    hoverClearTimer = setTimeout(function () {
      hoverClearTimer = null;
      clearBookingHoverHighlight();
      lastHoveredSpanIds = null;
      lastActiveBlock = null;
      lastSpanSegment = null;
    }, 160);
  }

  function findBlockEl(bookingId) {
    return document.querySelector(
      '.booking-block[data-booking-id="' + bookingId + '"], .m-booking[data-booking-id="' + bookingId + '"]'
    );
  }

  /**
   * Pick which day's right-edge scissors should light up based on cursor X.
   * Returns the block element that owns the nearest seam, or null if mid-day.
   */
  function pickSeamOwnerBlock(block, clientX, eventTarget) {
    // Already on a scissors control → keep that day
    var onSplit = eventTarget && eventTarget.closest && eventTarget.closest('.split-handle');
    if (onSplit) {
      return onSplit.closest('.booking-block, .m-booking') || block;
    }

    var bid = block.dataset.bookingId;
    var booking = (_bookingById && _bookingById[bid]) ||
      _allBookings.find(function (b) { return String(b.id) === String(bid); });
    if (!booking) return null;

    var seg = lastSpanSegment;
    if (!seg || !seg.some(function (b) { return String(b.id) === String(bid); })) {
      seg = findBookingSpanSegment(booking);
    }
    if (!seg || seg.length <= 1) return null;

    var idx = -1;
    for (var i = 0; i < seg.length; i++) {
      if (String(seg[i].id) === String(bid)) { idx = i; break; }
    }
    if (idx < 0) return null;

    var rect = block.getBoundingClientRect();
    if (!rect.width) return null;
    var relX = clientX - rect.left;
    // Acquire zone (show scissors) vs keep zone (hysteresis so the button
    // doesn't vanish under the cursor while you try to click it).
    var acquire = Math.max(22, Math.min(rect.width * 0.42, 40));
    var keep = Math.max(acquire + 10, Math.min(rect.width * 0.55, 52));

    var prevEl = idx > 0 ? findBlockEl(seg[idx - 1].id) : null;
    var selfEl = idx < seg.length - 1 ? findBlockEl(seg[idx].id) : null;

    // Sticky: if already showing a seam for this span, keep it while still nearby
    if (lastActiveBlock) {
      if (prevEl && lastActiveBlock === prevEl && relX <= keep) return prevEl;
      if (selfEl && lastActiveBlock === selfEl && relX >= rect.width - keep) return selfEl;
    }

    // Left side of this day → cut before this day = previous day's right scissors
    if (relX <= acquire && prevEl) return prevEl;
    // Right side of this day → cut after this day = this day's scissors (if not last)
    if (relX >= rect.width - acquire && selfEl) return selfEl;
    // Middle of day → no scissors (avoid wrong-side flash)
    return null;
  }

  function setHoverActive(el) {
    if (el === lastActiveBlock) return;
    if (lastActiveBlock) lastActiveBlock.classList.remove('hover-active');
    if (el) el.classList.add('hover-active');
    lastActiveBlock = el;
  }

  function highlightBookingSegments(bookingId) {
    var ids = [String(bookingId)];
    var booking = (_bookingById && _bookingById[bookingId]) ||
      _allBookings.find(function (b) { return String(b.id) === String(bookingId); });
    var seg = null;
    if (booking) {
      seg = findBookingSpanSegment(booking);
      if (seg && seg.length) {
        ids = seg.map(function (b) { return String(b.id); });
      }
    }
    lastSpanSegment = seg;
    // Single query for all span days via attribute selector list
    if (ids.length === 1) {
      document.querySelectorAll(
        '.booking-block[data-booking-id="' + ids[0] + '"], .m-booking[data-booking-id="' + ids[0] + '"]'
      ).forEach(function (el) { el.classList.add('hover-highlight'); });
    } else {
      var sel = ids.map(function (id) {
        return '.booking-block[data-booking-id="' + id + '"], .m-booking[data-booking-id="' + id + '"]';
      }).join(', ');
      document.querySelectorAll(sel).forEach(function (el) { el.classList.add('hover-highlight'); });
    }
    return ids;
  }

  function clearBookingHoverHighlight() {
    document.querySelectorAll(
      '.booking-block.hover-highlight, .m-booking.hover-highlight, .booking-block.hover-active, .m-booking.hover-active'
    ).forEach(function (el) {
      el.classList.remove('hover-highlight', 'hover-active');
    });
  }

  document.addEventListener('mouseover', function (e) {
    var grid = document.getElementById('schedule-grid');
    if (!grid) return;

    var block = e.target.closest('.booking-block, .m-booking');
    if (!block || !grid.contains(block)) {
      scheduleHoverClear();
      return;
    }

    cancelHoverClear();

    var bid = block.dataset.bookingId;
    if (!bid) return;

    if (!lastHoveredSpanIds || lastHoveredSpanIds.indexOf(String(bid)) < 0) {
      if (lastHoveredSpanIds) clearBookingHoverHighlight();
      lastHoveredSpanIds = highlightBookingSegments(bid);
    }

    setHoverActive(pickSeamOwnerBlock(block, e.clientX, e.target));
  });

  // Continuous update while moving inside a day cell (mouseover alone won't fire)
  document.addEventListener('mousemove', function (e) {
    if (!lastHoveredSpanIds) return;
    var grid = document.getElementById('schedule-grid');
    if (!grid) return;

    var block = e.target.closest('.booking-block, .m-booking');
    if (!block || !grid.contains(block)) return;
    var bid = block.dataset.bookingId;
    if (!bid || lastHoveredSpanIds.indexOf(String(bid)) < 0) return;

    cancelHoverClear();
    setHoverActive(pickSeamOwnerBlock(block, e.clientX, e.target));
  });

  /* Desktop keyboard shortcuts for schedule navigation */
  document.addEventListener('keydown', function (e) {
    if (state.currentPage !== 'schedule') return;
    // Ignore when typing in form fields or when a modal is open
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
    if (isModalOpen()) return;
    // Cmd/Ctrl + Z: Undo last schedule action
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
      if (typeof undoLastScheduleAction === 'function' && undoLastScheduleAction()) {
        e.preventDefault();
      }
      return;
    }

    // Ignore modified keys for navigation shortcuts
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (prevBtn) prevBtn.click();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (nextBtn) nextBtn.click();
    } else if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      if (todayBtn) todayBtn.click();
    } else if (e.key === 'w' || e.key === 'W') {
      if (state.scheduleView === 'week') return;
      e.preventDefault();
      var weekBtn = document.querySelector('#view-toggle .view-btn[data-view="week"]');
      if (weekBtn) weekBtn.click();
    } else if (e.key === 'm' || e.key === 'M') {
      if (state.scheduleView === 'month') return;
      e.preventDefault();
      var monthBtn = document.querySelector('#view-toggle .view-btn[data-view="month"]');
      if (monthBtn) monthBtn.click();
    } else if (e.key === 'n' || e.key === 'N') {
      var perms = window.state.permissions || {};
      if (!perms.book_others) return;
      e.preventDefault();
      showBookingModal();
    } else if (e.key === '?') {
      e.preventDefault();
      if (typeof toggleShortcutsPopover === 'function') toggleShortcutsPopover();
    }
  });
});

/* --------------------------------------------------
   3. showBookingModal — ResourceGuru-style with tabs
   -------------------------------------------------- */
