/* schedule/09-keyboard-touch.js — keyboard focus in the grid, "Move to…" mode, long press */

/* ---- Keyboard focus ----
 * The grid is one Tab stop. Arrow keys move between team headings, day cells and
 * the bookings inside them. Only the current stop carries tabindex/aria-label:
 * a month view has thousands of cells, so they are described when reached.
 */
var GRID_CELL = '.booking-cell, .m-day-cell';
var GRID_BLOCK = '.booking-block, .m-booking, .m-leave';
var _gridStop = null; // { team } or { rid, date, blockId }

function blockIdOf(el) {
  return el.dataset.bookingId ? 'b' + el.dataset.bookingId : 'l' + el.dataset.leaveId;
}

function rememberGridStop(el) {
  var block = el.closest(GRID_BLOCK);
  var cell = el.closest(GRID_CELL);
  var teamRow = el.closest('tr[data-team]');
  if (cell) {
    _gridStop = { rid: cell.dataset.resource, date: cell.dataset.date, blockId: block ? blockIdOf(block) : null };
  } else if (teamRow) {
    _gridStop = { team: teamRow.dataset.team, date: _gridStop && _gridStop.date };
  }
}

function visibleGridRows(grid) {
  return Array.prototype.filter.call(grid.querySelectorAll('tr[data-rid], tr[data-team]'), function (tr) { return !tr.hidden; });
}

/** The row's cell on `date`, or its nearest edge when the view has moved on. */
function cellOnDate(tr, date) {
  var cells = tr.querySelectorAll(GRID_CELL);
  if (!cells.length) return null;
  if (!date || date < cells[0].dataset.date) return cells[0];
  for (var i = 0; i < cells.length; i++) {
    if (cells[i].dataset.date === date) return cells[i];
  }
  return cells[cells.length - 1];
}

/** Element for the remembered stop, or a sensible start: today, else the first day. */
function currentGridStop(grid) {
  var stop = _gridStop || {};
  var rows = visibleGridRows(grid);
  if (stop.team) {
    var teamRow = rows.find(function (tr) { return tr.dataset.team === stop.team; });
    if (teamRow) return teamRow.querySelector('button');
  }
  // A booking keeps focus when it is moved to another day or person
  var id = stop.blockId && stop.blockId.slice(1);
  var block = id && grid.querySelector(stop.blockId[0] === 'b' ? '[data-booking-id="' + id + '"]' : '[data-leave-id="' + id + '"]');
  if (block && !block.closest('tr').hidden) return block;
  var people = rows.filter(function (tr) { return tr.dataset.rid; });
  var row = people.find(function (tr) { return tr.dataset.rid === stop.rid; }) || people[0];
  if (row) return cellOnDate(row, stop.date || fmt(new Date()));
  return rows[0] ? rows[0].querySelector('button') : null;
}

function describeGridStop(el) {
  if (el.tagName === 'BUTTON') return; // team headings already have a name
  var cell = el.closest(GRID_CELL);
  var rid = Number(cell.dataset.resource);
  var date = cell.dataset.date;
  var d = new Date(date + 'T00:00:00');
  var place = getResourceName(rid) + ', ' + shortMonth(d) + ' ' + d.getDate() + ' ' + shortDay(d);
  if (el === cell) {
    var leave = _allLeave.find(function (l) { return l.resource_id === rid && l.date === date; });
    var hours = getDayBookedHours(rid, date);
    cell.setAttribute('aria-label', place + ', ' + (leave ? getLeaveLabel(leave.type)
      : hours ? t('schedule.a11y_booked', { hours: hours }) : t('schedule.a11y_free')));
    return;
  }
  el.setAttribute('role', 'button');
  var booking = _bookingById[el.dataset.bookingId];
  if (!booking) {
    el.setAttribute('aria-label', el.textContent + ', ' + place);
    return;
  }
  var bar = findBookingSpanSegment(booking);
  el.setAttribute('aria-label', [
    booking.project_name + (booking.scope_name ? ' - ' + booking.scope_name : ''),
    booking.hours + 'h',
    formatDateRangeShort(bar[0].date, bar[bar.length - 1].date),
    booking.is_tentative ? t('schedule.tentative') : '',
    place
  ].filter(Boolean).join(', '));
}

