(() => {
  'use strict';

  const STORAGE_KEY = 'cadence_app_v1';
  const TIMER_KEY = 'cadence_timer_v1';
  const CLOUD_KEY = 'cadence_cloud_cfg_v1';
  const IDB_NAME = 'cadence_db';
  const IDB_STORE = 'kv';
  const IDB_STATE_KEY = 'app_state';

  const CHART_COLORS = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
    'var(--chart-5)',
    'var(--chart-6)'
  ];
  const CATEGORIES = ['Toutes', 'Concentration', 'Santé', 'Apprentissage', 'Bien-être', 'Organisation'];

  // ---------- Safe local date helpers (zero UTC drift) ----------
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toDateKey(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(key, delta) {
    const d = parseDateKey(key);
    d.setDate(d.getDate() + delta);
    return toDateKey(d);
  }

  function todayKey() {
    return toDateKey(new Date());
  }

  function formatLongDate(key) {
    return parseDateKey(key).toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }

  function formatShortDate(key) {
    return parseDateKey(key).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short'
    });
  }

  function formatWeekdayShort(key) {
    return parseDateKey(key).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
  }

  function formatDurationMin(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m} min`;
    return `${h} h ${pad2(m)}`;
  }

  function formatClock(totalSeconds) {
    const s = Math.max(0, Math.round(totalSeconds));
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${pad2(m)}:${pad2(sec)}`;
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ---------- IndexedDB Mirror (durability alongside localStorage) ----------
  function openIdb() {
    return new Promise((resolve) => {
      if (!('indexedDB' in window)) {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function idbGet(key) {
    const db = await openIdb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function idbSet(key, val) {
    const db = await openIdb();
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
    } catch {
      // Ignore IndexedDB quota/privacy mode errors
    }
  }

  // ---------- Seed Data (21 days sample) ----------
  function buildDemoState() {
    const today = todayKey();
    const habits = [
      { id: 'h_deepwork', name: 'Travail profond (90 min)', category: 'Concentration', goal: 5, time: '09:00', colorIdx: 0 },
      { id: 'h_read', name: 'Lecture 25 minutes', category: 'Apprentissage', goal: 6, time: '21:00', colorIdx: 1 },
      { id: 'h_sport', name: 'Marche ou sport 30 min', category: 'Santé', goal: 5, time: '18:00', colorIdx: 2 },
      { id: 'h_plan', name: 'Planifier la journée', category: 'Organisation', goal: 7, time: '08:15', colorIdx: 3 },
      { id: 'h_breath', name: 'Pause respiration / calme', category: 'Bien-être', goal: 6, time: '13:30', colorIdx: 4 }
    ];

    const logs = {};
    const pomodoros = [];
    const seedPattern = [
      [1, 1, 1, 1, 1], [1, 1, 0, 1, 1], [1, 1, 1, 1, 0], [0, 1, 1, 1, 1],
      [1, 1, 1, 1, 1], [1, 0, 1, 1, 1], [0, 1, 0, 1, 1], [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 0], [1, 1, 0, 1, 1], [1, 1, 1, 1, 1], [0, 1, 1, 1, 0],
      [1, 1, 1, 1, 1], [1, 0, 1, 1, 1], [1, 1, 1, 1, 1], [1, 1, 0, 1, 1],
      [0, 1, 1, 1, 1], [1, 1, 1, 1, 1], [1, 1, 1, 1, 0], [1, 1, 1, 1, 1],
      [1, 0, 1, 1, 1]
    ];
    const pomoCounts = [4, 3, 5, 2, 4, 3, 1, 4, 3, 5, 4, 2, 6, 3, 4, 3, 2, 5, 4, 3, 2];
    const sampleNotes = [
      'Rédaction du rapport',
      'Revue des notes de lecture',
      'Structuration du planning',
      'Bloc de concentration',
      'Synthèse hebdomadaire'
    ];
    const focusHabits = ['h_deepwork', 'h_read', 'h_plan', 'h_deepwork', 'h_read'];

    for (let offset = 20; offset >= 0; offset--) {
      const key = addDays(today, -offset);
      const idx = 20 - offset;
      const row = seedPattern[idx];
      logs[key] = {};
      habits.forEach((h, hIdx) => {
        if (row[hIdx] === 1) {
          if (offset === 0 && hIdx >= 3) return;
          logs[key][h.id] = true;
        }
      });

      const count = offset === 0 ? 2 : pomoCounts[idx];
      for (let p = 0; p < count; p++) {
        const hour = 9 + p * 2;
        pomodoros.push({
          id: `p_${key}_${p}`,
          date: key,
          duration: p % 4 === 3 ? 30 : 25,
          habitId: focusHabits[(idx + p) % focusHabits.length],
          note: sampleNotes[(idx + p) % sampleNotes.length],
          time: `${pad2(Math.min(hour, 20))}:${p % 2 === 0 ? '00' : '30'}`
        });
      }
    }

    const events = [
      {
        id: 'e_1',
        date: today,
        time: '10:30',
        title: 'Bilan hebdomadaire des objectifs',
        priority: 'haute',
        done: true,
        habitId: 'h_plan',
        note: 'Vérifier les priorités de la semaine.'
      },
      {
        id: 'e_2',
        date: today,
        time: '15:00',
        title: 'Session d’écriture concentrée (2 Pomodoros)',
        priority: 'normale',
        done: false,
        habitId: 'h_deepwork',
        note: 'Mettre le téléphone en mode silencieux.'
      },
      {
        id: 'e_3',
        date: today,
        time: '18:15',
        title: 'Course légère au parc',
        priority: 'basse',
        done: false,
        habitId: 'h_sport',
        note: '30 minutes à rythme tranquille.'
      },
      {
        id: 'e_4',
        date: addDays(today, 1),
        time: '09:30',
        title: 'Préparation présentation projet',
        priority: 'haute',
        done: false,
        habitId: 'h_deepwork',
        note: ''
      },
      {
        id: 'e_5',
        date: addDays(today, 2),
        time: '19:00',
        title: 'Finir le chapitre 5 du livre',
        priority: 'normale',
        done: false,
        habitId: 'h_read',
        note: ''
      }
    ];

    return {
      habits,
      logs,
      pomodoros,
      events,
      settings: {
        focusMin: 25,
        shortMin: 5,
        longMin: 15,
        sound: true,
        theme: 'auto'
      },
      updatedAt: Date.now()
    };
  }

  function normalizeState(raw) {
    if (!raw || !Array.isArray(raw.habits)) return null;
    return {
      habits: raw.habits,
      logs: raw.logs && typeof raw.logs === 'object' ? raw.logs : {},
      pomodoros: Array.isArray(raw.pomodoros) ? raw.pomodoros : [],
      events: Array.isArray(raw.events) ? raw.events : [],
      settings: {
        focusMin: Math.max(1, Math.min(90, Number(raw.settings?.focusMin) || 25)),
        shortMin: Math.max(1, Math.min(30, Number(raw.settings?.shortMin) || 5)),
        longMin: Math.max(5, Math.min(60, Number(raw.settings?.longMin) || 15)),
        sound: raw.settings?.sound !== false,
        theme: ['auto', 'light', 'dark'].includes(raw.settings?.theme) ? raw.settings.theme : 'auto'
      },
      updatedAt: Number(raw.updatedAt) || Date.now()
    };
  }

  function loadStateSync() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return normalizeState(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  let hasLocalData = false;
  let state = loadStateSync();
  if (state) {
    hasLocalData = true;
  } else {
    state = buildDemoState();
  }

  let lastSavedTime = state.updatedAt || Date.now();
  let cloudSync = {
    enabled: false,
    db: null,
    docRef: null,
    unsubscribe: null,
    applyingRemote: false,
    status: 'local', // 'local' | 'syncing' | 'connected' | 'error'
    pushTimer: null
  };

  function updateFooterAndStatus() {
    const dot = document.getElementById('sync-status-dot');
    const savedEl = document.getElementById('footer-last-saved');
    const t = new Date(lastSavedTime);
    savedEl.textContent = `Dernière sauvegarde : ${pad2(t.getHours())}:${pad2(t.getMinutes())}`;

    dot.classList.remove('is-offline', 'is-syncing', 'is-error');
    if (!navigator.onLine) {
      dot.textContent = 'Hors ligne (sauvegardé)';
      dot.classList.add('is-offline');
    } else if (cloudSync.status === 'connected') {
      dot.textContent = 'Cloud synchronisé';
    } else if (cloudSync.status === 'syncing') {
      dot.textContent = 'Synchronisation…';
      dot.classList.add('is-syncing');
    } else if (cloudSync.status === 'error') {
      dot.textContent = 'Erreur synchro (local OK)';
      dot.classList.add('is-error');
    } else {
      dot.textContent = 'Mémoire locale active';
    }
  }

  function saveState({ skipCloud = false } = {}) {
    state.updatedAt = Date.now();
    lastSavedTime = state.updatedAt;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
    idbSet(IDB_STATE_KEY, state);
    updateFooterAndStatus();

    if (!skipCloud && cloudSync.enabled && cloudSync.docRef) {
      clearTimeout(cloudSync.pushTimer);
      cloudSync.pushTimer = setTimeout(() => {
        pushStateToCloud();
      }, 650);
    }
  }

  // ---------- Restore from IndexedDB if localStorage was cleared ----------
  async function hydrateFromIndexedDb() {
    const fromIdb = normalizeState(await idbGet(IDB_STATE_KEY));
    if (fromIdb && (!hasLocalData || fromIdb.updatedAt > state.updatedAt)) {
      state = fromIdb;
      hasLocalData = true;
      applyTheme(state.settings.theme);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch { /* ignore */ }
      renderAll();
      showToast('Sessions précédentes restaurées.');
    } else if (!hasLocalData) {
      saveState({ skipCloud: true });
    }
  }

  // Request persistent storage so browsers don't evict history
  async function requestStoragePersistence() {
    if (!navigator.storage || !navigator.storage.persist) return;
    try {
      const already = await navigator.storage.persisted();
      const granted = already || (await navigator.storage.persist());
      const el = document.getElementById('footer-storage-info');
      const health = document.getElementById('storage-health-text');
      if (granted) {
        el.textContent = 'Stockage persistant protégé sur cet appareil.';
        health.textContent = 'Stockage persistant activé : votre navigateur protège votre historique contre l’effacement automatique.';
      }
    } catch {
      // Ignore silently
    }
  }

  // ---------- Theme Management ----------
  function applyTheme(theme) {
    const valid = ['auto', 'light', 'dark'].includes(theme) ? theme : 'auto';
    document.documentElement.setAttribute('data-theme', valid);
    document.querySelectorAll('[data-theme-pick]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.themePick === valid));
    });
  }

  // ---------- UI Transient State ----------
  const VALID_TABS = ['overview', 'habits', 'pomodoro', 'charts', 'calendar'];
  let activeTab = 'overview';
  let selectedCategory = 'Toutes';
  let chartRange = 7;
  let chartMetric = 'sessions';
  let selectedDate = todayKey();
  const nowDate = new Date();
  let calYear = nowDate.getFullYear();
  let calMonth = nowDate.getMonth();
  let historyLimit = 20;

  // ---------- Timer State (persisted & recovered across reloads!) ----------
  function loadTimerState() {
    const fallback = {
      mode: 'focus',
      running: false,
      endTime: null,
      remainingSec: state.settings.focusMin * 60,
      totalSec: state.settings.focusMin * 60,
      cycleCount: 0,
      linkedHabitId: state.habits[0]?.id || '',
      note: ''
    };
    try {
      const raw = localStorage.getItem(TIMER_KEY);
      if (!raw) return fallback;
      const t = JSON.parse(raw);
      return {
        mode: ['focus', 'short', 'long'].includes(t.mode) ? t.mode : 'focus',
        running: Boolean(t.running),
        endTime: t.endTime ? Number(t.endTime) : null,
        remainingSec: Number.isFinite(t.remainingSec) ? Math.max(0, t.remainingSec) : fallback.remainingSec,
        totalSec: Number.isFinite(t.totalSec) && t.totalSec > 0 ? t.totalSec : fallback.totalSec,
        cycleCount: Number(t.cycleCount) || 0,
        linkedHabitId: typeof t.linkedHabitId === 'string' ? t.linkedHabitId : '',
        note: typeof t.note === 'string' ? t.note : ''
      };
    } catch {
      return fallback;
    }
  }

  const timer = loadTimerState();
  let timerIntervalId = null;

  function saveTimerState() {
    try {
      localStorage.setItem(TIMER_KEY, JSON.stringify({
        mode: timer.mode,
        running: timer.running,
        endTime: timer.endTime,
        remainingSec: timer.remainingSec,
        totalSec: timer.totalSec,
        cycleCount: timer.cycleCount,
        linkedHabitId: timer.linkedHabitId,
        note: timer.note
      }));
    } catch {
      // Ignore
    }
  }

  function recoverTimerOnBoot() {
    if (!timer.running || !timer.endTime) return;
    const now = Date.now();
    const diffSec = Math.ceil((timer.endTime - now) / 1000);
    if (diffSec <= 0) {
      // Session ended while the tab/phone was closed! Record it accurately.
      if (timer.mode === 'focus') {
        const endDate = new Date(timer.endTime);
        const mins = Math.max(1, Math.round(timer.totalSec / 60));
        state.pomodoros.push({
          id: uid('pomo'),
          date: toDateKey(endDate),
          duration: mins,
          habitId: timer.linkedHabitId || '',
          note: (timer.note || '').trim() || 'Séance Pomodoro terminée',
          time: `${pad2(endDate.getHours())}:${pad2(endDate.getMinutes())}`
        });
        timer.cycleCount++;
        timer.note = '';
        saveState();
        timer.mode = timer.cycleCount % 4 === 0 ? 'long' : 'short';
        showToast(`Votre séance de ${mins} min terminée en arrière-plan a été enregistrée.`);
      } else {
        timer.mode = 'focus';
        showToast('Votre pause est terminée — prêt pour une nouvelle séance !');
      }
      timer.running = false;
      timer.endTime = null;
      timer.totalSec = getModeDurationSec(timer.mode);
      timer.remainingSec = timer.totalSec;
      saveTimerState();
    } else {
      timer.remainingSec = diffSec;
      clearInterval(timerIntervalId);
      timerIntervalId = setInterval(tickTimer, 250);
    }
  }

  // ---------- Helper Queries ----------
  function getHabitById(id) {
    return state.habits.find((h) => h.id === id) || null;
  }

  function isHabitDone(dateKey, habitId) {
    return Boolean(state.logs[dateKey]?.[habitId]);
  }

  function toggleHabitLog(dateKey, habitId) {
    if (!state.logs[dateKey]) state.logs[dateKey] = {};
    if (state.logs[dateKey][habitId]) {
      delete state.logs[dateKey][habitId];
    } else {
      state.logs[dateKey][habitId] = true;
    }
    saveState();
    renderAll();
  }

  function getCompletedCountForDate(dateKey) {
    const dayLog = state.logs[dateKey] || {};
    return state.habits.reduce((acc, h) => acc + (dayLog[h.id] ? 1 : 0), 0);
  }

  function getPomodorosForDate(dateKey) {
    return state.pomodoros.filter((p) => p.date === dateKey);
  }

  function getEventsForDate(dateKey) {
    return state.events
      .filter((e) => e.date === dateKey)
      .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
  }

  function computeHabitStreak(habitId) {
    const today = todayKey();
    let cursor = isHabitDone(today, habitId) ? today : addDays(today, -1);
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      if (isHabitDone(cursor, habitId)) {
        streak++;
        cursor = addDays(cursor, -1);
      } else {
        break;
      }
    }
    return streak;
  }

  function getBestStreakInfo() {
    let best = 0;
    let bestName = '—';
    state.habits.forEach((h) => {
      const s = computeHabitStreak(h.id);
      if (s > best) {
        best = s;
        bestName = h.name;
      }
    });
    return { best, bestName };
  }

  function getModeDurationSec(mode) {
    if (mode === 'short') return state.settings.shortMin * 60;
    if (mode === 'long') return state.settings.longMin * 60;
    return state.settings.focusMin * 60;
  }

  function getModeLabel(mode) {
    if (mode === 'short') return 'Pause courte';
    if (mode === 'long') return 'Pause longue';
    return 'Concentration';
  }

  // ---------- Toast ----------
  let toastTimeout = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      el.classList.remove('is-visible');
    }, 3200);
  }

  // ---------- Web Audio Chime ----------
  function playChime() {
    if (!state.settings.sound) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.1, ctx.currentTime + i * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.14 + 0.7);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.14);
        osc.stop(ctx.currentTime + i * 0.14 + 0.75);
      });
    } catch {
      // Ignore
    }
  }

  // ---------- Progress Ring fallback ----------
  function setupProgressRings() {
    if (!CSS.supports('width: attr(value type(<number>))')) {
      document.querySelectorAll('progress.progress-ring').forEach((ring) => {
        ring.style.setProperty('--value', ring.getAttribute('value') || '0');
        const obs = new MutationObserver(() => {
          ring.style.setProperty('--value', ring.getAttribute('value') || '0');
        });
        obs.observe(ring, { attributes: true, attributeFilter: ['value'] });
      });
    }
  }

  // ---------- Dialog fallback ----------
  function setupDialogs() {
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
        dialog.addEventListener('pointerup', (e) => {
          if (pressedOutside && outside(e, dialog)) dialog.close();
        });
      });
    }
  }

  function askConfirm(title, message, confirmLabel = 'Confirmer') {
    return new Promise((resolve) => {
      const dialog = document.getElementById('dialog-confirm');
      document.getElementById('dialog-confirm-title').textContent = title;
      document.getElementById('dialog-confirm-text').textContent = message;
      dialog.querySelector('button[value="confirm"]').textContent = confirmLabel;
      dialog.returnValue = '';
      const onClose = () => {
        const res = dialog.returnValue === 'confirm';
        dialog.returnValue = '';
        dialog.removeEventListener('close', onClose);
        resolve(res);
      };
      dialog.addEventListener('close', onClose);
      dialog.showModal();
    });
  }

  // ---------- Tabs + URL hash deep link ----------
  const tabButtons = Array.from(document.querySelectorAll('[role="tab"]'));
  const tabPanels = Array.from(document.querySelectorAll('[role="tabpanel"]'));

  function switchTab(tabId, focusTab = false, updateHash = true) {
    if (!VALID_TABS.includes(tabId)) tabId = 'overview';
    activeTab = tabId;
    tabButtons.forEach((btn) => {
      const selected = btn.dataset.tab === tabId;
      btn.setAttribute('aria-selected', String(selected));
      btn.tabIndex = selected ? 0 : -1;
      if (selected) {
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        if (focusTab) btn.focus();
      }
    });
    tabPanels.forEach((panel) => {
      const isMatch = panel.id === `panel-${tabId}`;
      if (isMatch) {
        panel.hidden = false;
        panel.setAttribute('tabindex', '0');
      } else {
        panel.hidden = 'until-found';
        panel.removeAttribute('tabindex');
      }
    });
    if (updateHash && window.location.hash !== `#${tabId}`) {
      history.replaceState(null, '', `#${tabId}`);
    }
    updateMiniTimerBar();
    if (tabId === 'charts') renderChartsPanel();
    else if (tabId === 'overview') renderOverviewChart();
  }

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    btn.addEventListener('keydown', (e) => {
      let nextIdx = -1;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabButtons.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabButtons.length - 1;
      if (nextIdx !== -1) {
        e.preventDefault();
        switchTab(tabButtons[nextIdx].dataset.tab, true);
      }
    });
  });

  tabPanels.forEach((panel) => {
    panel.addEventListener('beforematch', () => {
      switchTab(panel.id.replace('panel-', ''));
    });
  });

  document.querySelectorAll('[data-goto-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.gotoTab));
  });

  // ---------- Pomodoro Timer ----------
  function updateTimerUI() {
    const elapsed = timer.totalSec - timer.remainingSec;
    const pct = timer.totalSec > 0 ? Math.min(100, Math.max(0, Math.round((elapsed / timer.totalSec) * 100))) : 0;
    const clockText = formatClock(timer.remainingSec);
    const phaseText = getModeLabel(timer.mode);

    if (timer.running) {
      document.title = `${clockText} · ${phaseText} — Cadence`;
    } else {
      document.title = 'Cadence — Habitudes, Pomodoro & Calendrier';
    }

    const ovRing = document.getElementById('overview-ring');
    ovRing.setAttribute('value', String(pct));
    ovRing.dataset.phase = timer.mode;
    ovRing.setAttribute('aria-valuetext', `${phaseText} : ${clockText} restant`);
    document.getElementById('overview-pomo-clock').textContent = clockText;
    document.getElementById('overview-pomo-phase').textContent = timer.mode === 'focus' ? 'Focus' : 'Pause';
    document.getElementById('overview-pomo-subtitle').textContent = phaseText;
    document.getElementById('overview-pomo-start').textContent = timer.running ? 'Pause' : (timer.remainingSec < timer.totalSec ? 'Reprendre' : 'Démarrer');

    const stRing = document.getElementById('studio-ring');
    stRing.setAttribute('value', String(pct));
    stRing.dataset.phase = timer.mode;
    stRing.setAttribute('aria-valuetext', `${phaseText} : ${clockText} restant`);
    document.getElementById('studio-pomo-clock').textContent = clockText;
    document.getElementById('studio-pomo-phase').textContent = phaseText;
    document.getElementById('studio-pomo-cycle-label').textContent = `Cycle ${(timer.cycleCount % 4) + 1} sur 4`;
    document.getElementById('studio-pomo-start').textContent = timer.running ? 'Pause' : (timer.remainingSec < timer.totalSec ? 'Reprendre' : 'Démarrer');

    document.querySelectorAll('[data-pomo-mode]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.pomoMode === timer.mode));
    });

    document.getElementById('studio-cycle-dots').innerHTML = [0, 1, 2, 3].map((i) => {
      const filled = i < (timer.cycleCount % 4);
      return `<span class="cycle-dot" style="background: ${filled ? 'var(--chart-1)' : 'color-mix(in srgb, var(--border) 80%, transparent)'};" title="Cycle ${i + 1}"></span>`;
    }).join('');

    const ovSel = document.getElementById('overview-pomo-habit');
    const stSel = document.getElementById('studio-pomo-habit');
    if (ovSel.value !== timer.linkedHabitId) ovSel.value = timer.linkedHabitId;
    if (stSel.value !== timer.linkedHabitId) stSel.value = timer.linkedHabitId;

    const noteEl = document.getElementById('studio-pomo-note');
    if (document.activeElement !== noteEl && noteEl.value !== timer.note) {
      noteEl.value = timer.note;
    }

    updateMiniTimerBar();
  }

  function updateMiniTimerBar() {
    const bar = document.getElementById('mini-timer-bar');
    const show = timer.running && activeTab !== 'pomodoro' && activeTab !== 'overview';
    bar.hidden = !show;
    if (show) {
      document.getElementById('mini-timer-phase').textContent = getModeLabel(timer.mode);
      document.getElementById('mini-timer-clock').textContent = formatClock(timer.remainingSec);
      const habit = getHabitById(timer.linkedHabitId);
      document.getElementById('mini-timer-habit').textContent = habit ? `· ${habit.name}` : '';
      document.getElementById('mini-timer-toggle').textContent = timer.running ? 'Pause' : 'Reprendre';
    }
  }

  function setTimerMode(mode) {
    pauseTimer();
    timer.mode = mode;
    timer.totalSec = getModeDurationSec(mode);
    timer.remainingSec = timer.totalSec;
    saveTimerState();
    updateTimerUI();
  }

  function startTimer() {
    if (timer.running) return;
    if (timer.remainingSec <= 0) {
      timer.remainingSec = getModeDurationSec(timer.mode);
      timer.totalSec = timer.remainingSec;
    }
    timer.running = true;
    timer.endTime = Date.now() + timer.remainingSec * 1000;
    clearInterval(timerIntervalId);
    timerIntervalId = setInterval(tickTimer, 250);
    saveTimerState();
    updateTimerUI();
  }

  function pauseTimer() {
    if (timer.running && timer.endTime) {
      timer.remainingSec = Math.max(0, Math.round((timer.endTime - Date.now()) / 1000));
    }
    timer.running = false;
    timer.endTime = null;
    clearInterval(timerIntervalId);
    timerIntervalId = null;
    saveTimerState();
    updateTimerUI();
  }

  function toggleTimer() {
    if (timer.running) pauseTimer();
    else startTimer();
  }

  function resetTimer() {
    pauseTimer();
    timer.totalSec = getModeDurationSec(timer.mode);
    timer.remainingSec = timer.totalSec;
    saveTimerState();
    updateTimerUI();
  }

  function completeCurrentPhase(manualSkip = false) {
    const finishedMode = timer.mode;
    pauseTimer();
    if (!manualSkip) playChime();
    if (finishedMode === 'focus' && !manualSkip) {
      const now = new Date();
      const mins = Math.max(1, Math.round(timer.totalSec / 60));
      state.pomodoros.push({
        id: uid('pomo'),
        date: todayKey(),
        duration: mins,
        habitId: timer.linkedHabitId || '',
        note: (timer.note || '').trim() || 'Séance Pomodoro',
        time: `${pad2(now.getHours())}:${pad2(now.getMinutes())}`
      });
      timer.note = '';
      document.getElementById('studio-pomo-note').value = '';
      timer.cycleCount++;
      saveState();
      showToast(`Séance de ${mins} min enregistrée !`);
      renderAll();
      setTimerMode(timer.cycleCount % 4 === 0 ? 'long' : 'short');
    } else if (finishedMode === 'focus' && manualSkip) {
      setTimerMode('short');
    } else {
      if (!manualSkip) showToast('Pause terminée — prêt pour un nouveau cycle !');
      setTimerMode('focus');
    }
  }

  function tickTimer() {
    if (!timer.running || !timer.endTime) return;
    const left = Math.ceil((timer.endTime - Date.now()) / 1000);
    if (left <= 0) {
      timer.remainingSec = 0;
      updateTimerUI();
      completeCurrentPhase(false);
      return;
    }
    if (left !== timer.remainingSec) {
      timer.remainingSec = left;
      updateTimerUI();
    }
  }

  // ---------- Render Functions ----------
  function habitCheckIcon() {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>`;
  }

  function editIcon() {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>`;
  }

  function trashIcon() {
    return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"></path></svg>`;
  }

  function priorityBadge(priority) {
    if (priority === 'haute') return `<span class="badge badge-high">Haute</span>`;
    if (priority === 'basse') return `<span class="badge badge-low">Basse</span>`;
    return '';
  }

  function renderHeaderAndKPIs() {
    const today = todayKey();
    document.getElementById('header-date').textContent = formatLongDate(today);

    const totalHabits = state.habits.length;
    const doneToday = getCompletedCountForDate(today);
    const pct = totalHabits ? Math.round((doneToday / totalHabits) * 100) : 0;
    document.getElementById('kpi-habits-today').textContent = `${doneToday}/${totalHabits}`;
    document.getElementById('kpi-habits-pct').textContent = `${pct}%`;
    document.getElementById('kpi-habits-bar').style.width = `${pct}%`;

    const pomoToday = getPomodorosForDate(today);
    const pomoMinsToday = pomoToday.reduce((sum, p) => sum + p.duration, 0);
    let pomoWeek = 0;
    for (let i = 0; i < 7; i++) pomoWeek += getPomodorosForDate(addDays(today, -i)).length;
    document.getElementById('kpi-pomo-today').textContent = String(pomoToday.length);
    document.getElementById('kpi-pomo-mins').textContent = formatDurationMin(pomoMinsToday);
    document.getElementById('kpi-pomo-week').textContent = `${pomoWeek} cette semaine`;

    const { best, bestName } = getBestStreakInfo();
    document.getElementById('kpi-streak').textContent = `${best} j`;
    document.getElementById('kpi-streak-habit').textContent = best > 0 ? bestName : 'Lancez votre série !';

    const eventsToday = getEventsForDate(today);
    const eventsDone = eventsToday.filter((e) => e.done).length;
    const nextOpen = eventsToday.find((e) => !e.done);
    document.getElementById('kpi-events-today').textContent = `${eventsDone}/${eventsToday.length}`;
    document.getElementById('kpi-events-hint').textContent = eventsToday.length - eventsDone > 0 ? `${eventsToday.length - eventsDone} restante(s)` : 'À jour';
    document.getElementById('kpi-events-next').textContent = nextOpen ? `${nextOpen.time ? nextOpen.time + ' · ' : ''}${nextOpen.title}` : (eventsToday.length ? 'Toutes terminées' : 'Rien de prévu');
  }

  function populateHabitSelects() {
    const noneOpt = `<option value="">Aucune habitude</option>`;
    const habitOpts = state.habits.map((h) => `<option value="${escapeHtml(h.id)}">${escapeHtml(h.name)}</option>`).join('');
    ['overview-pomo-habit', 'studio-pomo-habit', 'event-habit', 'pomo-log-habit'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const prev = el.value;
      el.innerHTML = noneOpt + habitOpts;
      if (state.habits.some((h) => h.id === prev)) el.value = prev;
    });

    const hf = document.getElementById('history-habit-filter');
    if (hf) {
      const prev = hf.value;
      hf.innerHTML = `<option value="all">Toutes les habitudes</option>` + habitOpts;
      if (prev === 'all' || state.habits.some((h) => h.id === prev)) hf.value = prev || 'all';
      else hf.value = 'all';
    }

    if (timer.linkedHabitId && !state.habits.some((h) => h.id === timer.linkedHabitId)) {
      timer.linkedHabitId = '';
    }
    document.getElementById('overview-pomo-habit').value = timer.linkedHabitId;
    document.getElementById('studio-pomo-habit').value = timer.linkedHabitId;
  }

  function renderOverviewPanel() {
    const today = todayKey();
    const habitsEl = document.getElementById('overview-habits-list');
    if (state.habits.length === 0) {
      habitsEl.innerHTML = `<p class="empty-state">Ajoutez une première habitude pour commencer.</p>`;
    } else {
      habitsEl.innerHTML = state.habits.map((h) => {
        const done = isHabitDone(today, h.id);
        const streak = computeHabitStreak(h.id);
        const color = CHART_COLORS[h.colorIdx % CHART_COLORS.length];
        return `
          <div class="list-item row-between">
            <div class="row-center" style="flex: 1;">
              <button type="button" class="habit-check" role="checkbox" aria-checked="${done}"
                aria-label="Marquer ${escapeHtml(h.name)} comme ${done ? 'non fait' : 'fait'}"
                data-toggle-habit="${escapeHtml(h.id)}" data-toggle-date="${today}"
                style="${done ? `background: ${color};` : ''}">
                ${done ? habitCheckIcon() : ''}
              </button>
              <div class="list-item-main">
                <div class="list-item-title truncate ${done ? 'line-through muted' : ''}">${escapeHtml(h.name)}</div>
                <div class="list-item-sub">
                  <span>${escapeHtml(h.category)}</span>
                  ${h.time ? `<span class="tabular-nums">· ${escapeHtml(h.time)}</span>` : ''}
                </div>
              </div>
            </div>
            ${streak > 0 ? `<span class="badge tabular-nums" style="background: color-mix(in srgb, ${color} 15%, transparent); color: ${color};">${streak} j</span>` : ''}
          </div>
        `;
      }).join('');
    }

    const events = getEventsForDate(today);
    const evEl = document.getElementById('overview-events-list');
    if (events.length === 0) {
      evEl.innerHTML = `<p class="empty-state">Aucune tâche planifiée aujourd’hui.</p>`;
    } else {
      evEl.innerHTML = events.map((e) => `
        <div class="list-item row-between">
          <div class="row-center" style="flex: 1;">
            <button type="button" class="habit-check" role="checkbox" aria-checked="${e.done}"
              aria-label="Marquer ${escapeHtml(e.title)} comme ${e.done ? 'non terminée' : 'terminée'}"
              data-toggle-event="${escapeHtml(e.id)}"
              style="${e.done ? 'background: var(--primary);' : ''}">
              ${e.done ? habitCheckIcon() : ''}
            </button>
            <div class="list-item-main">
              <div class="list-item-title truncate ${e.done ? 'line-through muted' : ''}">${escapeHtml(e.title)}</div>
              <div class="list-item-sub">
                ${e.time ? `<span class="tabular-nums">${escapeHtml(e.time)}</span>` : '<span>Journée</span>'}
                ${e.note ? `<span class="truncate">· ${escapeHtml(e.note)}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="row-wrap" style="flex: none;">
            ${priorityBadge(e.priority)}
            <button type="button" class="btn btn-ghost btn-icon" data-edit-event="${escapeHtml(e.id)}" aria-label="Modifier ${escapeHtml(e.title)}">${editIcon()}</button>
          </div>
        </div>
      `).join('');
    }

    renderOverviewChart();
  }

  function renderHabitsPanel() {
    document.getElementById('habits-category-filters').innerHTML = CATEGORIES.map((cat) => `
      <button type="button" class="pill-btn" data-cat-filter="${escapeHtml(cat)}" aria-pressed="${selectedCategory === cat}">${escapeHtml(cat)}</button>
    `).join('');

    const filtered = selectedCategory === 'Toutes'
      ? state.habits
      : state.habits.filter((h) => h.category === selectedCategory);
    document.getElementById('habits-summary-label').textContent = `${filtered.length} habitude${filtered.length > 1 ? 's' : ''}`;

    const today = todayKey();
    const days = [];
    for (let i = 6; i >= 0; i--) days.push(addDays(today, -i));

    document.getElementById('habits-matrix-head').innerHTML = `
      <th>Habitude</th>
      ${days.map((d) => `
        <th class="center">
          <div class="capitalize">${formatWeekdayShort(d)}</div>
          <div class="tabular-nums" style="${d === today ? 'color: var(--primary); font-weight: 700;' : ''}">${parseDateKey(d).getDate()}</div>
        </th>
      `).join('')}
      <th class="right">Série</th>
      <th style="width: 40px;"><span class="sr-only">Actions</span></th>
    `;

    const bodyEl = document.getElementById('habits-matrix-body');
    const emptyEl = document.getElementById('habits-empty-state');
    if (filtered.length === 0) {
      bodyEl.innerHTML = '';
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;

    bodyEl.innerHTML = filtered.map((h) => {
      const color = CHART_COLORS[h.colorIdx % CHART_COLORS.length];
      const streak = computeHabitStreak(h.id);
      const weekDone = days.filter((d) => isHabitDone(d, h.id)).length;
      return `
        <tr>
          <td>
            <div class="row-center" style="min-width: 160px;">
              <span class="legend-dot is-round" style="background: ${color};"></span>
              <div class="list-item-main">
                <div class="list-item-title truncate">${escapeHtml(h.name)}</div>
                <div class="list-item-sub">${escapeHtml(h.category)} · ${weekDone}/${h.goal} cette sem.</div>
              </div>
            </div>
          </td>
          ${days.map((d) => {
            const done = isHabitDone(d, h.id);
            return `
              <td class="center">
                <button type="button" class="habit-check" role="checkbox" aria-checked="${done}"
                  aria-label="${escapeHtml(h.name)} le ${formatShortDate(d)}"
                  data-toggle-habit="${escapeHtml(h.id)}" data-toggle-date="${d}"
                  style="${done ? `background: ${color};` : ''}">
                  ${done ? habitCheckIcon() : ''}
                </button>
              </td>
            `;
          }).join('')}
          <td class="right">
            <span class="text-xs tabular-nums" style="font-weight: 600; color: ${streak > 0 ? color : 'var(--muted-foreground)'};">${streak} j</span>
          </td>
          <td class="right">
            <button type="button" class="btn btn-ghost btn-icon" data-edit-habit="${escapeHtml(h.id)}" aria-label="Modifier ${escapeHtml(h.name)}">${editIcon()}</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderPomodoroPanel() {
    const today = todayKey();
    const sessions = getPomodorosForDate(today).slice().reverse();
    const mins = sessions.reduce((s, p) => s + p.duration, 0);
    document.getElementById('studio-log-summary').textContent = `${sessions.length} séance${sessions.length > 1 ? 's' : ''} · ${formatDurationMin(mins)}`;
    document.getElementById('studio-sound-toggle').checked = state.settings.sound;

    const listEl = document.getElementById('studio-sessions-list');
    if (sessions.length === 0) {
      listEl.innerHTML = `<p class="empty-state">Aucune séance aujourd’hui. Lancez le minuteur pour démarrer.</p>`;
    } else {
      listEl.innerHTML = sessions.map((p) => renderSessionRow(p)).join('');
    }

    renderPomodoroHistory();
    updateTimerUI();
  }

  function renderSessionRow(p) {
    const habit = getHabitById(p.habitId);
    const color = habit ? CHART_COLORS[habit.colorIdx % CHART_COLORS.length] : 'var(--chart-2)';
    return `
      <div class="list-item row-between">
        <div class="row-center" style="flex: 1;">
          <span class="legend-dot is-round" style="background: ${color};"></span>
          <div class="list-item-main">
            <div class="list-item-title truncate">${escapeHtml(p.note || 'Séance Pomodoro')}</div>
            <div class="list-item-sub tabular-nums">
              ${p.time ? `${escapeHtml(p.time)} · ` : ''}${p.duration} min${habit ? ` · ${escapeHtml(habit.name)}` : ''}
            </div>
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-icon" data-delete-pomo="${escapeHtml(p.id)}" aria-label="Supprimer cette séance">${trashIcon()}</button>
      </div>
    `;
  }

  function renderPomodoroHistory() {
    const habitFilter = document.getElementById('history-habit-filter').value || 'all';
    const q = (document.getElementById('history-search').value || '').trim().toLowerCase();

    const filtered = state.pomodoros
      .filter((p) => {
        if (habitFilter !== 'all' && p.habitId !== habitFilter) return false;
        if (q) {
          const habit = getHabitById(p.habitId);
          const hay = `${p.note || ''} ${habit ? habit.name : ''} ${p.date}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => `${b.date} ${b.time || '00:00'}`.localeCompare(`${a.date} ${a.time || '00:00'}`));

    const totalMins = filtered.reduce((s, p) => s + p.duration, 0);
    document.getElementById('history-summary').textContent = `${filtered.length} séance${filtered.length > 1 ? 's' : ''} au total · ${formatDurationMin(totalMins)}`;

    const el = document.getElementById('history-sessions-list');
    const moreWrap = document.getElementById('history-more-wrap');

    if (filtered.length === 0) {
      el.innerHTML = `<p class="empty-state">Aucune séance trouvée pour ce filtre.</p>`;
      moreWrap.hidden = true;
      return;
    }

    const slice = filtered.slice(0, historyLimit);
    const groups = [];
    let current = null;
    slice.forEach((p) => {
      if (!current || current.date !== p.date) {
        current = { date: p.date, items: [] };
        groups.push(current);
      }
      current.items.push(p);
    });

    el.innerHTML = groups.map((g) => {
      const dayMins = g.items.reduce((s, p) => s + p.duration, 0);
      return `
        <div>
          <div class="row-between history-date-head">
            <span>${escapeHtml(formatLongDate(g.date))}</span>
            <span class="tabular-nums">${g.items.length} · ${formatDurationMin(dayMins)}</span>
          </div>
          <div class="list-divided">${g.items.map((p) => renderSessionRow(p)).join('')}</div>
        </div>
      `;
    }).join('');

    moreWrap.hidden = filtered.length <= historyLimit;
  }

  // ---------- Interactive Combined SVG Chart ----------
  function buildSeriesData(rangeDays) {
    const today = todayKey();
    const data = [];
    for (let i = rangeDays - 1; i >= 0; i--) {
      const key = addDays(today, -i);
      const habitsDone = getCompletedCountForDate(key);
      const pomos = getPomodorosForDate(key);
      data.push({
        date: key,
        label: rangeDays <= 7 ? formatWeekdayShort(key) : String(parseDateKey(key).getDate()),
        fullLabel: formatLongDate(key),
        habitsDone,
        totalHabits: state.habits.length,
        pomoCount: pomos.length,
        pomoMins: pomos.reduce((s, p) => s + p.duration, 0)
      });
    }
    return data;
  }

  function renderCombinedChart(containerId, rangeDays, metric, heightPx = 240) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const data = buildSeriesData(rangeDays);
    const width = Math.max(container.clientWidth || 640, 320);
    const height = heightPx;
    const pad = { top: 22, right: 44, bottom: 32, left: 36 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxHabits = Math.max(state.habits.length, ...data.map((d) => d.habitsDone), 4);
    const pomoVals = data.map((d) => (metric === 'minutes' ? d.pomoMins : d.pomoCount));
    const maxPomoRaw = Math.max(...pomoVals, metric === 'minutes' ? 60 : 4);
    const maxPomo = metric === 'minutes' ? Math.ceil(maxPomoRaw / 30) * 30 : Math.ceil(maxPomoRaw);

    const step = plotW / data.length;
    const barW = Math.min(28, Math.max(6, step * 0.56));
    const yH = (v) => pad.top + plotH - (v / maxHabits) * plotH;
    const yP = (v) => pad.top + plotH - (v / maxPomo) * plotH;
    const xC = (i) => pad.left + step * i + step / 2;

    let gridHtml = '';
    for (let g = 0; g <= 4; g++) {
      const frac = g / 4;
      const y = pad.top + plotH - frac * plotH;
      const leftVal = Math.round(maxHabits * frac);
      const rightVal = Math.round(maxPomo * frac);
      gridHtml += `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}"
          stroke="var(--border)" stroke-dasharray="${g === 0 ? 'none' : '3 3'}" opacity="0.75" />
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="var(--muted-foreground)" font-size="12" class="tabular-nums">${leftVal}</text>
        <text x="${width - pad.right + 8}" y="${y + 4}" text-anchor="start" fill="var(--muted-foreground)" font-size="12" class="tabular-nums">${metric === 'minutes' ? rightVal + 'm' : rightVal}</text>
      `;
    }

    let barsHtml = '';
    const xLabelStride = rangeDays <= 10 ? 1 : (rangeDays <= 16 ? 2 : 5);
    data.forEach((d, i) => {
      const bx = xC(i) - barW / 2;
      const by = yH(d.habitsDone);
      const bh = Math.max(0, pad.top + plotH - by);
      barsHtml += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="${Math.min(5, barW / 2)}" fill="var(--chart-1)" opacity="0.82" />`;
      if (i % xLabelStride === 0 || i === data.length - 1) {
        barsHtml += `<text x="${xC(i).toFixed(1)}" y="${height - 8}" text-anchor="middle" fill="var(--muted-foreground)" font-size="12" class="capitalize">${escapeHtml(d.label)}</text>`;
      }
    });

    const points = data.map((d, i) => [xC(i), yP(metric === 'minutes' ? d.pomoMins : d.pomoCount)]);
    let pathD = '';
    if (points.length > 0) {
      pathD = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
      for (let i = 1; i < points.length; i++) {
        const prev = points[i - 1];
        const curr = points[i];
        const midX = (prev[0] + curr[0]) / 2;
        pathD += ` C ${midX.toFixed(1)} ${prev[1].toFixed(1)}, ${midX.toFixed(1)} ${curr[1].toFixed(1)}, ${curr[0].toFixed(1)} ${curr[1].toFixed(1)}`;
      }
    }

    let dotsHtml = '';
    points.forEach(([px, py], i) => {
      dotsHtml += `
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${rangeDays > 18 ? 3 : 4}" fill="var(--card)" stroke="var(--chart-2)" stroke-width="2.2" />
        <rect x="${(pad.left + step * i).toFixed(1)}" y="${pad.top}" width="${step.toFixed(1)}" height="${plotH}"
          fill="transparent" class="chart-hit" data-idx="${i}" style="cursor: pointer;" tabindex="0"
          aria-label="${escapeHtml(data[i].fullLabel)} : ${data[i].habitsDone}/${data[i].totalHabits} habitudes, ${data[i].pomoCount} séances (${data[i].pomoMins} min)" />
      `;
    });

    container.innerHTML = `
      <svg width="100%" viewBox="0 0 ${width} ${height}" role="img" aria-label="Graphique combiné des habitudes et séances Pomodoro">
        ${gridHtml}
        ${barsHtml}
        <path d="${pathD}" fill="none" stroke="var(--chart-2)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        ${dotsHtml}
      </svg>
      <div class="chart-tooltip"></div>
    `;

    const tooltip = container.querySelector('.chart-tooltip');
    const showTip = (idx, el) => {
      const d = data[idx];
      if (!d) return;
      tooltip.innerHTML = `
        <div style="font-weight: 600; margin-bottom: 4px;" class="capitalize">${escapeHtml(formatShortDate(d.date))}</div>
        <div class="row-center" style="gap: 6px;">
          <span class="legend-dot" style="width: 8px; height: 8px; background: var(--chart-1);"></span>
          <span class="tabular-nums">${d.habitsDone}/${d.totalHabits} habitudes</span>
        </div>
        <div class="row-center" style="gap: 6px; margin-top: 2px;">
          <span class="legend-dot is-round" style="width: 8px; height: 8px; background: var(--chart-2);"></span>
          <span class="tabular-nums">${d.pomoCount} Pomodoro · ${d.pomoMins} min</span>
        </div>
      `;
      const rect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const leftCenter = elRect.left - rect.left + elRect.width / 2;
      tooltip.classList.add('is-visible');
      const tipW = tooltip.offsetWidth || 165;
      tooltip.style.left = `${Math.max(8, Math.min(rect.width - tipW - 8, leftCenter - tipW / 2))}px`;
      tooltip.style.top = '8px';
    };
    const hideTip = () => tooltip.classList.remove('is-visible');

    container.querySelectorAll('.chart-hit').forEach((hit) => {
      const idx = Number(hit.dataset.idx);
      hit.addEventListener('mouseenter', () => showTip(idx, hit));
      hit.addEventListener('focus', () => showTip(idx, hit));
      hit.addEventListener('mouseleave', hideTip);
      hit.addEventListener('blur', hideTip);
      hit.addEventListener('click', () => {
        selectedDate = data[idx].date;
        const dObj = parseDateKey(selectedDate);
        calYear = dObj.getFullYear();
        calMonth = dObj.getMonth();
        switchTab('calendar');
        renderCalendarPanel();
      });
    });
  }

  function renderOverviewChart() {
    renderCombinedChart('overview-chart-container', 7, 'sessions', 210);
  }

  function renderChartsPanel() {
    document.querySelectorAll('[data-chart-range]').forEach((b) => {
      b.setAttribute('aria-pressed', String(Number(b.dataset.chartRange) === chartRange));
    });
    document.querySelectorAll('[data-chart-metric]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.chartMetric === chartMetric));
    });
    document.getElementById('main-chart-caption').textContent = `Sur les ${chartRange} derniers jours · Cliquez sur un jour pour l’ouvrir dans le calendrier`;
    document.getElementById('main-chart-legend-pomo').textContent = chartMetric === 'minutes' ? 'Minutes Pomodoro' : 'Séances Pomodoro';

    renderCombinedChart('main-chart-container', chartRange, chartMetric, 260);

    const data = buildSeriesData(chartRange);
    const totalHabitsDone = data.reduce((s, d) => s + d.habitsDone, 0);
    const possible = data.length * state.habits.length;
    const avgRate = possible > 0 ? Math.round((totalHabitsDone / possible) * 100) : 0;
    const totalPomo = data.reduce((s, d) => s + d.pomoCount, 0);
    const totalMins = data.reduce((s, d) => s + d.pomoMins, 0);

    document.getElementById('stat-total-habits').textContent = String(totalHabitsDone);
    document.getElementById('stat-avg-rate').textContent = `${avgRate}%`;
    document.getElementById('stat-total-pomo').textContent = String(totalPomo);
    document.getElementById('stat-total-focus').textContent = formatDurationMin(totalMins);

    const ratesEl = document.getElementById('habit-rates-list');
    if (state.habits.length === 0) {
      ratesEl.innerHTML = `<p class="empty-state">Aucune habitude à analyser.</p>`;
    } else {
      ratesEl.innerHTML = state.habits.map((h) => {
        const done = data.reduce((s, d) => s + (isHabitDone(d.date, h.id) ? 1 : 0), 0);
        const rate = Math.round((done / chartRange) * 100);
        const streak = computeHabitStreak(h.id);
        const color = CHART_COLORS[h.colorIdx % CHART_COLORS.length];
        return `
          <div class="stack-sm" style="gap: 0.35rem;">
            <div class="row-between text-xs">
              <span style="font-weight: 500;" class="truncate">${escapeHtml(h.name)}</span>
              <span class="tabular-nums muted" style="flex: none;">${done}/${chartRange} · <strong style="color: var(--foreground);">${rate}%</strong> · série ${streak} j</span>
            </div>
            <div class="bar-track is-thick">
              <div class="bar-fill" style="width: ${rate}%; background: ${color};"></div>
            </div>
          </div>
        `;
      }).join('');
    }

    const donutEl = document.getElementById('pomo-donut-container');
    const allowedDates = new Set(data.map((d) => d.date));
    const catTotals = {};
    let grandTotal = 0;
    state.pomodoros.forEach((p) => {
      if (!allowedDates.has(p.date)) return;
      const habit = getHabitById(p.habitId);
      const cat = habit ? habit.category : 'Général';
      catTotals[cat] = (catTotals[cat] || 0) + p.duration;
      grandTotal += p.duration;
    });

    const entries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
    if (grandTotal === 0) {
      donutEl.innerHTML = `<p class="empty-state">Aucune séance Pomodoro sur cette période.</p>`;
    } else {
      const r = 58;
      const circ = 2 * Math.PI * r;
      let offset = 0;
      const arcs = entries.map(([, mins], i) => {
        const dash = (mins / grandTotal) * circ;
        const arc = `<circle cx="78" cy="78" r="${r}" fill="none" stroke="${CHART_COLORS[i % CHART_COLORS.length]}" stroke-width="18"
          stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 78 78)" />`;
        offset += dash;
        return arc;
      }).join('');

      donutEl.innerHTML = `
        <div class="donut-box">
          <svg width="156" height="156" viewBox="0 0 156 156" role="img" aria-label="Répartition du temps Pomodoro par catégorie">
            <circle cx="78" cy="78" r="${r}" fill="none" stroke="color-mix(in srgb, var(--border) 65%, transparent)" stroke-width="18" />
            ${arcs}
          </svg>
          <div class="donut-center">
            <span class="stat-value tabular-nums" style="margin: 0;">${formatDurationMin(grandTotal)}</span>
            <span class="text-xs muted">${totalPomo} séances</span>
          </div>
        </div>
        <div class="stack-sm text-xs" style="width: 100%;">
          ${entries.map(([cat, mins], i) => `
            <div class="row-between">
              <span class="row-center" style="gap: 0.45rem;">
                <span class="legend-dot is-round" style="background: ${CHART_COLORS[i % CHART_COLORS.length]};"></span>
                <span class="truncate">${escapeHtml(cat)}</span>
              </span>
              <span class="tabular-nums muted" style="flex: none;">${formatDurationMin(mins)} (${Math.round((mins / grandTotal) * 100)}%)</span>
            </div>
          `).join('')}
        </div>
      `;
    }

    const today = todayKey();
    const cells = [];
    for (let i = 29; i >= 0; i--) {
      const key = addDays(today, -i);
      const hd = getCompletedCountForDate(key);
      const pc = getPomodorosForDate(key).length;
      const score = (state.habits.length ? hd / state.habits.length : 0) * 0.65 + Math.min(1, pc / 4) * 0.35;
      let bg = 'transparent';
      if (score > 0.8) bg = 'var(--chart-1)';
      else if (score > 0.55) bg = 'color-mix(in srgb, var(--chart-1) 75%, transparent)';
      else if (score > 0.3) bg = 'color-mix(in srgb, var(--chart-1) 50%, transparent)';
      else if (score > 0) bg = 'color-mix(in srgb, var(--chart-1) 25%, transparent)';
      cells.push(`
        <button type="button" class="heat-cell" data-open-date="${key}" style="background: ${bg};"
          title="${formatShortDate(key)} — ${hd}/${state.habits.length} habitudes, ${pc} Pomodoro"
          aria-label="${formatLongDate(key)} : ${hd} habitudes et ${pc} séances Pomodoro"></button>
      `);
    }
    document.getElementById('heatmap-grid').innerHTML = cells.join('');
  }

  // ---------- Calendar ----------
  function renderCalendarPanel() {
    const monthDate = new Date(calYear, calMonth, 1);
    document.getElementById('cal-month-title').textContent = monthDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

    const firstDayIdx = (monthDate.getDay() + 6) % 7;
    const gridStart = new Date(calYear, calMonth, 1 - firstDayIdx);
    const today = todayKey();

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const key = toDateKey(d);
      const isOutside = d.getMonth() !== calMonth;
      const isToday = key === today;
      const isSelected = key === selectedDate;
      const done = getCompletedCountForDate(key);
      const total = state.habits.length;
      const pomoCount = getPomodorosForDate(key).length;
      const evCount = getEventsForDate(key).length;

      cells.push(`
        <button type="button" class="cal-day ${isOutside ? 'is-outside' : ''} ${isToday ? 'is-today' : ''}"
          aria-pressed="${isSelected}" data-select-date="${key}"
          aria-label="${formatLongDate(key)} : ${done} habitudes, ${pomoCount} Pomodoros, ${evCount} tâches">
          <div class="row-between" style="width: 100%; gap: 2px;">
            <span class="text-xs tabular-nums" style="${isToday ? 'color: var(--primary); font-weight: 700;' : 'font-weight: 500;'}">${d.getDate()}</span>
            ${pomoCount > 0 ? `<span class="cal-day-pomo tabular-nums">${pomoCount}p</span>` : ''}
          </div>
          <div class="stack-sm" style="gap: 4px; width: 100%; margin-top: 4px;">
            ${total > 0 && done > 0 ? `<div class="cal-day-bar"><span style="width: ${Math.round((done / total) * 100)}%; background: var(--chart-1);"></span></div>` : ''}
            <div class="cal-dots">
              ${done > 0 ? `<span class="cal-dot mobile-only" style="background: var(--chart-1);"></span>` : ''}
              ${pomoCount > 0 ? `<span class="cal-dot mobile-only" style="background: var(--chart-2);"></span>` : ''}
              ${evCount > 0 ? `<span class="cal-dot" style="background: var(--chart-4);"></span><span class="hidden-mobile text-xs muted tabular-nums">${evCount}</span>` : ''}
            </div>
          </div>
        </button>
      `);
    }
    document.getElementById('cal-grid').innerHTML = cells.join('');
    renderSelectedDayInspector();
  }

  function renderSelectedDayInspector() {
    document.getElementById('day-panel-title').textContent = formatLongDate(selectedDate);
    const done = getCompletedCountForDate(selectedDate);
    const pomos = getPomodorosForDate(selectedDate);
    const evs = getEventsForDate(selectedDate);
    document.getElementById('day-panel-subtitle').textContent = `${done}/${state.habits.length} habitudes · ${pomos.length} Pomodoro · ${evs.length} tâche${evs.length > 1 ? 's' : ''}`;
    document.getElementById('day-habits-ratio').textContent = `${done}/${state.habits.length}`;

    const evEl = document.getElementById('day-events-list');
    if (evs.length === 0) {
      evEl.innerHTML = `<p class="empty-state" style="padding: 1rem;">Aucune tâche pour cette date.</p>`;
    } else {
      evEl.innerHTML = evs.map((e) => `
        <div class="list-item row-start">
          <div class="row-center" style="align-items: flex-start; flex: 1;">
            <button type="button" class="habit-check" style="margin-top: 2px; ${e.done ? 'background: var(--primary);' : ''}" role="checkbox" aria-checked="${e.done}"
              aria-label="Marquer ${escapeHtml(e.title)} comme ${e.done ? 'non fait' : 'fait'}"
              data-toggle-event="${escapeHtml(e.id)}">
              ${e.done ? habitCheckIcon() : ''}
            </button>
            <div class="list-item-main">
              <div class="list-item-title ${e.done ? 'line-through muted' : ''}">${escapeHtml(e.title)}</div>
              <div class="list-item-sub">
                ${e.time ? `<span class="tabular-nums">${escapeHtml(e.time)}</span>` : ''}
                ${priorityBadge(e.priority)}
              </div>
              ${e.note ? `<p class="text-xs muted" style="margin-top: 4px;">${escapeHtml(e.note)}</p>` : ''}
            </div>
          </div>
          <button type="button" class="btn btn-ghost btn-icon" data-edit-event="${escapeHtml(e.id)}" aria-label="Modifier ${escapeHtml(e.title)}">${editIcon()}</button>
        </div>
      `).join('');
    }

    const habEl = document.getElementById('day-habits-list');
    if (state.habits.length === 0) {
      habEl.innerHTML = `<p class="text-xs muted">Aucune habitude configurée.</p>`;
    } else {
      habEl.innerHTML = state.habits.map((h) => {
        const isDone = isHabitDone(selectedDate, h.id);
        const color = CHART_COLORS[h.colorIdx % CHART_COLORS.length];
        return `
          <div class="row-center" style="padding: 0.45rem 0;">
            <button type="button" class="habit-check" role="checkbox" aria-checked="${isDone}"
              aria-label="${escapeHtml(h.name)} le ${formatShortDate(selectedDate)}"
              data-toggle-habit="${escapeHtml(h.id)}" data-toggle-date="${selectedDate}"
              style="${isDone ? `background: ${color};` : ''}">
              ${isDone ? habitCheckIcon() : ''}
            </button>
            <span class="text-sm truncate ${isDone ? 'muted' : ''}">${escapeHtml(h.name)}</span>
          </div>
        `;
      }).join('');
    }

    const pomoEl = document.getElementById('day-pomo-list');
    if (pomos.length === 0) {
      pomoEl.innerHTML = `<p class="text-xs muted">Aucune séance enregistrée ce jour-là.</p>`;
    } else {
      pomoEl.innerHTML = pomos.map((p) => `
        <div class="row-between" style="padding: 0.2rem 0;">
          <span class="truncate">${p.time ? `<span class="tabular-nums muted">${escapeHtml(p.time)}</span> · ` : ''}${escapeHtml(p.note || 'Séance')}</span>
          <span class="tabular-nums" style="font-weight: 600; color: var(--chart-2); flex: none;">${p.duration} min</span>
        </div>
      `).join('');
    }
  }

  function renderAll() {
    populateHabitSelects();
    renderHeaderAndKPIs();
    renderOverviewPanel();
    renderHabitsPanel();
    renderPomodoroPanel();
    if (activeTab === 'charts') renderChartsPanel();
    renderCalendarPanel();
    updateFooterAndStatus();
  }

  // ---------- Modals: Habit ----------
  let selectedColorIdx = 0;
  function renderColorPicker() {
    document.getElementById('habit-color-picker').innerHTML = CHART_COLORS.map((c, idx) => `
      <button type="button" role="radio" aria-checked="${selectedColorIdx === idx}" aria-label="Couleur ${idx + 1}"
        data-pick-color="${idx}" class="color-swatch" style="background: ${c};"></button>
    `).join('');
  }

  function openHabitDialog(habitId = null) {
    const dialog = document.getElementById('dialog-habit');
    const h = habitId ? getHabitById(habitId) : null;
    document.getElementById('dialog-habit-title').textContent = h ? 'Modifier l’habitude' : 'Nouvelle habitude';
    document.getElementById('habit-id').value = h ? h.id : '';
    document.getElementById('habit-name').value = h ? h.name : '';
    document.getElementById('habit-category').value = h ? h.category : 'Concentration';
    document.getElementById('habit-goal').value = h ? String(h.goal) : '7';
    document.getElementById('habit-time').value = h?.time || '';
    selectedColorIdx = h ? (h.colorIdx % CHART_COLORS.length) : (state.habits.length % CHART_COLORS.length);
    renderColorPicker();
    document.getElementById('btn-habit-delete').hidden = !h;
    dialog.returnValue = '';
    dialog.showModal();
  }

  document.getElementById('habit-color-picker').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-color]');
    if (!btn) return;
    selectedColorIdx = Number(btn.dataset.pickColor);
    renderColorPicker();
  });

  document.getElementById('dialog-habit').addEventListener('close', function () {
    if (this.returnValue !== 'save') { this.returnValue = ''; return; }
    this.returnValue = '';
    const id = document.getElementById('habit-id').value;
    const name = document.getElementById('habit-name').value.trim();
    if (!name) return;
    const payload = {
      name,
      category: document.getElementById('habit-category').value,
      goal: Number(document.getElementById('habit-goal').value) || 7,
      time: document.getElementById('habit-time').value || '',
      colorIdx: selectedColorIdx
    };
    if (id) {
      const idx = state.habits.findIndex((x) => x.id === id);
      if (idx !== -1) state.habits[idx] = { ...state.habits[idx], ...payload };
      showToast('Habitude mise à jour.');
    } else {
      state.habits.push({ id: uid('h'), ...payload });
      showToast('Nouvelle habitude ajoutée.');
    }
    saveState();
    renderAll();
  });

  document.getElementById('btn-habit-delete').addEventListener('click', async () => {
    const id = document.getElementById('habit-id').value;
    const h = getHabitById(id);
    if (!h) return;
    document.getElementById('dialog-habit').close('cancel');
    const ok = await askConfirm('Supprimer cette habitude ?', `« ${h.name} » et son historique seront retirés.`, 'Supprimer');
    if (!ok) return;
    state.habits = state.habits.filter((x) => x.id !== id);
    Object.keys(state.logs).forEach((dk) => { delete state.logs[dk][id]; });
    saveState();
    showToast('Habitude supprimée.');
    renderAll();
  });

  // ---------- Modals: Event ----------
  function openEventDialog({ eventId = null, defaultDate = null } = {}) {
    const dialog = document.getElementById('dialog-event');
    populateHabitSelects();
    const ev = eventId ? state.events.find((x) => x.id === eventId) : null;
    document.getElementById('dialog-event-title').textContent = ev ? 'Modifier la tâche' : 'Nouvelle tâche';
    document.getElementById('event-id').value = ev ? ev.id : '';
    document.getElementById('event-title').value = ev ? ev.title : '';
    document.getElementById('event-date').value = ev ? ev.date : (defaultDate || selectedDate || todayKey());
    document.getElementById('event-time').value = ev?.time || '';
    document.getElementById('event-priority').value = ev?.priority || 'normale';
    document.getElementById('event-habit').value = ev?.habitId || '';
    document.getElementById('event-note').value = ev?.note || '';
    document.getElementById('btn-event-delete').hidden = !ev;
    dialog.returnValue = '';
    dialog.showModal();
  }

  document.getElementById('dialog-event').addEventListener('close', function () {
    if (this.returnValue !== 'save') { this.returnValue = ''; return; }
    this.returnValue = '';
    const id = document.getElementById('event-id').value;
    const title = document.getElementById('event-title').value.trim();
    const date = document.getElementById('event-date').value;
    if (!title || !date) return;
    const payload = {
      title,
      date,
      time: document.getElementById('event-time').value || '',
      priority: document.getElementById('event-priority').value,
      habitId: document.getElementById('event-habit').value || '',
      note: document.getElementById('event-note').value.trim()
    };
    if (id) {
      const idx = state.events.findIndex((x) => x.id === id);
      if (idx !== -1) state.events[idx] = { ...state.events[idx], ...payload };
      showToast('Tâche mise à jour.');
    } else {
      state.events.push({ id: uid('ev'), done: false, ...payload });
      selectedDate = date;
      const d = parseDateKey(date);
      calYear = d.getFullYear();
      calMonth = d.getMonth();
      showToast('Tâche ajoutée au calendrier.');
    }
    saveState();
    renderAll();
  });

  document.getElementById('btn-event-delete').addEventListener('click', () => {
    const id = document.getElementById('event-id').value;
    state.events = state.events.filter((x) => x.id !== id);
    document.getElementById('dialog-event').close('cancel');
    saveState();
    showToast('Tâche supprimée.');
    renderAll();
  });

  // ---------- Modals: Manual Pomodoro Log ----------
  function openPomoLogDialog(dateKey = todayKey()) {
    const dialog = document.getElementById('dialog-pomo-log');
    populateHabitSelects();
    document.getElementById('pomo-log-date').value = dateKey;
    document.getElementById('pomo-log-duration').value = String(state.settings.focusMin);
    document.getElementById('pomo-log-habit').value = timer.linkedHabitId || '';
    document.getElementById('pomo-log-note').value = '';
    dialog.returnValue = '';
    dialog.showModal();
  }

  document.getElementById('dialog-pomo-log').addEventListener('close', function () {
    if (this.returnValue !== 'save') { this.returnValue = ''; return; }
    this.returnValue = '';
    const date = document.getElementById('pomo-log-date').value || todayKey();
    const duration = Math.max(1, Math.min(180, Number(document.getElementById('pomo-log-duration').value) || 25));
    const now = new Date();
    state.pomodoros.push({
      id: uid('pomo'),
      date,
      duration,
      habitId: document.getElementById('pomo-log-habit').value || '',
      note: document.getElementById('pomo-log-note').value.trim() || 'Séance enregistrée',
      time: `${pad2(now.getHours())}:${pad2(now.getMinutes())}`
    });
    saveState();
    showToast(`Séance de ${duration} min ajoutée.`);
    renderAll();
  });

  // ---------- Modals: Settings, Backup, Import & Firebase Sync ----------
  function openSettingsDialog() {
    const dialog = document.getElementById('dialog-settings');
    document.getElementById('set-focus').value = String(state.settings.focusMin);
    document.getElementById('set-short').value = String(state.settings.shortMin);
    document.getElementById('set-long').value = String(state.settings.longMin);
    document.getElementById('set-sound').checked = state.settings.sound;
    applyTheme(state.settings.theme);

    const cfg = loadCloudConfig();
    if (cfg) {
      document.getElementById('fb-room').value = cfg.room || '';
      document.getElementById('fb-config').value = cfg.configRaw || '';
      document.getElementById('btn-fb-disconnect').hidden = false;
      document.getElementById('fb-status-msg').textContent = cloudSync.status === 'connected' ? 'Connecté et synchronisé' : 'Configuré';
    } else {
      document.getElementById('btn-fb-disconnect').hidden = true;
      document.getElementById('fb-status-msg').textContent = '';
    }

    dialog.returnValue = '';
    dialog.showModal();
  }

  document.getElementById('dialog-settings').addEventListener('close', function () {
    if (this.returnValue !== 'save') { this.returnValue = ''; return; }
    this.returnValue = '';
    state.settings.focusMin = Math.max(1, Math.min(90, Number(document.getElementById('set-focus').value) || 25));
    state.settings.shortMin = Math.max(1, Math.min(30, Number(document.getElementById('set-short').value) || 5));
    state.settings.longMin = Math.max(5, Math.min(60, Number(document.getElementById('set-long').value) || 15));
    state.settings.sound = document.getElementById('set-sound').checked;
    if (!timer.running) {
      timer.totalSec = getModeDurationSec(timer.mode);
      timer.remainingSec = timer.totalSec;
      saveTimerState();
    }
    saveState();
    updateTimerUI();
    renderPomodoroPanel();
    showToast('Réglages enregistrés.');
  });

  // Export JSON
  document.getElementById('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence-sauvegarde-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Sauvegarde JSON exportée.');
  });

  // Import JSON (Merge or Replace)
  function mergeStates(base, incoming) {
    const habitMap = new Map(base.habits.map((h) => [h.id, h]));
    incoming.habits.forEach((h) => { if (h && h.id) habitMap.set(h.id, h); });

    const logs = { ...base.logs };
    Object.entries(incoming.logs || {}).forEach(([dateKey, entries]) => {
      logs[dateKey] = { ...(logs[dateKey] || {}), ...(entries || {}) };
    });

    const pomoMap = new Map(base.pomodoros.map((p) => [p.id, p]));
    incoming.pomodoros.forEach((p) => { if (p && p.id) pomoMap.set(p.id, p); });

    const eventMap = new Map(base.events.map((ev) => [ev.id, ev]));
    incoming.events.forEach((ev) => { if (ev && ev.id) eventMap.set(ev.id, ev); });

    return {
      habits: Array.from(habitMap.values()),
      logs,
      pomodoros: Array.from(pomoMap.values()),
      events: Array.from(eventMap.values()),
      settings: { ...base.settings, ...(incoming.settings || {}) },
      updatedAt: Date.now()
    };
  }

  document.getElementById('btn-import-trigger').addEventListener('click', () => {
    document.getElementById('input-import-file').click();
  });

  document.getElementById('input-import-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = normalizeState(JSON.parse(await file.text()));
      if (!parsed) {
        showToast('Fichier JSON invalide.');
        return;
      }
      document.getElementById('dialog-settings').close('cancel');
      const merge = await askConfirm(
        'Importer la sauvegarde',
        `Trouvé : ${parsed.habits.length} habitudes, ${parsed.pomodoros.length} séances Pomodoro, ${parsed.events.length} tâches. Voulez-vous fusionner avec vos données actuelles (annuler remplacera tout) ?`,
        'Fusionner'
      );
      if (merge) {
        state = mergeStates(state, parsed);
        showToast('Données fusionnées avec succès.');
      } else {
        const replace = await askConfirm(
          'Remplacer toutes les données ?',
          'Les données présentes sur cet appareil seront remplacées par le fichier importé.',
          'Remplacer'
        );
        if (!replace) return;
        state = parsed;
        showToast('Sauvegarde restaurée.');
      }
      applyTheme(state.settings.theme);
      saveState();
      renderAll();
    } catch {
      showToast('Impossible de lire ce fichier JSON.');
    }
  });

  document.getElementById('btn-reset-demo').addEventListener('click', async () => {
    document.getElementById('dialog-settings').close('cancel');
    const ok = await askConfirm('Recharger les données de démonstration ?', 'Vos données actuelles seront remplacées par l’exemple sur 21 jours.', 'Recharger');
    if (!ok) return;
    pauseTimer();
    state = buildDemoState();
    timer.linkedHabitId = state.habits[0]?.id || '';
    saveTimerState();
    saveState();
    setTimerMode('focus');
    renderAll();
    showToast('Données de démonstration restaurées.');
  });

  document.getElementById('btn-clear-all').addEventListener('click', async () => {
    document.getElementById('dialog-settings').close('cancel');
    const ok = await askConfirm('Tout effacer ?', 'Toutes vos habitudes, séances Pomodoro et tâches seront supprimées définitivement.', 'Effacer');
    if (!ok) return;
    pauseTimer();
    state = { habits: [], logs: {}, pomodoros: [], events: [], settings: state.settings, updatedAt: Date.now() };
    timer.linkedHabitId = '';
    saveTimerState();
    saveState();
    renderAll();
    showToast('Données effacées.');
  });

  // ---------- Optional Real-Time Firebase Firestore Sync ----------
  function loadCloudConfig() {
    try {
      const raw = localStorage.getItem(CLOUD_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function sanitizeRoomId(val) {
    return String(val || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 64);
  }

  async function pushStateToCloud() {
    if (!cloudSync.enabled || !cloudSync.docRef || cloudSync.applyingRemote) return;
    try {
      cloudSync.status = 'syncing';
      updateFooterAndStatus();
      const { setDoc } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
      await setDoc(cloudSync.docRef, {
        payload: JSON.stringify(state),
        updatedAt: state.updatedAt
      }, { merge: true });
      cloudSync.status = 'connected';
      updateFooterAndStatus();
    } catch {
      cloudSync.status = 'error';
      updateFooterAndStatus();
    }
  }

  async function connectFirebaseSync(roomRaw, configRaw, silent = false) {
    const room = sanitizeRoomId(roomRaw);
    if (!room) {
      if (!silent) showToast('Indiquez un identifiant de synchronisation valide.');
      return;
    }
    let config;
    try {
      config = JSON.parse(configRaw);
      if (!config || !config.apiKey || !config.projectId) throw new Error('missing keys');
    } catch {
      if (!silent) showToast('Configuration Firebase JSON invalide.');
      return;
    }

    try {
      cloudSync.status = 'syncing';
      updateFooterAndStatus();
      const { initializeApp, getApps } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js');
      const { getFirestore, doc, onSnapshot, getDoc } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');

      if (cloudSync.unsubscribe) {
        cloudSync.unsubscribe();
        cloudSync.unsubscribe = null;
      }

      const appName = `cadence_${config.projectId}`;
      const existing = getApps().find((a) => a.name === appName);
      const app = existing || initializeApp(config, appName);
      const db = getFirestore(app);
      const docRef = doc(db, 'cadence_sync', room);

      cloudSync.db = db;
      cloudSync.docRef = docRef;
      cloudSync.enabled = true;

      localStorage.setItem(CLOUD_KEY, JSON.stringify({ room, configRaw }));

      // Initial pull if remote exists and is newer
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const remote = snap.data();
        const remoteState = normalizeState(remote.payload ? JSON.parse(remote.payload) : null);
        if (remoteState && remoteState.updatedAt > state.updatedAt) {
          cloudSync.applyingRemote = true;
          state = remoteState;
          applyTheme(state.settings.theme);
          saveState({ skipCloud: true });
          renderAll();
          cloudSync.applyingRemote = false;
        } else if (remoteState && state.updatedAt > remoteState.updatedAt) {
          await pushStateToCloud();
        }
      } else {
        await pushStateToCloud();
      }

      // Live listener
      cloudSync.unsubscribe = onSnapshot(docRef, (docSnap) => {
        if (!docSnap.exists()) return;
        const remote = docSnap.data();
        if (!remote || !remote.payload) return;
        if ((Number(remote.updatedAt) || 0) <= state.updatedAt) return;
        try {
          const remoteState = normalizeState(JSON.parse(remote.payload));
          if (!remoteState) return;
          cloudSync.applyingRemote = true;
          state = remoteState;
          applyTheme(state.settings.theme);
          saveState({ skipCloud: true });
          renderAll();
          cloudSync.applyingRemote = false;
          cloudSync.status = 'connected';
          updateFooterAndStatus();
        } catch { /* ignore malformed */ }
      }, () => {
        cloudSync.status = 'error';
        updateFooterAndStatus();
      });

      cloudSync.status = 'connected';
      updateFooterAndStatus();
      document.getElementById('btn-fb-disconnect').hidden = false;
      document.getElementById('fb-status-msg').textContent = 'Connecté et synchronisé';
      if (!silent) showToast('Synchronisation Cloud activée !');
    } catch {
      cloudSync.enabled = false;
      cloudSync.status = 'error';
      updateFooterAndStatus();
      document.getElementById('fb-status-msg').textContent = 'Impossible de joindre Firebase';
      if (!silent) showToast('Connexion Firebase impossible (vérifiez vos règles Firestore).');
    }
  }

  document.getElementById('btn-fb-connect').addEventListener('click', () => {
    connectFirebaseSync(
      document.getElementById('fb-room').value,
      document.getElementById('fb-config').value,
      false
    );
  });

  document.getElementById('btn-fb-disconnect').addEventListener('click', () => {
    if (cloudSync.unsubscribe) cloudSync.unsubscribe();
    cloudSync.enabled = false;
    cloudSync.docRef = null;
    cloudSync.unsubscribe = null;
    cloudSync.status = 'local';
    localStorage.removeItem(CLOUD_KEY);
    document.getElementById('btn-fb-disconnect').hidden = true;
    document.getElementById('fb-status-msg').textContent = 'Déconnecté (stockage local actif)';
    updateFooterAndStatus();
    showToast('Synchronisation Cloud désactivée.');
  });

  // ---------- Global Delegated Events ----------
  document.addEventListener('click', (e) => {
    const habToggle = e.target.closest('[data-toggle-habit]');
    if (habToggle) { toggleHabitLog(habToggle.dataset.toggleDate, habToggle.dataset.toggleHabit); return; }

    const evToggle = e.target.closest('[data-toggle-event]');
    if (evToggle) {
      const ev = state.events.find((x) => x.id === evToggle.dataset.toggleEvent);
      if (ev) { ev.done = !ev.done; saveState(); renderAll(); }
      return;
    }

    const editHab = e.target.closest('[data-edit-habit]');
    if (editHab) { openHabitDialog(editHab.dataset.editHabit); return; }

    const editEv = e.target.closest('[data-edit-event]');
    if (editEv) { openEventDialog({ eventId: editEv.dataset.editEvent }); return; }

    const delPomo = e.target.closest('[data-delete-pomo]');
    if (delPomo) {
      state.pomodoros = state.pomodoros.filter((p) => p.id !== delPomo.dataset.deletePomo);
      saveState();
      renderAll();
      showToast('Séance supprimée.');
      return;
    }

    const catBtn = e.target.closest('[data-cat-filter]');
    if (catBtn) { selectedCategory = catBtn.dataset.catFilter; renderHabitsPanel(); return; }

    const modeBtn = e.target.closest('[data-pomo-mode]');
    if (modeBtn) { setTimerMode(modeBtn.dataset.pomoMode); return; }

    const rangeBtn = e.target.closest('[data-chart-range]');
    if (rangeBtn) { chartRange = Number(rangeBtn.dataset.chartRange); renderChartsPanel(); return; }

    const metricBtn = e.target.closest('[data-chart-metric]');
    if (metricBtn) { chartMetric = metricBtn.dataset.chartMetric; renderChartsPanel(); return; }

    const themeBtn = e.target.closest('[data-theme-pick]');
    if (themeBtn) {
      state.settings.theme = themeBtn.dataset.themePick;
      applyTheme(state.settings.theme);
      saveState();
      return;
    }

    const calDayBtn = e.target.closest('[data-select-date]');
    if (calDayBtn) {
      selectedDate = calDayBtn.dataset.selectDate;
      const d = parseDateKey(selectedDate);
      if (d.getMonth() !== calMonth || d.getFullYear() !== calYear) {
        calMonth = d.getMonth();
        calYear = d.getFullYear();
      }
      renderCalendarPanel();
      return;
    }

    const heatBtn = e.target.closest('[data-open-date]');
    if (heatBtn) {
      selectedDate = heatBtn.dataset.openDate;
      const d = parseDateKey(selectedDate);
      calYear = d.getFullYear();
      calMonth = d.getMonth();
      switchTab('calendar');
      renderCalendarPanel();
    }
  });

  // Direct buttons
  document.getElementById('btn-quick-habit').addEventListener('click', () => openHabitDialog());
  document.getElementById('btn-habits-add').addEventListener('click', () => openHabitDialog());
  document.getElementById('btn-open-settings').addEventListener('click', openSettingsDialog);
  document.getElementById('btn-pomo-durations').addEventListener('click', openSettingsDialog);
  document.getElementById('btn-overview-add-event').addEventListener('click', () => openEventDialog({ defaultDate: todayKey() }));
  document.getElementById('btn-day-add-event').addEventListener('click', () => openEventDialog({ defaultDate: selectedDate }));
  document.getElementById('btn-manual-pomo').addEventListener('click', () => openPomoLogDialog(todayKey()));
  document.getElementById('btn-day-log-pomo').addEventListener('click', () => openPomoLogDialog(selectedDate));

  // History filters
  document.getElementById('history-habit-filter').addEventListener('change', () => {
    historyLimit = 20;
    renderPomodoroHistory();
  });
  document.getElementById('history-search').addEventListener('input', () => {
    historyLimit = 20;
    renderPomodoroHistory();
  });
  document.getElementById('btn-history-more').addEventListener('click', () => {
    historyLimit += 30;
    renderPomodoroHistory();
  });

  // Timer controls
  document.getElementById('overview-pomo-start').addEventListener('click', toggleTimer);
  document.getElementById('overview-pomo-reset').addEventListener('click', resetTimer);
  document.getElementById('studio-pomo-start').addEventListener('click', toggleTimer);
  document.getElementById('studio-pomo-reset').addEventListener('click', resetTimer);
  document.getElementById('studio-pomo-skip').addEventListener('click', () => completeCurrentPhase(true));
  document.getElementById('mini-timer-toggle').addEventListener('click', toggleTimer);
  document.getElementById('mini-timer-open').addEventListener('click', () => switchTab('pomodoro'));

  document.getElementById('overview-pomo-habit').addEventListener('change', (e) => {
    timer.linkedHabitId = e.target.value;
    saveTimerState();
    updateTimerUI();
  });
  document.getElementById('studio-pomo-habit').addEventListener('change', (e) => {
    timer.linkedHabitId = e.target.value;
    saveTimerState();
    updateTimerUI();
  });
  document.getElementById('studio-pomo-note').addEventListener('input', (e) => {
    timer.note = e.target.value;
    saveTimerState();
  });
  document.getElementById('studio-sound-toggle').addEventListener('change', (e) => {
    state.settings.sound = e.target.checked;
    saveState();
  });

  // Calendar navigation
  document.getElementById('cal-prev').addEventListener('click', () => {
    calMonth--;
    if (calMonth < 0) { calMonth = 11; calYear--; }
    renderCalendarPanel();
  });
  document.getElementById('cal-next').addEventListener('click', () => {
    calMonth++;
    if (calMonth > 11) { calMonth = 0; calYear++; }
    renderCalendarPanel();
  });
  document.getElementById('cal-today').addEventListener('click', () => {
    const now = new Date();
    calYear = now.getFullYear();
    calMonth = now.getMonth();
    selectedDate = todayKey();
    renderCalendarPanel();
  });

  // Online/offline listeners
  window.addEventListener('online', () => {
    updateFooterAndStatus();
    if (cloudSync.enabled) pushStateToCloud();
  });
  window.addEventListener('offline', updateFooterAndStatus);

  // Resize redraw
  let resizeRaf = null;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      if (activeTab === 'overview') renderOverviewChart();
      if (activeTab === 'charts') renderChartsPanel();
    });
  });

  // ---------- PWA Install Prompt & Service Worker ----------
  let deferredInstallPrompt = null;
  const installBtn = document.getElementById('btn-install-app');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtn.hidden = false;
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice && choice.outcome === 'accepted') {
      installBtn.hidden = true;
      showToast('Cadence a été ajouté à votre appareil !');
    }
    deferredInstallPrompt = null;
  });

  window.addEventListener('appinstalled', () => {
    installBtn.hidden = true;
    showToast('Application installée avec succès.');
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => { /* ignore */ });
    });
  }

  // ---------- Boot ----------
  applyTheme(state.settings.theme);
  setupProgressRings();
  setupDialogs();
  recoverTimerOnBoot();
  renderAll();

  const initialHash = (window.location.hash || '').replace('#', '');
  switchTab(VALID_TABS.includes(initialHash) ? initialHash : 'overview', false, false);

  hydrateFromIndexedDb();
  requestStoragePersistence();

  const savedCloud = loadCloudConfig();
  if (savedCloud && savedCloud.room && savedCloud.configRaw && navigator.onLine) {
    connectFirebaseSync(savedCloud.room, savedCloud.configRaw, true);
  }
})();
