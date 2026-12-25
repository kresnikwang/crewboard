/**
 * Bookings routes — CRUD + conflict detection + audit
 */
const { notifyAll } = require('../webhook');
const { notifyBookingCreated } = require('../../utils/wecom');
const { checkBookingConflicts, shouldBlockConflicts } = require('../../utils/conflicts');
const { logAudit } = require('../../utils/audit');
const { L, reqLang } = require('../../utils/server-i18n');
const { isYmd, parseHours, isBefore } = require('../../utils/validate');
const { addDaysYmd, listDates, spanDays } = require('../../utils/dates');
const { createBookingNotices } = require('../../utils/bookingNotices');

/** Upper bound on ids accepted by the batch endpoints. */
const MAX_BATCH_IDS = 500;
/** Longest date range a single edit may expand to. */
const MAX_RANGE_DAYS = 366;
/** How long a deleted booking can still be restored by undo. */
const RESTORE_WINDOW = '-7 days';

const EDITABLE_FIELDS = ['resource_id', 'project_id', 'project_scope_id', 'date', 'hours', 'is_tentative', 'notes'];
const FLAG_FIELDS = ['is_tentative', 'split_after'];

/**
 * True when `row` no longer matches what the client last saw. Undo sends the
 * values its own action left behind; a mismatch means someone changed the
 * booking in between, and that newer change must win.
 */
function changedSince(row, expected) {
  if (!expected || typeof expected !== 'object') return false;
  const norm = (field, value) => {
    if (FLAG_FIELDS.includes(field)) return value ? '1' : '0';
    return value == null ? '' : String(value);
  };
  return [...EDITABLE_FIELDS, 'split_after'].some((field) =>
    expected[field] !== undefined && norm(field, row[field]) !== norm(field, expected[field]));
}

