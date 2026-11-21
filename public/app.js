// State and initial seed data
const STORAGE_KEY = 'activity_tracker_items';
const THEME_KEY = 'activity_tracker_theme';
const VIEW_KEY = 'activity_tracker_view';
const UPDATED_KEY = 'activity_tracker_updated_at';
const SCOPE_KEY = 'activity_tracker_scope';

const defaultActivities = [
  {
    id: 'act-1',
    title: 'Code review for team pull requests',
    category: 'Work',
    duration: 45,
    completed: true,
    createdAt: new Date(Date.now() - 3600000 * 3).toISOString()
  },
  {
    id: 'act-2',
    title: '30-minute cardio & stretch workout',
    category: 'Fitness',
    duration: 30,
    completed: false,
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString()
  },
  {
    id: 'act-3',
    title: 'Explore modern web app architecture',
    category: 'Study',
    duration: 60,
    completed: false,
    createdAt: new Date(Date.now() - 3600000 * 1).toISOString()
  }
];

const CATEGORY_COLORS = {
  Work: 'var(--cat-work)',
  Fitness: 'var(--cat-fitness)',
  Study: 'var(--cat-study)',
  Creative: 'var(--cat-creative)',
  Personal: 'var(--cat-personal)'
};

// App State
let days = {};
let history = {};
let todos = [];
let activeDate = todayKey();
let calendarCursor = new Date();
let selectedHistoryDate = todayKey();
let activityScope = localStorage.getItem(SCOPE_KEY) === 'global' ? 'global' : 'daily';
let activities = loadActivities();
let activitiesUpdatedAt = localStorage.getItem(UPDATED_KEY) || '';
let currentFilter = 'all';
let searchQuery = '';
const savedView = localStorage.getItem(VIEW_KEY);
let currentView = ['work', 'todo', 'history'].includes(savedView) ? savedView : 'tracker';
let tickerId = null;
let pushTimer = null;

// Active Timer State
let activeTimer = {
  activityId: null,
  totalSeconds: 25 * 60,
  remainingSeconds: 25 * 60,
  intervalId: null,
  isRunning: false
};

// DOM Elements
const activityForm = document.getElementById('activityForm');
const activityTitleInput = document.getElementById('activityTitle');
const activityCategoryInput = document.getElementById('activityCategory');
const activityDurationInput = document.getElementById('activityDuration');
const activityList = document.getElementById('activityList');
const emptyState = document.getElementById('emptyState');
const searchInput = document.getElementById('searchInput');
const filterChips = document.querySelectorAll('.filter-chip');
const themeToggleBtn = document.getElementById('themeToggle');
const themeIcon = document.getElementById('themeIcon');
const presetChips = document.querySelectorAll('.preset-chip');

// Stats Elements
const statTotal = document.getElementById('statTotal');
const statCompleted = document.getElementById('statCompleted');
const statTime = document.getElementById('statTime');
const statRate = document.getElementById('statRate');
const totalHoursLabel = document.getElementById('totalHoursLabel');
const distributionBar = document.getElementById('distributionBar');
const categoryLegend = document.getElementById('categoryLegend');

// Timer Elements
const timerSection = document.getElementById('timerSection');
const timerActivityTitle = document.getElementById('timerActivityTitle');
const timerDisplay = document.getElementById('timerDisplay');
const timerProgressFill = document.getElementById('timerProgressFill');
const timerStartBtn = document.getElementById('timerStartBtn');
const timerResetBtn = document.getElementById('timerResetBtn');
const timerCompleteBtn = document.getElementById('timerCompleteBtn');
const timerCloseBtn = document.getElementById('timerCloseBtn');

// Actions
const clearCompletedBtn = document.getElementById('clearCompletedBtn');
const exportBtn = document.getElementById('exportBtn');
const importFileInput = document.getElementById('importFileInput');
const viewTabs = document.querySelectorAll('.view-tab');
const trackerView = document.getElementById('trackerView');
const workView = document.getElementById('workView');
const workList = document.getElementById('workList');
const workEmpty = document.getElementById('workEmpty');
const todoView = document.getElementById('todoView');
const todoForm = document.getElementById('todoForm');
const todoTitleInput = document.getElementById('todoTitle');
const todoList = document.getElementById('todoList');
const todoEmpty = document.getElementById('todoEmpty');
const historyView = document.getElementById('historyView');
const calendarPrev = document.getElementById('calendarPrev');
const calendarNext = document.getElementById('calendarNext');
const calendarLabel = document.getElementById('calendarLabel');
const calendarGrid = document.getElementById('calendarGrid');
const historyDateLabel = document.getElementById('historyDateLabel');
const historyList = document.getElementById('historyList');
const historyEmpty = document.getElementById('historyEmpty');
const scopeSelect = document.getElementById('scopeSelect');
const formHeading = document.getElementById('formHeading');
const formNote = document.getElementById('formNote');
const formSubmitLabel = document.getElementById('formSubmitLabel');
const listHeading = document.getElementById('listHeading');
const statCompletedLabel = document.getElementById('statCompletedLabel');
const statTimeLabel = document.getElementById('statTimeLabel');
const weekSummary = document.getElementById('weekSummary');
const weekRangeLabel = document.getElementById('weekRangeLabel');

// --- Initialization ---
function init() {
  initTheme();
  setupEventListeners();
  setView(currentView);
  applyDayProgress();
  const rolled = ensureCurrentDay();
  resumeIfRunning();
  setActivityScope(activityScope);
  render();
  if (rolled) saveActivities();
  pullActivities();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkDay();
      pullActivities();
    }
  });
  setInterval(pullActivities, 15000);
  setInterval(checkDay, 30000);
}

// --- Persistence Helpers ---
function todayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isGlobal(act) {
  return act && act.scope === 'global';
}

function matchesScope(act) {
  return activityScope === 'global' ? isGlobal(act) : !isGlobal(act);
}

function scopedActivities() {
  return activities.filter(matchesScope);
}

