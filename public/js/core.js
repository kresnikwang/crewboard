/* ============================================================
   core.js — Resource Guru core module
   Global state, auth, navigation, helpers, UI utilities
   ============================================================ */

// --------------- Bootstrap 5 可用性检测（阶段1）---------------
// 检测 Bootstrap 是否已成功加载，为后续阶段的组件使用提供安全入口
window.bs = (function() {
  function isAvailable() {
    return typeof window.bootstrap !== 'undefined';
  }

  function version() {
    return isAvailable() ? window.bootstrap.Tooltip.VERSION : null;
  }

  if (isAvailable()) {
    console.log('[Bootstrap] 已成功加载，版本：' + version());
  } else {
    console.warn('[Bootstrap] 未检测到 Bootstrap，请检查 CDN 引入是否正常');
  }

  return {
    isAvailable,
    version,
    // 安全获取 Bootstrap 组件实例（后续阶段使用）
    Modal: function(el, opts) {
      if (!isAvailable()) return null;
      return new window.bootstrap.Modal(el, opts);
    },
    Toast: function(el, opts) {
      if (!isAvailable()) return null;
      return new window.bootstrap.Toast(el, opts);
    },
    Tooltip: function(el, opts) {
      if (!isAvailable()) return null;
      return new window.bootstrap.Tooltip(el, opts);
    },
  };
})();

// --------------- Global State ---------------
window.state = {
  currentPage: 'schedule',
  user: null,
  enterprise: null,
  permissions: { book_others: false, manage_resources: false, view_reports: false },
  scheduleWeekStart: null,
  tsWeekStart: null,
  tsResourceId: null,
  resources: [],
  projects: [],
  clients: [],
};

// --------------- Auth Token ---------------
function getToken() {
  return localStorage.getItem('rg_token');
}

function setToken(token) {
  localStorage.setItem('rg_token', token);
}

function clearToken() {
  localStorage.removeItem('rg_token');
}

// --------------- API Helper ---------------
window.api = async function api(path, opts = {}) {
  const token = getToken();
  const headers = Object.assign({}, opts.headers || {});
  if (token) {
    headers['Authorization'] = 'Bearer ' + token;
  }
  // Tell the API the UI language so server-side messages (errors/hints) localize.
  // User-entered data (enterprise/employee info) is never translated server-side.
  headers['Accept-Language'] = (typeof getLang === 'function' ? getLang() : 'zh') === 'en' ? 'en' : 'zh-CN';
  if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(path, Object.assign({}, opts, { headers }));
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ message: res.statusText }));
    const e = new Error(errBody.message || errBody.error || res.statusText);
    e.status = res.status;
    e.code = errBody.code;
    e.body = errBody;
    throw e;
  }
  return res.json();
};

/**
 * Soft warning when booking succeeds but days exceed daily capacity.
 * Overload no longer blocks API — only leave conflicts still return 409.
 * Debounced so multi-day extend (N POSTs) shows one toast.
 */
var _overloadToastBuf = [];
var _overloadToastTimer = null;
window.toastBookingOverload = function toastBookingOverload(resultOrList) {
  var list = [];
  if (!resultOrList) return;
  if (Array.isArray(resultOrList)) {
    // either conflict array or array of API results
    if (resultOrList.length && resultOrList[0] && resultOrList[0].type === 'overload') {
      list = resultOrList;
    } else {
      resultOrList.forEach(function (r) {
        if (r && Array.isArray(r.conflicts)) list = list.concat(r.conflicts);
      });
    }
  } else if (Array.isArray(resultOrList.conflicts)) {
    list = resultOrList.conflicts;
  }
  var over = list.filter(function (c) { return c && c.type === 'overload'; });
  if (!over.length) return;
  _overloadToastBuf = _overloadToastBuf.concat(over);
  if (_overloadToastTimer) clearTimeout(_overloadToastTimer);
  _overloadToastTimer = setTimeout(function () {
    var buf = _overloadToastBuf;
    _overloadToastBuf = [];
    _overloadToastTimer = null;
    // de-dupe by date
    var byDate = {};
    buf.forEach(function (c) { if (c.date) byDate[c.date] = c; });
    var unique = Object.keys(byDate).sort().map(function (d) { return byDate[d]; });
    if (!unique.length) return;
    var isZh = !(typeof getLang === 'function' && getLang() === 'en');
    var lines = unique.slice(0, 6).map(function (c) {
      var overH = c.over_hours != null
        ? c.over_hours
        : (Math.round((Number(c.projected_hours) - Number(c.capacity)) * 10) / 10);
      if (typeof t === 'function') {
        return t('schedule.overload_line', { date: c.date || '', projected: c.projected_hours, capacity: c.capacity, over: overH });
      }
      return (c.date || '') + ': ' + c.projected_hours + 'h / ' + c.capacity + 'h (-' + overH + 'h)';
    });
    if (unique.length > 6) lines.push(typeof t === 'function' ? t('schedule.overload_more', { count: unique.length }) : '');
    var msg = (typeof t === 'function' ? t('schedule.overload_notice') : 'Over daily capacity') + (isZh ? '：' : ': ') + lines.join(isZh ? '；' : '; ');
    if (typeof toast === 'function') toast(msg, 'warning');
    else if (typeof window.showToast === 'function') window.showToast(msg, 'warning');
  }, 80);
};

/** POST/PUT booking — 409 only for leave; overload is soft-toast on success */
window.apiBookingWithConflictConfirm = async function apiBookingWithConflictConfirm(path, opts) {
  try {
    var result = await window.api(path, opts);
    window.toastBookingOverload(result);
    return result;
  } catch (err) {
    if (err.status === 409 && err.code === 'booking_conflict' && err.body) {
      var conflicts = err.body.conflicts || [];
      var lines = conflicts.slice(0, 8).map(function (c) {
        return '• ' + (c.message || c.type + ' ' + (c.date || ''));
      });
      if (conflicts.length > 8) lines.push('• ' + (typeof t === 'function' ? t('schedule.conflict_more', { count: conflicts.length }) : conflicts.length + ' items'));
      // Only leave conflicts still require confirmation + force
      var title = typeof t === 'function' ? t('schedule.conflict_force_title') : 'Conflicts with leave. Force create/update?';
      var ok = await window.confirmDialog({ title: title, body: lines.join('\n'), confirmLabel: t('schedule.conflict_force_ok') });
      if (!ok) throw err;
      var body = Object.assign({}, (opts && opts.body) || {}, { force: true });
      var forced = await window.api(path, Object.assign({}, opts, { body: body }));
      window.toastBookingOverload(forced);
      return forced;
    }
    throw err;
  }
};

