// @ts-check
const { test, expect } = require('@playwright/test');
const { loadState, restoreAdminSession, goToPage } = require('./helpers');

const headers = () => ({ Authorization: 'Bearer ' + loadState().token });
const post = async (page, path, data) => (await page.request.post(path, { headers: headers(), data })).json();
const get = async (page, path) => (await page.request.get(path, { headers: headers() })).json();

test.describe('确认与撤销', () => {
  let client;
  let project;

  test.beforeEach(async ({ page }) => {
    page.on('dialog', () => { throw new Error('浏览器原生弹窗不应出现'); });
    client = await post(page, '/api/clients', { name: '确认客户' + Date.now() });
    project = await post(page, '/api/projects', { name: '确认项目' + Date.now(), client_id: client.id });
    await restoreAdminSession(page);
    await goToPage(page, 'projects');
    await expect(page.locator('#clients-projects-container')).toContainText(project.name || '确认项目');
  });

  test.afterEach(async ({ page }) => {
    await page.request.delete(`/api/projects/${project.id}`, { headers: headers() });
    await page.request.delete(`/api/clients/${client.id}`, { headers: headers() });
  });

  const activeIds = async (page, kind) => (await get(page, `/api/${kind}`)).map((row) => row.id);

  test('存档项目不再询问，可从提示中撤销', async ({ page }) => {
    await page.evaluate((id) => window.archiveProject(id), project.id);
    await expect.poll(() => activeIds(page, 'projects')).not.toContain(project.id);
    await page.locator('.toast-action-btn').click();
    await expect.poll(() => activeIds(page, 'projects')).toContain(project.id);
  });

  test('删除默认停在取消上，取消后编辑窗口仍在', async ({ page }) => {
    await page.evaluate((id) => window.showProjectModal(id), project.id);
    await expect(page.locator('#modal-overlay')).toBeVisible();
    const trigger = page.locator('#btn-delete-proj-modal');
    await trigger.click();
    const question = page.getByRole('dialog', { name: '删除此项目？' });
    await expect(question.getByRole('button', { name: '取消' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(question).toHaveCount(0);
    await expect(page.locator('#proj-name')).toBeVisible();
    await expect(trigger).toBeFocused();
    expect(await activeIds(page, 'projects')).toContain(project.id);

    await trigger.click();
    await question.getByRole('button', { name: '删除' }).click();
    await expect(page.locator('#modal-overlay')).toBeHidden();
    expect(await activeIds(page, 'projects')).not.toContain(project.id);
  });

  test('存档客户说明关联项目，中英文都完整', async ({ page }) => {
    const ask = () => page.evaluate((id) => { window.archiveClient(id); }, client.id);
    const question = page.locator('.confirm-dialog');
    await ask();
    await expect(question).toContainText('1 个关联项目会一并存档');
    await question.getByRole('button', { name: '取消' }).click();
    await page.locator('#lang-toggle .lang-btn', { hasText: 'EN' }).click();
    await expect(page.locator('#tab-archived')).toContainText('Archived');
    await expect(page.locator('td.col-billable').first()).toHaveText('Yes');
    await ask();
    await expect(question).toContainText('Linked projects archived with it: 1.');
    expect(await question.locator('p').innerText()).not.toMatch(/[\u4e00-\u9fff]/);
    await question.getByRole('button', { name: 'Archive' }).click();
    await expect.poll(() => activeIds(page, 'clients')).not.toContain(client.id);
    expect(await activeIds(page, 'projects')).not.toContain(project.id);
  });

  test('同时提出的问题逐个显示', async ({ page }) => {
    await page.evaluate(() => {
      window.__answers = Promise.all(['一', '二'].map((title) => window.confirmDialog({ title, confirmLabel: '好' })));
    });
    await expect(page.locator('.confirm-dialog')).toHaveCount(1);
    const offCentre = await page.locator('.confirm-dialog').evaluate((el) => {
      const box = el.getBoundingClientRect();
      return [box.left + box.width / 2 - innerWidth / 2, box.top + box.height / 2 - innerHeight / 2].map(Math.abs);
    });
    expect(Math.max(...offCentre)).toBeLessThan(10);
    await page.getByRole('dialog', { name: '一' }).getByRole('button', { name: '好' }).click();
    await page.getByRole('dialog', { name: '二' }).getByRole('button', { name: '取消' }).click();
    expect(await page.evaluate(() => window.__answers)).toEqual([true, false]);
  });
});
