/* schedule/03-interactions.js — part of schedule module (bundled into schedule.js) */

function formatDateRangeShort(startYmd, endYmd) {
  if (!startYmd) return '';
  if (!endYmd || startYmd === endYmd) return shortYmd(startYmd);
  return shortYmd(startYmd) + ' – ' + shortYmd(endYmd);
}

function formatTotalHours(hoursPerDay, dayCount) {
  var total = Math.round((Number(hoursPerDay) || 0) * dayCount * 10) / 10;
  return total + 'h';
}

function analyzeDatesRisk(resourceId, targetDates, addHours, excludeIdsMap) {
  var cap = getResourceCapacity(resourceId);
  var hasLeave = false;
  var maxHours = 0;
  for (var i = 0; i < targetDates.length; i++) {
    var d = targetDates[i];
    if (hasLeaveOnDate(resourceId, d)) hasLeave = true;
    var projected = Math.round((getDayBookedHours(resourceId, d, excludeIdsMap) + (Number(addHours) || 0)) * 10) / 10;
    if (projected > maxHours) maxHours = projected;
  }
  return {
    hasLeave: hasLeave,
    maxHours: maxHours,
    capacity: cap,
    overloaded: maxHours > cap
  };
}

function createOptimisticBookingsForRange(templateBooking, startYmd, endYmd) {
  var datesList = listDatesInRange(startYmd, endYmd);
  var scopeVal = templateBooking.project_scope_id != null ? templateBooking.project_scope_id : null;
  var created = [];
  datesList.forEach(function (d) {
    var exists = _allBookings.some(function (b) {
      var bScope = b.project_scope_id != null ? b.project_scope_id : null;
      return b.resource_id === templateBooking.resource_id &&
             b.project_id === templateBooking.project_id &&
             b.date === d &&
             bScope === scopeVal;
    });
    if (exists) return;
    var clone = Object.assign({}, templateBooking, {
      id: nextTempBookingId(),
      date: d,
      split_after: 0,
      _optimistic: true
    });
    _allBookings.push(clone);
    created.push(clone);
  });
  return created;
}

function removeBookingsByIds(ids) {
  var map = Object.create(null);
  ids.forEach(function (id) { map[id] = true; });
  _allBookings = _allBookings.filter(function (b) { return !map[b.id]; });
}

function reconcileOptimisticExtend(rid, tempBookings, res, undoLabel) {
  var realIds = Array.isArray(res && res.ids) ? res.ids : (res && res.id ? [res.id] : []);
  if (realIds.length === tempBookings.length && realIds.length > 0) {
    for (var i = 0; i < tempBookings.length; i++) {
      tempBookings[i].id = realIds[i];
      delete tempBookings[i]._optimistic;
    }
    invalidateScheduleApiCaches();
    renderScheduleRowsOptimistic(rid);
  } else {
    reloadAfterMutation(rid);
  }

  if (realIds.length > 0) {
    var idsToUndo = realIds.slice();
    pushScheduleUndo(undoLabel, async function () {
      var snap = _allBookings.filter(function (b) { return idsToUndo.indexOf(b.id) >= 0; });
      removeBookingsByIds(idsToUndo);
      renderScheduleRowsOptimistic(rid);
      try {
        await api('/api/bookings/batch-delete', { method: 'POST', body: { ids: idsToUndo } });
        invalidateScheduleApiCaches();
      } catch (err) {
        if (snap.length) _allBookings = _allBookings.concat(snap);
        renderScheduleRowsOptimistic(rid);
        throw err;
      }
    }, {
      remapIds: function (idMap) {
        for (var i = 0; i < idsToUndo.length; i++) {
          if (idMap[idsToUndo[i]] != null) idsToUndo[i] = idMap[idsToUndo[i]];
        }
      }
    });
  } else {
    toast(undoLabel, 'success');
  }
}