function setActivityScope(scope) {
  activityScope = scope === 'global' ? 'global' : 'daily';
  localStorage.setItem(SCOPE_KEY, activityScope);
  if (scopeSelect) scopeSelect.value = activityScope;
  const global = activityScope === 'global';
  formHeading.textContent = global ? 'Add global activity' : 'Add daily activity';
  formNote.textContent = global
    ? 'Global activities stay in your log. Use them for a job, volunteering, or anything you track over time.'
    : 'Activities repeat every day. Checking one off records it for today, then it resets overnight.';
  formSubmitLabel.textContent = global ? '+ Add global activity' : '+ Add daily activity';
  listHeading.textContent = global ? 'Global' : 'Daily';
  statCompletedLabel.textContent = 'Done today';
  statTimeLabel.textContent = global ? 'Time logged' : 'Total Time';
  clearCompletedBtn.classList.toggle('hidden', global);
  render();
}

function logGlobalSeconds(act, seconds) {
  const amount = Math.round(Number(seconds) || 0);
  if (!isGlobal(act) || amount <= 0) return;
  if (!Array.isArray(act.sessions)) act.sessions = [];
  act.sessions.push({ date: activeDate, seconds: amount, at: new Date().toISOString() });
}

function loggedSeconds(act) {
  return (act.sessions || []).reduce((sum, session) => sum + (Number(session.seconds) || 0), 0);
}

function formatHours(totalSeconds) {
  const minutes = Math.round(Math.max(0, totalSeconds) / 60);
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return hours > 0 ? `${hours}h ${rem}m` : `${rem}m`;
}

function normalizeActivity(act) {
  return {
    id: act.id,
    title: act.title,
    category: act.category || 'Personal',
    duration: Number(act.duration) || 25,
    createdAt: act.createdAt || new Date().toISOString(),
    completed: Boolean(act.completed),
    completedAt: act.completedAt || (act.completed ? act.createdAt : null),
    remainingSeconds: act.remainingSeconds ?? null,
    running: Boolean(act.running),
    runningSince: act.runningSince || null,
    scope: act.scope === 'global' ? 'global' : 'daily',
    sessions: Array.isArray(act.sessions) ? act.sessions : [],
    overtimeSeconds: Number(act.overtimeSeconds) || 0,
    overtimeRunning: Boolean(act.overtimeRunning),
    overtimeSince: act.overtimeSince || null
  };
}

function templateOf(act) {
  return {
    id: act.id,
    title: act.title,
    category: act.category,
    duration: act.duration,
    createdAt: act.createdAt,
    scope: act.scope === 'global' ? 'global' : 'daily',
    sessions: Array.isArray(act.sessions) ? act.sessions : []
  };
}

function resetDailyProgress(act) {
  act.completed = false;
  act.completedAt = null;
  act.remainingSeconds = null;
  act.running = false;
  act.runningSince = null;
  act.overtimeSeconds = 0;
  act.overtimeRunning = false;
  act.overtimeSince = null;
}

function applyDayProgress() {
  const day = days[activeDate];
  if (!day) return;
  activities.forEach((act) => {
    const saved = day[act.id];
    if (!saved) {
      resetDailyProgress(act);
      return;
    }
    act.completed = Boolean(saved.completed);
    act.completedAt = saved.completedAt || null;
    act.remainingSeconds = saved.remainingSeconds ?? null;
    act.running = Boolean(saved.running);
    act.runningSince = saved.runningSince || null;
    act.overtimeSeconds = Number(saved.overtimeSeconds) || 0;
    act.overtimeRunning = Boolean(saved.overtimeRunning);
    act.overtimeSince = saved.overtimeSince || null;
  });
}

function snapshotActiveDay() {
  const day = {};
  activities.forEach((act) => {
    day[act.id] = {
      completed: Boolean(act.completed),
      completedAt: act.completedAt || null,
      remainingSeconds: act.remainingSeconds ?? null,
      running: Boolean(act.running),
      runningSince: act.runningSince || null,
      overtimeSeconds: Number(act.overtimeSeconds) || 0,
      overtimeRunning: Boolean(act.overtimeRunning),
      overtimeSince: act.overtimeSince || null
    };
  });
  days[activeDate] = day;
}

function rebuildHistoryForActiveDate() {
  const done = activities
    .filter((act) => act.completed)
    .map((act) => ({
      id: act.id,
      title: act.title,
      category: act.category,
      duration: act.duration,
      scope: act.scope === 'global' ? 'global' : 'daily',
      completedAt: act.completedAt || new Date().toISOString()
    }));
  if (done.length) history[activeDate] = done;
  else delete history[activeDate];
}

function ensureCurrentDay() {
  const today = todayKey();
  if (activeDate === today) {
    snapshotActiveDay();
    rebuildHistoryForActiveDate();
    return false;
  }

  activities.forEach((act) => {
    if (act.running || act.overtimeRunning) freezeActivity(act);
  });
  snapshotActiveDay();
  rebuildHistoryForActiveDate();
  activeDate = today;
  selectedHistoryDate = today;
  activities.forEach(resetDailyProgress);
  snapshotActiveDay();
  rebuildHistoryForActiveDate();
  return true;
}

function checkDay() {
  if (activeDate === todayKey()) return;
  ensureCurrentDay();
  saveActivities();
  resumeIfRunning();
  render();
}

function stateBundle() {
  return {
    activities: activities.map(templateOf),
    days,
    history,
    todos,
    activeDate
  };
}

function loadActivities() {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) return defaultActivities.map(normalizeActivity);
    const parsed = JSON.parse(data);
    if (Array.isArray(parsed)) {
      activeDate = todayKey();
      return parsed.map(normalizeActivity);
    }
    if (parsed && Array.isArray(parsed.activities)) {
      days = parsed.days && typeof parsed.days === 'object' ? parsed.days : {};
      history = parsed.history && typeof parsed.history === 'object' ? parsed.history : {};
      todos = Array.isArray(parsed.todos) ? parsed.todos : [];
      activeDate = parsed.activeDate || todayKey();
      return parsed.activities.map(normalizeActivity);
    }
  } catch (e) {
    console.error('Error loading data from localStorage', e);
  }
  return defaultActivities.map(normalizeActivity);
}

function saveActivities() {
  ensureCurrentDay();
  snapshotActiveDay();
  rebuildHistoryForActiveDate();
  activitiesUpdatedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stateBundle()));
    localStorage.setItem(UPDATED_KEY, activitiesUpdatedAt);
  } catch (e) {
    console.error('Error saving data to localStorage', e);
  }
  schedulePush();
}

