/* schedule/01-setup.js — part of schedule module (bundled into schedule.js) */
'use strict';

var state = window.state;
var api   = window.api;
var cachedApi = window.cachedApi;

/**
 * Invalidate schedule caches and refresh UI after mutation.
 * @param {number|number[]|null} resourceIds - when set, patch only those resource rows
 *   (much faster than full grid rebuild). Falls back to full reload on failure.
 */
function reloadAfterMutation(resourceIds) {
  if (window.apiCache) {
    window.apiCache.invalidatePrefix('/api/schedule-data');
    window.apiCache.invalidatePrefix('/api/bookings');
  }
  scheduleLoadSchedule({ immediate: true, resourceIds: resourceIds });
}

/* ---- cached bookings & leave used by edit lookup ---- */
var _allBookings = [];
var _allLeave    = [];

/* ---- O(1) indexes for multi-tenant scale (rebuild after each load) ----
 *  _bookingById[id] = booking
 *  _bookingByResDate[resourceId][date] = booking[]
 *  _bookingsByProject[projectId] = booking[]  (for group-booking checks)
 */
var _bookingById = Object.create(null);
var _bookingByResDate = Object.create(null);
var _bookingsByProject = Object.create(null);

function rebuildBookingIndex(bookings) {
  _bookingById = Object.create(null);
  _bookingByResDate = Object.create(null);
  _bookingsByProject = Object.create(null);
  if (!bookings || !bookings.length) return;
  for (var i = 0; i < bookings.length; i++) {
    var b = bookings[i];
    _bookingById[b.id] = b;

    var rid = b.resource_id;
    if (!_bookingByResDate[rid]) _bookingByResDate[rid] = Object.create(null);
    var dmap = _bookingByResDate[rid];
    if (!dmap[b.date]) dmap[b.date] = [];
    dmap[b.date].push(b);

    var pid = b.project_id;
    if (!_bookingsByProject[pid]) _bookingsByProject[pid] = [];
    _bookingsByProject[pid].push(b);
  }
}

/** Find first booking on resource+date matching matchFn (uses index). */
function findBookingOnDate(resourceId, dateStr, matchFn) {
  var dmap = _bookingByResDate[resourceId];
  if (!dmap) return null;
  var list = dmap[dateStr];
  if (!list || !list.length) return null;
  for (var i = 0; i < list.length; i++) {
    if (matchFn(list[i])) return list[i];
  }
  return null;
}

/** Lightweight signature for SWR revalidate (avoids huge string concat). */
function scheduleDataSignature(bookings, leave) {
  var bl = bookings ? bookings.length : 0;
  var ll = leave ? leave.length : 0;
  var h = (bl * 1000003 + ll) | 0;
  var i;
  if (bookings) {
    for (i = 0; i < bookings.length; i++) {
      var b = bookings[i];
      h = (Math.imul(h, 33) + (b.id | 0) + ((b.hours * 10) | 0) * 7 +
        (b.is_tentative ? 3 : 0) + (b.split_after ? 5 : 0) +
        ((b.project_id | 0) * 11) + ((b.resource_id | 0) * 13)) | 0;
    }
  }
  if (leave) {
    for (i = 0; i < leave.length; i++) {
      h = (Math.imul(h, 33) + (leave[i].id | 0) + ((leave[i].resource_id | 0) * 17)) | 0;
    }
  }
  return String(h) + ':' + bl + ':' + ll;
}

/**
 * Debounced schedule reload — coalesces SSE storms when many tenants/users edit.
 * opts.immediate: skip debounce (local mutations).
 * opts.delay: ms (default 280 for SSE).
 */
var _loadScheduleTimer = null;
var _scheduleRefreshRunning = false;
var _pendingFullSchedule = false;
var _pendingScheduleRows = Object.create(null);
var _renderedScheduleKey = null;
var _scheduleRenderGeneration = 0;

function scheduleViewKey() {
  if (!state.scheduleWeekStart) return null;
  var start = state.scheduleWeekStart;
  var count = state.scheduleView === 'month' ? MONTH_WEEKS * 7 : 7;
  var user = state.user || {};
  return [user.id, user.enterprise_id, state.scheduleView, fmt(start), fmt(addDays(start, count - 1))].join(':');
}