function initResizeBooking(blockElement, booking, startEvent) {
  var isResizing = true;
  var startX = startEvent.clientX; // 记录起始 X 坐标，用于判断向左缩短的意图

  // ── 1. 收集当前视图中该资源所有日期格 ──────────────────────────
  var scheduleGrid = document.getElementById('schedule-grid');
  var selector = '.booking-cell[data-resource="' + booking.resource_id +
    '"], .m-day-cell[data-resource="' + booking.resource_id + '"]';
  var allCells = Array.prototype.slice.call(scheduleGrid.querySelectorAll(selector));

  // 按日期排序，建立 date→cell 映射
  var dateMap = {};
  allCells.forEach(function (c) { dateMap[c.dataset.date] = c; });
  var dates = Object.keys(dateMap).sort();

  var originalIndex = dates.indexOf(booking.date);
  if (originalIndex === -1) return; // 安全检查

  // ── 2. 找出当前预定块所属的「连续同项目 booking」范围 ──────────
  var resizeSegment = findBookingSpanSegment(booking);
  var spanStartDate = resizeSegment.length ? resizeSegment[0].date : booking.date;
  var endDate = resizeSegment.length
    ? resizeSegment[resizeSegment.length - 1].date
    : booking.date;
  var origSpanLen = resizeSegment.length || 1;
  var projLabel = booking.project_name || '';

  // ── 3. 视觉状态：整段连续 booking 一起标 resizing ────────────────
  var resizeIds = (resizeSegment && resizeSegment.length)
    ? resizeSegment.map(function (b) { return b.id; })
    : [booking.id];
  resizeIds.forEach(function (id) {
    var el = scheduleGrid.querySelector('[data-booking-id="' + id + '"]');
    if (el) el.classList.add('resizing');
  });

  // 在 overlay 创建之前捕获 booking block 的 offset（相对于 td）
  var _barTop    = blockElement.offsetTop;
  var _barHeight = blockElement.offsetHeight;

  // 全屏透明遮罩，锁定 cursor 并阻止其他事件
  var overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;cursor:col-resize;user-select:none;';
  document.body.appendChild(overlay);

  var previewCells = [];
  var lastClientX = startX;
  var lastClientY = startEvent.clientY;

  function clearPreview() {
    previewCells.forEach(function (c) {
      var bar = c.querySelector('.resize-preview-bar');
      if (bar) bar.parentNode.removeChild(bar);
    });
    previewCells = [];
  }

  function addBar(cell, isShrink) {
    var bar = document.createElement('div');
    bar.className = 'resize-preview-bar ' + (isShrink ? 'shrink' : 'extend');
    bar.style.top    = _barTop    + 'px';
    bar.style.height = _barHeight + 'px';
    cell.appendChild(bar);
    previewCells.push(cell);
  }

  function updateResizeRightHud(hoverIndex, shrinkIntent, x, y) {
    var isShrink = hoverIndex < originalIndex || (hoverIndex === originalIndex && shrinkIntent);
    if (hoverIndex > originalIndex) {
      var delta = hoverIndex - originalIndex;
      var newLen = origSpanLen + delta;
      var newEnd = dates[hoverIndex];
      var addedDates = dates.slice(originalIndex + 1, hoverIndex + 1);
      var risk = analyzeDatesRisk(booking.resource_id, addedDates, booking.hours);
      var warn = '';
      var warnIsError = false;
      var tone = 'extend';
      if (risk.hasLeave) {
        warn = t('schedule.hud_leave_conflict');
        warnIsError = true;
        tone = 'warn';
      } else if (risk.overloaded) {
        warn = t('schedule.hud_overload', { max: risk.maxHours, cap: risk.capacity });
        tone = 'warn';
      }
      dragHud.show({
        tone: tone,
        badge: t('schedule.hud_extend') + ' +' + delta + t('schedule.days'),
        title: formatDateRangeShort(spanStartDate, newEnd),
        sub: newLen + t('schedule.days') + ' · ' + formatTotalHours(booking.hours, newLen) + (projLabel ? ' · ' + projLabel : ''),
        warn: warn,
        warnIsError: warnIsError,
        x: x,
        y: y
      });
    } else if (isShrink) {
      if (hoverIndex === originalIndex && endDate === booking.date && origSpanLen === 1) {
        dragHud.show({
          tone: 'shrink',
          badge: t('schedule.hud_shrink') + ' -1' + t('schedule.days'),
          title: t('schedule.hud_will_delete'),
          sub: shortYmd(booking.date) + (projLabel ? ' · ' + projLabel : ''),
          x: x,
          y: y
        });
      } else {
        var hoverDate = dates[hoverIndex];
        var removedCount = resizeSegment.filter(function (b) { return b.date > hoverDate; }).length;
        var remainLen = Math.max(0, origSpanLen - removedCount);
        var titleStr = remainLen > 0
          ? formatDateRangeShort(spanStartDate, hoverDate)
          : t('schedule.hud_will_delete');
        dragHud.show({
          tone: 'shrink',
          badge: removedCount > 0 ? (t('schedule.hud_shrink') + ' -' + removedCount + t('schedule.days')) : t('schedule.hud_shrink'),
          title: titleStr,
          sub: remainLen > 0
            ? (remainLen + t('schedule.days') + ' · ' + formatTotalHours(booking.hours, remainLen) + (projLabel ? ' · ' + projLabel : ''))
            : (projLabel || ''),
          x: x,
          y: y
        });
      }
    } else {
      dragHud.show({
        tone: 'create',
        badge: origSpanLen + t('schedule.days'),
        title: formatDateRangeShort(spanStartDate, endDate),
        sub: formatTotalHours(booking.hours, origSpanLen) + (projLabel ? ' · ' + projLabel : ''),
        x: x,
        y: y
      });
    }
  }

  function applyPreview(hoverIndex, isShrinkIntent) {
    clearPreview();
    var isShrink = hoverIndex < originalIndex || (hoverIndex === originalIndex && isShrinkIntent);
    if (hoverIndex === originalIndex && !isShrinkIntent) return;

    if (isShrink && hoverIndex === originalIndex) {
      var c = dateMap[dates[originalIndex]];
      if (c) addBar(c, true);
    } else {
      var lo = isShrink ? hoverIndex + 1 : originalIndex + 1;
      var hi = isShrink ? originalIndex  : hoverIndex;
      for (var i = lo; i <= hi; i++) {
        var c = dateMap[dates[i]];
        if (c) addBar(c, isShrink);
      }
    }
  }

  var currentHoverIndex = originalIndex;
  var isShrinkIntent = false;

  updateResizeRightHud(originalIndex, false, lastClientX, lastClientY);

  // ── 4. mousemove：用 elementFromPoint 追踪悬停格（rAF 节流）───
  var _rafRight = null;
  function handleMouseMove(e) {
    if (!isResizing) return;
    e.preventDefault();
    lastClientX = e.clientX;
    lastClientY = e.clientY;
    isShrinkIntent = e.clientX < startX - 30;

    if (_rafRight) return;
    _rafRight = requestAnimationFrame(function () {
      _rafRight = null;

      edgeAutoScroll(lastClientX, lastClientY);

      overlay.style.pointerEvents = 'none';
      var el = document.elementFromPoint(lastClientX, lastClientY);
      overlay.style.pointerEvents = '';

      if (el) {
        var cell = el.closest('.booking-cell, .m-day-cell');
        if (cell && parseInt(cell.dataset.resource, 10) === booking.resource_id) {
          var hoverDate = cell.dataset.date;
          var hoverIndex = dates.indexOf(hoverDate);
          if (hoverIndex !== -1 && (hoverIndex !== currentHoverIndex || isShrinkIntent)) {
            currentHoverIndex = hoverIndex;
            applyPreview(hoverIndex, isShrinkIntent);
          }
        }
      }

      updateResizeRightHud(currentHoverIndex, isShrinkIntent, lastClientX, lastClientY);
    });
  }

  // ── 5. mouseup：乐观更新 + 撤销 ─────────────────────────────────
  function handleMouseUp(e) {
    if (!isResizing) return;
    cleanup();
    suppressNextClick();

    var movedLeft = e.clientX < startX - 30;
    var hasMoved = currentHoverIndex !== originalIndex || movedLeft;
    if (!hasMoved) return;

    var rid = booking.resource_id;

    if (currentHoverIndex > originalIndex) {
      // ── 向右：延长（乐观插入 + 撤销）──
      var extendStart = dates[originalIndex + 1];
      var extendEnd = dates[currentHoverIndex];
      if (!extendStart || !extendEnd) return;

      var tempBookings = createOptimisticBookingsForRange(booking, extendStart, extendEnd);
      var tempIds = tempBookings.map(function (b) { return b.id; });
      if (tempIds.length) {
        renderScheduleRowsOptimistic(rid, { highlightIds: tempIds });
      }

      (window.apiBookingWithConflictConfirm || api)('/api/bookings', {
        method: 'POST',
        body: {
          resource_id: rid,
          project_id: booking.project_id,
          project_scope_id: booking.project_scope_id || null,
          date: extendStart,
          end_date: extendEnd,
          hours: booking.hours,
          notes: booking.notes || '',
          is_tentative: booking.is_tentative ? 1 : 0
        }
      })
        .then(function (res) {
          var count = (res && Array.isArray(res.ids) && res.ids.length) || tempIds.length || 1;
          var label = t('schedule.extended_days', { days: count });
          reconcileOptimisticExtend(rid, tempBookings, res, label);
        })
        .catch(function (err) {
          if (tempIds.length) {
            removeBookingsByIds(tempIds);
            renderScheduleRowsOptimistic(rid);
          }
          toast(t('schedule.extend_failed') + (err && err.message ? ': ' + err.message : ''), 'error');
        });

    } else {
      // ── 向左：缩短（乐观移除 + 撤销）──
      var hoverDate = dates[currentHoverIndex];
      var toDelete;

      if (currentHoverIndex === originalIndex && movedLeft) {
        if (endDate === booking.date) {
          toDelete = _allBookings.filter(function (b) {
            if (b.resource_id !== rid) return false;
            if (b.project_id  !== booking.project_id)  return false;
            return b.date === booking.date;
          });
        } else {
          toast(t('schedule.drag_further_to_shorten'), 'info');
          return;
        }
      } else {
        toDelete = _allBookings.filter(function (b) {
          if (b.resource_id !== rid) return false;
          if (b.project_id  !== booking.project_id)  return false;
          if (b.date <= hoverDate || b.date > endDate) return false;
          if (b.split_after === 1 || b.split_after === true) return false;
          return true;
        });
      }

      if (toDelete.length === 0) {
        toast(t('schedule.booking_shortened'), 'info');
        return;
      }

      var snapshots = toDelete.map(function (b) { return Object.assign({}, b); });
      var delIds = snapshots.map(function (b) { return b.id; });
      removeBookingsByIds(delIds);
      renderScheduleRowsOptimistic(rid);

      api('/api/bookings/batch-delete', { method: 'POST', body: { ids: delIds } })
        .then(function () {
          invalidateScheduleApiCaches();
          var label = t('schedule.shortened_days', { days: snapshots.length });
          pushScheduleUndo(label, function () {
            return restoreDeletedBookings(snapshots);
          });
        })
        .catch(function (err) {
          _allBookings = _allBookings.concat(snapshots);
          renderScheduleRowsOptimistic(rid);
          toast(t('schedule.shorten_failed') + (err && err.message ? ': ' + err.message : ''), 'error');
        });
    }
  }

  // ── 6. 清理函数 ────────────────────────────────────────────────
  function cleanup() {
    isResizing = false;
    dragHud.hide();
    if (_rafRight) { cancelAnimationFrame(_rafRight); _rafRight = null; }
    clearPreview();
    resizeIds.forEach(function (id) {
      var el = scheduleGrid.querySelector('[data-booking-id="' + id + '"]');
      if (el) el.classList.remove('resizing');
    });
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup',   handleMouseUp);
    document.removeEventListener('keydown',   handleKeyDown);
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') {
      cleanup();
    }
  }

  document.addEventListener('mousemove', handleMouseMove);
  document.addEventListener('mouseup',   handleMouseUp);
  document.addEventListener('keydown',   handleKeyDown);
}

