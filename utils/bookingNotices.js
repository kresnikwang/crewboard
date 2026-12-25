/**
 * Outbound notices for multi-row booking changes (move / reassign / delete /
 * restore / range edit). Rows are grouped so one action produces one message
 * per person and project instead of one per day.
 *
 * Message bodies stay Chinese by design — see utils/server-i18n.js.
 */
const { notifyAll } = require('../routes/webhook');
const { getRuntimeWeComConfig, sendTextMessage } = require('./wecom');
const { addDaysYmd } = require('./dates');

/** '2026-12-28 ~ 2026-12-30、2027-01-04' for any list of YYYY-MM-DD dates. */
function datesText(dates) {
  const sorted = [...new Set(dates)].sort();
  const runs = [];
  for (const date of sorted) {
    const last = runs[runs.length - 1];
    if (last && addDaysYmd(last.end, 1) === date) last.end = date;
    else runs.push({ start: date, end: date });
  }
  return runs.map((r) => (r.start === r.end ? r.start : `${r.start} ~ ${r.end}`)).join('、');
}

function sendToResource(db, resourceId, content) {
  const resource = db.prepare('SELECT wecom_userid, enterprise_id FROM resources WHERE id = ?').get(resourceId);
  if (!resource || !resource.wecom_userid) return;
  const config = getRuntimeWeComConfig(db, resource.enterprise_id);
  sendTextMessage(config, resource.wecom_userid, content).catch(() => {});
}

function groupRows(rows, keyOf) {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups.values()];
}

function createBookingNotices(db) {
  const resourceName = (id) => db.prepare('SELECT name FROM resources WHERE id = ?').get(id)?.name || '';
  const projectName = (id) => db.prepare('SELECT name FROM projects WHERE id = ?').get(id)?.name || '';

  /**
   * @param {Array<{before: object, after: object}>} changes same booking before/after
   */
  function changed(entId, changes, actorName) {
    const actor = actorName || '未知';
    const groups = groupRows(changes, ({ before, after }) => [
      before.resource_id, after.resource_id, before.project_id, after.project_id, after.hours,
    ].join('|'));
    for (const group of groups) {
      const { before, after } = group[0];
      const project = projectName(after.project_id);
      const from = datesText(group.map((c) => c.before.date));
      const to = datesText(group.map((c) => c.after.date));
      const who = resourceName(after.resource_id);

      if (before.resource_id !== after.resource_id) {
        const previous = resourceName(before.resource_id);
        notifyAll(db, entId, `排程改派: 「${project}」${to} 由 ${previous} 改派给 ${who}（${after.hours}h/天）`);
        sendToResource(db, before.resource_id,
          `🗑️ 排班取消通知\n您的以下工作安排已改派给他人：\n  项目：${projectName(before.project_id)}\n  日期：${from}\n  操作人：${actor}`);
        sendToResource(db, after.resource_id,
          `📋 排班通知\n请查收您的工作安排更新：\n  项目：${project}\n  时间：${to}\n  工时：${after.hours}h/天\n  安排人：${actor}`);
      } else {
        const when = from === to ? to : `${from} → ${to}`;
        notifyAll(db, entId, `排程变更: ${who}「${project}」${when}（${after.hours}h/天）`);
        sendToResource(db, after.resource_id,
          `✏️ 排班变更通知\n您的工作安排已更新：\n  项目：${project}\n  日期：${when}\n  工时：${after.hours}h/天\n  操作人：${actor}`);
      }
    }
  }

  function perPersonAndProject(rows, send) {
    for (const group of groupRows(rows, (b) => `${b.resource_id}|${b.project_id}`)) {
      send(group[0], projectName(group[0].project_id), datesText(group.map((b) => b.date)));
    }
  }

  function deleted(entId, rows, actorName) {
    perPersonAndProject(rows, (b, project, when) => {
      notifyAll(db, entId, `排程取消: ${resourceName(b.resource_id)} 在 ${when}「${project}」的安排已取消`);
      sendToResource(db, b.resource_id,
        `🗑️ 排班取消通知\n您的以下工作安排已取消：\n  项目：${project}\n  日期：${when}\n  操作人：${actorName || '未知'}`);
    });
  }

  function restored(entId, rows, actorName) {
    perPersonAndProject(rows, (b, project, when) => {
      notifyAll(db, entId, `排程恢复: ${resourceName(b.resource_id)} 在 ${when}「${project}」的安排已恢复`);
      sendToResource(db, b.resource_id,
        `↩️ 排班恢复通知\n之前取消的工作安排已恢复：\n  项目：${project}\n  日期：${when}\n  工时：${b.hours}h/天\n  操作人：${actorName || '未知'}`);
    });
  }

  return { changed, deleted, restored };
}

module.exports = { createBookingNotices, datesText };