function scheduleLoadSchedule(opts) {
  opts = opts || {};
  var ids = opts.resourceIds == null ? [] : (Array.isArray(opts.resourceIds) ? opts.resourceIds : [opts.resourceIds]);
  ids = ids.map(Number).filter(function (id) { return Number.isSafeInteger(id) && id > 0; });
  if (ids.length) ids.forEach(function (id) { _pendingScheduleRows[id] = true; });
  else _pendingFullSchedule = true;
  if (_loadScheduleTimer) clearTimeout(_loadScheduleTimer);
  _loadScheduleTimer = setTimeout(runScheduledRefresh, opts.immediate ? 0 : (opts.delay != null ? opts.delay : 280));
}

async function runScheduledRefresh() {
  _loadScheduleTimer = null;
  if (state.currentPage !== 'schedule') {
    _pendingFullSchedule = false;
    _pendingScheduleRows = Object.create(null);
    return;
  }
  // Retain queued IDs while a refresh is running, including events received
  // after its request started. Never let two partial responses overwrite each other.
  if (_scheduleRefreshRunning || window.loadSchedule._isLoading) {
    _loadScheduleTimer = setTimeout(runScheduledRefresh, 60);
    return;
  }
  var ids = Object.keys(_pendingScheduleRows).map(Number);
  var full = _pendingFullSchedule || !ids.length;
  _pendingFullSchedule = false;
  _pendingScheduleRows = Object.create(null);
  _scheduleRefreshRunning = true;
  try {
    if (full) {
      // A preceding partial request may have warmed a snapshot after a global
      // resource/project event invalidated it. Fetch the complete view afresh.
      if (window.apiCache) window.apiCache.invalidatePrefix('/api/schedule-data');
      await window.loadSchedule();
    } else await window.refreshScheduleRows(ids);
  } catch (err) {
    console.warn('[schedule] row refresh failed; reload current view', err);
    if (state.currentPage === 'schedule') _pendingFullSchedule = true;
  } finally {
    _scheduleRefreshRunning = false;
    if ((_pendingFullSchedule || Object.keys(_pendingScheduleRows).length) && !_loadScheduleTimer) {
      _loadScheduleTimer = setTimeout(runScheduledRefresh, 0);
    }
  }
}
window.scheduleLoadSchedule = scheduleLoadSchedule;

/* expose to window so saveBooking (outside IIFE) can access */
Object.defineProperty(window, '_allLeave', {
  get: function () { return _allLeave; },
  configurable: true
});

/* ---- view mode: 'week' or 'month' ---- */
if (!state.scheduleView) state.scheduleView = 'week';
var MONTH_WEEKS = 6; /* show 6 weeks in month view for continuous scroll */

/* ---- Optimistic UI & Undo stack helpers ---- */
var _tempBookingIdSeq = -1;
function nextTempBookingId() {
  return _tempBookingIdSeq--;
}

function addDaysYmd(ymd, delta) {
  var d = new Date(ymd + 'T00:00:00');
  d.setDate(d.getDate() + delta);
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function listDatesInRange(startYmd, endYmd) {
  var out = [];
  if (!startYmd || !endYmd || startYmd > endYmd) return out;
  var cur = startYmd;
  var guard = 0;
  while (cur <= endYmd && guard < 120) {
    out.push(cur);
    cur = addDaysYmd(cur, 1);
    guard++;
  }
  return out;
}

function shortYmd(ymd) {
  if (!ymd || ymd.length < 10) return ymd || '';
  return ymd.slice(5).replace('-', '/');
}

function getResourceObj(resourceId) {
  var list = state.resources || [];
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === resourceId) return list[i];
  }
  return null;
}

function getResourceCapacity(resourceId) {
  var r = getResourceObj(resourceId);
  return (r && Number(r.hours_per_day)) || 8;
}

function getResourceName(resourceId) {
  var r = getResourceObj(resourceId);
  return (r && r.name) || '';
}

function getDayBookedHours(resourceId, dateStr, excludeIdsMap) {
  var dmap = _bookingByResDate[resourceId];
  if (!dmap) return 0;
  var list = dmap[dateStr];
  if (!list || !list.length) return 0;
  var sum = 0;
  for (var i = 0; i < list.length; i++) {
    if (excludeIdsMap && excludeIdsMap[list[i].id]) continue;
    sum += Number(list[i].hours) || 0;
  }
  return Math.round(sum * 10) / 10;
}