// --------------- SWR-style API Cache ---------------
// Stale-While-Revalidate: return cached data instantly, then refresh in background.
// Usage: const data = await cachedApi('/api/foo?bar=1', { maxAge: 30000 });
// Call  apiCache.invalidate('/api/foo') or apiCache.invalidateAll() to bust cache.
(function () {
  var _cache = {};   // key → { data, timestamp }
  var _inflight = {}; // key → Promise (dedup concurrent requests)
  var DEFAULT_MAX_AGE = 60000; // 1 minute

  /**
   * cachedApi(url, options)
   *   options.maxAge  — ms before data is considered stale (default 60s)
   *   options.swr     — if true (default), return stale data immediately and
   *                     revalidate in background; if false, always await fresh data
   *   options.onRevalidate — callback(freshData) when background refresh completes
   */
  window.cachedApi = async function cachedApi(url, options) {
    options = options || {};
    var maxAge = options.maxAge != null ? options.maxAge : DEFAULT_MAX_AGE;
    var swr = options.swr !== false;
    var entry = _cache[url];
    var now = Date.now();

    // Fresh cache hit — return immediately
    if (entry && (now - entry.timestamp) < maxAge) {
      return entry.data;
    }

    // Stale cache hit — return stale, revalidate in background
    if (swr && entry) {
      _revalidate(url, options.onRevalidate);
      return entry.data;
    }

    // No cache — must fetch
    return _fetchAndCache(url, options.onRevalidate);
  };

  function _fetchAndCache(url, onRevalidate) {
    // Dedup: if already fetching this URL, return same promise
    if (_inflight[url]) return _inflight[url];

    var request = api(url).then(function (data) {
      // Invalidating a request cannot cancel fetch, but it must prevent an old
      // response from replacing a newer complete/partial schedule snapshot.
      if (_inflight[url] === request) {
        _cache[url] = { data: data, timestamp: Date.now() };
        delete _inflight[url];
      }
      return data;
    }).catch(function (err) {
      if (_inflight[url] === request) delete _inflight[url];
      throw err;
    });
    _inflight[url] = request;
    return request;
  }

  function _revalidate(url, onRevalidate) {
    if (_inflight[url]) return; // already revalidating
    var request = api(url).then(function (data) {
      if (_inflight[url] !== request) return;
      _cache[url] = { data: data, timestamp: Date.now() };
      delete _inflight[url];
      if (typeof onRevalidate === 'function') onRevalidate(data);
    }).catch(function () {
      if (_inflight[url] === request) delete _inflight[url];
    });
    _inflight[url] = request;
  }

  window.apiCache = {
    /** Invalidate a specific URL (exact match) */
    invalidate: function (url) { delete _cache[url]; delete _inflight[url]; },
    /** Invalidate all URLs matching a prefix — also cancels in-flight requests
     *  so that _fetchAndCache doesn't return a stale Promise after a mutation. */
    invalidatePrefix: function (prefix) {
      Object.keys(_cache).forEach(function (k) {
        if (k.indexOf(prefix) === 0) delete _cache[k];
      });
      // Also drop any in-flight requests so the next fetch gets fresh data
      Object.keys(_inflight).forEach(function (k) {
        if (k.indexOf(prefix) === 0) delete _inflight[k];
      });
    },
    /** Invalidate everything */
    invalidateAll: function () { _cache = {}; _inflight = {}; },
    /** Manually set cache for a URL (useful after mutation) */
    set: function (url, data) {
      delete _inflight[url];
      _cache[url] = { data: data, timestamp: Date.now() };
    },
    /** Check if URL is cached and fresh */
    has: function (url, maxAge) {
      var entry = _cache[url];
      if (!entry) return false;
      return (Date.now() - entry.timestamp) < (maxAge || DEFAULT_MAX_AGE);
    }
  };
})();

// --------------- SSE (Server-Sent Events) Client ---------------
// Connects to /api/sse for real-time push updates.
// On receiving an event, invalidates relevant cache and re-renders active page.
(function () {
  var _es = null;
  var _retryTimer = null;
  var _retryDelay = 1000;
  var MAX_RETRY = 30000;

  function connect() {
    var token = getToken();
    if (!token) return;
    if (_es) { _es.close(); _es = null; }

    _es = new EventSource('/api/sse?token=' + encodeURIComponent(token));

    _es.onopen = function () {
      _retryDelay = 1000; // reset on successful connect
    };

    _es.addEventListener('schedule-change', function (e) {
      // Invalidate schedule-related caches
      apiCache.invalidatePrefix('/api/schedule-data');
      apiCache.invalidatePrefix('/api/bookings');
      apiCache.invalidatePrefix('/api/resources');

      // Debounce re-render: multi-user / multi-tenant SSE bursts would otherwise
      // force full schedule DOM rebuilds back-to-back.
      var change;
      try { change = JSON.parse(e.data); } catch (_) { change = {}; }
      var page = window.state.currentPage;
      if (page === 'schedule' && typeof window.scheduleLoadSchedule === 'function') {
        window.scheduleLoadSchedule({ delay: 280, resourceIds: change.resource_ids });
      } else if (page === 'schedule' && typeof window.loadSchedule === 'function') {
        window.loadSchedule();
      } else if (page === 'timesheets' && typeof window.loadTimesheets === 'function') {
        window.loadTimesheets();
      } else if (page === 'reports' && typeof window.loadReports === 'function') {
        window.loadReports();
      }
    });

    _es.addEventListener('resource-change', function () {
      // Pickers prefer state.resources over the API cache; discard both snapshots.
      state.resources = [];
      apiCache.invalidatePrefix('/api/resources');
      apiCache.invalidatePrefix('/api/schedule-data');
      if (window.state.currentPage === 'resources' && typeof window.loadResources === 'function') {
        window.loadResources();
      } else if (window.state.currentPage === 'timesheets' && typeof window.loadTimesheets === 'function') {
        window.loadTimesheets();
      } else if (window.state.currentPage === 'schedule' && typeof window.scheduleLoadSchedule === 'function') {
        window.scheduleLoadSchedule({ delay: 280 });
      }
    });

    _es.addEventListener('project-change', function () {
      apiCache.invalidatePrefix('/api/projects');
      apiCache.invalidatePrefix('/api/schedule-data');
      if (window.state.currentPage === 'projects' && typeof window.loadProjects === 'function') {
        window.loadProjects();
      } else if (window.state.currentPage === 'schedule' && typeof window.scheduleLoadSchedule === 'function') {
        window.scheduleLoadSchedule({ delay: 280 });
      }
    });

    _es.onerror = function () {
      _es.close();
      _es = null;
      // Exponential backoff reconnect
      if (_retryTimer) clearTimeout(_retryTimer);
      _retryTimer = setTimeout(function () {
        _retryDelay = Math.min(_retryDelay * 2, MAX_RETRY);
        connect();
      }, _retryDelay);
    };
  }

  function disconnect() {
    if (_retryTimer) { clearTimeout(_retryTimer); _retryTimer = null; }
    if (_es) { _es.close(); _es = null; }
  }

  window.sseConnect = connect;
  window.sseDisconnect = disconnect;
})();

