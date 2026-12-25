/**
 * Booking data safety: atomic edits, undo, concurrent changes and notices.
 * Boots an isolated server with a temp SQLite DB and a local webhook sink.
 * Run: node tests/test_bookings.js
 */
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

const TS = Date.now();
const TMP_DIR = path.join(__dirname, '.tmp');
const PORT = 4400 + (TS % 500);
const BASE = `http://127.0.0.1:${PORT}`;

let passed = 0;
let failed = 0;
function assert(name, condition, detail) {
  if (condition) passed++;
  else failed++;
  console.log(condition ? `  ✅ PASS  ${name}` : `  ❌ FAIL  ${name}  →  ${JSON.stringify(detail)}`);
}

async function call(method, url, body, token) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

/** Collects webhook texts so tests can check who gets told about what. */
async function startSink() {
  const messages = [];
  const sink = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => { messages.push(JSON.parse(raw).text.content); res.end('{}'); });
  });
  await new Promise((resolve) => sink.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${sink.address().port}/`,
    close: () => sink.close(),
    /** Messages caused by `action`, once at least one has arrived. */
    async during(action) {
      messages.length = 0;
      const result = await action();
      for (let i = 0; i < 40 && !messages.length; i++) await new Promise((r) => setTimeout(r, 25));
      await new Promise((r) => setTimeout(r, 60));
      return { result, messages: messages.slice() };
    },
  };
}

async function main() {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  process.env.DB_PATH = path.join(TMP_DIR, `test-bookings-${TS}.db`);
  process.env.PORT = String(PORT);
  process.env.NODE_ENV = 'test';
  const { server, db } = require('../server');
  if (!server.listening) await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const sink = await startSink();

  try {
    const password = 'Test1234!';
    const signUp = async (name) => (await call('POST', '/api/auth/register', { name, email: `${name}-${TS}@crewboard.test`, password })).body.token;
    const admin = await signUp('bk-admin');
    await call('POST', '/api/auth/enterprises', { name: '排程安全测试' }, admin);
    const { enterprise } = (await call('GET', '/api/auth/me', null, admin)).body;
    const manager = await signUp('bk-manager');
    db.prepare("UPDATE users SET enterprise_id=?, role='manager', status='active' WHERE name='bk-manager'").run(enterprise.id);
    db.prepare('UPDATE enterprises SET webhook_dingtalk=? WHERE id=?').run(sink.url, enterprise.id);
    const outsider = await signUp('bk-outsider');
    await call('POST', '/api/auth/enterprises', { name: '其他企业' }, outsider);

    const person = async (name) => (await call('POST', '/api/resources', { name, hours_per_day: 8 }, admin)).body.id;
    const [li, wang] = [await person('小李'), await person('小王')];
    const project = (await call('POST', '/api/projects', { name: '官网改版' }, admin)).body.id;
    const other = (await call('POST', '/api/projects', { name: '品牌视觉' }, admin)).body.id;
    const scope = (await call('POST', `/api/projects/${project}/scopes`, { name: '前端' }, admin)).body.id;

    const book = async (fields, token = admin) => (await call('POST', '/api/bookings', { resource_id: li, project_id: project, hours: 8, ...fields }, token)).body;
    const rows = (start, end, rid = li) => db.prepare('SELECT * FROM bookings WHERE resource_id=? AND date BETWEEN ? AND ? ORDER BY date').all(rid, start, end);
    const dates = (...args) => rows(...args).map((b) => b.date).join(',');
    const managerId = db.prepare("SELECT id FROM users WHERE name='bk-manager'").get().id;

    console.log('\n📋 范围编辑');
    const a = await book({ date: '2032-03-01', notes: '原始' }, manager);
    const extended = await call('PUT', `/api/bookings/${a.id}/range`, { date: '2032-03-01', end_date: '2032-03-03', hours: 6 }, admin);
    assert('延长后保留原日期并补齐其余日期', dates('2032-03-01', '2032-03-07') === '2032-03-01,2032-03-02,2032-03-03', extended);
    const span = rows('2032-03-01', '2032-03-03');
    assert('原预订 ID 不变', span[0].id === a.id, span);
    assert('未提交的字段保留，新增日期沿用', span.every((b) => b.notes === '原始' && b.hours === 6), span);
    assert('所有日期仍归原创建人', span.every((b) => b.created_by === managerId), span);

    const moved = await call('PUT', `/api/bookings/${a.id}/range`, { date: '2032-03-04', end_date: '2032-03-05' }, admin);
    assert('整体改期后原日期移走', dates('2032-03-01', '2032-03-07') === '2032-03-02,2032-03-03,2032-03-04,2032-03-05' && moved.body.id === a.id, moved);
    const overlap = await call('PUT', `/api/bookings/${a.id}/range`, { date: '2032-03-04', end_date: '2032-03-06' }, admin);
    assert('已有排程的日期不重复创建并告知', overlap.body.skipped.duplicate.join() === '2032-03-05' && rows('2032-03-04', '2032-03-06').length === 3, overlap);

    await call('POST', '/api/leave', { resource_id: li, date: '2032-03-10' }, admin);
    const b = await book({ date: '2032-03-09' });
    const ontoLeave = await call('PUT', `/api/bookings/${b.id}/range`, { date: '2032-03-10' }, admin);
    assert('改到休假日被拒绝且原预订不变', ontoLeave.status === 400 && dates('2032-03-08', '2032-03-12') === '2032-03-09', ontoLeave);
    const across = await call('PUT', `/api/bookings/${b.id}/range`, { date: '2032-03-09', end_date: '2032-03-11' }, admin);
    assert('跨休假先要求确认且不写入', across.status === 409 && across.body.conflicts.length === 1 && dates('2032-03-08', '2032-03-12') === '2032-03-09', across);
    const skipping = await call('PUT', `/api/bookings/${b.id}/range`, { date: '2032-03-09', end_date: '2032-03-11', skip_leave: true }, admin);
    assert('确认后跳过休假日', dates('2032-03-08', '2032-03-12') === '2032-03-09,2032-03-11' && skipping.body.skipped.leave.join() === '2032-03-10', skipping);
    assert('结束早于开始被拒绝', (await call('PUT', `/api/bookings/${b.id}/range`, { date: '2032-03-09', end_date: '2032-03-08' }, admin)).status === 400);
    assert('超长范围被拒绝', (await call('PUT', `/api/bookings/${b.id}/range`, { date: '2032-03-09', end_date: '2035-03-08' }, admin)).status === 400);
    assert('manager 不能编辑他人排程范围', (await call('PUT', `/api/bookings/${b.id}/range`, { date: '2032-03-09', end_date: '2032-03-12' }, manager)).status === 403);
    assert('其他企业不能编辑', (await call('PUT', `/api/bookings/${b.id}/range`, { date: '2032-03-09' }, outsider)).status === 404);

    console.log('\n📋 部分更新与批量修改');
    const c = await book({ date: '2032-04-01', end_date: '2032-04-03', project_scope_id: scope, notes: '保留', is_tentative: 1 });
    await call('PUT', `/api/bookings/${c.id}`, { hours: 4 }, admin);
    const patched = rows('2032-04-01', '2032-04-01')[0];
    assert('只改工时时其他字段不丢失', patched.hours === 4 && patched.notes === '保留' && patched.is_tentative === 1 && patched.project_scope_id === scope, patched);
    await call('PUT', `/api/bookings/${c.id}`, { project_id: other }, admin);
    assert('切换项目时清除旧工作范围', rows('2032-04-01', '2032-04-01')[0].project_scope_id === null);
    await call('PUT', `/api/bookings/${c.id}`, { project_id: project, project_scope_id: scope }, admin);
    const batch = await call('POST', '/api/bookings/batch-update', { ids: c.ids, changes: { hours: 5, notes: '统一' } }, admin);
    assert('批量修改全部天数', batch.status === 200 && rows('2032-04-01', '2032-04-03').every((x) => x.hours === 5 && x.notes === '统一' && x.project_scope_id === scope), batch);
    await book({ resource_id: wang, date: '2032-04-02', project_scope_id: scope });
    const clash = await call('POST', '/api/bookings/batch-update', { ids: c.ids, changes: { resource_id: wang, hours: 1 } }, admin);
    assert('批量修改有冲突时整体不生效', clash.status === 400 && rows('2032-04-01', '2032-04-03').every((x) => x.hours === 5) && rows('2032-04-01', '2032-04-03').length === 3, clash);

    console.log('\n📋 删除与恢复');
    const d = await book({ date: '2032-05-03', end_date: '2032-05-04', notes: '恢复我' }, manager);
    await call('PUT', `/api/bookings/${d.id}`, { split_after: 1 }, admin);
    const before = JSON.stringify(rows('2032-05-03', '2032-05-04'));
    await call('POST', '/api/bookings/batch-delete', { ids: d.ids }, admin);
    assert('删除生效', rows('2032-05-03', '2032-05-04').length === 0);
    assert('其他企业不能恢复', (await call('POST', '/api/bookings/restore', { ids: d.ids }, outsider)).status === 404);
    const restored = await call('POST', '/api/bookings/restore', { ids: d.ids }, admin);
    assert('恢复后与删除前完全一致（ID、创建人、拆分标记）', JSON.stringify(rows('2032-05-03', '2032-05-04')) === before, restored);
    assert('原创建人恢复后仍可移动', (await call('POST', '/api/bookings/shift', { ids: d.ids, day_delta: 7 }, manager)).status === 200);
    assert('不能重复恢复', (await call('POST', '/api/bookings/restore', { ids: d.ids }, admin)).status === 404);
    const e = await book({ date: '2032-05-20' });
    await call('DELETE', `/api/bookings/${e.id}`, null, admin);
    assert('manager 不能恢复他人排程', (await call('POST', '/api/bookings/restore', { ids: [e.id] }, manager)).status === 403);
    await book({ date: '2032-05-20', hours: 2 });
    const blocked = await call('POST', '/api/bookings/restore', { ids: [e.id] }, admin);
    assert('日期已被重新占用时不重复恢复', blocked.status === 400 && rows('2032-05-20', '2032-05-20').length === 1, blocked);

    console.log('\n📋 并发修改保护');
    const f = await book({ date: '2032-06-01', hours: 8 });
    await call('PUT', `/api/bookings/${f.id}`, { hours: 4 }, admin);
    await call('POST', '/api/bookings/shift', { ids: [f.id], day_delta: 2 }, admin);
    const undoHours = await call('PUT', `/api/bookings/${f.id}`, { hours: 8, expected: { hours: 4 }, force: true }, admin);
    const afterUndo = rows('2032-06-01', '2032-06-07')[0];
    assert('撤销工时不影响他人改期', undoHours.status === 200 && afterUndo.date === '2032-06-03' && afterUndo.hours === 8, afterUndo);
    const stale = await call('PUT', `/api/bookings/${f.id}`, { hours: 2, expected: { hours: 4 } }, admin);
    assert('同一字段已被修改时拒绝撤销', stale.status === 409 && stale.body.code === 'booking_changed' && rows('2032-06-01', '2032-06-07')[0].hours === 8, stale);
    const staleShift = await call('POST', '/api/bookings/shift', { ids: [f.id], day_delta: -1, expected: { [f.id]: { date: '2032-06-01', resource_id: li } } }, admin);
    assert('改期后拒绝撤销移动', staleShift.status === 409 && dates('2032-06-01', '2032-06-07') === '2032-06-03', staleShift);
    const staleDelete = await call('POST', '/api/bookings/batch-delete', { ids: [f.id], expected: { [f.id]: { notes: '旧备注' } } }, admin);
    assert('内容已变时拒绝撤销删除', staleDelete.status === 409 && rows('2032-06-01', '2032-06-07').length === 1, staleDelete);

    console.log('\n📋 工作日计算');
    const { countWorkingDays, isWorkingDay } = require('../db/holidays');
    const originalTz = process.env.TZ;
    for (const tz of ['Asia/Shanghai', 'America/Toronto', 'UTC']) {
      process.env.TZ = tz;
      assert(`${tz}: 周末与节假日判断不受时区影响`,
        isWorkingDay('2026-11-02') && !isWorkingDay('2026-11-07') && !isWorkingDay('2026-11-08')
        && countWorkingDays('2026-11-02', '2026-11-08') === 5 && countWorkingDays('2026-10-05', '2026-10-11') === 3);
    }
    if (originalTz === undefined) delete process.env.TZ; else process.env.TZ = originalTz;

    console.log('\n📋 变更通知');
    const g = await book({ date: '2032-07-05', end_date: '2032-07-07' });
    await new Promise((r) => setTimeout(r, 100));
    const shifted = await sink.during(() => call('POST', '/api/bookings/shift', { ids: g.ids, day_delta: 1 }, admin));
    assert('移动只发一条，含前后日期', shifted.messages.length === 1 && shifted.messages[0].includes('2032-07-05 ~ 2032-07-07 → 2032-07-06 ~ 2032-07-08'), shifted.messages);
    const reassigned = await sink.during(() => call('POST', '/api/bookings/shift', { ids: g.ids, day_delta: 0, target_resource_id: wang }, admin));
    assert('改派通知写明双方', reassigned.messages.length === 1 && reassigned.messages[0].includes('由 小李 改派给 小王'), reassigned.messages);
    const removed = await sink.during(() => call('POST', '/api/bookings/batch-delete', { ids: g.ids }, admin));
    assert('批量删除只发一条', removed.messages.length === 1 && removed.messages[0].includes('排程取消: 小王 在 2032-07-06 ~ 2032-07-08'), removed.messages);
    const back = await sink.during(() => call('POST', '/api/bookings/restore', { ids: g.ids }, admin));
    assert('恢复只发一条', back.messages.length === 1 && back.messages[0].includes('排程恢复'), back.messages);
  } catch (err) {
    failed++;
    console.error('  ❌ 测试异常:', err);
  } finally {
    sink.close();
    server.close();
    console.log(`\n  Bookings: ${passed} passed, ${failed} failed\n`);
    process.exit(failed ? 1 : 0);
  }
}

main();