function hasLeaveOnDate(resourceId, dateStr) {
  if (!_allLeave || !_allLeave.length) return false;
  for (var i = 0; i < _allLeave.length; i++) {
    if (_allLeave[i].resource_id === resourceId && _allLeave[i].date === dateStr) return true;
  }
  return false;
}

function invalidateScheduleApiCaches() {
  if (window.apiCache) {
    window.apiCache.invalidatePrefix('/api/schedule-data');
    window.apiCache.invalidatePrefix('/api/bookings');
  }
}

/* ---- Schedule Undo Stack ---- */
var _scheduleUndoStack = [];
var _undoInFlight = false;
var _activeUndoToast = null;
var _undoOwnerKey = '';

function currentUndoOwnerKey() {
  var u = state.user || {};
  return String(u.id || '') + ':' + String(u.enterprise_id || '');
}

function isMacPlatform() {
  try {
    return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  } catch (_) {
    return false;
  }
}

async function executeUndoEntry(entry) {
  if (!entry || entry.done || _undoInFlight) return;
  if (entry.ownerKey && entry.ownerKey !== currentUndoOwnerKey()) {
    entry.done = true;
    return;
  }
  entry.done = true;
  _undoInFlight = true;
  if (entry.toastCtrl && typeof entry.toastCtrl.dismiss === 'function') {
    entry.toastCtrl.dismiss();
  }
  if (_activeUndoToast === entry.toastCtrl) _activeUndoToast = null;
  try {
    await entry.undoFn();
    toast(t('schedule.undone'), 'info');
  } catch (err) {
    console.error('[schedule undo] failed:', err);
    toast(t('schedule.undo_failed') + (err && err.message ? ': ' + err.message : ''), 'error');
    reloadAfterMutation();
  } finally {
    _undoInFlight = false;
  }
}

function pushScheduleUndo(label, undoFn, optsOrType) {
  var opts = (optsOrType && typeof optsOrType === 'object')
    ? optsOrType
    : { toastType: typeof optsOrType === 'string' ? optsOrType : 'success' };
  var ownerKey = currentUndoOwnerKey();
  if (_undoOwnerKey && _undoOwnerKey !== ownerKey) {
    _scheduleUndoStack = [];
  }
  _undoOwnerKey = ownerKey;
  if (_activeUndoToast && typeof _activeUndoToast.dismiss === 'function') {
    _activeUndoToast.dismiss();
    _activeUndoToast = null;
  }
  var entry = {
    label: label,
    undoFn: undoFn,
    remapIds: typeof opts.remapIds === 'function' ? opts.remapIds : null,
    ownerKey: ownerKey,
    done: false,
    toastCtrl: null
  };
  _scheduleUndoStack.push(entry);
  if (_scheduleUndoStack.length > 20) _scheduleUndoStack.shift();

  var hint = isMacPlatform() ? '⌘Z' : 'Ctrl+Z';
  entry.toastCtrl = toast(label, opts.toastType || 'success', {
    actionLabel: t('schedule.undo'),
    actionHint: hint,
    duration: 6500,
    onAction: function () {
      executeUndoEntry(entry);
    }
  });
  _activeUndoToast = entry.toastCtrl;
  return entry;
}

function remapUndoStackIds(oldToNewMap) {
  if (!oldToNewMap) return;
  var keys = Object.keys(oldToNewMap);
  if (!keys.length) return;
  for (var i = 0; i < _scheduleUndoStack.length; i++) {
    var entry = _scheduleUndoStack[i];
    if (!entry || entry.done) continue;
    if (typeof entry.remapIds === 'function') {
      entry.remapIds(oldToNewMap);
    }
  }
}

function undoLastScheduleAction() {
  if (_undoInFlight) return false;
  var ownerKey = currentUndoOwnerKey();
  while (_scheduleUndoStack.length > 0) {
    var entry = _scheduleUndoStack.pop();
    if (entry && !entry.done && (!entry.ownerKey || entry.ownerKey === ownerKey)) {
      executeUndoEntry(entry);
      return true;
    }
  }
  return false;
}
window.undoLastScheduleAction = undoLastScheduleAction;

