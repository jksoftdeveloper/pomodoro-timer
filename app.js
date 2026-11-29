// ===== Pomodoro Timer PWA =====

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
  };

  // --- State ---
  let settings = loadSettings();
  let mode = 'work'; // 'work' | 'shortBreak' | 'longBreak'
  let totalSeconds = settings.work * 60;
  let remainingSeconds = totalSeconds;
  let isRunning = false;
  let intervalId = null;
  let currentSession = 1;
  let todayStats = loadTodayStats();

  // --- DOM References ---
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
  const $settingsBtn = document.getElementById('settingsBtn');
  const $settingsModal = document.getElementById('settingsModal');
  const $closeSettings = document.getElementById('closeSettings');
  const $installBanner = document.getElementById('installBanner');
  const $installBtn = document.getElementById('installBtn');
  const $dismissInstall = document.getElementById('dismissInstall');

  // Ring circumference
  const CIRCUMFERENCE = 2 * Math.PI * 120; // radius=120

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

  function getTodayKey() {
    return new Date().toISOString().slice(0, 10);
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
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        if (s.lastDate === today) return s.count;
        if (s.lastDate === yesterday) return s.count; // will increment on next focus
        return 0;
      }
    } catch {}
    return 0;
  }

  function updateStreak() {
    try {
      const today = getTodayKey();
      const saved = localStorage.getItem('pomodoro_streak');
      let streakData = saved ? JSON.parse(saved) : { count: 0, lastDate: '' };
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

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

  // --- Timer Logic ---
  function startTimer() {
    if (isRunning) return;
    isRunning = true;
    updatePlayPauseUI();
    $colon.classList.remove('blink');

    intervalId = setInterval(() => {
      remainingSeconds--;
      if (remainingSeconds <= 0) {
        remainingSeconds = 0;
        clearInterval(intervalId);
        intervalId = null;
        isRunning = false;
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
    // Play sound
    if (settings.sound) playAlarm();

    // Vibrate
    if (settings.vibration && navigator.vibrate) {
      navigator.vibrate([200, 100, 200, 100, 200]);
    }

    // Send notification
    sendNotification();

    // Update stats if focus session completed
    if (mode === 'work') {
      todayStats.focus++;
      todayStats.minutes += settings.work;
      updateStreak();
      saveTodayStats();
      updateStatsUI();
    }

    // Auto-advance after a short pause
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

    // Update body class for colors
    document.body.className = `mode-${mode}`;

    // Update tabs
    $tabs.forEach(tab => tab.classList.toggle('active', tab.dataset.mode === mode));

    updateDisplay();
    updateSessionDots();
  }

  // --- Display Updates ---
  function updateDisplay() {
    const mins = Math.floor(remainingSeconds / 60);
    const secs = remainingSeconds % 60;
    $minutes.textContent = String(mins).padStart(2, '0');
    $seconds.textContent = String(secs).padStart(2, '0');

    // Update progress ring
    const progress = remainingSeconds / totalSeconds;
    const offset = CIRCUMFERENCE * (1 - progress);
    $progressCircle.style.strokeDasharray = CIRCUMFERENCE;
    $progressCircle.style.strokeDashoffset = offset;

    // Update title
    document.title = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} - Pomodoro`;
  }

  function updatePlayPauseUI() {
    $playIcon.style.display = isRunning ? 'none' : 'block';
    $pauseIcon.style.display = isRunning ? 'block' : 'none';
  }

  function updateSessionDots() {
    const dots = [];
    for (let i = 1; i <= settings.sessions; i++) {
      let cls = 'session-dot';
      if (i < currentSession) cls += ' completed';
      else if (i === currentSession && mode === 'work') cls += ' current';
      else if (i === currentSession && mode !== 'work') cls += ' completed';
      dots.push(`<div class="${cls}"></div>`);
    }
    $sessionDots.innerHTML = dots.join('');
    $sessionLabel.textContent = `Session ${currentSession} of ${settings.sessions}`;
  }

  function updateStatsUI() {
    $todayFocus.textContent = todayStats.focus;
    $todayMinutes.textContent = `${todayStats.minutes}m`;
    $streak.textContent = todayStats.streak;
  }

  // --- Sound ---
  function playAlarm() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();

      // Play a pleasant 3-tone chime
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
    const bodies = {
      work: 'Great work! Take a short break.',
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
  function openSettings() {
    // Sync UI with current settings
    document.getElementById('workValue').textContent = settings.work;
    document.getElementById('shortBreakValue').textContent = settings.shortBreak;
    document.getElementById('longBreakValue').textContent = settings.longBreak;
    document.getElementById('sessionsValue').textContent = settings.sessions;
    document.getElementById('soundToggle').dataset.on = settings.sound;
    document.getElementById('vibrationToggle').dataset.on = settings.vibration;
    $settingsModal.classList.add('open');
  }

  function closeSettingsModal() {
    $settingsModal.classList.remove('open');
    // Apply new settings and reset timer
    resetTimer();
  }

  // --- PWA Install ---
  let deferredPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    $installBanner.style.display = 'flex';
  });

  // --- Event Listeners ---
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

  $tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      setMode(tab.dataset.mode);
      if (tab.dataset.mode === 'work') currentSession = 1;
    });
  });

  $settingsBtn.addEventListener('click', openSettings);
  $closeSettings.addEventListener('click', closeSettingsModal);
  $settingsModal.addEventListener('click', (e) => {
    if (e.target === $settingsModal) closeSettingsModal();
  });

  // Stepper buttons
  document.querySelectorAll('.stepper-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const setting = btn.dataset.setting;
      const dir = parseInt(btn.dataset.dir);
      const limits = {
        work: [1, 90],
        shortBreak: [1, 30],
        longBreak: [1, 60],
        sessions: [1, 10],
      };
      const [min, max] = limits[setting];
      settings[setting] = Math.min(max, Math.max(min, settings[setting] + dir));
      document.getElementById(`${setting}Value`).textContent = settings[setting];
      saveSettings();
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
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      isRunning ? pauseTimer() : startTimer();
    } else if (e.code === 'KeyR') {
      resetTimer();
    } else if (e.code === 'KeyS') {
      skipToNext();
    }
  });

  // --- Initialize ---
  document.body.className = `mode-${mode}`;
  updateDisplay();
  updateSessionDots();
  updateStatsUI();

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }
})();