// --------------- Date Helpers ---------------
function getMonday(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  date.setDate(diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

function fmt(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

function addDays(date, n) {
  const result = new Date(date);
  result.setDate(result.getDate() + n);
  return result;
}

function weekDates(monday) {
  const dates = [];
  for (let i = 0; i < 7; i++) {
    dates.push(addDays(monday, i));
  }
  return dates;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_NAMES_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function shortDay(date) {
  // Language-aware weekday abbreviation (used by schedule week view & timesheets)
  if (typeof getLang === 'function' && getLang() === 'zh') {
    if (typeof t === 'function') {
      var parts = String(t('schedule.weekdays_sun_first')).split(',');
      if (parts.length === 7) return parts[date.getDay()];
    }
    return DAY_NAMES_ZH[date.getDay()];
  }
  return DAY_NAMES[date.getDay()];
}

/** Jan / 1月, in the current language. */
function shortMonth(date) {
  var isEn = typeof getLang === 'function' && getLang() === 'en';
  return isEn ? MONTH_NAMES[date.getMonth()] : (date.getMonth() + 1) + t('common.month');
}

function fmtDate(date) {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return m + '/' + d;
}

/**
 * Language-aware date range label for page headers.
 * zh: 7月20日 - 26日 / 6月29日 - 7月5日 / 2027年1月4日 - 10日 / 2026年12月28日 - 2027年1月3日
 * en: Jul 20 - 26   / Jun 29 - Jul 5   / Jan 4 - 10, 2027   / Dec 28, 2026 - Jan 3, 2027
 */
function fmtRange(s, e) {
  var sMonth = s.getMonth() + 1, eMonth = e.getMonth() + 1;
  var sYear = s.getFullYear(), eYear = e.getFullYear();
  var currentYear = new Date().getFullYear();
  var showYear = (sYear !== currentYear || eYear !== currentYear);
  var isEn = typeof getLang === 'function' && getLang() === 'en';
  if (isEn) {
    var a = shortMonth(s) + ' ' + s.getDate();
    var b = (sMonth !== eMonth || sYear !== eYear ? shortMonth(e) + ' ' : '') + e.getDate();
    if (sYear !== eYear) return a + ', ' + sYear + ' - ' + b + ', ' + eYear;
    if (showYear) return a + ' - ' + b + ', ' + eYear;
    return a + ' - ' + b;
  }
  var from = (showYear ? sYear + t('common.year') : '') + shortMonth(s) + s.getDate() + t('common.day');
  var to = (sYear !== eYear ? eYear + t('common.year') : '') +
    (sMonth !== eMonth || sYear !== eYear ? shortMonth(e) : '') + e.getDate() + t('common.day');
  return from + ' - ' + to;
}

function isToday(date) {
  const now = new Date();
  return fmt(date) === fmt(now);
}

function isWeekend(date) {
  const day = date.getDay();
  return day === 0 || day === 6;
}

window.getMonday = getMonday;
window.fmt = fmt;
window.addDays = addDays;
window.weekDates = weekDates;
window.shortDay = shortDay;
window.shortMonth = shortMonth;
window.fmtDate = fmtDate;
window.fmtRange = fmtRange;
window.isToday = isToday;
window.isWeekend = isWeekend;

/** Localized system-role label (admin/manager/basic are system UI terms, not user-entered data) */
window.roleLabel = function roleLabel(role) {
  var map = { admin: 'manage.admin', manager: 'manage.manager', basic: 'manage.basic_user', owner: 'manage.admin', member: 'manage.basic_user' };
  if (typeof t === 'function' && map[role]) return t(map[role]);
  return role || '';
};

// --------------- Toast Notification (支持操作按钮、悬停/聚焦暂停与可访问性) ---------------
// 兼容 window.toast(msg, type, opts)
// type: 'success' | 'error' | 'info' | 'warning'
// opts: { actionLabel?: string, actionHint?: string, onAction?: () => void, duration?: number }
(function () {
  var container = null;

  function getContainer() {
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container position-fixed bottom-0 end-0 p-3';
      container.setAttribute('role', 'region');
      container.setAttribute('aria-label', 'Notifications');
      container.style.zIndex = '9999';
      document.body.appendChild(container);
    }
    return container;
  }

  var TYPE_MAP = {
    success: { icon: '✓', label: 'Success' },
    error:   { icon: '✕', label: 'Error' },
    info:    { icon: 'i', label: 'Info' },
    warning: { icon: '!', label: 'Warning' }
  };

  window.toast = function toast(msg, type, opts) {
    type = type || 'success';
    opts = (opts && typeof opts === 'object') ? opts : {};
    var meta = TYPE_MAP[type] || TYPE_MAP.success;
    var hasAction = typeof opts.onAction === 'function' && !!opts.actionLabel;
    var duration = typeof opts.duration === 'number'
      ? opts.duration
      : (hasAction ? 6000 : (type === 'error' ? 4000 : 2800));

    var el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    el.setAttribute('aria-atomic', 'true');
    el.style.setProperty('--toast-duration', duration + 'ms');

    var body = document.createElement('div');
    body.className = 'toast-body d-flex align-items-center gap-2';

    var iconEl = document.createElement('span');
    iconEl.className = 'toast-icon';
    iconEl.setAttribute('aria-hidden', 'true');
    iconEl.textContent = meta.icon;
    body.appendChild(iconEl);

    var msgEl = document.createElement('span');
    msgEl.className = 'toast-msg';
    var msgText = msg == null ? '' : String(msg);
    msgEl.textContent = msgText;
    body.appendChild(msgEl);

    var dismissed = false;
    var timer = null;
    var remaining = duration;
    var startedAt = Date.now();
    var paused = false;

    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      if (timer) { clearTimeout(timer); timer = null; }
      var wasFocused = el.contains(document.activeElement);
      var sibling = el.nextElementSibling || el.previousElementSibling;
      el.classList.remove('show');
      el.classList.add('hiding');
      if (wasFocused && sibling) {
        var nextBtn = sibling.querySelector('button');
        if (nextBtn) nextBtn.focus();
      }
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 280);
    }

    function scheduleDismiss() {
      if (dismissed || paused || remaining <= 0) return;
      startedAt = Date.now();
      timer = setTimeout(dismiss, remaining);
    }

    function pauseTimer() {
      if (dismissed || paused) return;
      paused = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      remaining = Math.max(400, remaining - (Date.now() - startedAt));
    }

    function resumeTimer() {
      if (dismissed || !paused) return;
      paused = false;
      scheduleDismiss();
    }

    if (hasAction) {
      var actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'toast-action-btn';
      actionBtn.textContent = String(opts.actionLabel);
      if (opts.actionHint) {
        var kbd = document.createElement('kbd');
        kbd.textContent = String(opts.actionHint);
        actionBtn.appendChild(kbd);
      }
      actionBtn.addEventListener('click', function () {
        actionBtn.disabled = true;
        dismiss();
        try { opts.onAction(); } catch (err) { console.error('[toast action]', err); }
      });
      body.appendChild(actionBtn);

      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'toast-dismiss-btn';
      closeBtn.setAttribute('aria-label', typeof window.t === 'function' ? window.t('common.close') : 'Close');
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', dismiss);
      body.appendChild(closeBtn);
    }

    el.appendChild(body);

    if (hasAction) {
      var progress = document.createElement('div');
      progress.className = 'toast-progress';
      progress.setAttribute('aria-hidden', 'true');
      el.appendChild(progress);
    }

    el.addEventListener('mouseenter', pauseTimer);
    el.addEventListener('mouseleave', resumeTimer);
    el.addEventListener('focusin', pauseTimer);
    el.addEventListener('focusout', function (e) {
      if (!el.contains(e.relatedTarget)) resumeTimer();
    });

    var c = getContainer();
    c.appendChild(el);

    if (typeof document.ariaNotify === 'function') {
      try {
        document.ariaNotify(hasAction ? (msgText + ' Actions available') : msgText, {
          priority: type === 'error' ? 'high' : 'normal'
        });
      } catch (_) {}
    }

    requestAnimationFrame(function () {
      el.classList.add('show');
    });
    scheduleDismiss();

    return { dismiss: dismiss, element: el };
  };
})();

// --------------- Form feedback and searchable pickers ---------------
window.clearFieldError = function clearFieldError(field) {
  if (typeof field === 'string') field = document.getElementById(field);
  if (!field) return;
  var errorId = field.id + '-error';
  var error = document.getElementById(errorId);
  if (error) error.remove();
  field.removeAttribute('aria-invalid');
  var descriptions = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (id) { return id && id !== errorId; });
  if (descriptions.length) field.setAttribute('aria-describedby', descriptions.join(' '));
  else field.removeAttribute('aria-describedby');
};

window.setFieldError = function setFieldError(field, message) {
  if (typeof field === 'string') field = document.getElementById(field);
  if (!field) return;
  window.clearFieldError(field);
  var error = document.createElement('p');
  error.id = field.id + '-error';
  error.className = 'field-error';
  error.setAttribute('role', 'alert');
  error.textContent = message;
  (field.closest('.ms-picker, .input-with-icon') || field).insertAdjacentElement('afterend', error);
  field.setAttribute('aria-invalid', 'true');
  field.setAttribute('aria-describedby', ((field.getAttribute('aria-describedby') || '') + ' ' + error.id).trim());
};

window.validateFields = function validateFields(checks) {
  var firstInvalid = null;
  checks.forEach(function (check) {
    var field = document.getElementById(check.id);
    if (!field) return;
    window.clearFieldError(field);
    if (!check.valid) {
      window.setFieldError(field, check.message);
      if (!firstInvalid) firstInvalid = field;
    }
  });
  if (firstInvalid) firstInvalid.focus();
  return !firstInvalid;
};

