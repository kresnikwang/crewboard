const { test, expect } = require('@playwright/test');
const { loadState, restoreAdminSession } = require('./helpers');

/** Regression coverage for edits and undo that used to lose or overwrite bookings. */
test.describe('排程数据安全', () => {
  const headers = () => ({ Authorization: 'Bearer ' + loadState().token });
  let resourceId;
  let week;

  const block = (page, id) => page.locator(`.booking-block[data-booking-id="${id}"]`);
  const list = async (page) => (await (await page.request.get(`/api/bookings?resource_id=${resourceId}`, { headers: headers() })).json())
    .sort((a, b) => a.date.localeCompare(b.date));
  const reload = (page) => page.evaluate(async () => { window.apiCache.invalidateAll(); await window.loadSchedule(); });
  const book = async (page, date, hours = 8) => {
    const created = await page.request.post('/api/bookings', {
      headers: headers(), data: { resource_id: resourceId, project_id: loadState().projectId, date, hours },
    });
    const { id } = await created.json();
    await reload(page);
    await expect(block(page, id)).toBeVisible();
    return id;
  };
  const openEditor = async (page, id) => {
    await block(page, id).click();
    await expect(page.locator('#modal-overlay')).toHaveClass(/show/);
    await expect(page.locator('#bk-date-end')).toBeVisible();
  };

  test.beforeEach(async ({ page }) => {
    await restoreAdminSession(page);
    const created = await page.request.post('/api/resources', { headers: headers(), data: { name: '安全测试-' + Date.now(), team: '安全组' } });
    resourceId = (await created.json()).id;
    await reload(page);
    week = await page.locator('.schedule-table th[data-date]').evaluateAll((cells) => cells.map((c) => c.dataset.date));
  });
  test.afterEach(async ({ page }) => {
    await page.request.delete(`/api/resources/${resourceId}`, { headers: headers() });
  });

  test('编辑窗口延长日期时保留原来那天', async ({ page }) => {
    const id = await book(page, week[0]);
    await openEditor(page, id);
    await page.locator('#bk-date-end').fill(week[2]);
    await page.locator('#modal-footer .btn-primary').click();
    await expect(page.locator('#modal-overlay')).toBeHidden();
    await expect(page.locator(`.booking-cell[data-resource="${resourceId}"] .booking-block`)).toHaveCount(3);
    const saved = await list(page);
    expect(saved.map((b) => b.date)).toEqual(week.slice(0, 3));
    expect(saved[0].id).toBe(id);
  });

  test('改到休假日失败时预订仍在，跨休假可取消或跳过', async ({ page }) => {
    await page.request.post('/api/leave', { headers: headers(), data: { resource_id: resourceId, date: week[1] } });
    const id = await book(page, week[0]);
    await openEditor(page, id);
    await page.locator('#bk-date-start').fill(week[1]);
    await page.locator('#bk-date-end').fill(week[1]);
    await page.locator('#modal-footer .btn-primary').click();
    await expect(page.locator('.toast-error')).toContainText('休假');
    expect((await list(page)).map((b) => b.date)).toEqual([week[0]]);

    await page.locator('#bk-date-start').fill(week[0]);
    await page.locator('#bk-date-end').fill(week[2]);
    const question = page.getByRole('dialog', { name: '部分日期有休假' });
    await page.locator('#modal-footer .btn-primary').click();
    await expect(question).toContainText(week[1]);
    // Esc answers the question only: the edit window behind it stays open
    await page.keyboard.press('Escape');
    await expect(question).toHaveCount(0);
    await expect(page.locator('#bk-date-end')).toBeVisible();
    expect((await list(page)).map((b) => b.date)).toEqual([week[0]]);

    await page.locator('#modal-footer .btn-primary').click();
    await question.getByRole('button', { name: '跳过并继续' }).click();
    await expect(page.locator('#modal-overlay')).toBeHidden();
    expect((await list(page)).map((b) => b.date)).toEqual([week[0], week[2]]);
  });

  test('撤销工时保留他人改期；同一字段被改过则不覆盖', async ({ page }) => {
    const id = await book(page, week[0]);
    const quickHours = async (hours) => {
      await block(page, id).click({ button: 'right' });
      await page.locator('.scm-hour-pill', { hasText: hours + 'h' }).click();
      await expect(page.locator('.toast-action-btn').last()).toBeVisible();
    };
    await quickHours(4);
    // Same account elsewhere: this page receives no push, so its copy is stale
    await page.request.post('/api/bookings/shift', { headers: headers(), data: { ids: [id], day_delta: 2 } });
    await page.locator('.toast-action-btn').last().click();
    await expect.poll(async () => { const [b] = await list(page); return `${b.date} ${b.hours}`; }).toBe(`${week[2]} 8`);

    await reload(page);
    await quickHours(6);
    await page.request.put(`/api/bookings/${id}`, { headers: headers(), data: { hours: 3 } });
    await page.locator('.toast-action-btn').last().click();
    await expect(page.locator('.toast-error')).toContainText('已被修改');
    expect((await list(page))[0].hours).toBe(3);
    await expect(block(page, id)).toContainText('3h');
  });

  test('删除后撤销恢复同一条预订', async ({ page }) => {
    const id = await book(page, week[0]);
    const [before] = await list(page);
    await block(page, id).click({ button: 'right' });
    await page.locator('.schedule-context-menu .scm-danger').first().click();
    await expect(block(page, id)).toHaveCount(0);
    await page.locator('.toast-action-btn').last().click();
    await expect(block(page, id)).toBeVisible();
    await expect.poll(() => list(page)).toEqual([before]);
  });

  test('弹窗淡入淡出期间开关不会卡住或丢内容', async ({ page }) => {
    const overlay = page.locator('#modal-overlay');
    for (const wait of [0, 40, 120, 400]) {
      await page.evaluate(async (ms) => {
        window.showModal('淡入测试', '<p>内容</p>', '');
        await new Promise((r) => setTimeout(r, ms));
        window.closeModal();
      }, wait);
      await expect(overlay).toBeHidden();
      await expect(page.locator('.modal-backdrop')).toHaveCount(0);
    }
    await page.evaluate(async () => {
      window.showModal('第一个', '<p>一</p>', '');
      await new Promise((r) => setTimeout(r, 500));
      window.closeModal();
      window.showModal('第二个', '<p id="second-body">二</p>', '');
    });
    await page.waitForTimeout(900);
    await expect(page.locator('#second-body')).toBeVisible();
    await page.evaluate(() => window.closeModal());
    await expect(overlay).toBeHidden();
    // Focus returns to the control that opened the dialog
    await page.locator('#btn-add-booking').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#bk-submit-btn')).toBeVisible();
    await page.waitForTimeout(400);
    await page.locator('#modal-footer .btn-outline').click();
    await expect(overlay).toBeHidden();
    await expect(page.locator('#btn-add-booking')).toBeFocused();
  });
});
