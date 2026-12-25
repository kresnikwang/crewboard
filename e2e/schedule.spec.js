const { test, expect } = require('@playwright/test');
const {
  loadState,
  loginAsAdmin,
  selectProjectInModal,
  ensureResourceSelected,
  goToPage,
  nextWeekdayDate,
} = require('./helpers');

test.describe('Schedule UI', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
    await expect(page.locator('#page-schedule')).toBeVisible();
    // wait schedule grid to render
    await expect(page.locator('#schedule-grid')).toBeVisible();
    await page.waitForTimeout(500); // allow schedule-data fetch
  });

  test('排程页加载网格与导航按钮', async ({ page }) => {
    await expect(page.locator('#btn-add-booking')).toBeVisible();
    await expect(page.locator('#schedule-today')).toBeVisible();
    await expect(page.locator('#schedule-prev')).toBeVisible();
    await expect(page.locator('#schedule-next')).toBeVisible();
    await expect(page.locator('#view-toggle')).toBeVisible();
    // grid should have some content after load
    const gridHtml = await page.locator('#schedule-grid').innerHTML();
    expect(gridHtml.length).toBeGreaterThan(50);
  });

  test('周/月视图切换', async ({ page }) => {
    await page.locator('.view-btn[data-view="month"]').click();
    await page.waitForTimeout(400);
    await expect(page.locator('.view-btn[data-view="month"]')).toHaveClass(/active/);
    await page.locator('.view-btn[data-view="week"]').click();
    await page.waitForTimeout(400);
    await expect(page.locator('.view-btn[data-view="week"]')).toHaveClass(/active/);
  });

  test('新建预订弹窗 → 选择项目与人员 → 创建成功', async ({ page }) => {
    const state = loadState();
    const date = nextWeekdayDate();

    await page.locator('#btn-add-booking').click();
    await expect(page.locator('#modal-overlay.show, #modal-overlay.showing, .modal.show')).toBeVisible({
      timeout: 8000,
    }).catch(async () => {
      // Bootstrap may use class "show" on #modal-overlay
      await expect(page.locator('#modal-body')).toBeVisible();
    });
    await expect(page.locator('#modal-body')).toBeVisible();
    await expect(page.locator('#bk-submit-btn')).toBeVisible();

    // fill dates & hours
    await page.locator('#bk-date-start').fill(date);
    await page.locator('#bk-date-end').fill(date);
    await page.locator('#bk-hours').fill('4');

    // resource
    await ensureResourceSelected(page, 'E2E员工');

    // project
    await selectProjectInModal(page, state.projectName || 'E2E项目');

    // submit
    await page.locator('#bk-submit-btn').click();

    // modal should close
    await expect(page.locator('#modal-body')).toBeHidden({ timeout: 15000 }).catch(async () => {
      // if modal still open, check for error toast/text
      const body = await page.locator('#modal-body').innerText().catch(() => '');
      throw new Error('Modal still open after submit. body snippet: ' + body.slice(0, 200));
    });

    // verify via API that booking exists
    const token = state.token;
    const res = await page.request.get(
      `/api/bookings?start=${date}&end=${date}`,
      { headers: { Authorization: 'Bearer ' + token } }
    );
    expect(res.ok()).toBeTruthy();
    const list = await res.json();
    const hit = list.find(
      (b) => b.resource_id === state.resourceId && b.project_id === state.projectId && b.date === date
    );
    expect(hit, `expected booking on ${date}`).toBeTruthy();
    expect(Number(hit.hours)).toBe(4);
  });

  test('管理页新建项目后，排程弹窗立即可选', async ({ page }) => {
    // Warm the modal's project cache first so this covers the stale-cache path.
    await page.locator('#btn-add-booking').click();
    await expect(page.locator('#modal-body')).toBeVisible();
    await page.locator('#modal-footer .btn-outline').click();
    await expect(page.locator('#modal-body')).toBeHidden();

    const projectName = '缓存刷新项目-' + Date.now();
    await goToPage(page, 'projects');
    await expect(page.locator('#btn-add-new-pc')).toBeVisible();
    await page.locator('#tab-projects').click();
    await page.locator('#btn-add-new-pc').click();
    await page.locator('#proj-name').fill(projectName);

    await Promise.all([
      page.waitForResponse((response) =>
        response.url().endsWith('/api/projects') &&
        response.request().method() === 'POST' &&
        response.ok()
      ),
      page.locator('#btn-save-project').click(),
    ]);
    await expect(page.locator('#modal-body')).toBeHidden();

    await goToPage(page, 'schedule');
    await page.locator('#btn-add-booking').click();
    await expect(page.locator('#modal-body')).toBeVisible();
    await selectProjectInModal(page, projectName);
  });

  test('本周按钮可点击且网格保持可见', async ({ page }) => {
    await page.locator('#schedule-next').click();
    await page.waitForTimeout(300);
    await page.locator('#schedule-today').click();
    await page.waitForTimeout(300);
    await expect(page.locator('#schedule-grid')).toBeVisible();
    const range = await page.locator('#schedule-range').textContent();
    expect((range || '').length).toBeGreaterThan(0);
  });
  test('另一用户的排班推送只刷新受影响行，移动和删除保留其他排班', async ({ page }) => {
    const state = loadState();
    const adminHeaders = { Authorization: 'Bearer ' + state.token };
    const email = 'sse-actor-' + Date.now() + '@crewboard.test';
    const bulk = await page.request.post('/api/auth/enterprises/bulk-create', {
      headers: adminHeaders, data: { members: [{ name: 'SSE编辑者', email }], initial_password: 'Test1234!' },
    });
    expect(bulk.ok()).toBeTruthy();
    const actorId = (await bulk.json()).created[0].user_id;
    const role = await page.request.put(`/api/auth/enterprises/members/${actorId}/role`, {
      headers: adminHeaders, data: { role: 'manager' },
    });
    expect(role.ok()).toBeTruthy();
    const login = await page.request.post('/api/auth/login', { data: { account: email, password: 'Test1234!' } });
    const actorHeaders = { Authorization: 'Bearer ' + (await login.json()).token };
    const resource = await page.request.post('/api/resources', { headers: adminHeaders, data: { name: 'SSE目标行' } });
    const targetId = (await resource.json()).id;
    const project = await page.request.post('/api/projects', { headers: adminHeaders, data: { name: 'SSE测试项目' } });
    const projectId = (await project.json()).id;
    const date = await page.evaluate(async () => {
      window.apiCache.invalidateAll();
      await window.loadSchedule();
      const d = window.state.scheduleWeekStart;
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    });
    await page.evaluate((ids) => {
      const cell = document.querySelector('.booking-cell[data-resource="' + ids.target + '"]');
      window.__untouchedRow = cell.closest('tr');
    }, { target: state.resourceId });
    const requests = [];
    page.on('request', req => { if (req.url().includes('/api/schedule-data')) requests.push(req.url()); });
    const create = await page.request.post('/api/bookings', {
      headers: actorHeaders, data: { resource_id: targetId, project_id: projectId, date, hours: 2, force: true },
    });
    expect(create.ok()).toBeTruthy();
    const bookingId = (await create.json()).id;
    const block = page.locator(`.booking-block[data-booking-id="${bookingId}"]`);
    await expect(block).toBeVisible();
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every(url => new URL(url).searchParams.has('resource_ids'))).toBeTruthy();
    expect(await page.evaluate(() => window.__untouchedRow.isConnected)).toBeTruthy();
    // Move between rows: both the old and new row must be patched.
    const moved = await page.request.put(`/api/bookings/${bookingId}`, {
      headers: actorHeaders, data: { resource_id: state.resourceId, project_id: projectId, date, hours: 2, force: true },
    });
    expect(moved.ok()).toBeTruthy();
    await expect(page.locator(`.booking-cell[data-resource="${state.resourceId}"] .booking-block[data-booking-id="${bookingId}"]`)).toBeVisible();
    await expect(page.locator(`.booking-cell[data-resource="${targetId}"] .booking-block[data-booking-id="${bookingId}"]`)).toHaveCount(0);
    expect(requests.some(url => {
      const ids = new URL(url).searchParams.get('resource_ids').split(',').map(Number);
      return ids.includes(targetId) && ids.includes(state.resourceId);
    })).toBeTruthy();
    const removed = await page.request.delete(`/api/bookings/${bookingId}`, { headers: actorHeaders });
    expect(removed.ok()).toBeTruthy();
    await expect(block).toHaveCount(0);
    // Leave uses the same filtered path, including month view.
    await page.locator('.view-btn[data-view="month"]').click();
    await expect(page.locator('.m-day-cell').first()).toBeVisible();
    const leave = await page.request.post('/api/leave', {
      headers: actorHeaders, data: { resource_id: targetId, date, type: 'vacation' },
    });
    expect(leave.ok()).toBeTruthy();
    const leaveId = (await leave.json()).id;
    await expect(page.locator(`[data-leave-id="${leaveId}"]`)).toBeVisible();
    await page.request.delete(`/api/leave/${leaveId}`, { headers: actorHeaders });
    await expect(page.locator(`[data-leave-id="${leaveId}"]`)).toHaveCount(0);
    // A missing resource forces an uncached full read, so a merged snapshot
    // cannot keep a resource that became inactive during another user's edit.
    const deactivate = await page.request.delete(`/api/resources/${targetId}`, { headers: adminHeaders });
    expect(deactivate.ok()).toBeTruthy();
    await page.evaluate(id => window.scheduleLoadSchedule({ resourceIds: [id], immediate: true }), targetId);
    await expect(page.locator(`.m-day-cell[data-resource="${targetId}"]`)).toHaveCount(0);
  });

  test('局部刷新合并突发事件，保留请求期间的新更新，切换周后丢弃旧响应', async ({ page }) => {
    const ids = await page.evaluate(() => window.state.resources.slice(0, 2).map(r => r.id));
    expect(ids.length).toBe(2);
    const requests = [];
    page.on('request', req => { if (req.url().includes('/api/schedule-data')) requests.push(req.url()); });
    // Hold the first filtered response, then queue another change while it runs.
    let release;
    const held = new Promise(resolve => { release = resolve; });
    let started;
    const firstStarted = new Promise(resolve => { started = resolve; });
    let first = true;
    await page.route('**/api/schedule-data?**', async route => {
      if (new URL(route.request().url()).searchParams.has('resource_ids') && first) {
        first = false;
        const response = await route.fetch();
        started();
        await held;
        await route.fulfill({ response });
      } else await route.continue();
    });
    await page.evaluate(ids => {
      window.apiCache.invalidatePrefix('/api/schedule-data');
      window.scheduleLoadSchedule({ resourceIds: [ids[0]], delay: 30 });
      window.scheduleLoadSchedule({ resourceIds: [ids[1]], delay: 30 });
    }, ids);
    await firstStarted;
    const firstIds = new URL(requests[0]).searchParams.get('resource_ids').split(',').map(Number);
    expect(firstIds.sort()).toEqual(ids.slice().sort());
    await page.evaluate(id => window.scheduleLoadSchedule({ resourceIds: [id], delay: 10 }), ids[0]);
    release();
    await expect.poll(() => requests.filter(url => new URL(url).searchParams.has('resource_ids')).length).toBe(2);
    await page.unroute('**/api/schedule-data?**');

    // Freeze an old-week response and navigate while the request is pending.
    let releaseOld;
    const oldHeld = new Promise(resolve => { releaseOld = resolve; });
    let oldStarted;
    const oldReady = new Promise(resolve => { oldStarted = resolve; });
    let oldRequest = true;
    await page.route('**/api/schedule-data?**', async route => {
      if (new URL(route.request().url()).searchParams.has('resource_ids') && oldRequest) {
        oldRequest = false;
        const response = await route.fetch();
        oldStarted();
        await oldHeld;
        await route.fulfill({ response });
      } else await route.continue();
    });
    await page.evaluate(id => window.scheduleLoadSchedule({ resourceIds: [id], immediate: true }), ids[0]);
    await oldReady;
    const oldDate = await page.locator('.booking-cell').first().getAttribute('data-date');
    await page.locator('#schedule-next').click();
    await expect.poll(() => page.locator('.booking-cell').first().getAttribute('data-date')).not.toBe(oldDate);
    const oldResponse = page.waitForResponse(response => response.url().includes('resource_ids=') &&
      new URL(response.url()).searchParams.get('start') === oldDate);
    releaseOld();
    await (await oldResponse).finished();
    // The queued fallback refreshes the current week after discarding the old response.
    expect(requests.filter(url => !new URL(url).searchParams.has('resource_ids')).length).toBeGreaterThanOrEqual(1);
    await expect(page.locator(`.booking-cell[data-date="${oldDate}"]`)).toHaveCount(0);
    await page.unroute('**/api/schedule-data?**');
    // An obsolete fetch must not overwrite a newer manually merged snapshot.
    let releaseCache;
    const cacheHeld = new Promise(resolve => { releaseCache = resolve; });
    let cacheStarted;
    const cacheReady = new Promise(resolve => { cacheStarted = resolve; });
    await page.route('**/api/health?cache-race=1', async route => {
      cacheStarted();
      await cacheHeld;
      await route.fulfill({ json: { marker: 'obsolete' } });
    });
    await page.evaluate(() => {
      window.__cachePending = window.cachedApi('/api/health?cache-race=1');
    });
    await cacheReady;
    await page.evaluate(() => {
      window.apiCache.invalidate('/api/health?cache-race=1');
      window.apiCache.set('/api/health?cache-race=1', { marker: 'current' });
    });
    releaseCache();
    expect(await page.evaluate(async () => {
      await window.__cachePending;
      return (await window.cachedApi('/api/health?cache-race=1')).marker;
    })).toBe('current');
  });

  test('拖拽移动与拉伸显示实时气泡，支持乐观更新与撤销', async ({ page }) => {
    const state = loadState();
    const adminHeaders = { Authorization: 'Bearer ' + state.token };
    const dates = await page.evaluate(async () => {
      window.apiCache.invalidateAll();
      await window.loadSchedule();
      const d0 = new Date(window.state.scheduleWeekStart);
      const out = [];
      for (let i = 0; i < 4; i++) {
        const d = new Date(d0);
        d.setDate(d.getDate() + i);
        out.push(
          d.getFullYear() + '-' +
          String(d.getMonth() + 1).padStart(2, '0') + '-' +
          String(d.getDate()).padStart(2, '0')
        );
      }
      return out;
    });
    const project = await page.request.post('/api/projects', {
      headers: adminHeaders,
      data: { name: 'HUD乐观测试项目-' + Date.now() },
    });
    expect(project.ok()).toBeTruthy();
    const projectId = (await project.json()).id;

    const created = await page.request.post('/api/bookings', {
      headers: adminHeaders,
      data: {
        resource_id: state.resourceId,
        project_id: projectId,
        date: dates[0],
        hours: 4,
        force: true,
      },
    });
    expect(created.ok()).toBeTruthy();
    const bookingId = (await created.json()).id;

    try {
      await page.evaluate(async () => {
        window.apiCache.invalidateAll();
        await window.loadSchedule();
      });

      const block = page.locator(`.booking-block[data-booking-id="${bookingId}"]`);
      const targetCell = page.locator(`.booking-cell[data-resource="${state.resourceId}"][data-date="${dates[2]}"]`);
      await block.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await expect(block).toBeVisible();
      await expect(targetCell).toBeVisible();

      // Hold the shift API response so we can assert 0ms optimistic UI movement before server returns
      let releaseShift;
      const shiftHeld = new Promise((resolve) => { releaseShift = resolve; });
      let shiftIntercepted = false;
      await page.route('**/api/bookings/shift', async (route) => {
        if (!shiftIntercepted) {
          shiftIntercepted = true;
          await shiftHeld;
        }
        await route.continue();
      });

      const fromBox = await block.boundingBox();
      const toBox = await targetCell.boundingBox();
      await page.mouse.move(fromBox.x + fromBox.width / 2, fromBox.y + fromBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(toBox.x + toBox.width / 2, toBox.y + 18, { steps: 6 });

      // Live drag HUD bubble must appear during drag
      const hud = page.locator('.schedule-drag-hud.visible');
      await expect(hud).toBeVisible();
      await expect(hud).toContainText('+2');

      await page.mouse.up();
      await expect(hud).toBeHidden();

      // Optimistic update: moved to dates[2] immediately BEFORE server responds
      await expect(
        page.locator(`.booking-cell[data-resource="${state.resourceId}"][data-date="${dates[2]}"] .booking-block[data-booking-id="${bookingId}"]`)
      ).toBeVisible();

      // Now let the server response finish → Undo toast appears
      releaseShift();
      const undoBtn = page.locator('.toast-action-btn').last();
      await expect(undoBtn).toBeVisible();

      // Click Undo → booking returns to dates[0]
      const undoShift = page.waitForResponse((r) => r.url().includes('/api/bookings/shift') && r.ok());
      await undoBtn.click();
      await undoShift;

      await expect(
        page.locator(`.booking-cell[data-resource="${state.resourceId}"][data-date="${dates[0]}"] .booking-block[data-booking-id="${bookingId}"]`)
      ).toBeVisible();
      await expect(
        page.locator(`.booking-cell[data-resource="${state.resourceId}"][data-date="${dates[2]}"] .booking-block[data-booking-id="${bookingId}"]`)
      ).toHaveCount(0);

      await page.unroute('**/api/bookings/shift');

      // Now test right-edge resize extend + HUD + Undo
      const blockAgain = page.locator(`.booking-block[data-booking-id="${bookingId}"]`);
      const nextCell = page.locator(`.booking-cell[data-resource="${state.resourceId}"][data-date="${dates[1]}"]`);
      await blockAgain.hover();
      const handleBox = await blockAgain.locator('.resize-handle').boundingBox();
      const nextBox = await nextCell.boundingBox();

      const extendReq = page.waitForResponse((r) => r.url().endsWith('/api/bookings') && r.request().method() === 'POST' && r.ok());
      await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(nextBox.x + nextBox.width / 2, nextBox.y + 18, { steps: 6 });

      await expect(hud).toBeVisible();
      await expect(hud).toContainText('+1');
      await page.mouse.up();
      await extendReq;

      await expect(
        page.locator(`.booking-cell[data-resource="${state.resourceId}"][data-date="${dates[1]}"] .booking-block`)
      ).toHaveCount(1);

      const undoExtend = page.waitForResponse((r) => r.url().includes('/api/bookings/batch-delete') && r.ok());
      await page.locator('.toast-action-btn').last().click();
      await undoExtend;

      await expect(
        page.locator(`.booking-cell[data-resource="${state.resourceId}"][data-date="${dates[1]}"] .booking-block`)
      ).toHaveCount(0);
    } finally {
      await page.unroute('**/api/bookings/shift').catch(() => {});
      await page.request.delete(`/api/bookings/${bookingId}`, { headers: adminHeaders }).catch(() => {});
      await page.request.delete(`/api/projects/${projectId}`, { headers: adminHeaders }).catch(() => {});
    }
  });

  test('跨人拖拽改派、右键快捷改工时、悬浮卡片、筛选条与项目聚光灯', async ({ page }) => {
    const state = loadState();
    const adminHeaders = { Authorization: 'Bearer ' + state.token };

    const res2 = await page.request.post('/api/resources', {
      headers: adminHeaders,
      data: { name: '改派目标员工-' + Date.now(), team: '交互测试组' },
    });
    expect(res2.ok()).toBeTruthy();
    const targetResId = (await res2.json()).id;

    const projA = await page.request.post('/api/projects', {
      headers: adminHeaders,
      data: { name: '聚光灯项目A-' + Date.now() },
    });
    const projB = await page.request.post('/api/projects', {
      headers: adminHeaders,
      data: { name: '对照项目B-' + Date.now() },
    });
    const projAId = (await projA.json()).id;
    const projBId = (await projB.json()).id;

    const monday = await page.evaluate(async () => {
      window.apiCache.invalidateAll();
      await window.loadSchedule();
      const d = window.state.scheduleWeekStart;
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    });

    const bkA = await page.request.post('/api/bookings', {
      headers: adminHeaders,
      data: { resource_id: state.resourceId, project_id: projAId, date: monday, hours: 4, notes: '悬浮备注测试', force: true },
    });
    const bkB = await page.request.post('/api/bookings', {
      headers: adminHeaders,
      data: { resource_id: targetResId, project_id: projBId, date: monday, hours: 6, force: true },
    });
    const bkAId = (await bkA.json()).id;
    const bkBId = (await bkB.json()).id;

    try {
      await page.evaluate(async () => {
        window.apiCache.invalidateAll();
        await window.loadSchedule();
      });

      const blockA = page.locator(`.booking-block[data-booking-id="${bkAId}"]`);
      await expect(blockA).toBeVisible();

      // 1. Rich Hover Card appears on hover
      await blockA.hover();
      const hoverCard = page.locator('.schedule-hovercard.visible');
      await expect(hoverCard).toBeVisible({ timeout: 2000 });
      await expect(hoverCard).toContainText('悬浮备注测试');

      // 2. Right-click quick context menu → quick change hours 4h -> 8h + Undo
      await blockA.click({ button: 'right' });
      const ctxMenu = page.locator('.schedule-context-menu.open');
      await expect(ctxMenu).toBeVisible();
      const putHours = page.waitForResponse((r) => r.url().includes(`/api/bookings/${bkAId}`) && r.request().method() === 'PUT' && r.ok());
      await ctxMenu.locator('.scm-hour-pill', { hasText: '8h' }).click();
      await putHours;
      await expect(blockA).toContainText('8h');

      // Undo hours change back to 4h
      const undoHours = page.waitForResponse((r) => r.url().includes(`/api/bookings/${bkAId}`) && r.request().method() === 'PUT' && r.ok());
      await page.locator('.toast-action-btn').last().click();
      await undoHours;
      await expect(blockA).toContainText('4h');

      // 3. Project Spotlight dims unrelated bookings & clears when switching to a week without that project
      await page.locator('#schedule-filter-project').selectOption(String(projAId));
      await expect(page.locator('#schedule-grid')).toHaveClass(/schedule-spotlight-active/);
      await expect(page.locator(`.booking-block[data-booking-id="${bkAId}"]`)).toHaveClass(/spotlight-match/);
      await expect(page.locator(`.booking-block[data-booking-id="${bkBId}"]`)).not.toHaveClass(/spotlight-match/);

      // Switch to next week (no projA bookings) → spotlight must auto-clear instead of dimming everything
      await page.locator('#schedule-next').click();
      await expect(page.locator('#schedule-grid')).not.toHaveClass(/schedule-spotlight-active/);
      await page.locator('#schedule-prev').click();
      await expect(page.locator(`.booking-block[data-booking-id="${bkAId}"]`)).toBeVisible();

      // 3b. Schedule search bar supports pinyin matching
      const schedSearch = page.locator('#schedule-filter-search');
      await schedSearch.fill('gaipaimubiao');
      await expect(page.locator(`.booking-cell[data-resource="${targetResId}"]`).first()).toBeVisible();
      await expect(page.locator(`.booking-cell[data-resource="${state.resourceId}"]`).first()).toBeHidden();
      await page.locator('#schedule-search-clear').click();
      await expect(page.locator(`.booking-cell[data-resource="${state.resourceId}"]`).first()).toBeVisible();

      // 4. Cross-resource vertical drag reassign + Undo
      const targetCell = page.locator(`.booking-cell[data-resource="${targetResId}"][data-date="${monday}"]`);
      await blockA.scrollIntoViewIfNeeded();
      const fromBox = await blockA.boundingBox();
      const toBox = await targetCell.boundingBox();
      const shiftReq = page.waitForResponse((r) => r.url().includes('/api/bookings/shift') && r.ok());
      await page.mouse.move(fromBox.x + fromBox.width / 2, fromBox.y + fromBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(toBox.x + toBox.width / 2, toBox.y + toBox.height - 12, { steps: 8 });
      await expect(page.locator('.schedule-drag-hud.visible')).toBeVisible();
      await page.mouse.up();
      await shiftReq;

      await expect(
        page.locator(`.booking-cell[data-resource="${targetResId}"][data-date="${monday}"] .booking-block[data-booking-id="${bkAId}"]`)
      ).toBeVisible();

      const undoReassign = page.waitForResponse((r) => r.url().includes('/api/bookings/shift') && r.ok());
      await page.locator('.toast-action-btn').last().click();
      await undoReassign;
      await expect(
        page.locator(`.booking-cell[data-resource="${state.resourceId}"][data-date="${monday}"] .booking-block[data-booking-id="${bkAId}"]`)
      ).toBeVisible();

      // 5. Team collapse & expand
      const teamRow = page.locator('tr.team-divider[data-team="交互测试组"]');
      await expect(teamRow).toBeVisible();
      await teamRow.click();
      await expect(page.locator(`.booking-cell[data-resource="${targetResId}"]`).first()).toBeHidden();
      await page.locator('tr.team-divider[data-team="交互测试组"]').click();
      await expect(page.locator(`.booking-cell[data-resource="${targetResId}"]`).first()).toBeVisible();
    } finally {
      await page.request.delete(`/api/bookings/${bkAId}`, { headers: adminHeaders }).catch(() => {});
      await page.request.delete(`/api/bookings/${bkBId}`, { headers: adminHeaders }).catch(() => {});
      await page.request.delete(`/api/resources/${targetResId}`, { headers: adminHeaders }).catch(() => {});
      await page.request.delete(`/api/projects/${projAId}`, { headers: adminHeaders }).catch(() => {});
      await page.request.delete(`/api/projects/${projBId}`, { headers: adminHeaders }).catch(() => {});
    }
  });

});
