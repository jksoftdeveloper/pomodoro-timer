// ===== HydraFocus - Pomodoro Timer & Water Tracker PWA =====

(function () {
  'use strict';

  // --- Default Settings ---
  const DEFAULTS = {
    work: 25,
    shortBreak: 5,
    longBreak: 15,
    sessions: 4,
    sound: true,
    vibration: true,
    waterGoal: 2000,
    cupSize: 250,
    waterReminder: true,
    waterPaceAlerts: true,
  };

  const WATER_STATS_KEY = 'pomodoro_water_stats';
  const WATER_STREAK_KEY = 'pomodoro_water_streak';
  const WATER_REMINDER_KEY = 'pomodoro_water_reminder';
  const PACE_START_MIN = 10 * 60; // 10:00 AM
  const PACE_END_MIN = 20 * 60; // 8:00 PM
  const PACE_SPAN_MIN = PACE_END_MIN - PACE_START_MIN; // 600 minutes
  const REMINDER_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes

  // --- State ---
  let settings = loadSettings();
  let activeView = 'timer'; // 'timer' | 'water'
  let mode = 'work'; // 'work' | 'shortBreak' | 'longBreak'
  let totalSeconds = settings.work * 60;
  let remainingSeconds = totalSeconds;
  let isRunning = false;
  let intervalId = null;
  let currentSession = 1;
  let todayStats = loadTodayStats();
  let waterStats = loadWaterStats();
  let waterStreakData = loadWaterStreakData();
  let waterReminderState = loadWaterReminderState();
  let settingsSnapshot = null;
  let lastSettingsTrigger = null;

  // --- DOM References ---
  const $header = document.querySelector('.header');
  const $appTabsContainer = document.querySelector('.app-tabs');
  const $mainContent = document.getElementById('mainContent');
  const $appTabs = document.querySelectorAll('.app-tab');
  const $tabPanels = document.querySelectorAll('.tab-panel');
  const $timerTabBadge = document.getElementById('timerTabBadge');
  const $waterTabBadge = document.getElementById('waterTabBadge');

  const $minutes = document.getElementById('timerMinutes');
  const $seconds = document.getElementById('timerSeconds');
  const $colon = document.querySelector('.timer-colon');
  const $startBtn = document.getElementById('startBtn');
  const $resetBtn = document.getElementById('resetBtn');
  const $skipBtn = document.getElementById('skipBtn');
  const $playIcon = document.getElementById('playIcon');
  const $pauseIcon = document.getElementById('pauseIcon');
  const $progressCircle = document.querySelector('.progress-ring__circle');
  const $tabs = document.querySelectorAll('.tab');
  const $sessionDots = document.getElementById('sessionDots');
  const $sessionLabel = document.getElementById('sessionLabel');
  const $todayFocus = document.getElementById('todayFocus');
  const $todayMinutes = document.getElementById('todayMinutes');
  const $streak = document.getElementById('streak');

  const $waterProgress = document.getElementById('waterProgress');
  const $waterCurrent = document.getElementById('waterCurrent');
  const $waterSubtext = document.getElementById('waterSubtext');
  const $waterCupBtn = document.getElementById('waterCupBtn');
  const $waterCupBtnAmount = document.getElementById('waterCupBtnAmount');
  const $waterAddButtons = document.querySelectorAll('.water-add-btn');
  const $waterCustomToggle = document.getElementById('waterCustomToggle');
  const $waterCustomForm = document.getElementById('waterCustomForm');
  const $waterCustomInput = document.getElementById('waterCustomInput');
  const $waterUndoBtn = document.getElementById('waterUndoBtn');
  const $waterResetBtn = document.getElementById('waterResetBtn');
  const $waterRemaining = document.getElementById('waterRemaining');
  const $waterCups = document.getElementById('waterCups');
  const $waterStreak = document.getElementById('waterStreak');
  const $waterLogCount = document.getElementById('waterLogCount');
  const $waterLogEmpty = document.getElementById('waterLogEmpty');
  const $waterLogList = document.getElementById('waterLogList');
  const $waterLiveRegion = document.getElementById('waterLiveRegion');
  const $waterPaceCard = document.getElementById('waterPaceCard');
  const $waterEditGoalBtn = document.getElementById('waterEditGoalBtn');
  const $waterTargetLabel = document.getElementById('waterTargetLabel');
  const $waterPaceMessage = document.getElementById('waterPaceMessage');
  const $waterPaceBadge = document.getElementById('waterPaceBadge');
  const $waterGoalInput = document.getElementById('waterGoalInput');

  const $waterReminderToast = document.getElementById('waterReminderToast');
  const $waterToastBody = document.getElementById('waterToastBody');
  const $waterToastClose = document.getElementById('waterToastClose');
  const $waterToastDrinkBtn = document.getElementById('waterToastDrinkBtn');
  const $waterToastSnoozeBtn = document.getElementById('waterToastSnoozeBtn');
  const $waterToastLiveRegion = document.getElementById('waterToastLiveRegion');

  const $settingsBtn = document.getElementById('settingsBtn');
  const $settingsModal = document.getElementById('settingsModal');
  const $closeSettings = document.getElementById('closeSettings');
  const $installBanner = document.getElementById('installBanner');
  const $installBtn = document.getElementById('installBtn');
  const $dismissInstall = document.getElementById('dismissInstall');

  // Ring circumference
  const CIRCUMFERENCE = 2 * Math.PI * 120; // radius=120

  // --- Date Helpers (Local Calendar) ---
  function formatLocalDate(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function getTodayKey() {
    return formatLocalDate(new Date());
  }

  function getYesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return formatLocalDate(d);
  }

  // --- Persistence ---
  function loadSettings() {
    try {
      const saved = localStorage.getItem('pomodoro_settings');
      return saved ? { ...DEFAULTS, ...JSON.parse(saved) } : { ...DEFAULTS };
    } catch {
      return { ...DEFAULTS };
    }
  }

  function saveSettings() {
    localStorage.setItem('pomodoro_settings', JSON.stringify(settings));
  }

  function loadTodayStats() {
    try {
      const saved = localStorage.getItem('pomodoro_stats');
      if (saved) {
        const stats = JSON.parse(saved);
        if (stats.date === getTodayKey()) return stats;
      }
    } catch {}
    return { date: getTodayKey(), focus: 0, minutes: 0, streak: getStreak() };
  }

  function saveTodayStats() {
    todayStats.date = getTodayKey();
    localStorage.setItem('pomodoro_stats', JSON.stringify(todayStats));
  }

  function getStreak() {
    try {
      const saved = localStorage.getItem('pomodoro_streak');
      if (saved) {
        const s = JSON.parse(saved);
        const today = getTodayKey();
        const yesterday = getYesterdayKey();
        if (s.lastDate === today || s.lastDate === yesterday) return s.count;
        return 0;
      }
    } catch {}
    return 0;
  }

  function updateStreak() {
    try {
      const today = getTodayKey();
      const saved = localStorage.getItem('pomodoro_streak');
      const streakData = saved ? JSON.parse(saved) : { count: 0, lastDate: '' };
      const yesterday = getYesterdayKey();

      if (streakData.lastDate === today) {
        // already counted today
      } else if (streakData.lastDate === yesterday || streakData.lastDate === '') {
        streakData.count++;
        streakData.lastDate = today;
      } else {
        streakData.count = 1;
        streakData.lastDate = today;
      }
      localStorage.setItem('pomodoro_streak', JSON.stringify(streakData));
      todayStats.streak = streakData.count;
    } catch {}
  }

  function loadWaterStats() {
    try {
      const saved = localStorage.getItem(WATER_STATS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.date === getTodayKey() && Array.isArray(parsed.entries)) {
          const totalMl = parsed.entries.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
          return { date: parsed.date, totalMl, entries: parsed.entries };
        }
      }
    } catch {}
    return { date: getTodayKey(), totalMl: 0, entries: [] };
  }

  function saveWaterStats() {
    waterStats.date = getTodayKey();
    localStorage.setItem(WATER_STATS_KEY, JSON.stringify(waterStats));
  }

  function loadWaterStreakData() {
    try {
      const saved = localStorage.getItem(WATER_STREAK_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          count: Number(parsed.count) || 0,
          lastDate: parsed.lastDate || '',
          prevCount: Number(parsed.prevCount) || 0,
          prevLastDate: parsed.prevLastDate || '',
        };
      }
    } catch {}
    return { count: 0, lastDate: '', prevCount: 0, prevLastDate: '' };
  }

  function saveWaterStreakData() {
    localStorage.setItem(WATER_STREAK_KEY, JSON.stringify(waterStreakData));
  }

  function loadWaterReminderState() {
    try {
      const saved = localStorage.getItem(WATER_REMINDER_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.date === getTodayKey()) {
          return {
            date: parsed.date,
            lastNotifiedAt: Number(parsed.lastNotifiedAt) || 0,
            snoozedUntil: Number(parsed.snoozedUntil) || 0,
          };
        }
      }
    } catch {}
    return { date: getTodayKey(), lastNotifiedAt: 0, snoozedUntil: 0 };
  }

  function saveWaterReminderState() {
    waterReminderState.date = getTodayKey();
    localStorage.setItem(WATER_REMINDER_KEY, JSON.stringify(waterReminderState));
  }

  function getDisplayedWaterStreak() {
    const today = getTodayKey();
    const yesterday = getYesterdayKey();
    if (waterStreakData.lastDate === today || waterStreakData.lastDate === yesterday) {
      return waterStreakData.count;
    }
    return 0;
  }

  function syncWaterStreakForTotal() {
    const today = getTodayKey();
    const yesterday = getYesterdayKey();
    const goalMet = waterStats.totalMl >= settings.waterGoal;

    if (goalMet) {
      if (waterStreakData.lastDate !== today) {
        waterStreakData.prevCount = waterStreakData.count;
        waterStreakData.prevLastDate = waterStreakData.lastDate;
        if (waterStreakData.lastDate === yesterday || waterStreakData.lastDate === '') {
          waterStreakData.count = (Number(waterStreakData.count) || 0) + 1;
        } else {
          waterStreakData.count = 1;
        }
        waterStreakData.lastDate = today;
        saveWaterStreakData();
      }
    } else if (waterStreakData.lastDate === today) {
      waterStreakData.count = waterStreakData.prevCount || 0;
      waterStreakData.lastDate = waterStreakData.prevLastDate || '';
      saveWaterStreakData();
    }
  }

  function ensureCurrentDay() {
    const today = getTodayKey();
    if (waterStats.date !== today) {
      waterStats = { date: today, totalMl: 0, entries: [] };
      saveWaterStats();
      waterReminderState = { date: today, lastNotifiedAt: 0, snoozedUntil: 0 };
      saveWaterReminderState();
    }
    if (todayStats.date !== today) {
      todayStats = { date: today, focus: 0, minutes: 0, streak: getStreak() };
      saveTodayStats();
      updateStatsUI();
    }
  }

  // --- Primary View Tabs ---
  function setActiveView(view, { focusTab = false } = {}) {
    if (view !== 'timer' && view !== 'water') return;
    activeView = view;

    $appTabs.forEach((tab) => {
      const isSelected = tab.dataset.view === view;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      if (isSelected && focusTab) {
        tab.focus();
      }
    });

    $tabPanels.forEach((panel) => {
      const isSelected = panel.id === `panel-${view}`;
      panel.hidden = isSelected ? false : 'until-found';
    });

    updateDocumentTitle();
  }

  function updateDocumentTitle() {
    const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
    const secs = String(remainingSeconds % 60).padStart(2, '0');
    if (activeView === 'water' && !isRunning) {
      document.title = `${waterStats.totalMl}/${settings.waterGoal} ml - HydraFocus`;
    } else {
      document.title = `${mins}:${secs} - HydraFocus`;
    }
  }

  // --- Timer Logic ---
  function startTimer() {
    if (isRunning) return;
    isRunning = true;
    updatePlayPauseUI();
    $colon.classList.remove('blink');
    updateDisplay();

    intervalId = setInterval(() => {
      remainingSeconds--;
      if (remainingSeconds <= 0) {
        remainingSeconds = 0;
        clearInterval(intervalId);
        intervalId = null;
        isRunning = false;
        updatePlayPauseUI();
        updateDisplay();
        onTimerComplete();
        return;
      }
      updateDisplay();
    }, 1000);
  }

  function pauseTimer() {
    if (!isRunning) return;
    isRunning = false;
    clearInterval(intervalId);
    intervalId = null;
    updatePlayPauseUI();
    $colon.classList.add('blink');
    updateDisplay();
  }

  function resetTimer() {
    pauseTimer();
    totalSeconds = settings[mode] * 60;
    remainingSeconds = totalSeconds;
    $colon.classList.remove('blink');
    updateDisplay();
  }

  function skipToNext() {
    pauseTimer();
    advanceMode();
  }

  function onTimerComplete() {
    ensureCurrentDay();

    if (settings.sound) playAlarm();

    if (settings.vibration && navigator.vibrate) {
      navigator.vibrate([200, 100, 200, 100, 200]);
    }

    sendNotification();

    if (mode === 'work') {
      todayStats.focus++;
      todayStats.minutes += settings.work;
      updateStreak();
      saveTodayStats();
      updateStatsUI();
    }

    setTimeout(() => advanceMode(), 1500);
  }

  function advanceMode() {
    if (mode === 'work') {
      if (currentSession >= settings.sessions) {
        currentSession = 1;
        setMode('longBreak');
      } else {
        setMode('shortBreak');
      }
    } else {
      if (mode === 'shortBreak') {
        currentSession++;
      } else if (mode === 'longBreak') {
        currentSession = 1;
      }
      setMode('work');
    }
  }

  function setMode(newMode) {
    pauseTimer();
    mode = newMode;
    totalSeconds = settings[mode] * 60;
    remainingSeconds = totalSeconds;

    document.body.className = `mode-${mode}`;
    $tabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.mode === mode));

    updateDisplay();
    updateSessionDots();
  }

  // --- Display Updates ---
  function updateDisplay() {
    const mins = Math.floor(remainingSeconds / 60);
    const secs = remainingSeconds % 60;
    const formattedMins = String(mins).padStart(2, '0');
    const formattedSecs = String(secs).padStart(2, '0');

    $minutes.textContent = formattedMins;
    $seconds.textContent = formattedSecs;

    const progress = totalSeconds > 0 ? remainingSeconds / totalSeconds : 0;
    const offset = CIRCUMFERENCE * (1 - progress);
    $progressCircle.style.strokeDasharray = CIRCUMFERENCE;
    $progressCircle.style.strokeDashoffset = offset;

    if (isRunning) {
      $timerTabBadge.textContent = `${formattedMins}:${formattedSecs}`;
      $timerTabBadge.hidden = false;
    } else {
      $timerTabBadge.hidden = true;
    }

    updateDocumentTitle();
  }

  function updatePlayPauseUI() {
    $playIcon.style.display = isRunning ? 'none' : 'block';
    $pauseIcon.style.display = isRunning ? 'block' : 'none';
    $startBtn.setAttribute('aria-label', isRunning ? 'Pause timer' : 'Start timer');
  }

  function updateSessionDots() {
    const nodes = [];
    for (let i = 1; i <= settings.sessions; i++) {
      const dot = document.createElement('div');
      dot.className = 'session-dot';
      if (i < currentSession) dot.classList.add('completed');
      else if (i === currentSession && mode === 'work') dot.classList.add('current');
      else if (i === currentSession && mode !== 'work') dot.classList.add('completed');
      nodes.push(dot);
    }
    $sessionDots.replaceChildren(...nodes);
    $sessionLabel.textContent = `Session ${currentSession} of ${settings.sessions}`;
  }

  function updateStatsUI() {
    $todayFocus.textContent = todayStats.focus;
    $todayMinutes.textContent = `${todayStats.minutes}m`;
    $streak.textContent = todayStats.streak;
  }

  // --- Water Tracker Logic ---
  function announceWater(message) {
    $waterLiveRegion.textContent = '';
    requestAnimationFrame(() => {
      $waterLiveRegion.textContent = message;
    });
  }

  function formatEntryTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function addWater(amount) {
    const parsed = Math.round(Number(amount));
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    ensureCurrentDay();
    const prevGoalMet = waterStats.totalMl >= settings.waterGoal;

    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      amount: parsed,
      timestamp: Date.now(),
    };
    waterStats.entries.push(entry);
    waterStats.totalMl += parsed;

    saveWaterStats();
    syncWaterStreakForTotal();
    renderWaterUI();

    if (settings.vibration && navigator.vibrate) {
      navigator.vibrate(waterStats.totalMl >= settings.waterGoal && !prevGoalMet ? [80, 60, 120] : 25);
    }

    const goalReachedNote =
      !prevGoalMet && waterStats.totalMl >= settings.waterGoal ? ' Daily goal reached!' : '';
    announceWater(`Added ${parsed} ml. Total ${waterStats.totalMl} of ${settings.waterGoal} ml.${goalReachedNote}`);
    checkHydrationReminder();
  }

  function undoLastWater() {
    ensureCurrentDay();
    if (waterStats.entries.length === 0) return;
    const removed = waterStats.entries.pop();
    waterStats.totalMl = Math.max(0, waterStats.totalMl - removed.amount);
    saveWaterStats();
    syncWaterStreakForTotal();
    renderWaterUI();
    announceWater(`Removed ${removed.amount} ml. Total ${waterStats.totalMl} ml.`);
  }

  function removeWaterEntry(id) {
    ensureCurrentDay();
    const index = waterStats.entries.findIndex((entry) => entry.id === id);
    if (index === -1) return;
    const [removed] = waterStats.entries.splice(index, 1);
    waterStats.totalMl = Math.max(0, waterStats.totalMl - removed.amount);
    saveWaterStats();
    syncWaterStreakForTotal();
    renderWaterUI();
    announceWater(`Removed ${removed.amount} ml entry. Total ${waterStats.totalMl} ml.`);
  }

  function resetWaterToday() {
    ensureCurrentDay();
    if (waterStats.entries.length === 0) return;
    waterStats.entries = [];
    waterStats.totalMl = 0;
    saveWaterStats();
    syncWaterStreakForTotal();
    renderWaterUI();
    announceWater('Cleared today water intake.');
  }

  function renderWaterUI() {
    const goal = settings.waterGoal;
    const total = waterStats.totalMl;
    const rawPct = goal > 0 ? Math.round((total / goal) * 100) : 0;
    const clampedPct = Math.min(100, Math.max(0, rawPct));
    const remaining = Math.max(0, goal - total);

    // Update progress ring
    $waterProgress.setAttribute('value', String(clampedPct));
    $waterProgress.value = clampedPct;
    $waterProgress.style.setProperty('--water-value', String(clampedPct));
    $waterProgress.setAttribute('aria-valuetext', `${total} of ${goal} ml (${rawPct}%)`);

    // Update ring center text
    $waterCurrent.textContent = String(total);
    $waterSubtext.textContent =
      remaining === 0 ? `Goal reached! (${rawPct}%)` : `of ${goal} ml (${rawPct}%)`;

    // Update tab badge
    $waterTabBadge.textContent = `${rawPct}%`;

    // Update cup quick-add button to reflect configured default glass size
    $waterCupBtn.dataset.amount = String(settings.cupSize);
    $waterCupBtnAmount.textContent = `+${settings.cupSize}`;

    // Update stats
    $waterRemaining.textContent = remaining === 0 ? 'Done!' : `${remaining} ml`;
    $waterCups.textContent = String(waterStats.entries.length);
    $waterStreak.textContent = String(getDisplayedWaterStreak());

    // Update action buttons
    const hasEntries = waterStats.entries.length > 0;
    $waterUndoBtn.disabled = !hasEntries;
    $waterResetBtn.disabled = !hasEntries;

    // Render log
    const count = waterStats.entries.length;
    $waterLogCount.textContent = `${count} ${count === 1 ? 'entry' : 'entries'}`;
    $waterLogEmpty.hidden = hasEntries;

    const items = waterStats.entries.toReversed().map((entry) => {
      const li = document.createElement('li');
      li.className = 'water-log-item';

      const info = document.createElement('div');
      info.className = 'water-log-info';

      const amountSpan = document.createElement('span');
      amountSpan.className = 'water-log-amount';
      amountSpan.textContent = `+${entry.amount} ml`;

      const timeSpan = document.createElement('span');
      timeSpan.className = 'water-log-time';
      timeSpan.textContent = formatEntryTime(entry.timestamp);

      info.append(amountSpan, timeSpan);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'water-log-remove';
      removeBtn.dataset.entryId = entry.id;
      removeBtn.setAttribute('aria-label', `Remove ${entry.amount} ml logged at ${timeSpan.textContent}`);
      removeBtn.textContent = '×';

      li.append(info, removeBtn);
      return li;
    });

    $waterLogList.replaceChildren(...items);
    renderWaterPace();
    updateDocumentTitle();
  }

  // --- Daytime Proportional Hydration Pace (10 AM - 8 PM) ---
  function getHydrationPace(now = new Date()) {
    const currentMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    const beforeWindow = currentMin < PACE_START_MIN;
    const afterWindow = currentMin > PACE_END_MIN;
    const inWindow = !beforeWindow && !afterWindow;
    const elapsedMin = Math.min(PACE_SPAN_MIN, Math.max(0, currentMin - PACE_START_MIN));
    const proportion = elapsedMin / PACE_SPAN_MIN;
    const expectedMl = Math.round(settings.waterGoal * proportion);
    const deficitMl = Math.max(0, expectedMl - waterStats.totalMl);
    const isBehind = inWindow && expectedMl > 0 && waterStats.totalMl < expectedMl;

    return {
      now,
      inWindow,
      beforeWindow,
      afterWindow,
      proportion,
      expectedMl,
      deficitMl,
      isBehind,
    };
  }

  function renderWaterPace(now = new Date()) {
    const pace = getHydrationPace(now);
    const goal = settings.waterGoal;
    const total = waterStats.totalMl;

    $waterTargetLabel.textContent = String(goal);
    $waterPaceCard.classList.remove('is-behind', 'is-ontrack');

    if (total >= goal) {
      $waterPaceCard.classList.add('is-ontrack');
      $waterPaceMessage.textContent = `Daily target met (${total} / ${goal} ml)`;
      $waterPaceBadge.textContent = 'Goal met!';
    } else if (pace.beforeWindow) {
      $waterPaceMessage.textContent = `Starts at 10:00 AM · ${Math.round(goal / 10)} ml/hr`;
      $waterPaceBadge.textContent = 'Upcoming';
    } else if (pace.afterWindow) {
      $waterPaceCard.classList.add('is-behind');
      $waterPaceMessage.textContent = `8:00 PM target was ${goal} ml`;
      $waterPaceBadge.textContent = `${goal - total} ml short`;
    } else {
      const timeLabel = pace.now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      const pct = Math.round(pace.proportion * 100);
      $waterPaceMessage.textContent = `Expected by ${timeLabel}: ${pace.expectedMl} ml (${pct}%)`;
      if (pace.isBehind) {
        $waterPaceCard.classList.add('is-behind');
        $waterPaceBadge.textContent = `${pace.deficitMl} ml behind`;
      } else {
        const ahead = total - pace.expectedMl;
        $waterPaceCard.classList.add('is-ontrack');
        $waterPaceBadge.textContent = ahead > 0 ? `+${ahead} ml ahead` : 'On track';
      }
    }
  }

  function isToastOpen() {
    if (typeof $waterReminderToast.matches === 'function') {
      try {
        return $waterReminderToast.matches(':popover-open');
      } catch {}
    }
    return $waterReminderToast.classList.contains(':popover-open');
  }

  function showWaterToast() {
    if (typeof $waterReminderToast.showPopover === 'function') {
      if (!isToastOpen()) {
        $waterReminderToast.showPopover();
      }
    } else {
      $waterReminderToast.classList.add(':popover-open');
    }
  }

  function hideWaterToast() {
    if (typeof $waterReminderToast.hidePopover === 'function') {
      if (isToastOpen()) {
        $waterReminderToast.hidePopover();
      }
    } else {
      $waterReminderToast.classList.remove(':popover-open');
    }
  }

  function announceToast(message) {
    if (typeof document.ariaNotify === 'function') {
      document.ariaNotify(`${message} Actions available.`);
      return;
    }
    $waterToastLiveRegion.textContent = '';
    requestAnimationFrame(() => {
      $waterToastLiveRegion.textContent = `${message} Actions available.`;
    });
  }

  function sendHydrationBrowserNotification(bodyText) {
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    new Notification('💧 Time to drink water', {
      body: bodyText,
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      tag: 'hydration-pace-reminder',
    });
  }

  function checkHydrationReminder({ force = false, now = new Date() } = {}) {
    ensureCurrentDay();
    const pace = getHydrationPace(now);
    renderWaterPace(now);

    if (!settings.waterPaceAlerts || !pace.isBehind) {
      hideWaterToast();
      return;
    }

    if ($settingsModal.classList.contains('open')) {
      return;
    }

    const bodyText =
      `You've had ${waterStats.totalMl} ml of ${settings.waterGoal} ml. ` +
      `Expected by now (10 AM–8 PM pace): ${pace.expectedMl} ml (${pace.deficitMl} ml behind).`;
    $waterToastBody.textContent = bodyText;
    $waterToastDrinkBtn.textContent = `Drink +${settings.cupSize} ml`;

    const nowMs = now.getTime();
    const cooldownElapsed =
      nowMs >= waterReminderState.snoozedUntil &&
      nowMs - waterReminderState.lastNotifiedAt >= REMINDER_COOLDOWN_MS;

    if (force || cooldownElapsed) {
      showWaterToast();
      announceToast(bodyText);
      sendHydrationBrowserNotification(bodyText);
      if (settings.sound) playAlarm();
      waterReminderState.lastNotifiedAt = nowMs;
      saveWaterReminderState();
    }
  }

  function snoozeHydrationToast(durationMs = REMINDER_COOLDOWN_MS) {
    waterReminderState.snoozedUntil = Date.now() + durationMs;
    saveWaterReminderState();
    hideWaterToast();
  }

  // --- Sound ---
  function playAlarm() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.3, ctx.currentTime + i * 0.2);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.2 + 0.8);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.2);
        osc.stop(ctx.currentTime + i * 0.2 + 0.8);
      });
    } catch {}
  }

  // --- Notifications ---
  function sendNotification() {
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const titles = {
      work: '⏰ Focus time is over!',
      shortBreak: '☕ Break is over!',
      longBreak: '🎉 Long break is over!',
    };
    const workBody = settings.waterReminder
      ? 'Great work! Take a break and drink some water. 💧'
      : 'Great work! Take a short break.';
    const bodies = {
      work: workBody,
      shortBreak: 'Ready to focus again?',
      longBreak: "Let's get back to work!",
    };

    new Notification(titles[mode], {
      body: bodies[mode],
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
    });
  }

  function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }

  // --- Settings Modal ---
  function openSettings({ focusTarget = null, trigger = $settingsBtn } = {}) {
    lastSettingsTrigger = trigger;
    settingsSnapshot = {
      work: settings.work,
      shortBreak: settings.shortBreak,
      longBreak: settings.longBreak,
      sessions: settings.sessions,
    };

    document.getElementById('workValue').textContent = settings.work;
    document.getElementById('shortBreakValue').textContent = settings.shortBreak;
    document.getElementById('longBreakValue').textContent = settings.longBreak;
    document.getElementById('sessionsValue').textContent = settings.sessions;
    $waterGoalInput.value = String(settings.waterGoal);
    $waterGoalInput.setCustomValidity('');
    document.getElementById('cupSizeValue').textContent = settings.cupSize;
    document.getElementById('soundToggle').dataset.on = settings.sound;
    document.getElementById('vibrationToggle').dataset.on = settings.vibration;
    document.getElementById('waterPaceAlertsToggle').dataset.on = settings.waterPaceAlerts;
    document.getElementById('waterReminderToggle').dataset.on = settings.waterReminder;

    $header.inert = true;
    $appTabsContainer.inert = true;
    $mainContent.inert = true;
    $installBanner.inert = true;
    $settingsModal.classList.add('open');
    (focusTarget || $closeSettings).focus();
  }

  function closeSettingsModal() {
    commitWaterGoalInput();
    $settingsModal.classList.remove('open');
    $header.inert = false;
    $appTabsContainer.inert = false;
    $mainContent.inert = false;
    $installBanner.inert = false;

    const timerSettingsChanged =
      settingsSnapshot &&
      (settingsSnapshot.work !== settings.work ||
        settingsSnapshot.shortBreak !== settings.shortBreak ||
        settingsSnapshot.longBreak !== settings.longBreak ||
        settingsSnapshot.sessions !== settings.sessions);

    if (timerSettingsChanged) {
      resetTimer();
      updateSessionDots();
    }

    syncWaterStreakForTotal();
    renderWaterUI();
    checkHydrationReminder();
    (lastSettingsTrigger || $settingsBtn).focus();
  }

  function commitWaterGoalInput() {
    const raw = Number($waterGoalInput.value);
    const clamped = Number.isFinite(raw) ? Math.min(10000, Math.max(250, Math.round(raw))) : settings.waterGoal;
    settings.waterGoal = clamped;
    $waterGoalInput.value = String(clamped);
    $waterGoalInput.setCustomValidity('');
    saveSettings();
    syncWaterStreakForTotal();
    renderWaterUI();
  }

  // --- PWA Install ---
  let deferredPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    $installBanner.style.display = 'flex';
  });

  // --- Event Listeners ---
  // App View Tabs
  $appTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      setActiveView(tab.dataset.view);
    });

    tab.addEventListener('keydown', (e) => {
      let nextIndex = null;
      if (e.key === 'ArrowRight') nextIndex = (index + 1) % $appTabs.length;
      else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + $appTabs.length) % $appTabs.length;
      else if (e.key === 'Home') nextIndex = 0;
      else if (e.key === 'End') nextIndex = $appTabs.length - 1;

      if (nextIndex !== null) {
        e.preventDefault();
        setActiveView($appTabs[nextIndex].dataset.view, { focusTab: true });
      }
    });
  });

  $tabPanels.forEach((panel) => {
    panel.addEventListener('beforematch', () => {
      const view = panel.id.replace('panel-', '');
      setActiveView(view);
    });
  });

  // Timer Controls
  $startBtn.addEventListener('click', () => {
    if (isRunning) {
      pauseTimer();
    } else {
      startTimer();
      requestNotificationPermission();
    }
  });

  $resetBtn.addEventListener('click', resetTimer);
  $skipBtn.addEventListener('click', skipToNext);

  $tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      setMode(tab.dataset.mode);
      if (tab.dataset.mode === 'work') currentSession = 1;
    });
  });

  // Water Controls
  $waterAddButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      requestNotificationPermission();
      addWater(btn.dataset.amount);
    });
  });

  $waterEditGoalBtn.addEventListener('click', () => {
    openSettings({ focusTarget: $waterGoalInput, trigger: $waterEditGoalBtn });
  });

  $waterToastDrinkBtn.addEventListener('click', () => {
    requestNotificationPermission();
    addWater(settings.cupSize);
    const pace = getHydrationPace();
    if (pace.isBehind) {
      snoozeHydrationToast();
    } else {
      hideWaterToast();
    }
  });

  $waterToastClose.addEventListener('click', () => {
    waterReminderState.snoozedUntil = Date.now() + REMINDER_COOLDOWN_MS;
    saveWaterReminderState();
  });

  $waterToastSnoozeBtn.addEventListener('click', () => {
    snoozeHydrationToast();
  });

  $waterCustomToggle.addEventListener('click', () => {
    const isExpanded = $waterCustomToggle.getAttribute('aria-expanded') === 'true';
    const nextExpanded = !isExpanded;
    $waterCustomToggle.setAttribute('aria-expanded', String(nextExpanded));
    $waterCustomForm.hidden = !nextExpanded;
    if (nextExpanded) {
      $waterCustomInput.focus();
    }
  });

  $waterCustomForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = Number($waterCustomInput.value);
    if (Number.isFinite(amount) && amount >= 10 && amount <= 3000) {
      addWater(amount);
      $waterCustomInput.value = '';
      $waterCustomForm.hidden = true;
      $waterCustomToggle.setAttribute('aria-expanded', 'false');
    }
  });

  $waterUndoBtn.addEventListener('click', undoLastWater);
  $waterResetBtn.addEventListener('click', resetWaterToday);

  $waterLogList.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('.water-log-remove');
    if (removeBtn) {
      removeWaterEntry(removeBtn.dataset.entryId);
    }
  });

  // Settings Modal Listeners
  $settingsBtn.addEventListener('click', () => openSettings({ trigger: $settingsBtn }));
  $closeSettings.addEventListener('click', closeSettingsModal);
  $settingsModal.addEventListener('click', (e) => {
    if (e.target === $settingsModal) closeSettingsModal();
  });

  $waterGoalInput.addEventListener('input', () => {
    const val = Number($waterGoalInput.value);
    if (Number.isFinite(val) && val >= 250 && val <= 10000) {
      $waterGoalInput.setCustomValidity('');
      settings.waterGoal = Math.round(val);
      saveSettings();
      syncWaterStreakForTotal();
      renderWaterUI();
    } else {
      $waterGoalInput.setCustomValidity('Enter a daily goal between 250 and 10000 ml.');
    }
  });

  $waterGoalInput.addEventListener('blur', commitWaterGoalInput);

  // Stepper buttons
  document.querySelectorAll('.stepper-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const setting = btn.dataset.setting;
      const delta = parseInt(btn.dataset.dir, 10);
      const limits = {
        work: [1, 90],
        shortBreak: [1, 30],
        longBreak: [1, 60],
        sessions: [1, 10],
        waterGoal: [250, 10000],
        cupSize: [50, 1000],
      };
      const [min, max] = limits[setting];
      settings[setting] = Math.min(max, Math.max(min, settings[setting] + delta));
      if (setting === 'waterGoal') {
        $waterGoalInput.value = String(settings.waterGoal);
        $waterGoalInput.setCustomValidity('');
      } else {
        document.getElementById(`${setting}Value`).textContent = settings[setting];
      }
      saveSettings();
      if (setting === 'waterGoal' || setting === 'cupSize') {
        syncWaterStreakForTotal();
        renderWaterUI();
      }
    });
  });

  // Toggle buttons
  document.getElementById('soundToggle').addEventListener('click', function () {
    settings.sound = this.dataset.on !== 'true';
    this.dataset.on = settings.sound;
    saveSettings();
  });

  document.getElementById('vibrationToggle').addEventListener('click', function () {
    settings.vibration = this.dataset.on !== 'true';
    this.dataset.on = settings.vibration;
    saveSettings();
  });

  document.getElementById('waterPaceAlertsToggle').addEventListener('click', function () {
    settings.waterPaceAlerts = this.dataset.on !== 'true';
    this.dataset.on = settings.waterPaceAlerts;
    saveSettings();
    if (settings.waterPaceAlerts) {
      requestNotificationPermission();
    } else {
      hideWaterToast();
    }
  });

  document.getElementById('waterReminderToggle').addEventListener('click', function () {
    settings.waterReminder = this.dataset.on !== 'true';
    this.dataset.on = settings.waterReminder;
    saveSettings();
  });

  // Install banner
  $installBtn.addEventListener('click', async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const result = await deferredPrompt.userChoice;
      if (result.outcome === 'accepted') {
        $installBanner.style.display = 'none';
      }
      deferredPrompt = null;
    }
  });

  $dismissInstall.addEventListener('click', () => {
    $installBanner.style.display = 'none';
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $settingsModal.classList.contains('open')) {
      e.preventDefault();
      closeSettingsModal();
      return;
    }

    if ($settingsModal.classList.contains('open')) return;
    if (e.target.closest('input, textarea, select')) return;

    if (activeView === 'timer') {
      if (e.code === 'Space') {
        if (e.target.closest('button')) return;
        e.preventDefault();
        isRunning ? pauseTimer() : startTimer();
      } else if (e.code === 'KeyR') {
        resetTimer();
      } else if (e.code === 'KeyS') {
        skipToNext();
      }
    }
  });

  // Refresh day boundary & hydration pace on return to tab
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      ensureCurrentDay();
      renderWaterUI();
      checkHydrationReminder();
    }
  });

  // --- Initialize ---
  document.body.className = `mode-${mode}`;
  setActiveView('timer');
  updateDisplay();
  updateSessionDots();
  updateStatsUI();
  renderWaterUI();
  checkHydrationReminder();

  setInterval(() => {
    checkHydrationReminder();
  }, 60 * 1000);

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }
})();