window.initAccessiblePicker = function initAccessiblePicker(picker, label, multiple) {
  var input = picker.querySelector('.ms-search');
  var dropdown = picker.querySelector('.ms-dropdown');
  if (!input || !dropdown) return;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-label', label);
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', dropdown.id);
  dropdown.setAttribute('role', 'listbox');
  dropdown.setAttribute('aria-label', label);
  if (multiple) dropdown.setAttribute('aria-multiselectable', 'true');
  var active = null;
  var options = Array.from(dropdown.querySelectorAll('.ms-option'));
  options.forEach(function (option, index) {
    option.id = dropdown.id + '-option-' + index;
    option.setAttribute('role', 'option');
  });
  // Keep focus on the combobox until the option's click selects its value.
  dropdown.addEventListener('mousedown', function (event) { event.preventDefault(); });
  function setActive(option) {
    if (active) active.classList.remove('keyboard-active');
    active = option;
    if (active) {
      active.classList.add('keyboard-active');
      input.setAttribute('aria-activedescendant', active.id);
      active.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }
  function sync() {
    var open = dropdown.classList.contains('open');
    input.setAttribute('aria-expanded', open ? 'true' : 'false');
    options.forEach(function (option) {
      var selected = option.classList.contains('selected') ? 'true' : 'false';
      if (option.getAttribute('aria-selected') !== selected) option.setAttribute('aria-selected', selected);
    });
    if (!open || (active && active.style.display === 'none')) setActive(null);
  }
  input.addEventListener('keydown', function (event) {
    if (event.isComposing || input._crewComposing || event.keyCode === 229) return;
    var visible = options.filter(function (option) { return option.style.display !== 'none'; });
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      dropdown.classList.add('open');
      var index = visible.indexOf(active);
      index = event.key === 'ArrowDown' ? (index + 1) % visible.length : (index <= 0 ? visible.length - 1 : index - 1);
      setActive(visible[index] || null);
    } else if (event.key === 'Enter' && dropdown.classList.contains('open')) {
      event.preventDefault();
      if (active) { active.click(); window.clearFieldError(input); }
    } else if (event.key === 'Escape' && dropdown.classList.contains('open')) {
      event.preventDefault();
      event.stopPropagation();
      dropdown.classList.remove('open');
    } else if (event.key === 'Tab') {
      dropdown.classList.remove('open');
    }
    sync();
  });
  picker.addEventListener('focusout', function (event) {
    if (!picker.contains(event.relatedTarget)) { dropdown.classList.remove('open'); sync(); }
  });
  picker.addEventListener('click', function (event) {
    if (event.target.closest('.ms-option, .ms-chip-remove')) window.clearFieldError(input);
  });
  var observer = new MutationObserver(sync);
  observer.observe(dropdown, { attributes: true, subtree: true, attributeFilter: ['class', 'style'] });
  document.getElementById('modal-overlay').addEventListener('hidden.bs.modal', function () { observer.disconnect(); }, { once: true });
  sync();
};

document.addEventListener('input', function (event) {
  if (event.target.getAttribute('aria-invalid') === 'true') window.clearFieldError(event.target);
});
document.addEventListener('click', function (event) {
  document.querySelectorAll('.ms-picker').forEach(function (picker) {
    if (!picker.contains(event.target)) {
      var dropdown = picker.querySelector('.ms-dropdown');
      if (dropdown) dropdown.classList.remove('open');
    }
  });
});

// --------------- Modal (Bootstrap 5 实现) ---------------
// 全局单例：在页面生命周期内复用同一个 Bootstrap Modal 实例
var _bsModalInstance = null;
// Bootstrap ignores show()/hide() while the dialog is still fading. Track what
// was last asked for and settle it once the running transition ends; otherwise
// closing during the fade-in leaves an empty dialog open over the page.
var _modalWanted = false;
var _modalPhase = 'closed'; // closed | opening | open | closing
var _triggerElement = null; // 记录触发弹窗的元素，关闭时恢复，防止 aria-hidden 的后代保留焦点产生可访问性问题

function _restoreFocus() {
  if (_triggerElement && typeof _triggerElement.focus === 'function') {
    // Saving redraws the schedule row the dialog was opened from: use its replacement
    var target = _triggerElement.isConnected ? _triggerElement
      : document.querySelector('[role="grid"] [tabindex="0"]');
    try {
      if (target) target.focus();
    } catch (e) {}
    _triggerElement = null;
  } else {
    // Only drop focus that is still inside the dialog; focus already returned
    // to the page must stay where it is.
    var overlay = document.getElementById('modal-overlay');
    if (overlay && overlay.contains(document.activeElement)) {
      try {
        document.activeElement.blur();
      } catch (e) {}
    }
  }
}

function _clearModalContent() {
  var body = document.getElementById('modal-body');
  var footer = document.getElementById('modal-footer');
  if (body) body.innerHTML = '';
  if (footer) footer.innerHTML = '';
}

function _getModalInstance() {
  var el = document.getElementById('modal-overlay');
  if (!el) return null;
  if (window.bs && window.bs.isAvailable()) {
    // 获取已有实例或创建新实例
    _bsModalInstance = window.bootstrap.Modal.getOrCreateInstance(el, {
      backdrop: true,
      keyboard: true,
      focus: true
    });
    return _bsModalInstance;
  }
  return null;
}

window.showModal = function showModal(title, bodyHtml, footerHtml) {
  if (!_modalWanted) _triggerElement = document.activeElement; // 记录焦点
  _modalWanted = true;

  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml || '';
  document.getElementById('modal-footer').innerHTML = footerHtml || '';
  document.querySelectorAll('#modal-body input:not([type="hidden"]), #modal-body select, #modal-body textarea').forEach(function (field) {
    if (field.getAttribute('aria-label') || (field.labels && field.labels.length)) return;
    var group = field.closest('.bk-field-body, .form-group');
    var label = group && group.querySelector('.bk-field-label, label');
    if (label) field.setAttribute('aria-label', label.textContent.trim());
  });

  var instance = _getModalInstance();
  if (instance) {
    instance.show();
  } else {
    // 降级处理：若 Bootstrap 未加载，回退到旧实现
    var overlay = document.getElementById('modal-overlay');
    if (overlay) {
      overlay.style.display = 'flex';
      overlay.classList.add('show');
    }
  }
};

window.closeModal = function closeModal() {
  _modalWanted = false;
  var instance = _getModalInstance();
  if (instance) {
    // While opening, hide() would be ignored: 'shown.bs.modal' closes it instead.
    if (_modalPhase !== 'opening') {
      instance.hide();
    }
  } else {
    var overlay = document.getElementById('modal-overlay');
    if (overlay) {
      overlay.style.display = 'none';
      overlay.classList.remove('show');
    }
    _restoreFocus();
    _clearModalContent();
  }

  // Clear any drag-selection highlights left on the schedule grid
  if (typeof window._clearDragHighlight === 'function') {
    window._clearDragHighlight();
  }
  // Clear multi-day edit span context (schedule module)
  if (typeof window._clearEditSpanContext === 'function') {
    window._clearEditSpanContext();
  }
};

// --------------- Confirm dialog (instead of window.confirm) ---------------
// A native <dialog>: the browser makes the page inert, keeps focus inside, closes
// on Esc and gives focus back. Questions raised at the same time wait their turn.
var _confirmQueue = Promise.resolve();

/**
 * Ask a yes/no question. Resolves to true only when the confirm button is used.
 * @param {{title: string, body?: string, confirmLabel: string, danger?: boolean}} opts
 *   danger: for things that cannot be taken back; Enter then lands on Cancel
 */
window.confirmDialog = function confirmDialog(opts) {
  var answer = _confirmQueue.then(function () { return _askConfirm(opts); });
  _confirmQueue = answer.catch(function () {});
  return answer;
};

function _askConfirm(opts) {
  return new Promise(function (resolve) {
    var dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog';
    dialog.setAttribute('aria-labelledby', 'confirm-title');
    dialog.innerHTML = '<form method="dialog"><h1 id="confirm-title"></h1><p id="confirm-text"></p>' +
      '<div class="confirm-actions"><button class="btn btn-outline" value="cancel"></button><button class="btn" value="ok"></button></div></form>';
    dialog.querySelector('h1').textContent = opts.title;
    var text = dialog.querySelector('p');
    if (opts.body) {
      text.textContent = opts.body;
      dialog.setAttribute('aria-describedby', 'confirm-text');
    } else {
      text.remove();
    }
    var cancel = dialog.querySelector('[value="cancel"]');
    var ok = dialog.querySelector('[value="ok"]');
    cancel.textContent = t('common.cancel');
    ok.textContent = opts.confirmLabel;
    ok.classList.add(opts.danger ? 'btn-danger' : 'btn-primary');
    (opts.danger ? cancel : ok).autofocus = true;

    // Over an edit window, live inside it: Bootstrap pulls focus back otherwise.
    // Keys stay in here, or Esc would close that window as well.
    var overlay = document.getElementById('modal-overlay');
    (overlay && overlay.classList.contains('show') ? overlay : document.body).appendChild(dialog);
    dialog.addEventListener('keydown', function (e) { e.stopPropagation(); });
    dialog.addEventListener('close', function () {
      var confirmed = dialog.returnValue === 'ok';
      dialog.remove();
      resolve(confirmed);
    }, { once: true });
    dialog.showModal();
  });
}