function writeRemoteSnapshot(body, updatedAt) {
  activities = Array.isArray(body.activities) ? body.activities.map(normalizeActivity) : [];
  if (body.days !== null && body.days !== undefined) days = body.days;
  if (body.history !== null && body.history !== undefined) history = body.history;
  if (body.todos !== null && body.todos !== undefined) todos = body.todos;
  if (body.activeDate) activeDate = body.activeDate;
  applyDayProgress();
  ensureCurrentDay();
  activitiesUpdatedAt = updatedAt || '';
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stateBundle()));
    localStorage.setItem(UPDATED_KEY, activitiesUpdatedAt);
  } catch (e) {
    console.error('Error saving synced activities', e);
  }
}

function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushActivities, 250);
}

async function pushActivities() {
  const sentAt = activitiesUpdatedAt;
  try {
    const response = await fetch('/api/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updatedAt: sentAt, ...stateBundle() })
    });
    if (response.status === 409) {
      const body = await response.json();
      applyRemote(body);
    }
  } catch (e) {
    console.error('Could not sync activities', e);
  }
}

async function pullActivities() {
  try {
    const response = await fetch('/api/activities', { cache: 'no-store' });
    if (!response.ok) return;
    applyRemote(await response.json());
  } catch (e) {
    console.error('Could not load synced activities', e);
  }
}

function applyRemote(body) {
  if (!body || !body.synced) return;

  const hasLocalSave = Boolean(localStorage.getItem(STORAGE_KEY));
  const hasStamp = Boolean(activitiesUpdatedAt);

  if (!Array.isArray(body.activities)) {
    if (hasLocalSave) schedulePush();
    return;
  }

  const remoteAt = body.updatedAt || '';
  const remoteIsNewer = !hasStamp || (remoteAt && remoteAt > activitiesUpdatedAt);
  if (remoteAt && hasStamp && remoteAt <= activitiesUpdatedAt) return;
  if (!remoteIsNewer) return;
  if (!hasStamp && body.activities.length === 0 && hasLocalSave) {
    schedulePush();
    return;
  }
  if (!hasStamp && body.activities.length === 0) return;

  writeRemoteSnapshot(body, remoteAt);
  resumeIfRunning();
  render();
}

// --- Theme Management ---
function initTheme() {
  const savedTheme = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const activeTheme = savedTheme || (prefersDark ? 'dark' : 'light');

  setTheme(activeTheme);
}

function setTheme(theme) {
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
    themeIcon.textContent = '☀️';
  } else {
    document.documentElement.removeAttribute('data-theme');
    themeIcon.textContent = '🌙';
  }
  localStorage.setItem(THEME_KEY, theme);
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  setTheme(currentTheme === 'dark' ? 'light' : 'dark');
}

function setView(view) {
  currentView = ['work', 'todo', 'history'].includes(view) ? view : 'tracker';
  localStorage.setItem(VIEW_KEY, currentView);
  trackerView.classList.toggle('hidden', currentView !== 'tracker');
  workView.classList.toggle('hidden', currentView !== 'work');
  todoView.classList.toggle('hidden', currentView !== 'todo');
  historyView.classList.toggle('hidden', currentView !== 'history');
  viewTabs.forEach((tab) => {
    tab.classList.toggle('active', tab.getAttribute('data-view') === currentView);
  });
  if (currentView === 'history') renderCalendar();
}

// --- Web Audio Notification Beep ---
function playNotificationChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15); // A5

    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch (err) {
    console.log('Audio notification prevented', err);
  }
}

// --- Event Listeners ---
function setupEventListeners() {
  themeToggleBtn.addEventListener('click', toggleTheme);

  viewTabs.forEach((tab) => {
    tab.addEventListener('click', () => setView(tab.getAttribute('data-view')));
  });

  activityForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleAddActivity();
  });

  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value.toLowerCase().trim();
    renderActivities();
  });

  filterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      filterChips.forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      currentFilter = chip.getAttribute('data-filter');
      renderActivities();
    });
  });

  presetChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      activityDurationInput.value = chip.getAttribute('data-time');
    });
  });

  // Timer controls
  timerStartBtn.addEventListener('click', toggleTimer);
  timerResetBtn.addEventListener('click', resetTimer);
  timerCompleteBtn.addEventListener('click', completeTimerActivity);
  timerCloseBtn.addEventListener('click', closeTimer);

  // List actions
  clearCompletedBtn.addEventListener('click', handleClearCompleted);
  exportBtn.addEventListener('click', exportActivitiesJSON);
  importFileInput.addEventListener('change', importActivitiesJSON);

  todoForm.addEventListener('submit', (event) => {
    event.preventDefault();
    addTodo();
  });

  calendarPrev.addEventListener('click', () => {
    calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1);
    renderCalendar();
  });

  calendarNext.addEventListener('click', () => {
    calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1);
    renderCalendar();
  });

  scopeSelect.addEventListener('change', () => setActivityScope(scopeSelect.value));
}

// --- Activity Actions ---
function handleAddActivity() {
  const title = activityTitleInput.value.trim();
  const category = activityCategoryInput.value;
  const duration = parseInt(activityDurationInput.value, 10);

  if (!title) return;

  const newActivity = {
    id: 'act-' + Date.now(),
    title,
    category,
    duration: isNaN(duration) || duration < 1 ? 30 : duration,
    completed: false,
    completedAt: null,
    remainingSeconds: null,
    running: false,
    runningSince: null,
    scope: activityScope,
    sessions: [],
    overtimeSeconds: 0,
    overtimeRunning: false,
    overtimeSince: null,
    createdAt: new Date().toISOString()
  };

  activities.unshift(newActivity);
  saveActivities();

  // Reset form
  activityTitleInput.value = '';
  activityTitleInput.focus();

  render();
}

function toggleActivity(id) {
  const act = findActivity(id);
  if (!act) return;
  if (!act.completed && act.running) freezeActivity(act);
  act.completed = !act.completed;
  act.completedAt = act.completed ? new Date().toISOString() : null;
  saveActivities();
  render();
}

function deleteActivity(id) {
  if (activeTimer.activityId === id) {
    closeTimer();
  }
  activities = activities.filter((item) => item.id !== id);
  saveActivities();
  render();
}

