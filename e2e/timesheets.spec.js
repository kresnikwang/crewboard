const { test, expect } = require('@playwright/test');
const { loadState, loginAsAdmin, goToPage } = require('./helpers');

test.describe('Timesheets UI', () => {
  test('从排程复制按钮可见且可点击', async ({ page }) => {
    const state = loadState();
    await loginAsAdmin(page);
    await goToPage(page, 'timesheets');

    await expect(page.locator('#ts-copy-from-schedule')).toBeVisible();
    await page.waitForTimeout(500);

    // select seeded resource if available
    const select = page.locator('#ts-resource-select');
    const opts = await select.locator('option').allTextContents();
    if (opts.length > 1) {
      // pick non-empty option
      const values = await select.locator('option').evaluateAll((nodes) =>
        nodes.map((n) => n.value).filter(Boolean)
      );
      if (values.includes(String(state.resourceId))) {
        await select.selectOption(String(state.resourceId));
      } else if (values[0]) {
        await select.selectOption(values[0]);
      }
      await page.waitForTimeout(400);
    }

    await page.locator('#ts-copy-from-schedule').click();
    await page.waitForTimeout(800);
    // page should still be on timesheets without crash
    await expect(page.locator('#page-timesheets')).toBeVisible();
    await expect(page.locator('#timesheet-container')).toBeVisible();
  });
});

test.describe('工时表填写', () => {
  const headers = () => ({ Authorization: 'Bearer ' + loadState().token });
  let person;
  /** A week far from the seeded data, for someone with nothing scheduled. */
  const open = async (page) => {
    const res = await page.request.post('/api/resources', { headers: headers(), data: { name: '工时员工' + Date.now() } });
    person = (await res.json()).id;
    await page.addInitScript((token) => localStorage.setItem('rg_token', token), loadState().token);
    await page.goto(`/#timesheets?start=2026-11-02&resource=${person}`);
    await expect(page.locator('#page-timesheets')).toBeVisible();
    await expect(page.locator('#ts-resource-select')).toHaveValue(String(person));
  };
  test.afterEach(async ({ page }) => { await page.request.delete(`/api/resources/${person}`, { headers: headers() }); });
  const addProject = async (area, project) => {
    await area.locator('.ts-add-project').selectOption(project);
    await area.getByRole('button', { name: '添加项目' }).click();
  };
  const saved = async (page) => (await (await page.request.get(`/api/timesheets?start=2026-11-02&end=2026-11-08&resource_id=${person}`, { headers: headers() })).json())
    .map((row) => [row.date, row.hours, row.notes]);
  const book = (page, date, extra = {}) => page.request.post('/api/bookings', {
    headers: headers(), data: { resource_id: person, project_id: loadState().projectId, date, hours: 4, ...extra },
  });

  test('没有排程时可直接选项目填写并保存', async ({ page }) => {
    await open(page);
    const empty = page.locator('.ts-empty');
    await expect(empty).toContainText('本周暂无排班或工时记录');
    await addProject(empty, { label: loadState().projectName });
    const monday = page.locator('.ts-input[data-date="2026-11-02"]');
    await expect(monday).toBeFocused();
    await monday.fill('6');
    await page.locator('#ts-save').click();
    await expect(page.locator('.toast-msg').filter({ hasText: '工时已保存' })).toBeVisible();
    expect(await saved(page)).toEqual([['2026-11-02', 6, '']]);
  });

  test('添加项目行时保留未保存的工时；可跳到同一周的排程', async ({ page }) => {
    const other = await (await page.request.post('/api/projects', { headers: headers(), data: { name: '临时支援' + Date.now() } })).json();
    await open(page);
    await addProject(page.locator('.ts-empty'), { label: loadState().projectName });
    await page.locator('.ts-input[data-date="2026-11-03"]').fill('5');
    await addProject(page.locator('.ts-footer'), String(other.id));
    await expect(page.locator(`.ts-input[data-project="${other.id}"]`)).toHaveCount(7);
    await expect(page.locator(`.ts-input[data-project="${loadState().projectId}"][data-date="2026-11-03"]`)).toHaveValue('5');
    await page.locator('#ts-next').click();
    await page.locator('.ts-empty').getByRole('link', { name: '查看本周排程' }).click();
    await expect(page.locator('#page-schedule')).toBeVisible();
    await expect(page.locator('.schedule-table th[data-date="2026-11-09"]')).toBeVisible();
    await page.request.delete(`/api/projects/${other.id}`, { headers: headers() });
  });

  test('从排程复制按工作范围分别填写', async ({ page }) => {
    const project = await (await page.request.post('/api/projects', { headers: headers(), data: { name: '多范围项目' + Date.now() } })).json();
    const scopes = [];
    for (const name of ['设计', '开发']) {
      scopes.push(await (await page.request.post(`/api/projects/${project.id}/scopes`, { headers: headers(), data: { name } })).json());
    }
    await open(page);
    await book(page, '2026-11-02', { project_id: project.id, project_scope_id: scopes[0].id, hours: 3 });
    await book(page, '2026-11-02', { project_id: project.id, project_scope_id: scopes[1].id, hours: 5 });
    await page.reload();
    const cell = (scope) => page.locator(`.ts-input[data-project-scope="${scope.id}"][data-date="2026-11-02"]`);
    await expect(cell(scopes[1])).toBeVisible();
    await page.locator('#ts-copy-from-schedule').click();
    await expect(cell(scopes[0])).toHaveValue('3');
    await expect(cell(scopes[1])).toHaveValue('5');
    await expect(page.locator(`#ts-row-total-${project.id}-${scopes[0].id}`)).toHaveText('3');
    await expect(page.locator('#ts-week-total')).toHaveText('8');
    await page.request.delete(`/api/projects/${project.id}`, { headers: headers() });
  });

  test('备注可以填写并随工时保存；清空工时后保存为 0', async ({ page }) => {
    await open(page);
    await book(page, '2026-11-02');
    await page.reload();
    const cell = page.locator('.ts-cell-wrap').filter({ has: page.locator('.ts-input[data-date="2026-11-02"]') });
    const save = async () => {
      await page.locator('#ts-save').click();
      await expect(page.locator('.toast-msg').filter({ hasText: '工时已保存' }).last()).toBeVisible();
    };
    await cell.hover();
    await cell.locator('.ts-notes-btn').click();
    await page.locator('#ts-note-text').fill('客户现场');
    await page.locator('#ts-note-save').click();
    await expect(page.locator('#modal-overlay')).toBeHidden();

    // A note alone cannot be stored: say so instead of dropping it
    await page.locator('#ts-save').click();
    await expect(page.locator('.toast-error')).toContainText('请先填写这一格的工时');
    await expect(cell.locator('.ts-input')).toBeFocused();
    await cell.locator('.ts-input').fill('4');
    await save();
    await expect.poll(() => saved(page)).toEqual([['2026-11-02', 4, '客户现场']]);

    await expect(cell.locator('.ts-input')).toHaveValue('4');
    await cell.locator('.ts-input').fill('');
    await save();
    await expect.poll(() => saved(page)).toEqual([['2026-11-02', 0, '客户现场']]);
  });
});