/* --------------------------------------------------
   Resize booking from LEFT side
   左拖：向左延长（在更早的日期创建 booking）
   右拖：向右缩短（删除最早的几天）
   -------------------------------------------------- */
function initResizeBookingLeft(blockElement, booking, startEvent) {
  var isResizing = true;

  // 1. 收集当前资源所有日期格
  var scheduleGrid = document.getElementById('schedule-grid');
  var selector = '.booking-cell[data-resource="' + booking.resource_id +
    '"], .m-day-cell[data-resource="' + booking.resource_id + '"]';
  var allCells = Array.prototype.slice.call(scheduleGrid.querySelectorAll(selector));
  var dateMap = {};
  allCells.forEach(function (c) { dateMap[c.dataset.date] = c; });
  var dates = Object.keys(dateMap).sort();

  // 2. 找出该 booking 所属连续段的最早日期（左侧锚点）
  var groupSegment = findBookingSpanSegment(booking);
  if (!groupSegment || groupSegment.length === 0) groupSegment = [booking];

  var startDate = groupSegment[0].date;
  var spanEndDate = groupSegment[groupSegment.length - 1].date;
  var origSpanLen = groupSegment.length;
  var projLabel = booking.project_name || '';
  var originalIndex = dates.indexOf(startDate);

  if (originalIndex === -1) {
    for (var gi = 0; gi < groupSegment.length; gi++) {
      var idx = dates.indexOf(groupSegment[gi].date);
      if (idx !== -1) {
        originalIndex = idx;
        break;
      }
    }
    if (originalIndex === -1) return;
  }

  // 3. 视觉状态：整段标 resizing
  var resizeIdsLeft = groupSegment.map(function (b) { return b.id; });
  resizeIdsLeft.forEach(function (id) {
    var el = scheduleGrid.querySelector('[data-booking-id="' + id + '"]');
    if (el) el.classList.add('resizing');
  });

  var _barTopL    = blockElement.offsetTop;
  var _barHeightL = blockElement.offsetHeight;

  var overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;cursor:col-resize;user-select:none;';
  document.body.appendChild(overlay);

  var previewCells = [];
  function clearPreview() {
    previewCells.forEach(function (c) {
      var bar = c.querySelector('.resize-preview-bar');
      if (bar) bar.parentNode.removeChild(bar);
    });
    previewCells = [];
  }
  function addBarLeft(cell, isShrink) {
    var bar = document.createElement('div');
    bar.className = 'resize-preview-bar ' + (isShrink ? 'shrink' : 'extend');
    bar.style.top    = _barTopL    + 'px';
    bar.style.height = _barHeightL + 'px';
    cell.appendChild(bar);
    previewCells.push(cell);
  }
  function applyPreview(hoverIndex) {
    clearPreview();
    if (hoverIndex === originalIndex) return;
    var isShrink = hoverIndex > originalIndex;
    var lo = isShrink ? originalIndex : hoverIndex;
    var hi = isShrink ? hoverIndex - 1 : originalIndex - 1;
    for (var i = lo; i <= hi; i++) {
      var c = dateMap[dates[i]];
      if (c) addBarLeft(c, isShrink);
    }
  }

  function updateResizeLeftHud(hoverIndex, x, y) {
    if (hoverIndex < originalIndex) {
      var delta = originalIndex - hoverIndex;
      var newStart = dates[hoverIndex];
      var newLen = origSpanLen + delta;
      var addedDates = dates.slice(hoverIndex, originalIndex);
      var risk = analyzeDatesRisk(booking.resource_id, addedDates, booking.hours);
      var warn = '';
      var warnIsError = false;
      var tone = 'extend';
      if (risk.hasLeave) {
        warn = t('schedule.hud_leave_conflict');
        warnIsError = true;
        tone = 'warn';
      } else if (risk.overloaded) {
        warn = t('schedule.hud_overload', { max: risk.maxHours, cap: risk.capacity });
        tone = 'warn';
      }
      dragHud.show({
        tone: tone,
        badge: t('schedule.hud_extend') + ' +' + delta + t('schedule.days'),
        title: formatDateRangeShort(newStart, spanEndDate),
        sub: newLen + t('schedule.days') + ' · ' + formatTotalHours(booking.hours, newLen) + (projLabel ? ' · ' + projLabel : ''),
        warn: warn,
        warnIsError: warnIsError,
        x: x,
        y: y
      });
    } else if (hoverIndex > originalIndex) {
      var hoverDate = dates[hoverIndex];
      var removedCount = groupSegment.filter(function (b) { return b.date >= startDate && b.date < hoverDate; }).length;
      var remainLen = Math.max(0, origSpanLen - removedCount);
      var titleStr = remainLen > 0
        ? formatDateRangeShort(hoverDate, spanEndDate)
        : t('schedule.hud_will_delete');
      dragHud.show({
        tone: 'shrink',
        badge: removedCount > 0 ? (t('schedule.hud_shrink') + ' -' + removedCount + t('schedule.days')) : t('schedule.hud_shrink'),
        title: titleStr,
        sub: remainLen > 0
          ? (remainLen + t('schedule.days') + ' · ' + formatTotalHours(booking.hours, remainLen) + (projLabel ? ' · ' + projLabel : ''))
          : (projLabel || ''),
        x: x,
        y: y
      });
    } else {
      dragHud.show({
        tone: 'create',
        badge: origSpanLen + t('schedule.days'),
        title: formatDateRangeShort(startDate, spanEndDate),
        sub: formatTotalHours(booking.hours, origSpanLen) + (projLabel ? ' · ' + projLabel : ''),
        x: x,
        y: y
      });
    }
  }

  var currentHoverIndex = originalIndex;
  var lastX = startEvent.clientX;
  var lastY = startEvent.clientY;
  updateResizeLeftHud(originalIndex, lastX, lastY);

  // 4. mousemove（rAF 节流）
  var _rafLeft = null;
  function handleMouseMove(e) {
    if (!isResizing) return;
    e.preventDefault();
    lastX = e.clientX;
    lastY = e.clientY;
    if (_rafLeft) return;
    _rafLeft = requestAnimationFrame(function () {
      _rafLeft = null;
      edgeAutoScroll(lastX, lastY);
      overlay.style.pointerEvents = 'none';
      var el = document.elementFromPoint(lastX, lastY);
      overlay.style.pointerEvents = '';
      if (el) {
        var cell = el.closest('.booking-cell, .m-day-cell');
        if (cell && parseInt(cell.dataset.resource, 10) === booking.resource_id) {
          var hoverDate = cell.dataset.date;
          var hoverIndex = dates.indexOf(hoverDate);
          if (hoverIndex !== -1 && hoverIndex !== currentHoverIndex) {
            currentHoverIndex = hoverIndex;
            applyPreview(hoverIndex);
          }
        }
      }
      updateResizeLeftHud(currentHoverIndex, lastX, lastY);
    });
  }

  // 5. mouseup（乐观更新 + 撤销）
  function handleMouseUp() {
    if (!isResizing) return;
    cleanup();
    suppressNextClick();
    if (currentHoverIndex === originalIndex) return;

    var rid = booking.resource_id;

    if (currentHoverIndex < originalIndex) {
      var leftStart = dates[currentHoverIndex];
      var leftEnd = dates[originalIndex - 1];
      if (!leftStart || !leftEnd) return;

      var tempBookings = createOptimisticBookingsForRange(booking, leftStart, leftEnd);
      var tempIds = tempBookings.map(function (b) { return b.id; });
      if (tempIds.length) {
        renderScheduleRowsOptimistic(rid, { highlightIds: tempIds });
      }

      (window.apiBookingWithConflictConfirm || api)('/api/bookings', {
        method: 'POST',
        body: {
          resource_id: rid,
          project_id: booking.project_id,
          project_scope_id: booking.project_scope_id || null,
          date: leftStart,
          end_date: leftEnd,
          hours: booking.hours,
          notes: booking.notes || '',
          is_tentative: booking.is_tentative ? 1 : 0
        }
      })
        .then(function (res) {
          var count = (res && Array.isArray(res.ids) && res.ids.length) || tempIds.length || 1;
          var label = t('schedule.extended_days', { days: count });
          reconcileOptimisticExtend(rid, tempBookings, res, label);
        })
        .catch(function (err) {
          if (tempIds.length) {
            removeBookingsByIds(tempIds);
            renderScheduleRowsOptimistic(rid);
          }
          toast(t('schedule.extend_failed') + (err && err.message ? ': ' + err.message : ''), 'error');
        });

    } else {
      var hoverDateL = dates[currentHoverIndex];
      var toDeleteL = _allBookings.filter(function (b) {
        if (b.resource_id !== rid) return false;
        if (b.project_id  !== booking.project_id)  return false;
        if (b.date >= startDate && b.date < hoverDateL) {
          if (b.split_after === 1 || b.split_after === true) return false;
          return true;
        }
        return false;
      });
      if (toDeleteL.length === 0) {
        toast(t('schedule.booking_shortened'), 'info');
        return;
      }

      var snapshotsL = toDeleteL.map(function (b) { return Object.assign({}, b); });
      var delIdsL = snapshotsL.map(function (b) { return b.id; });
      removeBookingsByIds(delIdsL);
      renderScheduleRowsOptimistic(rid);

      api('/api/bookings/batch-delete', {
        method: 'POST',
        body: { ids: delIdsL }
      })
        .then(function () {
          invalidateScheduleApiCaches();
          var label = t('schedule.shortened_days', { days: snapshotsL.length });
          pushScheduleUndo(label, function () {
            return restoreDeletedBookings(snapshotsL);
          });
        })
        .catch(function (err) {
          _allBookings = _allBookings.concat(snapshotsL);
          renderScheduleRowsOptimistic(rid);
          toast(t('schedule.shorten_failed') + (err && err.message ? ': ' + err.message : ''), 'error');
        });
    }
  }

  // 6. 清理
  function cleanup() {
    isResizing = false;
    dragHud.hide();
    if (_rafLeft) { cancelAnimationFrame(_rafLeft); _rafLeft = null; }
    clearPreview();
    resizeIdsLeft.forEach(function (id) {
      var el = scheduleGrid.querySelector('[data-booking-id="' + id + '"]');
      if (el) el.classList.remove('resizing');
    });
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup',   handleMouseUp);
    document.removeEventListener('keydown',   handleKeyDown);
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') cleanup();
  }

  document.addEventListener('mousemove', handleMouseMove);
  document.addEventListener('mouseup',   handleMouseUp);
  document.addEventListener('keydown',   handleKeyDown);
}