function handleClearCompleted() {
  const completed = activities.filter((act) => matchesScope(act) && act.completed);
  if (completed.length === 0) return;

  if (confirm(`Reset today's progress for ${completed.length} finished activit${completed.length > 1 ? 'ies' : 'y'}?`)) {
    completed.forEach(resetDailyProgress);
    saveActivities();
    render();
  }
}

// --- Export & Import ---
function exportActivitiesJSON() {
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(stateBundle(), null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', `activities-backup-${new Date().toISOString().slice(0, 10)}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

function importActivitiesJSON(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const imported = JSON.parse(e.target.result);
      if (Array.isArray(imported)) {
        activities = imported.map(normalizeActivity);
        days = {};
        history = {};
        activeDate = todayKey();
        saveActivities();
        render();
        alert('Activities successfully imported!');
      } else if (imported && Array.isArray(imported.activities)) {
        activities = imported.activities.map(normalizeActivity);
        days = imported.days || {};
        history = imported.history || {};
        todos = Array.isArray(imported.todos) ? imported.todos : [];
        activeDate = imported.activeDate || todayKey();
        applyDayProgress();
        ensureCurrentDay();
        saveActivities();
        render();
        alert('Activities successfully imported!');
      } else {
        alert('Invalid file format. Expected a JSON list of activities.');
      }
    } catch (err) {
      alert('Could not parse JSON file: ' + err.message);
    }
    event.target.value = '';
  };
  reader.readAsText(file);
}

// --- Focus Timer Logic ---
function findActivity(id) {
  return activities.find((item) => item.id === id);
}

function totalSecondsFor(act) {
  return Math.max(1, (Number(act && act.duration) || 25) * 60);
}

function storedRemaining(act) {
  if (!act || act.remainingSeconds === null || act.remainingSeconds === undefined || act.remainingSeconds === '') {
    return null;
  }
  const stored = Number(act.remainingSeconds);
  return Number.isFinite(stored) ? stored : null;
}

function liveRemaining(act) {
  const total = totalSecondsFor(act);
  const stored = storedRemaining(act);
  const base = stored === null ? total : Math.min(total, Math.max(0, stored));
  if (!act || !act.running || !act.runningSince) return base;
  const started = Date.parse(act.runningSince);
  if (!Number.isFinite(started)) return base;
  const elapsed = Math.floor((Date.now() - started) / 1000);
  return Math.max(0, base - Math.max(0, elapsed));
}

function hasSavedProgress(act) {
  const stored = storedRemaining(act);
  return Boolean(act && act.running) || (stored !== null && stored < totalSecondsFor(act));
}

function freezeActivity(act) {
  if (!act) return;
  if (act.running && act.runningSince) {
    const started = Date.parse(act.runningSince);
    const elapsed = Number.isFinite(started) ? Math.max(0, Math.floor((Date.now() - started) / 1000)) : 0;
    logGlobalSeconds(act, elapsed);
  }
  if (act.overtimeRunning) {
    const extra = liveOvertime(act) - (Number(act.overtimeSeconds) || 0);
    act.overtimeSeconds = liveOvertime(act);
    logGlobalSeconds(act, extra);
    act.overtimeRunning = false;
    act.overtimeSince = null;
  }
  act.remainingSeconds = liveRemaining(act);
  act.running = false;
  act.runningSince = null;
  act.updatedAt = new Date().toISOString();
  if (activeTimer.activityId === act.id) {
    activeTimer.isRunning = false;
    activeTimer.remainingSeconds = act.remainingSeconds;
    activeTimer.totalSeconds = totalSecondsFor(act);
  }
}

function mirrorRunningTimer() {
  const running = activities.find((act) => act.running);
  if (!running) {
    activeTimer.isRunning = false;
    return;
  }
  activeTimer.activityId = running.id;
  activeTimer.totalSeconds = totalSecondsFor(running);
  activeTimer.remainingSeconds = liveRemaining(running);
  activeTimer.isRunning = true;
  timerActivityTitle.textContent = running.title;
}

function ensureTicker() {
  if (tickerId) return;
  tickerId = setInterval(tickActivities, 1000);
}

function stopTickerIfIdle() {
  if (activities.some((act) => act.running || act.overtimeRunning)) return;
  if (tickerId) {
    clearInterval(tickerId);
    tickerId = null;
  }
  if (activeTimer.intervalId) {
    clearInterval(activeTimer.intervalId);
    activeTimer.intervalId = null;
  }
  document.title = 'Activity Tracker';
}

function tickActivities() {
  let finishedTitle = null;
  activities.forEach((act) => {
    if (!act.running) return;
    const remaining = liveRemaining(act);
    if (remaining > 0) return;
    if (act.runningSince) {
      const started = Date.parse(act.runningSince);
      const elapsed = Number.isFinite(started) ? Math.max(0, Math.floor((Date.now() - started) / 1000)) : 0;
      logGlobalSeconds(act, elapsed);
    }
    act.remainingSeconds = 0;
    act.running = false;
    act.runningSince = null;
    act.completed = true;
    act.completedAt = new Date().toISOString();
    act.updatedAt = act.completedAt;
    finishedTitle = act.title;
  });

  mirrorRunningTimer();
  updateTimerDisplay();
  if (activities.some((act) => act.overtimeRunning)) syncWorkCards();

  if (finishedTitle) {
    saveActivities();
    playNotificationChime();
    alert(`Time is up for "${finishedTitle}"! Great job.`);
  }
  stopTickerIfIdle();
}

function resumeIfRunning() {
  let changed = false;
  activities.forEach((act) => {
    if (!act.running) return;
    if (liveRemaining(act) > 0) return;
    act.remainingSeconds = 0;
    act.running = false;
    act.runningSince = null;
    act.updatedAt = new Date().toISOString();
    changed = true;
  });
  if (changed) saveActivities();
  mirrorRunningTimer();
  if (activities.some((act) => act.running)) ensureTicker();
}

function openFocusTimer(activityId) {
  const act = findActivity(activityId);
  if (!act) return;

  activeTimer.activityId = act.id;
  activeTimer.totalSeconds = totalSecondsFor(act);
  activeTimer.remainingSeconds = liveRemaining(act);
  activeTimer.isRunning = Boolean(act.running);
  timerActivityTitle.textContent = act.title;
  timerSection.classList.remove('hidden');
  timerSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  if (act.running) ensureTicker();
  updateTimerDisplay();
}