/**
 * Restore an array of deleted booking snapshots (used by Undo of shorten/delete).
 * Applies optimistic clones immediately, recreates contiguous segments on the server,
 * restores any split_after markers, remaps old->new IDs across the undo stack,
 * and reconciles IDs in place.
 */
async function restoreDeletedBookings(snapshots) {
  if (!snapshots || !snapshots.length) return;
  var ridsMap = Object.create(null);
  var tempByOldId = Object.create(null);
  var tempClones = snapshots.map(function (b) {
    ridsMap[b.resource_id] = true;
    var clone = Object.assign({}, b, {
      id: nextTempBookingId(),
      _optimistic: true
    });
    if (b.id != null) tempByOldId[b.id] = clone;
    return clone;
  });
  var affectedRids = Object.keys(ridsMap).map(Number);
  var tempIds = tempClones.map(function (c) { return c.id; });

  _allBookings = _allBookings.concat(tempClones);
  renderScheduleRowsOptimistic(affectedRids, { highlightIds: tempIds });

  // Group by (resource, project, scope, hours, tentative, notes) + contiguous dates
  var buckets = Object.create(null);
  snapshots.forEach(function (b) {
    var key = [
      b.resource_id,
      b.project_id,
      b.project_scope_id != null ? b.project_scope_id : '',
      parseFloat(b.hours),
      b.is_tentative ? 1 : 0,
      b.notes || ''
    ].join('|');
    if (!buckets[key]) buckets[key] = [];
    buckets[key].push(b);
  });

  try {
    var splitRestoreJobs = [];
    var oldToNewMap = Object.create(null);
    var allMatched = true;
    var bucketKeys = Object.keys(buckets);
    for (var bi = 0; bi < bucketKeys.length; bi++) {
      var list = buckets[bucketKeys[bi]].slice().sort(function (a, b) {
        return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0);
      });
      // Partition into contiguous calendar date segments
      var segs = [];
      var curSeg = [list[0]];
      for (var i = 1; i < list.length; i++) {
        if (addDaysYmd(list[i - 1].date, 1) === list[i].date) {
          curSeg.push(list[i]);
        } else {
          segs.push(curSeg);
          curSeg = [list[i]];
        }
      }
      segs.push(curSeg);

      for (var si = 0; si < segs.length; si++) {
        var seg = segs[si];
        var first = seg[0];
        var last = seg[seg.length - 1];
        var res = await api('/api/bookings', {
          method: 'POST',
          body: {
            resource_id: first.resource_id,
            project_id: first.project_id,
            project_scope_id: first.project_scope_id || null,
            date: first.date,
            end_date: last.date,
            hours: first.hours,
            notes: first.notes || '',
            is_tentative: first.is_tentative ? 1 : 0,
            force: true
          }
        });
        var newIds = Array.isArray(res && res.ids) ? res.ids : (res && res.id ? [res.id] : []);
        if (newIds.length === seg.length) {
          for (var j = 0; j < seg.length; j++) {
            var oldId = seg[j].id;
            var newId = newIds[j];
            if (oldId != null) {
              oldToNewMap[oldId] = newId;
              if (tempByOldId[oldId]) {
                tempByOldId[oldId].id = newId;
                delete tempByOldId[oldId]._optimistic;
              }
            }
            if (seg[j].split_after === 1 || seg[j].split_after === true) {
              splitRestoreJobs.push(newId);
            }
          }
        } else {
          allMatched = false;
        }
      }
    }

    for (var sj = 0; sj < splitRestoreJobs.length; sj++) {
      await api('/api/bookings/' + splitRestoreJobs[sj], {
        method: 'PUT',
        body: { split_after: 1 }
      });
    }

    remapUndoStackIds(oldToNewMap);
    if (allMatched) {
      invalidateScheduleApiCaches();
      renderScheduleRowsOptimistic(affectedRids);
    } else {
      reloadAfterMutation(affectedRids);
    }
  } catch (err) {
    // Rollback temp clones on error
    var tempSet = Object.create(null);
    tempIds.forEach(function (tid) { tempSet[tid] = true; });
    _allBookings = _allBookings.filter(function (b) { return !tempSet[b.id]; });
    renderScheduleRowsOptimistic(affectedRids);
    throw err;
  }
}

/* --------------------------------------------------
   1. loadSchedule — main render function
   -------------------------------------------------- */