// 监听 Bootstrap Modal 的 hidden 事件，确保内容清空在动画结束后执行
document.addEventListener('DOMContentLoaded', function() {
  var el = document.getElementById('modal-overlay');
  if (el) {
    el.addEventListener('show.bs.modal', function() { _modalPhase = 'opening'; });
    el.addEventListener('shown.bs.modal', function() {
      _modalPhase = 'open';
      if (!_modalWanted) window.closeModal();
    });
    el.addEventListener('hide.bs.modal', function() {
      _modalPhase = 'closing';
      _modalWanted = false; // also reached through Esc, backdrop and the × button
      // Give focus back once Bootstrap lets go of it, not after the fade-out:
      // keys pressed in between would go to the page instead
      setTimeout(_restoreFocus);
    });
    el.addEventListener('hidden.bs.modal', function() {
      _modalPhase = 'closed';
      if (_modalWanted) {
        // showModal() ran during the fade-out: its content is already in place
        _getModalInstance().show();
        return;
      }
      _restoreFocus(); // 确保手动通过 Esc、点击外部关闭也恢复焦点
      _clearModalContent();
      if (typeof window._clearDragHighlight === 'function') {
        window._clearDragHighlight();
      }
      // 安全废除：确保没有残留的 backdrop 元素阻碍点击
      // Bootstrap 正常情况下会自动清除，这里仅作保险
      document.querySelectorAll('.modal-backdrop').forEach(function(el) {
        el.remove();
      });
      // 确保 body 上的 modal-open 类被移除
      document.body.classList.remove('modal-open');
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
    });
  }
});

// --------------- Auth View Switching ---------------
function showAuthView(view) {
  document.getElementById('view-login').classList.toggle('active', view === 'login');
  document.getElementById('view-register').classList.toggle('active', view === 'register');
  var firstLogin = document.getElementById('view-first-login');
  if (firstLogin) firstLogin.classList.toggle('active', view === 'first-login');
  var forgotPw = document.getElementById('view-forgot-password');
  if (forgotPw) forgotPw.classList.toggle('active', view === 'forgot-password');
  var resetPw = document.getElementById('view-reset-password');
  if (resetPw) resetPw.classList.toggle('active', view === 'reset-password');
  // Clear errors on switch
  var errLogin = document.getElementById('auth-error-login');
  var errReg = document.getElementById('auth-error-register');
  var errFirst = document.getElementById('auth-error-first-login');
  var errForgot = document.getElementById('auth-error-forgot');
  var errReset = document.getElementById('auth-error-reset');
  var successForgot = document.getElementById('auth-success-forgot');
  document.querySelectorAll('#auth-page [aria-invalid="true"]').forEach(window.clearFieldError);
  if (errLogin) errLogin.textContent = '';
  if (errReg) errReg.textContent = '';
  if (errFirst) errFirst.textContent = '';
  if (errForgot) errForgot.textContent = '';
  if (errReset) errReset.textContent = '';
  if (successForgot) { successForgot.textContent = ''; successForgot.style.display = 'none'; }
}

function initAuthSwitchLinks() {
  var toReg = document.getElementById('link-to-register');
  var toLogin = document.getElementById('link-to-login');
  if (toReg) {
    toReg.addEventListener('click', function (e) {
      e.preventDefault();
      showAuthView('register');
    });
  }
  if (toLogin) {
    toLogin.addEventListener('click', function (e) {
      e.preventDefault();
      showAuthView('login');
    });
  }
  // Forgot password links
  var forgotLink = document.getElementById('link-forgot-password');
  if (forgotLink) {
    forgotLink.addEventListener('click', function (e) {
      e.preventDefault();
      showAuthView('forgot-password');
    });
  }
  var forgotToLogin = document.getElementById('link-forgot-to-login');
  if (forgotToLogin) {
    forgotToLogin.addEventListener('click', function (e) {
      e.preventDefault();
      showAuthView('login');
    });
  }
  var resetToLogin = document.getElementById('link-reset-to-login');
  if (resetToLogin) {
    resetToLogin.addEventListener('click', function (e) {
      e.preventDefault();
      window.location.hash = '';
      showAuthView('login');
    });
  }
}

// --------------- Login / Register Handlers ---------------
function showAuthError(msg, view) {
  var idMap = {
    login: 'auth-error-login',
    register: 'auth-error-register',
    'first-login': 'auth-error-first-login',
    forgot: 'auth-error-forgot',
    reset: 'auth-error-reset'
  };
  var id = idMap[view] || 'auth-error-login';
  var el = document.getElementById(id);
  if (el) { el.setAttribute('role', 'alert'); el.textContent = msg; }
}

function initLoginHandler() {
  var form = document.getElementById('form-login');
  var button = document.getElementById('btn-login');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    showAuthError('', 'login');
    const account = document.getElementById('login-account').value.trim();
    const password = document.getElementById('login-password').value;
    if (!window.validateFields([
      { id: 'login-account', valid: !!account, message: t('auth.login_id_placeholder') },
      { id: 'login-password', valid: !!password, message: t('auth.login_pwd_placeholder') }
    ])) return;
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    button.textContent = t('common.loading');
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: { account, password },
      });
      setToken(data.token);
      window.state.user = data.user;
      window.state.enterprise = data.enterprise;

      // Arrived via invite link (#register?invite=...) and account has no
      // enterprise yet → accept the invitation right after login.
      if (data.user && !data.user.enterprise_id &&
          window.location.hash.indexOf('#register') === 0) {
        var invMatch = window.location.hash.match(/invite=([^&]+)/);
        if (invMatch) {
          try {
            var acc = await api('/api/auth/invitations/accept', {
              method: 'POST',
              body: { token: invMatch[1] },
            });
            var me = await api('/api/auth/me');
            window.state.user = me.user;
            window.state.enterprise = me.enterprise;
            window.location.hash = '';
            if (window.toast) window.toast(t('enterprise.invite_accepted') + (acc.enterprise_name ? '「' + acc.enterprise_name + '」' : ''));
          } catch (_) { /* invite invalid or email mismatch — continue normal login */ }
        }
      }

      if (window.state.user && window.state.user.must_change_password) {
        showFirstLoginView(window.state.user);
      } else {
        enterApp();
      }
    } catch (err) {
      showAuthError(err.message || t('auth.err_login_failed'), 'login');
      document.getElementById('auth-error-login').focus();
    } finally {
      button.disabled = false;
      form.removeAttribute('aria-busy');
      button.textContent = t('auth.login_btn');
    }
  });
}

function initRegisterHandler() {
  document.getElementById('btn-register').addEventListener('click', async () => {
    showAuthError('', 'register');
    const name = document.getElementById('reg-name').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;
    if (!name || !password) {
      showAuthError(t('auth.err_empty_register'), 'register');
      return;
    }
    if (!phone && !email) {
      showAuthError(t('auth.err_need_contact'), 'register');
      return;
    }
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: { phone, email, password, name },
      });
      setToken(data.token);
      window.state.user = data.user;
      window.state.enterprise = data.enterprise;
      enterApp();
    } catch (err) {
      showAuthError(err.message || t('auth.err_register_failed'), 'register');
    }
  });
}

function initLogoutHandler() {
  document.getElementById('btn-logout').addEventListener('click', async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch (_) {
      // ignore errors on logout
    }
    if (typeof window.sseDisconnect === 'function') window.sseDisconnect();
    apiCache.invalidateAll();
    clearToken();
    window.state.user = null;
    window.state.enterprise = null;
    document.getElementById('main-app').style.display = 'none';
    document.getElementById('auth-page').style.display = 'flex';
  });
}