function toggleTimer() {
  if (activeTimer.isRunning) {
    pauseTimer();
  } else {
    startTimer();
  }
}

function startTimer() {
  if (!activeTimer.activityId) return;
  startWork(activeTimer.activityId);
}

function pauseTimer() {
  const act = findActivity(activeTimer.activityId);
  if (act && act.running) {
    freezeActivity(act);
    saveActivities();
  } else {
    activeTimer.isRunning = false;
  }
  stopTickerIfIdle();
  updateTimerDisplay();
  renderActivities();
}

function resetTimer() {
  const act = findActivity(activeTimer.activityId);
  if (act) {
    freezeActivity(act);
    act.remainingSeconds = totalSecondsFor(act);
    act.updatedAt = new Date().toISOString();
    activeTimer.remainingSeconds = act.remainingSeconds;
    activeTimer.totalSeconds = act.remainingSeconds;
    activeTimer.isRunning = false;
    saveActivities();
  } else {
    activeTimer.isRunning = false;
    activeTimer.remainingSeconds = activeTimer.totalSeconds;
  }
  stopTickerIfIdle();
  updateTimerDisplay();
}

function completeTimerActivity() {
  const id = activeTimer.activityId;
  const act = findActivity(id);
  if (act && act.running) freezeActivity(act);
  activeTimer.activityId = null;
  activeTimer.isRunning = false;
  timerSection.classList.add('hidden');
  document.title = 'Activity Tracker';
  stopTickerIfIdle();
  if (id) toggleActivity(id);
}

function closeTimer() {
  const act = findActivity(activeTimer.activityId);
  if (act && act.running) {
    freezeActivity(act);
    saveActivities();
  }
  activeTimer.activityId = null;
  activeTimer.isRunning = false;
  timerSection.classList.add('hidden');
  stopTickerIfIdle();
  updateTimerDisplay();
}

function updateTimerControls() {
  if (activeTimer.isRunning) {
    timerStartBtn.textContent = '⏸ Pause';
    timerStartBtn.classList.add('active-pause');
  } else {
    timerStartBtn.textContent = '▶ Start';
    timerStartBtn.classList.remove('active-pause');
  }
}

function updateTimerDisplay() {
  const mins = Math.floor(activeTimer.remainingSeconds / 60);
  const secs = activeTimer.remainingSeconds % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  timerDisplay.textContent = formatted;
  updateTimerControls();

  if (activeTimer.isRunning) {
    document.title = `(${formatted}) ${timerActivityTitle.textContent} - Activity Tracker`;
  }

  const progressPercent = activeTimer.totalSeconds > 0
    ? (activeTimer.remainingSeconds / activeTimer.totalSeconds) * 100
    : 0;
  timerProgressFill.style.width = `${progressPercent}%`;
  syncWorkCards();
}

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function elapsedPercent() {
  if (!activeTimer.totalSeconds) return 0;
  const done = activeTimer.totalSeconds - activeTimer.remainingSeconds;
  return Math.min(100, Math.max(0, (done / activeTimer.totalSeconds) * 100));
}

function formatPercent(value) {
  if (value <= 0) return '0%';
  if (value >= 100) return '100%';
  if (value < 10) return `${value.toFixed(1)}%`;
  return `${Math.round(value)}%`;
}

function creditFiveMinutes(activityId) {
  const act = findActivity(activityId);
  if (!act) return;

  if (isWorkFinished(act)) {
    act.overtimeSeconds = liveOvertime(act) + (5 * 60);
    if (act.overtimeRunning) act.overtimeSince = new Date().toISOString();
    logGlobalSeconds(act, 5 * 60);
    act.updatedAt = new Date().toISOString();
    saveActivities();
    updateTimerDisplay();
    renderActivities();
    renderWork();
    return;
  }

  const remaining = liveRemaining(act);
  if (remaining <= 0) return;

  const credited = Math.min(5 * 60, remaining);
  const next = remaining - credited;
  act.remainingSeconds = next;
  act.updatedAt = new Date().toISOString();
  logGlobalSeconds(act, credited);

  if (act.running) {
    act.runningSince = next > 0 ? act.updatedAt : null;
    act.running = next > 0;
  }

  if (next <= 0) {
    act.running = false;
    act.runningSince = null;
    act.completed = true;
    act.completedAt = act.updatedAt;
    stopTickerIfIdle();
  }

  if (activeTimer.activityId === act.id) {
    activeTimer.totalSeconds = totalSecondsFor(act);
    activeTimer.remainingSeconds = next;
    activeTimer.isRunning = Boolean(act.running);
  }

  saveActivities();
  updateTimerDisplay();
  renderActivities();
  renderWork();
}

function isWorkFinished(act) {
  return Boolean(act.completed) || storedRemaining(act) === 0;
}

function liveOvertime(act) {
  const base = Number(act.overtimeSeconds) || 0;
  if (!act.overtimeRunning || !act.overtimeSince) return base;
  const started = Date.parse(act.overtimeSince);
  if (!Number.isFinite(started)) return base;
  return base + Math.max(0, Math.floor((Date.now() - started) / 1000));
}

function toggleOvertime(activityId) {
  const act = findActivity(activityId);
  if (!act || !isWorkFinished(act)) return;
  if (act.overtimeRunning) {
    const extra = Math.max(0, liveOvertime(act) - (Number(act.overtimeSeconds) || 0));
    act.overtimeSeconds = liveOvertime(act);
    logGlobalSeconds(act, extra);
    act.overtimeRunning = false;
    act.overtimeSince = null;
    stopTickerIfIdle();
  } else {
    act.overtimeSeconds = liveOvertime(act);
    act.overtimeRunning = true;
    act.overtimeSince = new Date().toISOString();
    ensureTicker();
  }
  act.updatedAt = new Date().toISOString();
  saveActivities();
  updateTimerDisplay();
  renderWork();
}

function startWork(activityId) {
  const act = findActivity(activityId);
  if (!act || act.completed) return;

  if (act.running) {
    freezeActivity(act);
    saveActivities();
    stopTickerIfIdle();
    updateTimerDisplay();
    renderActivities();
    return;
  }

  activities.forEach((other) => {
    if (other.running) freezeActivity(other);
  });

  let remaining = liveRemaining(act);
  if (remaining <= 0) remaining = totalSecondsFor(act);
  const startedAt = new Date().toISOString();
  act.remainingSeconds = remaining;
  act.running = true;
  act.runningSince = startedAt;
  act.updatedAt = startedAt;

  activeTimer.activityId = act.id;
  activeTimer.totalSeconds = totalSecondsFor(act);
  activeTimer.remainingSeconds = remaining;
  activeTimer.isRunning = true;
  timerActivityTitle.textContent = act.title;

  saveActivities();
  ensureTicker();
  updateTimerDisplay();
  renderActivities();
}