module.exports = function register(router, ctx) {
  const { db, authz, sseBroadcast } = ctx;

  function canBookResource(user) {
    return authz.canBookResource(user);
  }
  function canEditBooking(user, booking) {
    return authz.canEditBooking(user, booking);
  }
  const notices = createBookingNotices(db);

  const getBookingStmt = db.prepare(`
    SELECT b.*, r.name as rname, p.name as pname FROM bookings b
    JOIN resources r ON b.resource_id = r.id
    JOIN projects p ON b.project_id = p.id
    WHERE b.id = ? AND r.enterprise_id = ?
  `);
  const updateBookingStmt = db.prepare(`
    UPDATE bookings SET resource_id=?, project_id=?, project_scope_id=?, date=?, hours=?,
      is_tentative=?, notes=?, split_after=? WHERE id=?
  `);
  const writeBooking = (b) => updateBookingStmt.run(
    b.resource_id, b.project_id, b.project_scope_id, b.date, b.hours,
    b.is_tentative ? 1 : 0, b.notes, b.split_after ? 1 : 0, b.id
  );
  const sameSlotStmt = db.prepare(`
    SELECT id FROM bookings
    WHERE resource_id = ? AND project_id = ? AND date = ? AND project_scope_id IS ?
  `);
  /** Another booking for the same person, project and scope on that day. */
  function hasDuplicate(b, ignoreIds) {
    return sameSlotStmt.all(b.resource_id, b.project_id, b.date, b.project_scope_id ?? null)
      .some((row) => !ignoreIds.includes(row.id));
  }
  const fail = (status, error, extra = {}) => ({ status, body: { error, ...extra } });
  const sendFailure = (res, failure) => res.status(failure.status).json(failure.body);

  /** Load the requested bookings, enforcing tenant, edit rights and freshness. */
  function loadEditable(req, ids, deniedKey, expected) {
    const rows = [];
    for (const id of ids) {
      const b = getBookingStmt.get(id, req.user.enterprise_id);
      if (!b) return { failure: fail(404, L(req, 'bookings.not_found_id', { id })) };
      if (!canEditBooking(req.user, b)) return { failure: fail(403, L(req, deniedKey)) };
      if (changedSince(b, expected && expected[id])) {
        return { failure: fail(409, L(req, 'bookings.changed_since'), { code: 'booking_changed', id }) };
      }
      rows.push(b);
    }
    return { rows };
  }

  function parseIds(req) {
    const raw = Array.isArray(req.body.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
    const ids = [...new Set(raw)];
    if (!ids.length) return { failure: fail(400, L(req, 'bookings.missing_ids')) };
    // SQLite caps bound variables per statement, so reject oversized batches
    // with a clear 400 rather than failing mid-query.
    if (ids.length > MAX_BATCH_IDS) {
      return { failure: fail(400, L(req, 'bookings.too_many_ids', { max: MAX_BATCH_IDS })) };
    }
    return { ids };
  }

  /**
   * Merge the provided fields over a stored booking and validate the result.
   * Fields the client leaves out keep their stored value.
   */
  function mergeChanges(req, existing, changes) {
    const entId = req.user.enterprise_id;
    const has = (field) => changes[field] !== undefined;
    const pick = (field) => (has(field) ? changes[field] : existing[field]);

    const resource = authz.getResourceInEnterprise(pick('resource_id'), entId);
    if (!resource) return { failure: fail(400, L(req, 'common.resource_not_found')) };
    if (resource.is_archived) return { failure: fail(400, L(req, 'resources.archived')) };
    const project = authz.getProjectInEnterprise(pick('project_id'), entId);
    if (!project) return { failure: fail(400, L(req, 'common.project_not_found')) };
    if (!isYmd(pick('date'))) return { failure: fail(400, L(req, 'bookings.invalid_date')) };

    let hours = existing.hours;
    if (has('hours') && changes.hours !== null && changes.hours !== '') {
      hours = parseHours(changes.hours);
      if (hours === null) return { failure: fail(400, L(req, 'bookings.invalid_hours')) };
    }
    // A scope belongs to one project, so switching project drops the old scope.
    const keptScope = project.id === existing.project_id ? existing.project_scope_id : null;
    return {
      next: {
        ...existing,
        resource_id: resource.id,
        project_id: project.id,
        project_scope_id: has('project_scope_id') ? (Number(changes.project_scope_id) || null) : (keptScope ?? null),
        date: pick('date'),
        hours,
        is_tentative: pick('is_tentative') ? 1 : 0,
        notes: pick('notes') || '',
        split_after: pick('split_after') ? 1 : 0,
      },
    };
  }

  const slotOf = (b) => [b.resource_id, b.project_id, b.project_scope_id ?? '', b.date].join('|');

  /** Remember deleted rows for undo, then delete them, in one transaction. */
  const removeBookings = db.transaction((rows, user) => {
    db.prepare("DELETE FROM deleted_bookings WHERE deleted_at < datetime('now', ?)").run(RESTORE_WINDOW);
    const keep = db.prepare('INSERT OR REPLACE INTO deleted_bookings (id, enterprise_id, payload, deleted_by) VALUES (?,?,?,?)');
    const del = db.prepare('DELETE FROM bookings WHERE id = ?');
    for (const { rname, pname, ...row } of rows) {
      keep.run(row.id, user.enterprise_id, JSON.stringify(row), user.id);
      del.run(row.id);
    }
  });

  // Preview conflicts without writing (optional helper for UI)
  router.post('/bookings/check-conflicts', (req, res) => {
    const entId = req.user?.enterprise_id;
    if (!entId) return res.status(400).json({ error: L(req, 'common.need_enterprise') });
    if (!canBookResource(req.user)) return res.status(403).json({ error: L(req, 'common.forbidden') });

    const { resource_id, date, end_date, hours, exclude_booking_id } = req.body;
    if (!resource_id || !date) return res.status(400).json({ error: L(req, 'bookings.missing_resource_or_date') });
    if (!authz.getResourceInEnterprise(resource_id, entId)) {
      return res.status(400).json({ error: L(req, 'common.resource_not_found') });
    }

    const result = checkBookingConflicts(db, {
      resourceId: resource_id,
      startDate: date,
      endDate: end_date || date,
      hours: hours != null ? hours : 8,
      excludeBookingId: exclude_booking_id || null,
      replaceDayHours: !!exclude_booking_id,
      lang: reqLang(req),
    });
    res.json(result);
  });

  router.get('/bookings', (req, res) => {
    const entId = req.user?.enterprise_id;
    if (!entId) return res.json([]);
    const { start, end, resource_id } = req.query;
    let sql = `
      SELECT b.*, r.name as resource_name, r.color as resource_color, r.team,
             p.name as project_name, COALESCE(c.color, p.color) as project_color, c.name as client_name,
             u.name as created_by_name, u.avatar as created_by_avatar, ps.name as scope_name
      FROM bookings b
      JOIN resources r ON b.resource_id = r.id
      JOIN projects p ON b.project_id = p.id
      LEFT JOIN clients c ON p.client_id = c.id
      LEFT JOIN users u ON b.created_by = u.id
      LEFT JOIN project_scopes ps ON b.project_scope_id = ps.id
      WHERE r.enterprise_id = ?
    `;
    const params = [entId];
    if (start) { sql += ' AND b.date >= ?'; params.push(start); }
    if (end) { sql += ' AND b.date <= ?'; params.push(end); }
    if (resource_id) { sql += ' AND b.resource_id = ?'; params.push(resource_id); }
    sql += ' ORDER BY r.name, b.date';
    res.json(db.prepare(sql).all(...params));
  });

  /**
   * Shift many bookings by day_delta (and/or reassign to target_resource_id) in one transaction.
   * Preserves ids + split_after.
   * Body: { ids: number[], day_delta: number, target_resource_id?: number, force?: boolean,
   *         expected?: { [id]: fields } } — see changedSince().
   */
  router.post('/bookings/shift', (req, res) => {
    const entId = req.user?.enterprise_id;
    if (!entId) return res.status(400).json({ error: L(req, 'common.need_enterprise') });
    if (!canBookResource(req.user)) return res.status(403).json({ error: L(req, 'common.forbidden') });

    const { ids, failure: badIds } = parseIds(req);
    if (badIds) return sendFailure(res, badIds);
    const dayDelta = req.body.day_delta != null ? parseInt(req.body.day_delta, 10) : 0;
    const rawTargetRid = req.body.target_resource_id != null && req.body.target_resource_id !== ''
      ? Number(req.body.target_resource_id)
      : null;
    const force = !!req.body.force;
    if (!Number.isFinite(dayDelta)) {
      return res.status(400).json({ error: L(req, 'bookings.bad_day_delta') });
    }
    if (rawTargetRid !== null && (!Number.isSafeInteger(rawTargetRid) || rawTargetRid <= 0)) {
      return res.status(400).json({ error: L(req, 'common.resource_not_found') });
    }

    let targetResource = null;
    if (rawTargetRid !== null) {
      targetResource = authz.getResourceInEnterprise(rawTargetRid, entId);
      if (!targetResource || !targetResource.is_active) {
        return res.status(400).json({ error: L(req, 'common.resource_not_found') });
      }
      if (targetResource.is_archived) {
        return res.status(400).json({ error: L(req, 'resources.archived') });
      }
    }

    const { rows: bookings, failure } = loadEditable(req, ids, 'bookings.only_move_own', req.body.expected);
    if (failure) return sendFailure(res, failure);
    for (const b of bookings) {
      if (authz.getResourceInEnterprise(b.resource_id, entId)?.is_archived) {
        return res.status(400).json({ error: L(req, 'resources.archived') });
      }
    }

    const isReassign = rawTargetRid !== null && bookings.some((b) => b.resource_id !== rawTargetRid);
    if (dayDelta === 0 && !isReassign) {
      return res.status(400).json({ error: L(req, 'bookings.bad_day_delta') });
    }

    const planned = bookings.map((b) => ({
      ...b,
      new_resource_id: rawTargetRid !== null ? rawTargetRid : b.resource_id,
      new_date: dayDelta !== 0 ? addDaysYmd(b.date, dayDelta) : b.date,
    }));

    // Duplicate: another booking (not in moving set) already on target day for same resource/project/scope
    const dupCheck = db.prepare(`
      SELECT id FROM bookings
      WHERE resource_id = ? AND project_id = ? AND date = ?
        AND (
          (project_scope_id IS NULL AND ? IS NULL) OR project_scope_id = ?
        )
        AND id NOT IN (${ids.map(() => '?').join(',')})
      LIMIT 1
    `);
    const conflictDates = [];
    for (const p of planned) {
      const scopeId = p.project_scope_id != null ? p.project_scope_id : null;
      const hit = dupCheck.get(
        p.new_resource_id,
        p.project_id,
        p.new_date,
        scopeId,
        scopeId,
        ...ids
      );
      if (hit) conflictDates.push(p.new_date);
    }

    // Leave conflicts on new dates (hard block unless force)
    const leaveOn = db.prepare(
      'SELECT date FROM leave_entries WHERE resource_id = ? AND date = ? LIMIT 1'
    );
    const leaveConflicts = [];
    for (const p of planned) {
      if (leaveOn.get(p.new_resource_id, p.new_date)) {
        leaveConflicts.push({
          type: 'leave_conflict',
          date: p.new_date,
          message: L(req, 'bookings.leave_on_date', { date: p.new_date }),
        });
      }
    }

    if (leaveConflicts.length && !force) {
      return res.status(409).json({
        error: L(req, 'bookings.leave_conflict'),
        code: 'booking_conflict',
        reason: 'leave_conflict',
        conflicts: leaveConflicts,
      });
    }

    if (conflictDates.length) {
      const uniq = [...new Set(conflictDates)];
      return res.status(400).json({
        error: L(req, 'bookings.dup_project_schedule', { dates: uniq.slice(0, 5).join(', ') }),
        code: 'move_conflict',
        dates: uniq,
      });
    }

    const upd = db.prepare('UPDATE bookings SET date = ?, resource_id = ? WHERE id = ?');
    const run = db.transaction(() => {
      for (const p of planned) {
        upd.run(p.new_date, p.new_resource_id, p.id);
      }
    });
    run();

    logAudit(db, {
      enterpriseId: entId,
      user: req.user,
      action: 'booking.shift',
      entityType: 'booking',
      entityId: ids[0],
      details: { ids, day_delta: dayDelta, target_resource_id: rawTargetRid },
    });

    const resourceIds = [
      ...new Set([
        ...bookings.map((b) => b.resource_id),
        ...planned.map((p) => p.new_resource_id),
      ]),
    ];
    res.json({
      ok: true,
      ids,
      day_delta: dayDelta,
      target_resource_id: rawTargetRid,
      resource_ids: resourceIds,
    });
    notices.changed(entId, planned.map((p, i) => ({
      before: bookings[i],
      after: { ...bookings[i], resource_id: p.new_resource_id, date: p.new_date },
    })), req.user.name);
    sseBroadcast(entId, 'schedule-change', { action: 'shift', ids, resource_ids: resourceIds }, req.user?.id);
  });

  /**
   * Delete many bookings in one transaction.
   * Body: { ids: number[], expected?: { [id]: fields } }
   */
  router.post('/bookings/batch-delete', (req, res) => {
    const entId = req.user?.enterprise_id;
    if (!entId) return res.status(400).json({ error: L(req, 'common.need_enterprise') });
    if (!canBookResource(req.user)) return res.status(403).json({ error: L(req, 'common.forbidden') });

    const { ids, failure: badIds } = parseIds(req);
    if (badIds) return sendFailure(res, badIds);
    const { rows, failure } = loadEditable(req, ids, 'bookings.only_delete_own', req.body.expected);
    if (failure) return sendFailure(res, failure);

    removeBookings(rows, req.user);

    const resourceIds = [...new Set(rows.map((b) => b.resource_id))];
    logAudit(db, {
      enterpriseId: entId,
      user: req.user,
      action: 'booking.batch_delete',
      entityType: 'booking',
      entityId: ids[0],
      details: { ids, count: ids.length },
    });

    res.json({ ok: true, deleted: ids.length, ids, resource_ids: resourceIds });
    notices.deleted(entId, rows, req.user.name);
    sseBroadcast(entId, 'schedule-change', { action: 'batch-delete', ids, resource_ids: resourceIds }, req.user?.id);
  });

  /**
   * Undo a delete: put back the exact rows, keeping id, owner and created_at.
   * All or nothing. Body: { ids: number[] }
   */
  router.post('/bookings/restore', (req, res) => {
    const entId = req.user?.enterprise_id;
    if (!entId) return res.status(400).json({ error: L(req, 'common.need_enterprise') });
    if (!canBookResource(req.user)) return res.status(403).json({ error: L(req, 'common.forbidden') });

    const { ids, failure: badIds } = parseIds(req);
    if (badIds) return sendFailure(res, badIds);

    const getDeleted = db.prepare('SELECT payload FROM deleted_bookings WHERE id = ? AND enterprise_id = ?');
    const scopeExists = db.prepare('SELECT 1 FROM project_scopes WHERE id = ?');
    const rows = [];
    const taken = [];
    for (const id of ids) {
      const deleted = getDeleted.get(id, entId);
      if (!deleted) return res.status(404).json({ error: L(req, 'bookings.cannot_restore') });
      const row = JSON.parse(deleted.payload);
      if (!canEditBooking(req.user, row)) {
        return res.status(403).json({ error: L(req, 'bookings.only_edit_own') });
      }
      const resource = authz.getResourceInEnterprise(row.resource_id, entId);
      if (!resource || !resource.is_active || resource.is_archived || !authz.getProjectInEnterprise(row.project_id, entId)) {
        return res.status(400).json({ error: L(req, 'bookings.cannot_restore') });
      }
      if (row.project_scope_id && !scopeExists.get(row.project_scope_id)) row.project_scope_id = null;
      if (hasDuplicate(row, [])) taken.push(row.date);
      rows.push(row);
    }
    if (taken.length) {
      return res.status(400).json({
        error: L(req, 'bookings.dup_project_schedule', { dates: taken.slice(0, 5).join(', ') }),
        code: 'move_conflict',
        dates: taken,
      });
    }

    db.transaction(() => {
      const insert = db.prepare(`
        INSERT INTO bookings (id, resource_id, project_id, project_scope_id, date, hours, is_tentative, notes, split_after, created_by, created_at)
        VALUES (@id, @resource_id, @project_id, @project_scope_id, @date, @hours, @is_tentative, @notes, @split_after, @created_by, @created_at)
      `);
      const forget = db.prepare('DELETE FROM deleted_bookings WHERE id = ?');
      for (const row of rows) {
        insert.run(row);
        forget.run(row.id);
      }
    })();

    const resourceIds = [...new Set(rows.map((b) => b.resource_id))];
    logAudit(db, {
      enterpriseId: entId,
      user: req.user,
      action: 'booking.restore',
      entityType: 'booking',
      entityId: ids[0],
      details: { ids, count: ids.length },
    });
    res.json({ ok: true, ids, resource_ids: resourceIds });
    notices.restored(entId, rows, req.user.name);
    sseBroadcast(entId, 'schedule-change', { action: 'restore', ids, resource_ids: resourceIds }, req.user.id);
  });

  /**
   * Apply the same field changes to every day of a span, in one transaction.
   * Each booking keeps its own date. Body: { ids, changes, force? }
   */
  router.post('/bookings/batch-update', (req, res) => {
    const entId = req.user?.enterprise_id;
    if (!entId) return res.status(400).json({ error: L(req, 'common.need_enterprise') });
    if (!canBookResource(req.user)) return res.status(403).json({ error: L(req, 'common.forbidden') });

    const { ids, failure: badIds } = parseIds(req);
    if (badIds) return sendFailure(res, badIds);
    const { rows, failure } = loadEditable(req, ids, 'bookings.only_edit_own');
    if (failure) return sendFailure(res, failure);

    const { date: _date, split_after: _split, ...changes } = req.body.changes || {};
    const updates = [];
    const conflicts = [];
    const taken = [];
    for (const before of rows) {
      const { next: after, failure: invalid } = mergeChanges(req, before, changes);
      if (invalid) return sendFailure(res, invalid);
      conflicts.push(...checkBookingConflicts(db, {
        resourceId: after.resource_id,
        startDate: after.date,
        endDate: after.date,
        hours: after.hours,
        excludeBookingId: before.id,
        lang: reqLang(req),
      }).conflicts);
      if (slotOf(after) !== slotOf(before) && hasDuplicate(after, ids)) taken.push(after.date);
      updates.push({ before, after });
    }
    if (shouldBlockConflicts({ conflicts }, { force: !!req.body.force }).block) {
      return res.status(409).json({
        error: L(req, 'bookings.leave_conflict'),
        code: 'booking_conflict',
        reason: 'leave_conflict',
        conflicts: conflicts.filter((c) => c.type === 'leave_conflict'),
      });
    }
    if (taken.length) {
      return res.status(400).json({
        error: L(req, 'bookings.dup_project_schedule', { dates: taken.slice(0, 5).join(', ') }),
        code: 'move_conflict',
        dates: taken,
      });
    }

    db.transaction(() => updates.forEach(({ after }) => writeBooking(after)))();

    const resourceIds = [...new Set(updates.flatMap(({ before, after }) => [before.resource_id, after.resource_id]))];
    logAudit(db, {
      enterpriseId: entId,
      user: req.user,
      action: 'booking.batch_update',
      entityType: 'booking',
      entityId: ids[0],
      details: { ids, changes, forced: !!req.body.force },
    });
    res.json({ ok: true, ids, conflicts, resource_ids: resourceIds });
    notices.changed(entId, updates, req.user.name);
    sseBroadcast(entId, 'schedule-change', { action: 'batch-update', ids, resource_ids: resourceIds }, req.user.id);
  });

  router.post('/bookings', (req, res) => {
    const {
      resource_id, project_id, project_scope_id, date, end_date, hours,
      is_tentative, notes, force,
    } = req.body;
    const entId = req.user?.enterprise_id;
    if (!entId) return res.status(400).json({ error: L(req, 'common.need_enterprise') });

    if (!canBookResource(req.user)) {
      return res.status(403).json({ error: L(req, 'bookings.no_create_perm') });
    }

    if (!isYmd(date)) return res.status(400).json({ error: L(req, 'bookings.invalid_date') });
    if (end_date != null && end_date !== '' && !isYmd(end_date)) {
      return res.status(400).json({ error: L(req, 'bookings.invalid_date') });
    }
    if (isBefore(end_date, date)) {
      return res.status(400).json({ error: L(req, 'bookings.end_before_start') });
    }
    // Reject negative / zero / >24h instead of letting them corrupt
    // utilisation and revenue totals. Omitting `hours` still means 8h/day,
    // preserving the previous `hours || 8` default.
    let requestedHours;
    if (hours === undefined || hours === null || hours === '') {
      requestedHours = 8;
    } else {
      requestedHours = parseHours(hours);
      if (requestedHours === null) return res.status(400).json({ error: L(req, 'bookings.invalid_hours') });
    }

    const resource = db.prepare('SELECT id, name, is_archived FROM resources WHERE id=? AND enterprise_id=?').get(resource_id, entId);
    if (!resource) return res.status(400).json({ error: L(req, 'common.resource_not_found') });
    if (resource.is_archived) return res.status(400).json({ error: L(req, 'resources.archived') });
    const project = db.prepare('SELECT id, name FROM projects WHERE id=? AND enterprise_id=?').get(project_id, entId);
    if (!project) return res.status(400).json({ error: L(req, 'common.project_not_found') });

    const startDate = date;
    const endDate = end_date || date;
    const bookHours = requestedHours;
    const tentative = is_tentative ? 1 : 0;
    const bookNotes = notes || '';
    const createdBy = req.user?.id || null;
    const scopeId = project_scope_id || null;

    // Conflict detection
    const conflictResult = checkBookingConflicts(db, {
      resourceId: resource_id,
      startDate,
      endDate,
      hours: bookHours,
      lang: reqLang(req),
    });
    const gate = shouldBlockConflicts(conflictResult, { force: !!force });
    if (gate.block) {
      // Currently only leave conflicts block booking (overload is soft warning only)
      return res.status(409).json({
        error: L(req, 'bookings.leave_conflict_force'),
        code: 'booking_conflict',
        reason: gate.reason || 'leave_conflict',
        conflicts: conflictResult.conflicts,
        capacity: conflictResult.capacity,
      });
    }

    const insert = db.prepare(
      'INSERT INTO bookings (resource_id, project_id, project_scope_id, date, hours, is_tentative, notes, created_by) VALUES (?,?,?,?,?,?,?,?)'
    );
    const checkExisting = db.prepare(
      'SELECT id FROM bookings WHERE resource_id=? AND project_id=? AND date=? AND (project_scope_id = ? OR (project_scope_id IS NULL AND ? IS NULL))'
    );
    const batchInsert = db.transaction(() => {
      const d = new Date(startDate + 'T00:00:00');
      const end = new Date(endDate + 'T00:00:00');
      const ids = [];
      while (d <= end) {
        const dateStr =
          d.getFullYear() +
          '-' +
          String(d.getMonth() + 1).padStart(2, '0') +
          '-' +
          String(d.getDate()).padStart(2, '0');
        if (!checkExisting.get(resource_id, project_id, dateStr, scopeId, scopeId)) {
          const result = insert.run(resource_id, project_id, scopeId, dateStr, bookHours, tentative, bookNotes, createdBy);
          ids.push(result.lastInsertRowid);
        }
        d.setDate(d.getDate() + 1);
      }
      return ids;
    });

    const ids = batchInsert();

    if (ids.length === 0) {
      return res.status(400).json({ error: L(req, 'bookings.duplicate_booking') });
    }

    const rangeStr = startDate === endDate ? startDate : `${startDate} ~ ${endDate}`;
    notifyAll(db, entId, `新排程: ${resource.name} 在 ${rangeStr} 被安排到「${project.name}」${bookHours}h/天`);
    notifyBookingCreated(db, resource_id, project.name, startDate, endDate, bookHours, req.user?.name);

    logAudit(db, {
      enterpriseId: entId,
      user: req.user,
      action: 'booking.create',
      entityType: 'booking',
      entityId: ids[0],
      details: {
        ids,
        resource_id,
        project_id,
        project_scope_id: scopeId,
        start: startDate,
        end: endDate,
        hours: bookHours,
        forced: !!force,
        conflicts: conflictResult.conflicts,
      },
    });

    res.json({
      ids,
      id: ids[0],
      conflicts: conflictResult.conflicts,
      forced: !!force,
    });
    sseBroadcast(entId, 'schedule-change', { action: 'create', ids, resource_ids: [resource.id] }, req.user?.id);
  });

  /**
   * Update one booking. Fields left out keep their stored value.
   * Body: any of EDITABLE_FIELDS / split_after, plus force? and expected?.
   */
  router.put('/bookings/:id', (req, res) => {
    const entId = req.user?.enterprise_id;
    if (!entId) return res.status(400).json({ error: L(req, 'common.need_enterprise') });
    const { force, expected, ...changes } = req.body;

    const existing = getBookingStmt.get(req.params.id, entId);
    if (!existing) return res.status(404).json({ error: L(req, 'bookings.not_found') });
    if (!canEditBooking(req.user, existing)) {
      return res.status(403).json({ error: L(req, 'bookings.only_edit_own') });
    }
    if (changedSince(existing, expected)) {
      return res.status(409).json({ error: L(req, 'bookings.changed_since'), code: 'booking_changed', id: existing.id });
    }

    // split_after on its own is a visual marker: no conflict check, audit or notice
    if (changes.split_after !== undefined && !EDITABLE_FIELDS.some((f) => changes[f] !== undefined)) {
      db.prepare('UPDATE bookings SET split_after=? WHERE id=?')
        .run(changes.split_after ? 1 : 0, existing.id);
      res.json({ ok: true });
      sseBroadcast(entId, 'schedule-change', { action: 'update', id: existing.id, resource_ids: [existing.resource_id] }, req.user?.id);
      return;
    }

    const { next, failure } = mergeChanges(req, existing, changes);
    if (failure) return sendFailure(res, failure);

    // Projected load = other bookings that day + the new hours
    const conflictResult = checkBookingConflicts(db, {
      resourceId: next.resource_id,
      startDate: next.date,
      endDate: next.date,
      hours: next.hours,
      excludeBookingId: existing.id,
      replaceDayHours: false,
      lang: reqLang(req),
    });
    const gate = shouldBlockConflicts(conflictResult, { force: !!force });
    if (gate.block) {
      // Only leave conflicts block; overload is returned as soft conflicts on success
      return res.status(409).json({
        error: L(req, 'bookings.leave_conflict'),
        code: 'booking_conflict',
        reason: gate.reason || 'leave_conflict',
        conflicts: conflictResult.conflicts,
        capacity: conflictResult.capacity,
      });
    }
    if (slotOf(next) !== slotOf(existing) && hasDuplicate(next, [existing.id])) {
      return res.status(400).json({
        error: L(req, 'bookings.dup_project_schedule', { dates: next.date }),
        code: 'move_conflict',
        dates: [next.date],
      });
    }

    writeBooking(next);
    logAudit(db, {
      enterpriseId: entId,
      user: req.user,
      action: 'booking.update',
      entityType: 'booking',
      entityId: existing.id,
      details: {
        before: {
          resource_id: existing.resource_id,
          project_id: existing.project_id,
          date: existing.date,
          hours: existing.hours,
        },
        after: {
          resource_id: next.resource_id,
          project_id: next.project_id,
          date: next.date,
          hours: next.hours,
          project_scope_id: next.project_scope_id,
        },
        forced: !!force,
        conflicts: conflictResult.conflicts,
      },
    });

    res.json({ ok: true, conflicts: conflictResult.conflicts, forced: !!force });
    notices.changed(entId, [{ before: existing, after: next }], req.user.name);
    sseBroadcast(entId, 'schedule-change', { action: 'update', id: existing.id, resource_ids: [...new Set([existing.resource_id, next.resource_id])] }, req.user?.id);
  });

  /**
   * Edit one booking so that it covers date..end_date, in one transaction.
   * The stored row is kept (same id and owner) and the other days are added,
   * so a rejected edit can never lose the original.
   * Days already booked for the same project/scope are left as they are.
   * Body: EDITABLE_FIELDS + { end_date, skip_leave?, force? }
   */
  router.put('/bookings/:id/range', (req, res) => {
    const entId = req.user?.enterprise_id;
    if (!entId) return res.status(400).json({ error: L(req, 'common.need_enterprise') });
    const { end_date, skip_leave, force, ...changes } = req.body;

    const existing = getBookingStmt.get(req.params.id, entId);
    if (!existing) return res.status(404).json({ error: L(req, 'bookings.not_found') });
    if (!canEditBooking(req.user, existing)) {
      return res.status(403).json({ error: L(req, 'bookings.only_edit_own') });
    }
    const { next, failure } = mergeChanges(req, existing, changes);
    if (failure) return sendFailure(res, failure);

    const endDate = end_date || next.date;
    if (!isYmd(endDate)) return res.status(400).json({ error: L(req, 'bookings.invalid_date') });
    if (isBefore(endDate, next.date)) return res.status(400).json({ error: L(req, 'bookings.end_before_start') });
    if (spanDays(next.date, endDate) > MAX_RANGE_DAYS) {
      return res.status(400).json({ error: L(req, 'bookings.range_too_long', { max: MAX_RANGE_DAYS }) });
    }

    const requested = listDates(next.date, endDate);
    const free = requested.filter((date) => !hasDuplicate({ ...next, date }, [existing.id]));
    const { conflicts } = checkBookingConflicts(db, {
      resourceId: next.resource_id,
      startDate: next.date,
      endDate,
      hours: next.hours,
      excludeBookingId: existing.id,
      lang: reqLang(req),
    });
    const leaveDates = new Set(conflicts.filter((c) => c.type === 'leave_conflict').map((c) => c.date));
    const dates = force ? free : free.filter((date) => !leaveDates.has(date));
    if (!dates.length) {
      return res.status(400).json({
        error: L(req, free.length ? 'bookings.all_dates_leave' : 'bookings.duplicate_booking'),
      });
    }
    if (!force && !skip_leave && dates.length < free.length) {
      return res.status(409).json({
        error: L(req, 'bookings.leave_conflict'),
        code: 'booking_conflict',
        reason: 'leave_conflict',
        conflicts: conflicts.filter((c) => c.type === 'leave_conflict' && free.includes(c.date)),
      });
    }

    const keptDate = dates.includes(existing.date) ? existing.date : dates[0];
    const kept = {
      ...next,
      date: keptDate,
      // The split marker only makes sense while the next day is a separate booking
      split_after: keptDate === existing.date && !dates.includes(addDaysYmd(keptDate, 1)) ? existing.split_after : 0,
    };
    const addedIds = db.transaction(() => {
      writeBooking(kept);
      const insert = db.prepare(
        'INSERT INTO bookings (resource_id, project_id, project_scope_id, date, hours, is_tentative, notes, created_by) VALUES (?,?,?,?,?,?,?,?)'
      );
      return dates.filter((date) => date !== keptDate).map((date) => Number(insert.run(
        kept.resource_id, kept.project_id, kept.project_scope_id, date, kept.hours,
        kept.is_tentative, kept.notes, existing.created_by
      ).lastInsertRowid));
    })();

    const ids = [existing.id, ...addedIds];
    const resourceIds = [...new Set([existing.resource_id, kept.resource_id])];
    const skipped = {
      leave: free.filter((date) => !dates.includes(date)),
      duplicate: requested.filter((date) => !free.includes(date)),
    };
    logAudit(db, {
      enterpriseId: entId,
      user: req.user,
      action: 'booking.update',
      entityType: 'booking',
      entityId: existing.id,
      details: {
        before: {
          resource_id: existing.resource_id,
          project_id: existing.project_id,
          date: existing.date,
          hours: existing.hours,
        },
        after: { resource_id: kept.resource_id, project_id: kept.project_id, dates, hours: kept.hours },
        ids,
        skipped,
        forced: !!force,
      },
    });
    res.json({
      ok: true,
      id: existing.id,
      ids,
      dates,
      skipped,
      conflicts: conflicts.filter((c) => c.type === 'overload' && dates.includes(c.date)),
      resource_ids: resourceIds,
    });
    notices.changed(entId, dates.map((date) => ({ before: existing, after: { ...kept, date } })), req.user.name);
    sseBroadcast(entId, 'schedule-change', { action: 'update', ids, resource_ids: resourceIds }, req.user.id);
  });

  router.delete('/bookings/:id', (req, res) => {
    const entId = req.user?.enterprise_id;
    if (!entId) return res.status(400).json({ error: L(req, 'common.need_enterprise') });

    const booking = getBookingStmt.get(req.params.id, entId);
    if (!booking) return res.status(404).json({ error: L(req, 'bookings.not_found') });

    if (!canEditBooking(req.user, booking)) {
      return res.status(403).json({ error: L(req, 'bookings.only_delete_own') });
    }

    removeBookings([booking], req.user);
    notices.deleted(entId, [booking], req.user.name);

    logAudit(db, {
      enterpriseId: entId,
      user: req.user,
      action: 'booking.delete',
      entityType: 'booking',
      entityId: +req.params.id,
      details: {
        resource_id: booking.resource_id,
        project_id: booking.project_id,
        date: booking.date,
        hours: booking.hours,
        resource_name: booking.rname,
        project_name: booking.pname,
      },
    });

    res.json({ ok: true });
    sseBroadcast(entId, 'schedule-change', { action: 'delete', id: +req.params.id, resource_ids: [booking.resource_id] }, req.user?.id);
  });
};