function initSidebarUserMenu() {
  var userInfo = document.getElementById('user-info');
  var dropdown = document.getElementById('sidebar-dropdown');
  var accountBtn = document.getElementById('btn-account');
  if (!userInfo || !dropdown) return;

  userInfo.addEventListener('click', function (e) {
    e.stopPropagation();
    dropdown.classList.toggle('open');
    userInfo.setAttribute('aria-expanded', dropdown.classList.contains('open') ? 'true' : 'false');
  });
  userInfo.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); userInfo.click(); }
    if (event.key === 'Escape') { dropdown.classList.remove('open'); userInfo.setAttribute('aria-expanded', 'false'); }
  });
  dropdown.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') { dropdown.classList.remove('open'); userInfo.setAttribute('aria-expanded', 'false'); userInfo.focus(); }
  });

  if (accountBtn) {
    accountBtn.addEventListener('click', function () {
      dropdown.classList.remove('open');
      userInfo.setAttribute('aria-expanded', 'false');
      window.loadPage('account');
    });
  }

  // Close dropdown on outside click
  document.addEventListener('click', function () {
    dropdown.classList.remove('open');
    userInfo.setAttribute('aria-expanded', 'false');
  });
  dropdown.addEventListener('click', function (e) {
    e.stopPropagation();
  });
}

// --------------- Session Restore ---------------
async function restoreSession() {
  const token = getToken();
  if (!token) return;

  // Show app immediately if we have a token — avoid login page flash
  document.getElementById('auth-page').style.display = 'none';
  document.getElementById('main-app').style.display = 'flex';

  // Remove the temporary style tag so standard display rules take effect
  var preStyle = document.getElementById('pre-auth-style');
  if (preStyle) preStyle.remove();

  try {
    const data = await api('/api/auth/me');
    window.state.user = data.user;
    window.state.enterprise = data.enterprise;
    if (data.user && data.user.must_change_password) {
      // Show auth page and first-login view
      document.getElementById('main-app').style.display = 'none';
      document.getElementById('auth-page').style.display = 'flex';
      showFirstLoginView(data.user);
    } else {
      enterApp();
    }
  } catch (_) {
    clearToken();
    // Token invalid — show login
    document.getElementById('main-app').style.display = 'none';
    document.getElementById('auth-page').style.display = 'flex';
  }
}

// --------------- Navigation ---------------
const PAGE_LOADERS = {
  schedule:   () => window.loadSchedule   && window.loadSchedule(),
  timesheets: () => window.loadTimesheets && window.loadTimesheets(),
  reports:    () => window.loadReports    && window.loadReports(),
  resources:  () => window.loadResources  && window.loadResources(),
  projects:   () => window.loadProjects   && window.loadProjects(),
  enterprise: () => window.loadEnterprise && window.loadEnterprise(),
  account:    () => window.loadAccount    && window.loadAccount(),
};

function parseRouteDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  var parts = value.split('-').map(Number);
  var date = new Date(parts[0], parts[1] - 1, parts[2]);
  return fmt(date) === value ? date : null;
}

function readPageRoute() {
  var parts = location.hash.slice(1).split('?');
  if (!Object.prototype.hasOwnProperty.call(PAGE_LOADERS, parts[0])) return null;
  return { page: parts[0], params: new URLSearchParams(parts[1] || '') };
}

window.syncPageUrl = function syncPageUrl(replace) {
  var page = window.state.currentPage;
  var params = new URLSearchParams();
  if (page === 'schedule' && state.scheduleWeekStart) {
    params.set('start', fmt(state.scheduleWeekStart));
    params.set('view', state.scheduleView || 'week');
  } else if (page === 'timesheets' && state.tsWeekStart) {
    params.set('start', fmt(state.tsWeekStart));
    if (state.tsResourceId) params.set('resource', state.tsResourceId);
  } else if (page === 'reports') {
    ['start', 'end', 'type'].forEach(function (key) {
      var input = document.getElementById('report-' + key);
      if (input && input.value) params.set(key, input.value);
    });
  }
  var hash = '#' + page + (params.size ? '?' + params.toString() : '');
  if (location.hash !== hash) history[replace ? 'replaceState' : 'pushState'](null, '', hash);
};

window.loadPage = function loadPage(page, options) {
  options = options || {};
  var permissions = state.permissions || {};
  var access = { resources: permissions.manage_resources, projects: permissions.manage_projects, reports: permissions.view_reports, enterprise: !state.user?.enterprise_id || permissions.can_admin };
  if (!Object.prototype.hasOwnProperty.call(PAGE_LOADERS, page) || (Object.prototype.hasOwnProperty.call(access, page) && !access[page])) page = 'schedule';
  if (state.user && !state.user.enterprise_id) page = 'enterprise';
  var route = options.route;
  if (route && route.page === page) {
    var start = parseRouteDate(route.params.get('start'));
    if (page === 'schedule') {
      if (start) state.scheduleWeekStart = getMonday(start);
      var view = route.params.get('view');
      if (view === 'week' || view === 'month') state.scheduleView = view;
      document.querySelectorAll('.view-btn').forEach(function (button) { button.classList.toggle('active', button.dataset.view === state.scheduleView); });
    } else if (page === 'timesheets') {
      if (start) state.tsWeekStart = getMonday(start);
      var resource = Number(route.params.get('resource'));
      if (Number.isSafeInteger(resource) && resource > 0) state.tsResourceId = resource;
    } else if (page === 'reports') {
      var end = parseRouteDate(route.params.get('end'));
      if (start) document.getElementById('report-start').value = fmt(start);
      if (end) document.getElementById('report-end').value = fmt(end);
      var type = route.params.get('type');
      if (type === 'projects' || type === 'utilization') document.getElementById('report-type').value = type;
    }
  }
  window.state.currentPage = page;
  try { sessionStorage.setItem('crewboard_last_page', page); } catch(_) {}

  // Toggle active nav item
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.page === page);
    if (item.dataset.page === page) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });

  // Toggle visible page
  document.querySelectorAll('.page').forEach(p => {
    p.style.display = p.id === 'page-' + page ? 'flex' : 'none';
  });

  // Call the page loader
  const loader = PAGE_LOADERS[page];
  if (loader) loader();
  window.syncPageUrl(options.replace || options.history === false);
};

function initNavigation() {
  document.querySelectorAll('.nav-item[data-page]').forEach(item => {
    item.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      window.loadPage(item.dataset.page);
    });
  });
}

// --------------- Theme ---------------
window.applyTheme = function applyTheme(themeColor) {
  const app = document.getElementById('main-app');
  const classes = Array.from(app.classList);
  classes.forEach(cls => {
    if (cls.startsWith('theme-')) {
      app.classList.remove(cls);
    }
  });
  if (themeColor) {
    app.classList.add('theme-' + themeColor);
  }
};

// --------------- Update Header Enterprise Info ---------------
window.updateHeaderEnterpriseInfo = function updateHeaderEnterpriseInfo() {
  const enterprise = window.state.enterprise;
  if (!enterprise) return;

  function escHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Update sidebar header
  const entEl = document.getElementById('sidebar-enterprise-container');
  if (entEl) {
    const logoHtml = enterprise.logo_url
      ? '<img src="' + enterprise.logo_url + '" alt="Logo" class="enterprise-logo-preview">'
      : '<div class="enterprise-logo-placeholder">' + escHtml(enterprise.name.charAt(0)) + '</div>';
    entEl.innerHTML = logoHtml + '<div class="enterprise-name-text" title="' + escHtml(enterprise.name) + '">' + escHtml(enterprise.name) + '</div>';
  }

  // Update mobile topbar brand
  const mobileContainer = document.getElementById('mobile-logo-container');
  if (mobileContainer) {
    const logoHtml = enterprise.logo_url
      ? '<img src="' + enterprise.logo_url + '" alt="Logo" class="mobile-logo-img" style="width:24px;height:24px;border-radius:4px;object-fit:cover;">'
      : '<div class="enterprise-logo-placeholder" style="width:24px;height:24px;border-radius:4px;font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;background:var(--primary);color:#fff;border:1px solid rgba(255,255,255,0.15);">' + escHtml(enterprise.name.charAt(0)) + '</div>';
    mobileContainer.innerHTML = logoHtml + '<span class="mobile-logo-name" style="font-size:14px;font-weight:600;margin-left:8px;">' + escHtml(enterprise.name) + '</span>';
  }
};