/** Make `el` the grid's Tab stop and, unless told otherwise, focus it. */
function setGridStop(el, focus) {
  var grid = document.getElementById('schedule-grid');
  grid.querySelectorAll('[tabindex="0"]').forEach(function (old) { old.tabIndex = -1; });
  if (!el) return;
  el.tabIndex = 0;
  describeGridStop(el);
  if (!focus) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** After a redraw, put the Tab stop (and focus, if the grid had it) back in place. */
function syncGridTabStop(focus) {
  var grid = document.getElementById('schedule-grid');
  if (grid) setGridStop(currentGridStop(grid), focus);
}

/** Next stop in a direction, or null at the edge. */
function neighbourGridStop(grid, el, key) {
  var tr = el.closest('tr');
  var cell = el.closest(GRID_CELL);
  var stopsIn = function (c) {
    // While choosing a destination only the days matter
    return bookingMover.isActive() ? [c] : [c].concat(Array.prototype.slice.call(c.querySelectorAll(GRID_BLOCK)));
  };

  if (key === 'ArrowUp' || key === 'ArrowDown') {
    var step = key === 'ArrowDown' ? 1 : -1;
    if (cell) {
      var stops = stopsIn(cell);
      var within = stops[stops.indexOf(el) + step];
      if (within) return within;
    }
    var rows = visibleGridRows(grid);
    var row = rows[rows.indexOf(tr) + step];
    if (!row) return null;
    if (row.dataset.team) return row.querySelector('button');
    var target = stopsIn(cellOnDate(row, _gridStop && _gridStop.date));
    return step > 0 ? target[0] : target[target.length - 1];
  }

  if (!cell) return null;
  if (key === 'Home' || key === 'End') {
    var all = tr.querySelectorAll(GRID_CELL);
    return all[key === 'Home' ? 0 : all.length - 1];
  }
  var beside = key === 'ArrowRight' ? cell.nextElementSibling : cell.previousElementSibling;
  if (!beside || !beside.matches(GRID_CELL)) return null;
  if (el === cell) return beside;
  // From a booking, stay in its lane if something is there
  return Array.prototype.find.call(beside.querySelectorAll(GRID_BLOCK), function (b) {
    return Math.abs(b.offsetTop - el.offsetTop) < 4;
  }) || beside;
}

/* ---- "Move to…" mode ----
 * The alternative to dragging, for touch and keyboard: choose the booking, then the
 * day (and person) it should start on. Changing week or month in between is fine.
 */
var bookingMover = (function () {
  var segment = null;
  var banner = null;
  var preview = [];

  function gridEl() { return document.getElementById('schedule-grid'); }

  function clearPreview() {
    preview.forEach(function (c) { c.classList.remove('move-preview'); });
    preview = [];
  }

  function deltaTo(cell) {
    return Math.round((Date.parse(cell.dataset.date) - Date.parse(segment[0].date)) / 86400000);
  }

  function showPreview(cell) {
    clearPreview();
    if (!canBookForResource(Number(cell.dataset.resource))) return;
    var delta = deltaTo(cell);
    segment.forEach(function (b) {
      var target = cell.parentNode.querySelector('[data-date="' + addDaysYmd(b.date, delta) + '"]:is(' + GRID_CELL + ')');
      if (target) preview.push(target);
    });
    preview.forEach(function (c) { c.classList.add('move-preview'); });
  }

  function start(booking) {
    cancel();
    // Copies: the originals leave memory when the view changes week
    segment = findBookingSpanSegment(booking).map(function (b) { return Object.assign({}, b); });
    banner = document.createElement('div');
    banner.className = 'schedule-move-bar';
    banner.innerHTML = '<span role="status"></span><button type="button" class="btn btn-outline btn-sm">' + esc(t('common.cancel')) + '</button>';
    banner.querySelector('button').addEventListener('click', function () { cancel(); syncGridTabStop(true); });
    document.getElementById('page-schedule').appendChild(banner);
    banner.firstChild.textContent = t('schedule.move_pick', { project: booking.project_name, days: segment.length });
    var grid = gridEl();
    grid.classList.add('is-placing');
    var first = grid.querySelector('[data-booking-id="' + segment[0].id + '"]');
    if (first) setGridStop(first.closest(GRID_CELL), true);
  }

  function cancel() {
    if (!segment) return;
    segment = null;
    clearPreview();
    banner.remove();
    gridEl().classList.remove('is-placing');
  }

  function place(cell) {
    var rid = Number(cell.dataset.resource);
    if (!canBookForResource(rid)) {
      toast(t('schedule.no_edit_permission'), 'error');
      return;
    }
    var delta = deltaTo(cell);
    if (delta !== 0 || rid !== segment[0].resource_id) {
      if (!moveBookings(segment, delta, rid)) return; // stays active so another day can be picked
    }
    _gridStop = { rid: String(rid), date: cell.dataset.date, blockId: 'b' + segment[0].id };
    var keepFocus = gridEl().contains(document.activeElement) || document.activeElement === document.body;
    cancel();
    syncGridTabStop(keepFocus);
  }

  return { start: start, cancel: cancel, place: place, showPreview: showPreview, isActive: function () { return !!segment; } };
})();

/* ---- Wiring ---- */
document.addEventListener('DOMContentLoaded', function () {
  var grid = document.getElementById('schedule-grid');
  if (!grid) return;

  grid.addEventListener('focusin', function (e) {
    rememberGridStop(e.target);
    var cell = e.target.closest(GRID_CELL);
    if (cell && bookingMover.isActive()) bookingMover.showPreview(cell);
  });

  grid.addEventListener('keydown', function (e) {
    var el = e.target;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !el.matches(GRID_CELL + ', ' + GRID_BLOCK + ', tr[data-team] button')) return;
    var handled = false;
    if (/^(Arrow(Up|Down|Left|Right)|Home|End)$/.test(e.key) && !e.shiftKey) {
      // At the edge the key falls through: ←/→ then turn the page, ↑/↓ scroll
      var next = neighbourGridStop(grid, el, e.key);
      if (next) { setGridStop(next, true); handled = true; }
    } else if ((e.key === 'Enter' || e.key === ' ') && el.tagName !== 'BUTTON') {
      if (bookingMover.isActive()) bookingMover.place(el.closest(GRID_CELL));
      else activateScheduleTarget(el);
      handled = true;
    } else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      var booking = _bookingById[el.dataset.bookingId];
      if (booking) {
        var rect = el.getBoundingClientRect();
        bookingContextMenu.open(booking, rect.left + 12, rect.bottom, el);
        handled = true;
      }
    }
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !bookingMover.isActive() || isModalOpen()) return;
    bookingMover.cancel();
    syncGridTabStop(true);
  });

  // While choosing a destination the grid's own click, drag and split are off
  ['pointerdown', 'mousedown', 'click'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (!bookingMover.isActive() || !grid.contains(e.target)) return;
      var cell = e.target.closest(GRID_CELL);
      if (!cell) return;
      e.stopImmediatePropagation();
      if (type !== 'pointerdown') e.preventDefault();
      if (type === 'click') bookingMover.place(cell);
    }, true);
  });
  grid.addEventListener('mouseover', function (e) {
    var cell = bookingMover.isActive() && e.target.closest(GRID_CELL);
    if (cell) bookingMover.showPreview(cell);
  });

  // Long press opens the quick-action menu (iOS has no contextmenu event)
  var pressTimer = null;
  var pressStart = null;
  function endPress() {
    clearTimeout(pressTimer);
    pressTimer = null;
  }
  grid.addEventListener('pointerdown', function (e) {
    endPress();
    if (e.pointerType !== 'touch' || !e.isPrimary) return;
    var block = e.target.closest('[data-booking-id]');
    var booking = block && _bookingById[block.dataset.bookingId];
    if (!booking) return;
    pressStart = { x: e.clientX, y: e.clientY };
    pressTimer = setTimeout(function () {
      pressTimer = null;
      grid.addEventListener('pointerup', suppressNextClick, { once: true });
      bookingContextMenu.open(booking, pressStart.x, pressStart.y, block);
    }, 450);
  });
  grid.addEventListener('pointermove', function (e) {
    if (pressTimer && Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > 10) endPress();
  });
  ['pointerup', 'pointercancel'].forEach(function (type) { grid.addEventListener(type, endPress); });
});
