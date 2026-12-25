const { test, expect } = require('@playwright/test');
const { loadState, restoreAdminSession } = require('./helpers');

/** Using the schedule without a mouse: keyboard, touch, phone layout, and filter speed. */
const headers = () => ({ Authorization: 'Bearer ' + loadState().token });
const MONDAY = '2026-11-02';

async function setup(page, people = ['键盘1', '键盘2']) {
  const team = '无鼠标组' + Date.now();
  const ids = [];
  for (const name of people) {
    const res = await page.request.post('/api/resources', { headers: headers(), data: { name, team, hours_per_day: 8 } });
    ids.push((await res.json()).id);
  }
  return { team, ids };
}
const cleanup = async (page, ids) => { for (const id of ids) await page.request.delete(`/api/resources/${id}`, { headers: headers() }); };
const book = async (page, resourceId, date, extra = {}) => (await (await page.request.post('/api/bookings', {
  headers: headers(), data: { resource_id: resourceId, project_id: loadState().projectId, date, hours: 4, ...extra },
})).json());
const datesOf = async (page, resourceId) => (await (await page.request.get(`/api/bookings?resource_id=${resourceId}`, { headers: headers() })).json())
  .map((b) => b.date).sort().join(',');
/** Open a week showing only this test's team. */
async function openWeek(page, team, view = 'week') {
  await page.evaluate(async ([v]) => {
    window.state.scheduleView = v;
    window.state.scheduleWeekStart = new Date(2026, 10, 2);
    window.apiCache.invalidateAll();
    await window.loadSchedule();
  }, [view]);
  await page.locator('#schedule-filter-team').evaluate((el, tm) => { el.value = tm; el.dispatchEvent(new Event('change')); }, team);
}