function stopWork() {
  const act = activities.find((item) => item.running) || findActivity(activeTimer.activityId);
  if (act) freezeActivity(act);
  saveActivities();
  stopTickerIfIdle();
  updateTimerDisplay();
}

function workRank(act) {
  if (isWorkFinished(act)) return 2;
  if (act.running || hasSavedProgress(act)) return 0;
  return 1;
}

function compareWork(a, b) {
  if (!a || !b) return 0;
  const rank = workRank(a) - workRank(b);
  if (rank !== 0) return rank;
  if (workRank(a) === 0) return liveRemaining(a) - liveRemaining(b);
  return 0;
}

function renderWork() {
  workList.innerHTML = '';
  const visible = scopedActivities().sort(compareWork);

  if (visible.length === 0) {
    workEmpty.classList.remove('hidden');
    return;
  }

  workEmpty.classList.add('hidden');

  visible.forEach((act) => {
    const card = document.createElement('article');
    card.className = 'work-card';
    card.dataset.id = act.id;

    const top = document.createElement('div');
    top.className = 'work-card-top';

    const info = document.createElement('div');
    const titleRow = document.createElement('div');
    titleRow.className = 'work-title-row';
    const check = document.createElement('span');
    check.className = 'work-check hidden';
    check.textContent = '✓';
    const title = document.createElement('h3');
    title.className = 'work-title';
    title.textContent = act.title;
    titleRow.appendChild(check);
    titleRow.appendChild(title);
    const meta = document.createElement('p');
    meta.className = 'work-meta';
    meta.textContent = workMetaText(act);
    info.appendChild(titleRow);
    info.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'work-actions';

    const creditBtn = document.createElement('button');
    creditBtn.type = 'button';
    creditBtn.className = 'work-credit';
    creditBtn.textContent = '+5 min';
    creditBtn.title = 'Count 5 minutes you already spent on this';
    creditBtn.addEventListener('click', () => creditFiveMinutes(act.id));

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'work-toggle';
    button.textContent = 'Start';
    button.addEventListener('click', () => {
      const current = findActivity(act.id);
      if (current && isWorkFinished(current)) toggleOvertime(act.id);
      else startWork(act.id);
    });

    actions.appendChild(creditBtn);
    actions.appendChild(button);
    top.appendChild(info);
    top.appendChild(actions);

    const session = document.createElement('div');
    session.className = 'work-session hidden';

    const countdown = document.createElement('div');
    countdown.className = 'work-countdown';
    countdown.textContent = formatCountdown(liveRemaining(act));

    const row = document.createElement('div');
    row.className = 'work-progress-row';

    const track = document.createElement('div');
    track.className = 'work-progress-bg';
    const fill = document.createElement('div');
    fill.className = 'work-progress-fill';
    track.appendChild(fill);

    const percent = document.createElement('span');
    percent.className = 'work-percent';
    percent.textContent = '0%';

    row.appendChild(track);
    row.appendChild(percent);
    session.appendChild(countdown);
    session.appendChild(row);

    card.appendChild(top);
    card.appendChild(session);
    workList.appendChild(card);
  });

  syncWorkCards();
}

function workMetaText(act) {
  const overtime = liveOvertime(act);
  const logged = isGlobal(act) ? ` · logged ${formatHours(loggedSeconds(act))}` : '';
  if (isWorkFinished(act)) {
    const extra = overtime > 0 ? ` · OT ${formatCountdown(overtime)}` : '';
    return `${act.category} · Done${extra}${logged}`;
  }
  if (hasSavedProgress(act)) {
    return `${act.category} · ${formatCountdown(liveRemaining(act))} left${logged}`;
  }
  return `${act.category} · ${act.duration} min${logged}`;
}

function syncWorkCards() {
  const cards = workList.querySelectorAll('.work-card');
  cards.forEach((card) => {
    const act = findActivity(card.dataset.id);
    const button = card.querySelector('.work-toggle');
    const creditBtn = card.querySelector('.work-credit');
    const session = card.querySelector('.work-session');
    const countdown = card.querySelector('.work-countdown');
    const fill = card.querySelector('.work-progress-fill');
    const percentLabel = card.querySelector('.work-percent');
    const meta = card.querySelector('.work-meta');
    if (!act) return;

    const finished = isWorkFinished(act);
    const running = Boolean(act.running);
    const overtimeRunning = Boolean(act.overtimeRunning);
    const showProgress = finished || hasSavedProgress(act) || overtimeRunning;
    const remaining = liveRemaining(act);
    const total = totalSecondsFor(act);
    const percent = finished ? 100 : ((total - remaining) / total) * 100;
    const check = card.querySelector('.work-check');

    card.classList.toggle('is-running', running || overtimeRunning);
    card.classList.toggle('is-finished', finished);
    check.classList.toggle('hidden', !finished);
    button.textContent = finished ? (overtimeRunning ? 'Stop OT' : 'Overtime') : (running ? 'Stop' : 'Start');
    button.classList.toggle('is-stop', running && !finished);
    button.classList.toggle('is-overtime', finished);
    creditBtn.disabled = false;
    creditBtn.title = finished ? 'Add 5 minutes of overtime' : 'Count 5 minutes you already spent on this';
    session.classList.toggle('hidden', !showProgress);
    meta.textContent = workMetaText(act);

    if (showProgress) {
      countdown.textContent = finished ? formatCountdown(liveOvertime(act)) : formatCountdown(remaining);
      fill.style.width = `${percent}%`;
      percentLabel.textContent = formatPercent(percent);
    }
  });

  const ordered = [...workList.querySelectorAll('.work-card')];
  ordered.sort((a, b) => compareWork(findActivity(a.dataset.id), findActivity(b.dataset.id)));
  ordered.forEach((card) => workList.appendChild(card));
}