// --------------- Enter App ---------------
async function enterApp() {
  const { user, enterprise } = window.state;

  // Hide auth, show app
  document.getElementById('auth-page').style.display = 'none';
  document.getElementById('main-app').style.display = 'flex';

  // Fetch effective permissions
  try {
    window.state.permissions = await api('/api/permissions');
  } catch (_) {
    window.state.permissions = { book_others: false, manage_resources: false, view_reports: false };
  }

  // Update sidebar user info
  if (user) {
    if (typeof window.updateSidebarUserInfo === 'function') {
      window.updateSidebarUserInfo();
    } else {
      const userInfo = document.getElementById('user-info');
      if (userInfo) {
        // user.name is user-entered; assign as text, not via innerHTML.
        userInfo.innerHTML =
          '<div class="user-name"></div>' +
          '<div class="user-role"></div>';
        const nameEl = userInfo.querySelector('.user-name');
        if (nameEl) nameEl.textContent = user.name || '';
        const roleEl = userInfo.querySelector('.user-role');
        if (roleEl) roleEl.textContent = window.roleLabel(user.role);
      }
    }
  }

  // Update sidebar and mobile header enterprise info
  if (typeof window.updateHeaderEnterpriseInfo === 'function') {
    window.updateHeaderEnterpriseInfo();
  }

  // Apply theme
  if (enterprise && enterprise.theme_color) {
    applyTheme(enterprise.theme_color);
  }

  // Update nav visibility based on permissions
  updateNavVisibility();

  // If no enterprise, show enterprise setup page
  if (!user.enterprise_id) {
    window.loadPage('enterprise');
  } else {
    var lastPage = 'schedule';
    try { lastPage = sessionStorage.getItem('crewboard_last_page') || 'schedule'; } catch(_) {}
    var route = readPageRoute();
    window.loadPage(route ? route.page : lastPage, { route: route, replace: true });
  }

  // Connect SSE for real-time updates
  if (typeof window.sseConnect === 'function') window.sseConnect();
}

// Hide nav items the user can't access
function updateNavVisibility() {
  var perms = window.state.permissions;
  // Resources (人员管理) — admin only
  var resNav = document.querySelector('.nav-item[data-page="resources"]');
  if (resNav) resNav.style.display = perms.manage_resources ? '' : 'none';
  // Projects (项目管理) — admin + manager
  var projNav = document.querySelector('.nav-item[data-page="projects"]');
  if (projNav) projNav.style.display = perms.manage_projects ? '' : 'none';
  // Reports — admin + manager
  var repNav = document.querySelector('.nav-item[data-page="reports"]');
  if (repNav) repNav.style.display = perms.view_reports ? '' : 'none';
  // Enterprise (企业管理) — admin only
  var entNav = document.querySelector('.nav-item[data-page="enterprise"]');
  if (entNav) entNav.style.display = perms.can_admin ? '' : 'none';
}

window.enterApp = enterApp;

// --------------- First Login: Force Password Change ---------------
function showFirstLoginView(user) {
  // Show auth page (in case we came from session restore)
  document.getElementById('auth-page').style.display = 'flex';
  document.getElementById('main-app').style.display = 'none';

  // Populate user greeting
  var greetEl = document.getElementById('first-login-user');
  if (greetEl && user) {
    // user.name / user.email are user-entered, so set them as text rather
    // than concatenating them into innerHTML.
    greetEl.innerHTML =
      '<div class="first-login-greeting">' +
      '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" style="vertical-align:-2px;margin-right:6px">' +
      '<circle cx="10" cy="7" r="3" stroke="currentColor" stroke-width="1.5"/>' +
      '<path d="M3 18c0-3.3 2.7-6 7-6s7 2.7 7 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
      '</svg>' +
      '<span class="first-login-greet-text">' + (getLang() === 'zh' ? '您好，' : 'Hello, ') + '</span>' +
      '<strong class="first-login-name"></strong>' +
      '<span class="first-login-email"></span>' +
      '</div>';
    var nameEl = greetEl.querySelector('.first-login-name');
    if (nameEl) nameEl.textContent = user.name || '';
    var mailEl = greetEl.querySelector('.first-login-email');
    if (mailEl) mailEl.textContent = user.email ? ' <' + user.email + '>' : '';
  }

  // Clear fields and errors
  var np = document.getElementById('first-new-password');
  var cp = document.getElementById('first-confirm-password');
  var err = document.getElementById('auth-error-first-login');
  if (np) np.value = '';
  if (cp) cp.value = '';
  if (err) err.textContent = '';

  showAuthView('first-login');
}

function initFirstLoginHandler() {
  var btn = document.getElementById('btn-first-password');
  if (!btn) return;
  btn.addEventListener('click', async function () {
    var err = document.getElementById('auth-error-first-login');
    if (err) err.textContent = '';
    var newPwd = document.getElementById('first-new-password').value;
    var confirmPwd = document.getElementById('first-confirm-password').value;
    if (!newPwd || !confirmPwd) {
      if (err) err.textContent = t('auth.err_pwd_empty');
      return;
    }
    if (newPwd.length < 6) {
      if (err) err.textContent = t('auth.err_pwd_min');
      return;
    }
    if (newPwd !== confirmPwd) {
      if (err) err.textContent = t('auth.err_pwd_mismatch');
      return;
    }
    btn.disabled = true;
    btn.textContent = t('auth.btn_setting');
    try {
      await api('/api/auth/first-password', {
        method: 'PUT',
        body: { new_password: newPwd },
      });
      // Clear must_change_password flag in local state
      if (window.state.user) window.state.user.must_change_password = 0;
      toast(t('auth.pwd_set_success'));
      enterApp();
    } catch (e) {
      if (err) err.textContent = e.message || t('auth.err_set_pwd_failed');
      btn.disabled = false;
      btn.textContent = t('auth.first_login_btn');
    }
  });
}

// --------------- Init ---------------
// --------------- Forgot Password Handler ---------------
function initForgotPasswordHandler() {
  var btn = document.getElementById('btn-forgot-password');
  if (!btn) return;
  btn.addEventListener('click', async function () {
    var errEl = document.getElementById('auth-error-forgot');
    var successEl = document.getElementById('auth-success-forgot');
    if (errEl) errEl.textContent = '';
    if (successEl) { successEl.textContent = ''; successEl.style.display = 'none'; }

    var email = document.getElementById('forgot-email').value.trim();
    if (!email) {
      if (errEl) errEl.textContent = t('auth.err_empty_email');
      return;
    }
    btn.disabled = true;
    btn.textContent = t('auth.btn_sending');
    try {
      var data = await api('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: email }
      });
      if (successEl) {
        successEl.textContent = t('auth.reset_link_sent');
        successEl.style.display = 'block';
      }
      btn.textContent = t('auth.btn_sent');
    } catch (err) {
      if (errEl) errEl.textContent = err.message || t('auth.err_send_failed');
      btn.disabled = false;
      btn.textContent = t('auth.forgot_send_btn');
    }
  });
}

// --------------- Reset Password Handler ---------------
function initResetPasswordHandler() {
  var btn = document.getElementById('btn-reset-password');
  if (!btn) return;
  btn.addEventListener('click', async function () {
    var errEl = document.getElementById('auth-error-reset');
    if (errEl) errEl.textContent = '';

    var newPw = document.getElementById('reset-new-password').value;
    var confirmPw = document.getElementById('reset-confirm-password').value;
    if (!newPw || newPw.length < 6) {
      if (errEl) errEl.textContent = t('auth.err_pwd_min');
      return;
    }
    if (newPw !== confirmPw) {
      if (errEl) errEl.textContent = t('auth.err_pwd_mismatch');
      return;
    }

    // Get token from URL hash
    var hash = window.location.hash;
    var match = hash.match(/token=([^&]+)/);
    var token = match ? match[1] : '';
    if (!token) {
      if (errEl) errEl.textContent = t('auth.err_invalid_link');
      return;
    }

    btn.disabled = true;
    btn.textContent = t('auth.btn_resetting');
    try {
      await api('/api/auth/reset-password', {
        method: 'POST',
        body: { token: token, new_password: newPw }
      });
      // Show success and redirect to login
      if (errEl) { errEl.style.color = '#10B981'; errEl.textContent = t('auth.reset_success'); }
      window.location.hash = '';
      setTimeout(function () {
        if (errEl) { errEl.style.color = ''; errEl.textContent = ''; }
        showAuthView('login');
      }, 2000);
    } catch (err) {
      if (errEl) errEl.textContent = err.message || t('auth.err_reset_failed');
      btn.disabled = false;
      btn.textContent = t('auth.reset_btn');
    }
  });
}