/* --------------------------------------------------
   Move / Reassign / Alt-Copy booking (drag across dates & people)
   -------------------------------------------------- */
function initMoveBooking(blockElement, booking, startEvent) {
  var isMoving = true;
  var origRid = booking.resource_id;

  var scheduleGrid = document.getElementById('schedule-grid');
  function getDateMapForResource(rid) {
    var sel = '.booking-cell[data-resource="' + rid + '"], .m-day-cell[data-resource="' + rid + '"]';
    var cells = Array.prototype.slice.call(scheduleGrid.querySelectorAll(sel));
    var map = {};
    cells.forEach(function (c) { map[c.dataset.date] = c; });
    return map;
  }

  var origDateMap = getDateMapForResource(origRid);
  var dates = Object.keys(origDateMap).sort();

  var anchorIndex = dates.indexOf(booking.date);
  if (anchorIndex === -1) return;

  // Contiguous visual span only
  var groupSegment = findBookingSpanSegment(booking);
  if (!groupSegment || groupSegment.length === 0) groupSegment = [booking];

  var movingIds = {};
  groupSegment.forEach(function (b) { movingIds[b.id] = true; });
  var projLabel = booking.project_name || '';

  // Visual state
  groupSegment.forEach(function (b) {
    var el = scheduleGrid.querySelector('[data-booking-id="' + b.id + '"]');
    if (el) el.classList.add('moving');
  });

  var overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;cursor:grabbing;user-select:none;';
  document.body.appendChild(overlay);

  var previewCells = [];
  function clearPreview() {
    previewCells.forEach(function (c) {
      c.classList.remove('move-preview', 'copy-preview');
    });
    previewCells = [];
  }

  function applyPreview(delta, targetRid, copyMode) {
    clearPreview();
    var targetMap = targetRid === origRid ? origDateMap : getDateMapForResource(targetRid);
    var previewCls = copyMode ? 'copy-preview' : 'move-preview';
    var anyOutOfView = false;
    groupSegment.forEach(function (b) {
      var oldIdx = dates.indexOf(b.date);
      if (oldIdx === -1) return;
      var newIdx = oldIdx + delta;
      if (newIdx < 0 || newIdx >= dates.length) {
        anyOutOfView = true;
        return;
      }
      var c = targetMap[dates[newIdx]];
      if (c) {
        c.classList.add(previewCls);
        previewCells.push(c);
      }
    });
    return !anyOutOfView;
  }

  function updateMoveHud(delta, targetRid, copyMode, x, y) {
    var firstOrig = groupSegment[0].date;
    var lastOrig = groupSegment[groupSegment.length - 1].date;
    var newFirst = addDaysYmd(firstOrig, delta);
    var newLast = addDaysYmd(lastOrig, delta);
    var spanLen = groupSegment.length;
    var isReassign = targetRid !== origRid;
    var targetName = getResourceName(targetRid);
    var subParts = [spanLen + t('schedule.days') + ' · ' + formatTotalHours(booking.hours, spanLen)];
    if (projLabel) subParts.push(projLabel);
    if (isReassign && targetName) subParts.push('→ ' + targetName);
    var subText = subParts.join(' · ');

    if (delta === 0 && !isReassign) {
      dragHud.show({
        tone: copyMode ? 'create' : 'create',
        badge: copyMode ? t('schedule.hud_copy') : t('schedule.hud_unchanged'),
        title: formatDateRangeShort(firstOrig, lastOrig),
        sub: subText,
        x: x,
        y: y
      });
      return;
    }

    var deltaStr = delta !== 0 ? ((delta > 0 ? '+' : '') + delta + t('schedule.days')) : '';
    var badgeText;
    if (copyMode) {
      badgeText = t('schedule.hud_copy') + (deltaStr ? ' ' + deltaStr : '');
    } else if (isReassign) {
      badgeText = t('schedule.hud_reassign') + (deltaStr ? ' ' + deltaStr : '');
    } else {
      badgeText = t('schedule.hud_move') + ' ' + deltaStr;
    }

    var outOfView = groupSegment.some(function (b) {
      var oldIdx = dates.indexOf(b.date);
      if (oldIdx === -1) return true;
      var newIdx = oldIdx + delta;
      return newIdx < 0 || newIdx >= dates.length;
    });

    if (outOfView) {
      dragHud.show({
        tone: 'error',
        badge: badgeText,
        title: formatDateRangeShort(newFirst, newLast),
        sub: subText,
        warn: t('schedule.hud_out_of_view'),
        warnIsError: true,
        x: x,
        y: y
      });
      return;
    }

    var targetDates = groupSegment.map(function (b) { return addDaysYmd(b.date, delta); });
    var excludeMap = copyMode ? null : movingIds;
    var segScopeId = booking.project_scope_id != null ? booking.project_scope_id : null;
    var hasDup = targetDates.some(function (nd) {
      return _allBookings.some(function (other) {
        var otherScopeId = other.project_scope_id != null ? other.project_scope_id : null;
        return other.resource_id === targetRid &&
               other.project_id === booking.project_id &&
               otherScopeId === segScopeId &&
               other.date === nd &&
               (!excludeMap || !excludeMap[other.id]);
      });
    });

    var risk = analyzeDatesRisk(targetRid, targetDates, booking.hours, excludeMap);
    var tone = copyMode ? 'create' : 'move';
    var warn = '';
    var warnIsError = false;
    if (hasDup) {
      tone = 'error';
      warn = t('schedule.hud_dup_conflict');
      warnIsError = true;
    } else if (risk.hasLeave) {
      tone = 'warn';
      warn = t('schedule.hud_leave_conflict');
      warnIsError = true;
    } else if (risk.overloaded) {
      tone = 'warn';
      warn = t('schedule.hud_overload', { max: risk.maxHours, cap: risk.capacity });
    }

    dragHud.show({
      tone: tone,
      badge: badgeText,
      title: isReassign && targetName
        ? (targetName + ' · ' + formatDateRangeShort(newFirst, newLast))
        : formatDateRangeShort(newFirst, newLast),
      sub: subText,
      warn: warn,
      warnIsError: warnIsError,
      x: x,
      y: y
    });
  }

  var currentDelta = 0;
  var currentTargetRid = origRid;
  var isCopyMode = !!(startEvent && startEvent.altKey);
  var lastX = startEvent.clientX;
  var lastY = startEvent.clientY;
  overlay.style.cursor = isCopyMode ? 'copy' : 'grabbing';
  updateMoveHud(0, origRid, isCopyMode, lastX, lastY);

  // 4. mousemove: track hover cell across dates AND people (rAF throttled)
  var _rafMove = null;
  function handleMouseMove(e) {
    if (!isMoving) return;
    e.preventDefault();
    lastX = e.clientX;
    lastY = e.clientY;
    var nextCopy = !!e.altKey;
    if (nextCopy !== isCopyMode) {
      isCopyMode = nextCopy;
      overlay.style.cursor = isCopyMode ? 'copy' : 'grabbing';
      applyPreview(currentDelta, currentTargetRid, isCopyMode);
    }
    if (_rafMove) return;
    _rafMove = requestAnimationFrame(function () {
      _rafMove = null;

      edgeAutoScroll(lastX, lastY);

      overlay.style.pointerEvents = 'none';
      var el = document.elementFromPoint(lastX, lastY);
      overlay.style.pointerEvents = '';

      if (el) {
        var cell = el.closest('.booking-cell, .m-day-cell');
        if (cell) {
          var candRid = parseInt(cell.dataset.resource, 10);
          var hoverDate  = cell.dataset.date;
          var hoverIndex = dates.indexOf(hoverDate);
          if (candRid && hoverIndex !== -1 && (candRid === origRid || canBookForResource(candRid))) {
            var delta = hoverIndex - anchorIndex;
            if (delta !== currentDelta || candRid !== currentTargetRid) {
              currentDelta = delta;
              currentTargetRid = candRid;
              applyPreview(currentDelta, currentTargetRid, isCopyMode);
            }
          }
        }
      }

      updateMoveHud(currentDelta, currentTargetRid, isCopyMode, lastX, lastY);
    });
  }

  function handleAltKeyChange(e) {
    if (!isMoving) return;
    if (e.key === 'Alt') {
      var nextCopy = e.type === 'keydown';
      if (nextCopy !== isCopyMode) {
        isCopyMode = nextCopy;
        overlay.style.cursor = isCopyMode ? 'copy' : 'grabbing';
        applyPreview(currentDelta, currentTargetRid, isCopyMode);
        updateMoveHud(currentDelta, currentTargetRid, isCopyMode, lastX, lastY);
      }
    }
  }

  // 5. mouseup: execute optimistic move / reassign / Alt-copy + undo
  function handleMouseUp() {
    if (!isMoving) return;
    var appliedDelta = currentDelta;
    var targetRid = currentTargetRid;
    var copyMode = isCopyMode;
    cleanup();
    suppressNextClick();

    var isReassign = targetRid !== origRid;
    if (appliedDelta === 0 && !isReassign) return;

    var outOfView = groupSegment.some(function (b) {
      var oldIdx = dates.indexOf(b.date);
      if (oldIdx === -1) return true;
      var newIdx = oldIdx + appliedDelta;
      return newIdx < 0 || newIdx >= dates.length;
    });
    if (outOfView) {
      toast(t('schedule.out_of_view'), 'error');
      return;
    }

    var excludeMap = copyMode ? null : movingIds;
    var conflictDates = [];
    groupSegment.forEach(function (b) {
      var oldIdx = dates.indexOf(b.date);
      var newIdx = oldIdx + appliedDelta;
      if (newIdx >= 0 && newIdx < dates.length) {
        var newDate = dates[newIdx];
        var bScopeId = b.project_scope_id != null ? b.project_scope_id : null;
        var hasConflict = _allBookings.some(function (other) {
          var otherScopeId = other.project_scope_id != null ? other.project_scope_id : null;
          return other.resource_id === targetRid &&
                 other.project_id === b.project_id &&
                 otherScopeId === bScopeId &&
                 other.date === newDate &&
                 (!excludeMap || !excludeMap[other.id]);
        });
        if (hasConflict) conflictDates.push(newDate);
      }
    });

    if (conflictDates.length > 0) {
      toast(t('schedule.move_conflict') + ': ' + conflictDates.slice(0, 3).join(', '), 'error');
      return;
    }

    if (copyMode) {
      // ── Alt+Drag Duplicate: create clones on (targetRid, shifted dates) ──
      var copyStart = addDaysYmd(groupSegment[0].date, appliedDelta);
      var copyEnd = addDaysYmd(groupSegment[groupSegment.length - 1].date, appliedDelta);
      var template = Object.assign({}, booking, { resource_id: targetRid });
      var tempClones = createOptimisticBookingsForRange(template, copyStart, copyEnd);
      var tempCloneIds = tempClones.map(function (c) { return c.id; });
      if (tempCloneIds.length) {
        renderScheduleRowsOptimistic(targetRid, { highlightIds: tempCloneIds });
      }
      (window.apiBookingWithConflictConfirm || api)('/api/bookings', {
        method: 'POST',
        body: {
          resource_id: targetRid,
          project_id: booking.project_id,
          project_scope_id: booking.project_scope_id || null,
          date: copyStart,
          end_date: copyEnd,
          hours: booking.hours,
          notes: booking.notes || '',
          is_tentative: booking.is_tentative ? 1 : 0
        }
      })
        .then(function (res) {
          var targetName = getResourceName(targetRid);
          var label = isReassign && targetName
            ? t('schedule.copied_to_resource', { name: targetName })
            : t('schedule.booking_copied');
          reconcileOptimisticExtend(targetRid, tempClones, res, label);
        })
        .catch(function (err) {
          if (tempCloneIds.length) {
            removeBookingsByIds(tempCloneIds);
            renderScheduleRowsOptimistic(targetRid);
          }
          toast(t('schedule.copy_failed') + (err && err.message ? ': ' + err.message : ''), 'error');
        });
      return;
    }

    // ── Move / Reassign ──
    var moveIds = groupSegment.map(function (b) { return b.id; });
    var affectedRids = isReassign ? [origRid, targetRid] : [origRid];
    var origSnapshots = Object.create(null);
    groupSegment.forEach(function (b) {
      origSnapshots[b.id] = { date: b.date, resource_id: b.resource_id };
    });

    function applyLocalMove(delta, toRid) {
      _allBookings.forEach(function (b) {
        if (movingIds[b.id]) {
          if (delta !== 0) b.date = addDaysYmd(b.date, delta);
          b.resource_id = toRid;
        }
      });
    }

    function rollbackLocalMove() {
      _allBookings.forEach(function (b) {
        if (origSnapshots[b.id]) {
          b.date = origSnapshots[b.id].date;
          b.resource_id = origSnapshots[b.id].resource_id;
        }
      });
    }

    applyLocalMove(appliedDelta, targetRid);
    renderScheduleRowsOptimistic(affectedRids, { highlightIds: moveIds });

    var shiftBody = { ids: moveIds, day_delta: appliedDelta };
    if (isReassign) shiftBody.target_resource_id = targetRid;

    (window.apiBookingWithConflictConfirm || api)('/api/bookings/shift', {
      method: 'POST',
      body: shiftBody
    })
      .then(function () {
        invalidateScheduleApiCaches();
        var targetName = getResourceName(targetRid);
        var label = isReassign && targetName
          ? t('schedule.reassigned_to', { name: targetName })
          : t('schedule.moved_days', { days: Math.abs(appliedDelta) });
        pushScheduleUndo(label, async function () {
          applyLocalMove(-appliedDelta, origRid);
          renderScheduleRowsOptimistic(affectedRids, { highlightIds: moveIds });
          var undoBody = { ids: moveIds, day_delta: -appliedDelta, force: true };
          if (isReassign) undoBody.target_resource_id = origRid;
          try {
            await api('/api/bookings/shift', { method: 'POST', body: undoBody });
            invalidateScheduleApiCaches();
          } catch (err) {
            applyLocalMove(appliedDelta, targetRid);
            renderScheduleRowsOptimistic(affectedRids);
            throw err;
          }
        }, {
          remapIds: function (idMap) {
            for (var i = 0; i < moveIds.length; i++) {
              var oldId = moveIds[i];
              if (idMap[oldId] != null) {
                var newId = idMap[oldId];
                moveIds[i] = newId;
                delete movingIds[oldId];
                movingIds[newId] = true;
              }
            }
          }
        });
      })
      .catch(function (err) {
        rollbackLocalMove();
        renderScheduleRowsOptimistic(affectedRids);
        toast(t('schedule.move_failed') + (err && err.message ? ': ' + err.message : ''), 'error');
      });
  }

  // 6. Cleanup
  function cleanup() {
    isMoving = false;
    dragHud.hide();
    if (_rafMove) { cancelAnimationFrame(_rafMove); _rafMove = null; }
    clearPreview();
    scheduleGrid.querySelectorAll('.moving').forEach(function (el) {
      el.classList.remove('moving');
    });
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup',   handleMouseUp);
    document.removeEventListener('keydown',   handleKeyDown);
    document.removeEventListener('keydown',   handleAltKeyChange);
    document.removeEventListener('keyup',     handleAltKeyChange);
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape') cleanup();
  }

  document.addEventListener('mousemove', handleMouseMove);
  document.addEventListener('mouseup',   handleMouseUp);
  document.addEventListener('keydown',   handleKeyDown);
  document.addEventListener('keydown',   handleAltKeyChange);
  document.addEventListener('keyup',     handleAltKeyChange);
}