// --- Stats & Breakdown Calculation ---
function updateStats() {
  const scoped = scopedActivities();
  const total = scoped.length;
  const completed = scoped.filter((act) => act.completed).length;
  const totalMinutes = activityScope === 'global'
    ? Math.round(scoped.reduce((sum, act) => sum + loggedSeconds(act), 0) / 60)
    : scoped.reduce((sum, act) => sum + (Number(act.duration) || 0), 0);
  const completionRate = total === 0 ? 0 : Math.round((completed / total) * 100);

  statTotal.textContent = total;
  statCompleted.textContent = completed;
  statTime.textContent = totalMinutes >= 60 
    ? `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m` 
    : `${totalMinutes}m`;
  statRate.textContent = `${completionRate}%`;

  const hours = Math.floor(totalMinutes / 60);
  const remMins = totalMinutes % 60;
  totalHoursLabel.textContent = activityScope === 'global'
    ? `${hours}h ${remMins}m logged`
    : `${hours}h ${remMins}m total planned`;

  // Update Category Distribution Bar
  renderDistribution(totalMinutes);
}

function renderDistribution(totalMinutes) {
  distributionBar.innerHTML = '';
  categoryLegend.innerHTML = '';

  if (totalMinutes === 0) {
    distributionBar.innerHTML = '<div style="width: 100%; background: var(--surface-border);"></div>';
    categoryLegend.innerHTML = '<span>No activity time logged yet</span>';
    return;
  }

  // Group durations by category
  const categoryTotals = {};
  scopedActivities().forEach((act) => {
    const cat = act.category || 'Personal';
    const minutes = activityScope === 'global'
      ? Math.round(loggedSeconds(act) / 60)
      : (Number(act.duration) || 0);
    categoryTotals[cat] = (categoryTotals[cat] || 0) + minutes;
  });

  Object.keys(categoryTotals).forEach((cat) => {
    const catMinutes = categoryTotals[cat];
    const percentage = ((catMinutes / totalMinutes) * 100).toFixed(1);
    const color = CATEGORY_COLORS[cat] || 'var(--primary)';

    // Bar segment
    const segment = document.createElement('div');
    segment.className = 'progress-segment';
    segment.style.width = `${percentage}%`;
    segment.style.backgroundColor = color;
    segment.title = `${cat}: ${catMinutes}m (${percentage}%)`;
    distributionBar.appendChild(segment);

    // Legend item
    const legendItem = document.createElement('div');
    legendItem.className = 'legend-item';

    const dot = document.createElement('span');
    dot.className = 'legend-dot';
    dot.style.backgroundColor = color;

    const text = document.createElement('span');
    text.textContent = `${cat}: ${catMinutes}m (${percentage}%)`;

    legendItem.appendChild(dot);
    legendItem.appendChild(text);
    categoryLegend.appendChild(legendItem);
  });
}

// --- Rendering Activities ---
function renderActivities() {
  activityList.innerHTML = '';

  const filtered = scopedActivities().filter((act) => {
    // Filter condition
    if (currentFilter === 'active' && act.completed) return false;
    if (currentFilter === 'completed' && !act.completed) return false;

    // Search condition
    if (searchQuery && !act.title.toLowerCase().includes(searchQuery)) {
      return false;
    }

    return true;
  });

  if (filtered.length === 0) {
    emptyState.classList.remove('hidden');
  } else {
    emptyState.classList.add('hidden');

    filtered.forEach((act) => {
      const li = document.createElement('li');
      li.className = `activity-item ${act.completed ? 'completed' : ''}`;

      // Left container
      const leftDiv = document.createElement('div');
      leftDiv.className = 'activity-left';

      // Checkbox
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'checkbox-custom';
      checkbox.checked = act.completed;
      checkbox.title = act.completed ? 'Mark pending' : 'Mark complete';
      checkbox.addEventListener('change', () => toggleActivity(act.id));

      // Info
      const infoDiv = document.createElement('div');
      infoDiv.className = 'activity-info';

      const titleSpan = document.createElement('span');
      titleSpan.className = 'activity-title';
      titleSpan.textContent = act.title;

      const metaDiv = document.createElement('div');
      metaDiv.className = 'activity-meta';

      const badge = document.createElement('span');
      badge.className = `badge badge-${act.category}`;
      badge.textContent = act.category;

      const durationSpan = document.createElement('span');
      if (isGlobal(act)) {
        durationSpan.textContent = `⏱️ ${formatHours(loggedSeconds(act))} logged`;
      } else {
        durationSpan.textContent = hasSavedProgress(act)
          ? `⏱️ ${formatCountdown(liveRemaining(act))} left`
          : `⏱️ ${act.duration} min`;
      }

      metaDiv.appendChild(badge);
      metaDiv.appendChild(durationSpan);

      infoDiv.appendChild(titleSpan);
      infoDiv.appendChild(metaDiv);

      leftDiv.appendChild(checkbox);
      leftDiv.appendChild(infoDiv);

      // Right actions (Focus Timer + Delete)
      const rightDiv = document.createElement('div');
      rightDiv.className = 'activity-right';

      if (!act.completed) {
        const focusBtn = document.createElement('button');
        focusBtn.className = 'focus-btn';
        focusBtn.innerHTML = '⏱️ <span>Focus</span>';
        focusBtn.title = 'Start focus session';
        focusBtn.addEventListener('click', () => openFocusTimer(act.id));
        rightDiv.appendChild(focusBtn);
      }

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'delete-btn';
      deleteBtn.innerHTML = '🗑️';
      deleteBtn.title = 'Delete activity';
      deleteBtn.addEventListener('click', () => deleteActivity(act.id));
      rightDiv.appendChild(deleteBtn);

      li.appendChild(leftDiv);
      li.appendChild(rightDiv);
      activityList.appendChild(li);
    });
  }
}

function addTodo() {
  const title = todoTitleInput.value.trim();
  if (!title) return;
  todos.unshift({
    id: 'todo-' + Date.now(),
    title,
    done: false,
    createdAt: new Date().toISOString(),
    completedOn: null
  });
  todoTitleInput.value = '';
  saveActivities();
  renderTodos();
}

function toggleTodo(id) {
  const todo = todos.find((item) => item.id === id);
  if (!todo) return;
  todo.done = !todo.done;
  todo.completedOn = todo.done ? todayKey() : null;
  saveActivities();
  renderTodos();
  if (currentView === 'history') renderCalendar();
}

