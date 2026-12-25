const { test, expect } = require('@playwright/test');
const { loadState, restoreAdminSession } = require('./helpers');

/** What the schedule grid shows: utilization, load colours, lanes and labels. */
test.describe('排程网格展示', () => {
  const headers = () => ({ Authorization: 'Bearer ' + loadState().token });
  const post = async (page, url, data) => {
    const res = await page.request.post(url, { headers: headers(), data });
    expect(res.ok(), `${url} ${res.status()}`).toBeTruthy();
    return res.json();
  };
  /** Open the schedule at a given Monday, with fresh data. */
  const openWeek = (page, monday, view = 'week') => page.evaluate(async ([date, v]) => {
    const [y, m, d] = date.split('-').map(Number);
    window.state.scheduleView = v;
    window.state.scheduleWeekStart = new Date(y, m - 1, d);
    window.apiCache.invalidateAll();
    await window.loadSchedule();
  }, [monday, view]);
  const row = (page, id) => page.locator('#schedule-grid tr', { has: page.locator(`td[data-resource="${id}"]`) });

  let team;
  let created;
  const person = async (page, name, extra = {}) => {
    const { id } = await post(page, '/api/resources', { name, team, hours_per_day: 8, ...extra });
    created.push(id);
    return id;
  };
  const book = (page, resourceId, date, hours, extra = {}) => post(page, '/api/bookings', {
    resource_id: resourceId, project_id: loadState().projectId, date, hours, ...extra,
  });

  test.beforeEach(async ({ page }) => {
    team = '网格组' + Date.now();
    created = [];
    await restoreAdminSession(page);
  });
  test.afterEach(async ({ page }) => {
    for (const id of created) await page.request.delete(`/api/resources/${id}`, { headers: headers() });
  });

  test('国庆周利用率与报表一致，调休周六算可用', async ({ page }) => {
    // 2026-10-05..11: Mon-Wed are holidays, Sat is a make-up workday → 3 working days
    const busy = await person(page, '忙碌');
    const free = await person(page, '半天', { hours_per_day: 4 });
    await book(page, busy, '2026-10-08', 8, { end_date: '2026-10-09' });
    await openWeek(page, '2026-10-05');
    await expect(row(page, busy).locator('.res-util-pct')).toHaveText('67%');
    await expect(row(page, free).locator('.res-util-pct')).toHaveText('0%');
    const report = await (await page.request.get('/api/reports/utilization?start=2026-10-05&end=2026-10-11', { headers: headers() })).json();
    expect(report.rows.find((r) => r.id === busy).utilization).toBe(67);
    // Team: 16h of 24h + 12h, not the mean of 67% and 0%
    await expect(page.locator(`.team-divider[data-team="${team}"] .team-meta`)).toContainText('44%');

    const available = page.locator('.sched-cap-pill[data-cap="available"]');
    await available.click();
    await expect(row(page, busy)).toHaveCount(1); // Saturday is still open
    await book(page, busy, '2026-10-10', 8);
    await openWeek(page, '2026-10-05');
    await expect(row(page, busy)).toHaveCount(0); // free holidays do not count as open days
    await expect(row(page, free)).toHaveCount(1);
  });

  test('月视图只有超出工时才标红，利用率条等长', async ({ page }) => {
    const a = await person(page, '甲');
    const b = await person(page, '名字比较长的同事', { role: '高级交互设计师' });
    await book(page, a, '2026-11-03', 8);
    await book(page, a, '2026-11-04', 9);
    await book(page, a, '2026-11-05', 4);
    await book(page, b, '2026-11-02', 8, { end_date: '2026-11-13' });
    await openWeek(page, '2026-11-02', 'month');
    const load = (date) => page.locator(`.m-day-cell[data-resource="${a}"][data-date="${date}"] .m-util-fill`);
    await expect(load('2026-11-03')).toHaveClass(/yellow/);
    await expect(load('2026-11-04')).toHaveClass(/red/);
    await expect(load('2026-11-05')).toHaveClass(/green/);

    for (const view of ['month', 'week']) {
      await openWeek(page, '2026-11-02', view);
      const widths = [];
      for (const id of [a, b]) widths.push((await row(page, id).locator('.res-util-bar').boundingBox()).width);
      expect(widths[0]).toBeGreaterThan(40);
      expect(Math.abs(widths[0] - widths[1])).toBeLessThan(0.5);
    }
  });

  test('同一条排程跨天保持同一行，名称只写一次', async ({ page }) => {
    const { id: other } = await post(page, '/api/projects', { name: '并行项目' + Date.now() });
    const { id: scope } = await post(page, `/api/projects/${other}/scopes`, { name: '前端' });
    const who = await person(page, '多线程');
    const first = await book(page, who, '2026-11-02', 4, { end_date: '2026-11-03' });
    const long = await book(page, who, '2026-11-03', 4, { project_id: other, end_date: '2026-11-06' });
    await post(page, '/api/leave', { resource_id: who, date: '2026-11-02' });

    for (const view of ['week', 'month']) {
      await openWeek(page, '2026-11-02', view);
      const bar = (ids) => row(page, who).locator(ids.map((id) => `[data-booking-id="${id}"][data-project-id]`).join(','));
      for (const ids of [first.ids, long.ids]) {
        await expect(bar(ids)).toHaveCount(ids.length);
        const tops = await bar(ids).evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
        expect(new Set(tops).size, `${view} ${tops}`).toBe(1);
        await expect(bar(ids).locator('.booking-project')).toHaveCount(1);
      }
      // The name lies over later days, but a click there still belongs to that day
      const label = await bar(long.ids).locator('.bar-label').boundingBox();
      const second = await bar(long.ids).nth(1).boundingBox();
      expect(label.x + label.width).toBeGreaterThan(second.x + second.width);
      const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest('[data-date]').dataset.date,
        [second.x + second.width / 2, second.y + second.height / 2]);
      expect(hit).toBe('2026-11-04');
    }

    // Different scopes of one project are different work, so they are separate bars
    await book(page, who, '2026-11-07', 4, { project_id: other, project_scope_id: scope });
    await openWeek(page, '2026-11-02');
    await expect(row(page, who).locator('.booking-block.has-label')).toHaveCount(3);
  });

  test('月视图横向滚动时名称仍可见，表头使用当前语言', async ({ page }) => {
    const who = await person(page, '长期');
    await book(page, who, '2026-11-02', 8, { end_date: '2026-12-11' });
    await openWeek(page, '2026-11-02', 'month');
    await page.locator('.month-scroll').evaluate((el) => { el.scrollLeft = 1200; });
    const text = await row(page, who).locator('.bar-label-text').boundingBox();
    const nameCol = await row(page, who).locator('.m-res-cell').boundingBox();
    expect(text.x).toBeGreaterThanOrEqual(nameCol.x + nameCol.width);
    expect(text.x).toBeLessThan(nameCol.x + nameCol.width + 40);

    const monday = page.locator('.month-table th[data-date="2026-11-02"]');
    await expect(monday).toHaveText('11月45周周一2');
    const meta = await monday.locator('.m-week-label').boundingBox();
    const day = await monday.locator('.m-day-name').boundingBox();
    expect(meta.y + meta.height).toBeLessThanOrEqual(day.y + 1);
    await page.locator('#lang-toggle .lang-btn[data-lang="en"]').click();
    await expect(monday).toHaveText('NovW45Mon2');
    await page.locator('#lang-toggle .lang-btn[data-lang="zh"]').click();
  });

  test('切换日期时前后翻页按钮不移动', async ({ page }) => {
    const next = page.locator('#schedule-next');
    for (const view of ['week', 'month']) {
      const seen = new Set();
      for (const monday of ['2026-11-02', '2026-11-30', '2026-12-28', '2027-10-11']) {
        await openWeek(page, monday, view);
        seen.add(Math.round((await next.boundingBox()).x));
      }
      expect(seen.size, `${view}: ${[...seen]}`).toBe(1);
    }
  });
});