// --------------- Hash Route Handler ---------------
function handleHashRoute() {
  var hash = window.location.hash;
  // Handle #reset-password?token=xxx
  if (hash.indexOf('#reset-password') === 0) {
    var match = hash.match(/token=([^&]+)/);
    if (match) {
      var token = match[1];
      // Show auth page and reset view
      document.getElementById('auth-page').style.display = 'flex';
      document.getElementById('main-app').style.display = 'none';
      showAuthView('reset-password');
      // Verify token
      api('/api/auth/reset-password/' + token).then(function (data) {
        var hint = document.getElementById('reset-email-hint');
        if (hint && data.email) {
          hint.textContent = t('auth.reset_account') + data.email;
        }
      }).catch(function (err) {
        var errEl = document.getElementById('auth-error-reset');
        if (errEl) errEl.textContent = err.message || t('auth.err_link_expired');
        var btn = document.getElementById('btn-reset-password');
        if (btn) btn.disabled = true;
      });
      return true;
    }
  }
  // Handle #register?invite=xxx&email=xxx
  if (hash.indexOf('#register') === 0) {
    var inviteMatch = hash.match(/invite=([^&]+)/);
    var emailMatch = hash.match(/email=([^&]+)/);

    // Already logged in (clicked invite link while signed in) → accept directly
    if (inviteMatch && localStorage.getItem('rg_token')) {
      api('/api/auth/invitations/accept', {
        method: 'POST',
        body: { token: inviteMatch[1] }
      }).then(function (data) {
        window.location.hash = '';
        if (window.toast) window.toast(t('enterprise.invite_accepted') + (data.enterprise_name ? '「' + data.enterprise_name + '」' : ''));
        restoreSession();
      }).catch(function (err) {
        if (err && (err.code === 'already_in_enterprise' || /已属于/.test(err.message || ''))) {
          // Already in an enterprise — just enter the app
          window.location.hash = '';
          restoreSession();
        } else {
          // Expired session / invalid invite → fall back to register page
          document.getElementById('auth-page').style.display = 'flex';
          document.getElementById('main-app').style.display = 'none';
          showAuthView('register');
          if (emailMatch) {
            var ef = document.getElementById('reg-email');
            if (ef) ef.value = decodeURIComponent(emailMatch[1]);
          }
        }
      });
      return true;
    }

    document.getElementById('auth-page').style.display = 'flex';
    document.getElementById('main-app').style.display = 'none';
    showAuthView('register');
    if (emailMatch) {
      var emailField = document.getElementById('reg-email');
      if (emailField) emailField.value = decodeURIComponent(emailMatch[1]);
    }
    return true;
  }
  return false;
}

// Re-run hash routing when the hash changes while the page is already open
// (e.g. an email link opened in the same tab, or the user pastes a link).
// Only react to the special auth hashes; ignore everything else so normal
// in-app navigation is unaffected.
window.addEventListener('hashchange', function () {
  var hash = window.location.hash;
  if (hash.indexOf('#reset-password') === 0 || hash.indexOf('#register') === 0) {
    handleHashRoute();
  } else if (state.user && document.getElementById('main-app').style.display !== 'none') {
    var route = readPageRoute();
    if (route) window.loadPage(route.page, { route: route, history: false });
  }
});

// --------------- Language Toggle ---------------
document.querySelectorAll('.lang-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    setLang(btn.dataset.lang);      // persist + applyI18n() for static [data-i18n] (nav / headers)
    updateLangToggle();             // reflect active button state
    // Re-render the current page so dynamically-rendered content (feature settings,
    // enterprise/account pages, lists, grids built via t()) switches language live.
    // User-entered data (enterprise & employee info) is never translated — it is
    // re-rendered from the same source values, so switching language leaves it intact.
    try {
      var mainApp = document.getElementById('main-app');
      if (mainApp && mainApp.style.display !== 'none' &&
          window.state && window.state.currentPage &&
          typeof window.loadPage === 'function') {
        window.loadPage(window.state.currentPage);
      }
      // Re-render sidebar chrome (role badge is a localized system label)
      if (typeof window.updateSidebarUserInfo === 'function') window.updateSidebarUserInfo();
    } catch (e) { /* no-op: language is already applied to static UI */ }
  });
});
function updateLangToggle() {
  const lang = getLang();
  document.querySelectorAll('.lang-btn').forEach(b => {
    var active = b.dataset.lang === lang;
    b.classList.toggle('active', active);
    b.style.fontWeight = active ? '600' : '400';
    b.style.opacity = active ? '1' : '0.6';
    // Expose the selected state to assistive tech, not just visually.
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initAuthSwitchLinks();
  initLoginHandler();
  initRegisterHandler();
  initLogoutHandler();
  initFirstLoginHandler();
  initForgotPasswordHandler();
  initResetPasswordHandler();
  initNavigation();
  initSidebarUserMenu();

  // --------------- Mobile Sidebar (Hamburger) ---------------
  (function initMobileSidebar() {
    var sidebar    = document.getElementById('sidebar');
    var overlay    = document.getElementById('sidebar-overlay');
    var hamburger  = document.getElementById('hamburger-btn');
    var closeBtn   = document.getElementById('sidebar-close-btn');
    if (!sidebar || !overlay || !hamburger) return;

    function openSidebar() {
      sidebar.classList.add('sidebar-open');
      overlay.classList.add('sidebar-overlay-visible');
      document.body.style.overflow = 'hidden';
      hamburger.setAttribute('aria-expanded', 'true');
      document.getElementById('main-content').inert = true;
      if (closeBtn) closeBtn.focus();
    }
    function closeSidebar() {
      sidebar.classList.remove('sidebar-open');
      overlay.classList.remove('sidebar-overlay-visible');
      document.body.style.overflow = '';
      hamburger.setAttribute('aria-expanded', 'false');
      document.getElementById('main-content').inert = false;
      hamburger.focus();
    }

    hamburger.addEventListener('click', openSidebar);
    overlay.addEventListener('click', closeSidebar);
    if (closeBtn) closeBtn.addEventListener('click', closeSidebar);
    hamburger.setAttribute('aria-controls', 'sidebar');
    hamburger.setAttribute('aria-expanded', 'false');
    sidebar.addEventListener('keydown', function (event) {
      if (!sidebar.classList.contains('sidebar-open')) return;
      if (event.key === 'Escape') { event.preventDefault(); closeSidebar(); return; }
      if (event.key !== 'Tab') return;
      var controls = Array.from(sidebar.querySelectorAll('a[href], button, [tabindex="0"]')).filter(function (el) { return el.getClientRects().length && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden'; });
      var first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    window.matchMedia('(min-width: 769px)').addEventListener('change', function (event) {
      if (event.matches && sidebar.classList.contains('sidebar-open')) closeSidebar();
    });

    // Auto-close sidebar when a nav item is clicked on mobile
    document.querySelectorAll('.nav-item').forEach(function(item) {
      item.addEventListener('click', function() {
        if (window.innerWidth <= 768) closeSidebar();
      });
    });
  })();

  // Bootstrap Modal handles close button via data-bs-dismiss="modal".
  // Also add a manual click listener as a backup for robustness.
  var modalCloseBtn = document.getElementById('modal-close');
  if (modalCloseBtn) {
    modalCloseBtn.addEventListener('click', function() {
      window.closeModal();
    });
  }

  // Check hash route first (e.g. #reset-password?token=xxx)
  if (!handleHashRoute()) {
    // Attempt session restore only if no special hash route
    restoreSession();
  }

  // Apply i18n and language toggle
  updateLangToggle();
  applyI18n();
});