function deleteTodo(id) {
  todos = todos.filter((item) => item.id !== id);
  saveActivities();
  renderTodos();
  if (currentView === 'history') renderCalendar();
}

function renderTodos() {
  todoList.innerHTML = '';
  if (!todos.length) {
    todoEmpty.classList.remove('hidden');
    return;
  }
  todoEmpty.classList.add('hidden');

  todos.forEach((todo) => {
    const li = document.createElement('li');
    li.className = `activity-item ${todo.done ? 'completed' : ''}`;

    const left = document.createElement('div');
    left.className = 'activity-left';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'checkbox-custom';
    checkbox.checked = todo.done;
    checkbox.title = todo.done ? 'Mark not done' : 'Mark done';
    checkbox.addEventListener('change', () => toggleTodo(todo.id));

    const info = document.createElement('div');
    info.className = 'activity-info';
    const title = document.createElement('span');
    title.className = 'activity-title';
    title.textContent = todo.title;
    const meta = document.createElement('div');
    meta.className = 'activity-meta';
    meta.textContent = todo.done && todo.completedOn ? `Done ${todo.completedOn}` : 'Open';
    info.appendChild(title);
    info.appendChild(meta);
    left.appendChild(checkbox);
    left.appendChild(info);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'delete-btn';
    remove.textContent = '🗑️';
    remove.title = 'Delete to-do';
    remove.addEventListener('click', () => deleteTodo(todo.id));

    li.appendChild(left);
    li.appendChild(remove);
    todoList.appendChild(li);
  });
}

function dateFromKey(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatDayLabel(key) {
  return dateFromKey(key).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });
}

function entriesForDate(key) {
  const activityEntries = (history[key] || []).map((item) => ({ ...item, kind: item.kind || (item.scope === 'global' ? 'Global' : 'Activity') }));
  const seen = new Set(activityEntries.map((item) => item.id));
  activities.filter(isGlobal).forEach((act) => {
    const seconds = (act.sessions || []).filter((session) => session.date === key).reduce((sum, session) => sum + (Number(session.seconds) || 0), 0);
    if (seconds <= 0 || seen.has(act.id)) return;
    activityEntries.push({
      id: act.id,
      title: act.title,
      category: act.category,
      duration: Math.max(1, Math.round(seconds / 60)),
      kind: 'Global'
    });
  });
  const todoEntries = todos
    .filter((todo) => todo.done && todo.completedOn === key)
    .map((todo) => ({ id: todo.id, title: todo.title, kind: 'To-do' }));
  return [...activityEntries, ...todoEntries];
}

function completionCount(key) {
  return (history[key] || []).length;
}

function renderWeekSummary() {
  const today = new Date();
  const thisWeek = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
  const start = new Date(thisWeek);
  start.setDate(start.getDate() - 7);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  weekRangeLabel.textContent = `${start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  weekSummary.innerHTML = '';

  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + offset);
    const key = todayKey(date);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `week-day${key === selectedHistoryDate ? ' is-selected' : ''}`;
    const name = document.createElement('span');
    name.className = 'week-day-name';
    name.textContent = date.toLocaleDateString(undefined, { weekday: 'short' });
    const count = document.createElement('span');
    count.className = 'week-day-count';
    count.textContent = String(completionCount(key));
    const dayNum = document.createElement('span');
    dayNum.className = 'week-day-date';
    dayNum.textContent = String(date.getDate());
    button.appendChild(name);
    button.appendChild(count);
    button.appendChild(dayNum);
    button.addEventListener('click', () => {
      selectedHistoryDate = key;
      calendarCursor = new Date(date.getFullYear(), date.getMonth(), 1);
      renderCalendar();
    });
    weekSummary.appendChild(button);
  }
}

function renderCalendar() {
  renderWeekSummary();
  const year = calendarCursor.getFullYear();
  const month = calendarCursor.getMonth();
  calendarLabel.textContent = calendarCursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  calendarGrid.innerHTML = '';

  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  for (let cell = 0; cell < totalCells; cell += 1) {
    const dayNumber = cell - firstWeekday + 1;
    const cellDate = new Date(year, month, dayNumber);
    const key = todayKey(cellDate);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'calendar-day';
    if (cellDate.getMonth() !== month) button.classList.add('is-outside');
    if (key === todayKey()) button.classList.add('is-today');
    if (key === selectedHistoryDate) button.classList.add('is-selected');

    const number = document.createElement('span');
    number.textContent = String(cellDate.getDate());
    button.appendChild(number);

    if (entriesForDate(key).length) {
      const dot = document.createElement('span');
      dot.className = 'calendar-dot';
      button.appendChild(dot);
    }

    button.addEventListener('click', () => {
      selectedHistoryDate = key;
      renderCalendar();
    });
    calendarGrid.appendChild(button);
  }

  renderHistoryDetail();
}

function renderHistoryDetail() {
  const entries = entriesForDate(selectedHistoryDate);
  historyDateLabel.textContent = formatDayLabel(selectedHistoryDate);
  historyList.innerHTML = '';

  if (!entries.length) {
    historyEmpty.classList.remove('hidden');
    return;
  }
  historyEmpty.classList.add('hidden');

  entries.forEach((entry) => {
    const li = document.createElement('li');
    li.className = 'activity-item';
    const info = document.createElement('div');
    info.className = 'activity-info';
    const title = document.createElement('span');
    title.className = 'activity-title';
    title.textContent = entry.title;
    const meta = document.createElement('div');
    meta.className = 'activity-meta';
    const kind = document.createElement('span');
    kind.className = 'history-kind';
    kind.textContent = entry.kind;
    meta.appendChild(kind);
    if (entry.category) {
      const badge = document.createElement('span');
      badge.className = `badge badge-${entry.category}`;
      badge.textContent = entry.category;
      meta.appendChild(badge);
    }
    if (entry.duration) {
      const duration = document.createElement('span');
      duration.textContent = `${entry.duration} min`;
      meta.appendChild(duration);
    }
    info.appendChild(title);
    info.appendChild(meta);
    li.appendChild(info);
    historyList.appendChild(li);
  });
}

function render() {
  updateStats();
  renderActivities();
  renderWork();
  renderTodos();
  renderCalendar();
}

// Run on page load
document.addEventListener('DOMContentLoaded', init);