/** Bootstrap takes focus once the dialog has faded in; Escape works from then on. */
async function escapeDialog(page) {
  await expect.poll(() => page.evaluate(() => document.getElementById('modal-overlay').contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-overlay')).toBeHidden();
}

test.describe('排程键盘操作', () => {
  let team;
  let ids;
  test.beforeEach(async ({ page }) => { await restoreAdminSession(page); ({ team, ids } = await setup(page)); });

  test('桌面上筛选项直接可见，没有多余的筛选按钮', async ({ page }) => {
    await expect(page.locator('#schedule-filter-team')).toBeVisible();
    await expect(page.locator('#schedule-filter-toggle')).toBeHidden();
  });
  test.afterEach(async ({ page }) => cleanup(page, ids));

  test('整个网格一个 Tab 位，方向键移动，回车新建与编辑', async ({ page }) => {
    const { id } = await book(page, ids[0], MONDAY);
    await openWeek(page, team);
    const focused = page.locator(':focus');
    await page.locator('#btn-schedule-shortcuts').focus();
    await page.keyboard.press('Tab');
    await expect(focused).toHaveAttribute('data-resource', String(ids[0]));
    await expect(page.locator('#schedule-grid [tabindex="0"]')).toHaveCount(1);

    await page.keyboard.press('Home');
    await expect(focused).toHaveAttribute('aria-label', /键盘1, 11月 2 周一, 已排 4 小时/);
    await page.keyboard.press('ArrowDown');
    await expect(focused).toHaveAttribute('data-booking-id', String(id));
    await expect(focused).toHaveAttribute('role', 'button');
    await page.keyboard.press('Enter');
    await expect(page.locator('#bk-date-end')).toBeVisible();
    await escapeDialog(page);
    await expect(focused).toHaveAttribute('data-booking-id', String(id));

    await page.keyboard.press('ArrowDown');
    await expect(focused).toHaveAttribute('data-resource', String(ids[1]));
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(page.locator('#bk-date-start')).toHaveValue('2026-11-03');
    await escapeDialog(page);

    // Past the last day the arrow turns the page and focus carries on
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowRight');
    await expect(focused).toHaveAttribute('data-date', '2026-11-09');
    await expect(focused).toHaveAttribute('data-resource', String(ids[1]));
  });

  test('团队标题可用键盘折叠', async ({ page }) => {
    await openWeek(page, team);
    await page.locator('#btn-schedule-shortcuts').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowUp');
    const heading = page.locator(`tr[data-team="${team}"] button`);
    await expect(heading).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(heading).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator(`tr[data-rid="${ids[0]}"]`)).toBeHidden();
    await page.keyboard.press('Space');
    await expect(page.locator(`tr[data-rid="${ids[0]}"]`)).toBeVisible();
    await expect(heading).toBeFocused();
  });

  test('用键盘把整段排程移到下一周的其他人，并可撤销', async ({ page }) => {
    await book(page, ids[0], MONDAY, { end_date: '2026-11-04' });
    await openWeek(page, team);
    const focused = page.locator(':focus');
    await page.locator('#btn-schedule-shortcuts').focus();
    for (const key of ['Tab', 'Home', 'ArrowDown', 'Shift+F10']) await page.keyboard.press(key);
    await page.locator('.schedule-context-menu').getByRole('menuitem', { name: '移动到…' }).press('Enter');
    await expect(page.locator('.schedule-move-bar')).toContainText('3天');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.booking-cell.move-preview')).toHaveCount(3);
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowRight');
    await expect(focused).toHaveAttribute('data-date', '2026-11-09');
    await page.keyboard.press('Enter');
    await expect(page.locator('.schedule-move-bar')).toHaveCount(0);
    await expect(page.locator(`.booking-cell[data-resource="${ids[1]}"] .booking-block`)).toHaveCount(3);
    expect(await datesOf(page, ids[1])).toBe('2026-11-09,2026-11-10,2026-11-11');
    await page.locator('.toast-action-btn').last().click();
    await expect.poll(() => datesOf(page, ids[0])).toBe('2026-11-02,2026-11-03,2026-11-04');
  });

  test('移动模式按 Esc 取消，不修改数据', async ({ page }) => {
    const { id } = await book(page, ids[0], MONDAY);
    await openWeek(page, team);
    await page.locator(`[data-booking-id="${id}"]`).click({ button: 'right' });
    await page.getByRole('menuitem', { name: '移动到…' }).click();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Escape');
    await expect(page.locator('.schedule-move-bar')).toHaveCount(0);
    await expect(page.locator('.move-preview')).toHaveCount(0);
    expect(await datesOf(page, ids[0])).toBe(MONDAY);
  });
});

test.describe('手机与触屏', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('筛选默认收起，长按排程可移动', async ({ page }) => {
    await restoreAdminSession(page);
    const { team, ids } = await setup(page);
    try {
      const { id } = await book(page, ids[0], MONDAY);
      await openWeek(page, team);
      await page.locator('#schedule-grid').evaluate((el) => { el.scrollLeft = 0; });
      const row = page.locator(`tr[data-rid="${ids[0]}"]`);
      expect((await row.boundingBox()).y).toBeLessThan(320);
      await expect(page.locator('#schedule-filter-team')).toBeHidden();
      await expect(page.locator('.sched-filter-count')).toHaveText('1');
      await page.locator('#schedule-filter-toggle').tap();
      await expect(page.locator('#schedule-filter-team')).toBeVisible();
      await page.locator('#schedule-filter-toggle').tap();

      const box = await page.locator(`[data-booking-id="${id}"]`).boundingBox();
      const touch = await page.context().newCDPSession(page);
      const point = { x: box.x + 30, y: box.y + box.height / 2 };
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await expect(page.locator('.schedule-context-menu')).toBeVisible();
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(page.locator('.schedule-context-menu')).toBeVisible();
      await page.getByRole('menuitem', { name: '移动到…' }).tap();
      await page.locator(`.booking-cell[data-resource="${ids[1]}"][data-date="2026-11-03"]`).tap();
      await expect.poll(() => datesOf(page, ids[1])).toBe('2026-11-03');
      await expect(page.locator('#modal-overlay')).toBeHidden();
    } finally {
      await cleanup(page, ids);
    }
  });
});

test('筛选只隐藏行，不重建网格', async ({ page }) => {
  await restoreAdminSession(page);
  const { team, ids } = await setup(page, ['张三丰', '李四光']);
  try {
    await openWeek(page, team);
    const row = (id) => page.locator(`tr[data-rid="${id}"]`);
    await row(ids[0]).evaluate((el) => { el.dataset.sameNode = 'yes'; });
    await page.locator('#schedule-filter-search').fill('zsf');
    await expect(row(ids[1])).toBeHidden();
    await expect(row(ids[0])).toBeVisible();
    await expect(page.locator(`tr[data-team="${team}"] .team-meta`)).toContainText('1人');
    await page.locator('#schedule-filter-search').fill('没有这个人');
    await expect(page.locator('.sched-empty-state')).toBeVisible();
    await expect(page.locator('.schedule-table')).toBeHidden();
    await page.locator('.sched-empty-reset').click();
    await expect(row(ids[1])).toBeVisible();
    await expect(row(ids[0])).toHaveAttribute('data-same-node', 'yes');
  } finally {
    await cleanup(page, ids);
  }
});