/* --------------------------------------------------
   Drag selection for multiple days (ResourceGuru style)
   -------------------------------------------------- */
function initDragSelection(container) {
  if (container._dragSelectionInitialized) return;
  container._dragSelectionInitialized = true;
  var isDragging = false;
  var didDrag = false;
  var startCell = null;
  var endCell = null;
  var selectedCells = [];
  var lastX = 0;
  var lastY = 0;

  container.addEventListener('mousedown', function (e) {
    var cell = e.target.closest('.booking-cell, .m-day-cell');
    if (!cell) return;

    if (e.target.closest('.booking-block, .leave-block, .m-booking, .m-leave')) return;

    var rid = parseInt(cell.dataset.resource, 10);
    if (!rid || !canBookForResource(rid)) return;

    e.preventDefault();
    isDragging = true;
    didDrag = false;
    startCell = cell;
    endCell = cell;
    selectedCells = [cell];
    lastX = e.clientX;
    lastY = e.clientY;

    cell.classList.add('drag-selecting', 'drag-start');

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  });

  function getCellsForResource(rid) {
    var cellSelector = startCell.classList.contains('m-day-cell')
      ? '.m-day-cell[data-resource="' + rid + '"]'
      : '.booking-cell[data-resource="' + rid + '"]';
    var allCells = container.querySelectorAll(cellSelector);
    var dateMap = {};
    allCells.forEach(function (c) {
      if (c.dataset.date) dateMap[c.dataset.date] = c;
    });
    return dateMap;
  }

  var _rafDrag = null;
  function handleMouseMove(e) {
    if (!isDragging) return;
    lastX = e.clientX;
    lastY = e.clientY;
    if (_rafDrag) return;
    _rafDrag = requestAnimationFrame(function () {
      _rafDrag = null;

      edgeAutoScroll(lastX, lastY);

      var cell = document.elementFromPoint(lastX, lastY);
      if (cell) cell = cell.closest('.booking-cell, .m-day-cell');

      if (cell && cell !== endCell) {
        var startRid = parseInt(startCell.dataset.resource, 10);
        var endRid   = parseInt(cell.dataset.resource, 10);
        if (startRid === endRid) {
          didDrag = true;

          selectedCells.forEach(function (c) {
            c.classList.remove('drag-selecting', 'drag-start', 'drag-end');
          });

          var startDate = startCell.dataset.date;
          var endDate   = cell.dataset.date;

          var dateMap = getCellsForResource(startRid);
          var dates = Object.keys(dateMap).sort();
          var startIndex = dates.indexOf(startDate);
          var endIndex   = dates.indexOf(endDate);

          if (startIndex === -1 || endIndex === -1) {
            startCell.classList.add('drag-selecting', 'drag-start');
            cell.classList.add('drag-selecting', 'drag-end');
            selectedCells = [startCell, cell];
            endCell = cell;
          } else {
            if (startIndex > endIndex) {
              var tmp = startIndex; startIndex = endIndex; endIndex = tmp;
            }
            selectedCells = [];
            for (var i = startIndex; i <= endIndex; i++) {
              var c = dateMap[dates[i]];
              if (c) {
                c.classList.add('drag-selecting');
                selectedCells.push(c);
                if (i === startIndex) c.classList.add('drag-start');
                if (i === endIndex)   c.classList.add('drag-end');
              }
            }
            endCell = cell;
          }
        }
      }

      if (didDrag && selectedCells.length >= 2) {
        var sDate = selectedCells[0].dataset.date;
        var eDate = selectedCells[selectedCells.length - 1].dataset.date;
        if (sDate > eDate) { var tSwap = sDate; sDate = eDate; eDate = tSwap; }
        var rName = getResourceName(parseInt(startCell.dataset.resource, 10));
        dragHud.show({
          tone: 'create',
          badge: t('schedule.hud_create'),
          title: formatDateRangeShort(sDate, eDate) + ' · ' + selectedCells.length + t('schedule.days'),
          sub: rName,
          x: lastX,
          y: lastY
        });
      } else if (didDrag) {
        dragHud.move(lastX, lastY);
      }
    });
  }

  function clearDragHighlight() {
    selectedCells.forEach(function (c) {
      c.classList.remove('drag-selecting', 'drag-start', 'drag-end');
    });
    selectedCells = [];
  }
  window._clearDragHighlight = clearDragHighlight;

  function handleMouseUp() {
    if (!isDragging) return;
    dragHud.hide();
    if (_rafDrag) { cancelAnimationFrame(_rafDrag); _rafDrag = null; }

    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);

    if (!didDrag || selectedCells.length < 2) {
      clearDragHighlight();
      isDragging = false;
      didDrag = false;
      return;
    }

    var rid       = parseInt(startCell.dataset.resource, 10);
    var startDate = selectedCells[0].dataset.date;
    var endDate   = selectedCells[selectedCells.length - 1].dataset.date;
    if (startDate > endDate) {
      var tmp = startDate; startDate = endDate; endDate = tmp;
    }

    isDragging = false;
    didDrag = false;
    startCell = null;
    endCell = null;

    var suppressNext = true;
    document.addEventListener('click', function suppressClick(ev) {
      if (suppressNext) {
        ev.stopPropagation();
        suppressNext = false;
        document.removeEventListener('click', suppressClick, true);
      }
    }, true);

    showBookingModal(null, rid, startDate, endDate);
  }
}

/* --------------------------------------------------
   MONTH VIEW — ResourceGuru-style multi-week grid
   -------------------------------------------------- */
var DAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
var MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                   'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

