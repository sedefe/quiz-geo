/* Флаг-тур — интерактивный тест по странам, столицам и флагам для детей */

(function () {
  'use strict';

  const COLUMN_META = [
    { type: 'country', title: 'Страна', icon: '#i-pin' },
    { type: 'capital', title: 'Столица', icon: '#i-landmark' },
    { type: 'flag', title: 'Флаг', icon: '#i-flag' },
  ];

  const MATCH_COLORS = ['#d93f45', '#b36a00', '#17875a', '#2c66e3', '#7c4ddb'];
  const CONFETTI_COLORS = ['#3d6df5', '#ffc83d', '#ff6b6b', '#27b88f', '#8b5cf6', '#5c8bff', '#ff9f43'];
  const PRAISE = ['Верно!', 'Точно!', 'Здорово!', 'Отлично!', 'В яблочко!', 'Супер!'];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SOUND_KEY = 'flagtur-sound';

  // Названия раундов перемешиваются вместе со странами, чтобы каждая
  // игра отличалась от предыдущей.
  const ROUND_META = [
    { title: 'Кругосветка', emoji: '🌍' },
    { title: 'Страны мира', emoji: '🧭' },
    { title: 'Вокруг света', emoji: '🌏' },
    { title: 'Путешествие', emoji: '✈️' },
    { title: 'Знатоки мира', emoji: '⭐' },
    { title: 'Юный географ', emoji: '🗺️' },
    { title: 'Полёт мечты', emoji: '🚀' },
    { title: 'Весёлый тур', emoji: '🎒' },
    { title: 'Дальний путь', emoji: '🧳' },
    { title: 'Остров знаний', emoji: '🏝️' },
  ];

  // Разделы шпаргалки. Страна попадает в раздел по полю region
  // из countries.config.js; незнакомые разделы показываются в конце.
  const REGION_META = [
    { region: 'Европа', emoji: '🏰' },
    { region: 'Азия', emoji: '🏯' },
    { region: 'Африка', emoji: '🦁' },
    { region: 'Северная Америка', emoji: '🗽' },
    { region: 'Южная Америка', emoji: '🌴' },
    { region: 'Австралия и Океания', emoji: '🦘' },
  ];

  // Таблица стран и настройки игры лежат в countries.config.js, а выбор
  // пользователя со страницы настроек — в localStorage (config-store.js).
  const Store = window.FlagTurStore || null;
  const RESOLVED = Store
    ? Store.resolveEffective()
    : { config: { taskSize: 5, starRatios: { three: 0.1, two: 0.25 } }, countries: [], isCustom: false };
  const CONFIG = RESOLVED.config;
  const COUNTRIES_LIST = RESOLVED.countries;
  const IS_CUSTOM_SET = Boolean(RESOLVED.isCustom);
  const STORAGE_SIGNATURE = Store ? Store.readSavedRaw() : null;

  const TOTAL_COUNTRIES = COUNTRIES_LIST.length;
  const TASK_SIZE = CONFIG.taskSize;
  const ROUND_COUNT = TOTAL_COUNTRIES ? Math.ceil(TOTAL_COUNTRIES / TASK_SIZE) : 0;
  const THREE_STARS_MAX = Math.floor(TOTAL_COUNTRIES * CONFIG.starRatios.three);
  const TWO_STARS_MAX = Math.floor(TOTAL_COUNTRIES * CONFIG.starRatios.two);

  const $ = (id) => document.getElementById(id);

  const els = {
    topProgress: $('topProgress'),
    taskCounter: $('taskCounter'),
    matchCounter: $('matchCounter'),
    taskSegments: $('taskSegments'),
    scorePill: $('scorePill'),
    scoreValue: $('scoreValue'),
    scoreTotal: document.querySelector('.score-pill__total'),
    soundBtn: $('soundBtn'),

    startScreen: $('startScreen'),
    gameScreen: $('gameScreen'),
    resultsScreen: $('resultsScreen'),

    startBtn: $('startBtn'),
    heroLead: $('heroLead'),
    heroTasksMeta: $('heroTasksMeta'),
    heroCountriesMeta: $('heroCountriesMeta'),
    heroSettingsLabel: $('heroSettingsLabel'),

    quizCard: $('quizCard'),
    quizContent: $('quizContent'),
    taskTitle: $('taskTitle'),
    taskTitleText: $('taskTitleText'),
    themeEmoji: $('themeEmoji'),
    board: $('board'),
    boardLines: $('boardLines'),
    boardColumns: $('boardColumns'),
    feedback: $('feedback'),
    feedbackIcon: $('feedbackIcon'),
    feedbackText: $('feedbackText'),

    finishOverlay: $('finishOverlay'),
    finishTitle: $('finishTitle'),
    finishText: $('finishText'),
    finishStats: $('finishStats'),
    nextTaskBtn: $('nextTaskBtn'),
    nextTaskLabel: $('nextTaskLabel'),

    resultMedal: $('resultMedal'),
    resultStars: $('resultStars'),
    resultTitle: $('resultTitle'),
    resultLead: $('resultLead'),
    resultStats: $('resultStats'),
    restartBtn: $('restartBtn'),
    reviewBtn: $('reviewBtn'),
    reviewBtnLabel: $('reviewBtnLabel'),
    homeBtn: $('homeBtn'),
    reviewPanel: $('reviewPanel'),
    reviewGrid: $('reviewGrid'),
    reviewLead: $('reviewLead'),

    confettiCanvas: $('confettiCanvas'),
  };

  const screens = {
    start: els.startScreen,
    game: els.gameScreen,
    results: els.resultsScreen,
  };

  const state = {
    screen: 'start',
    soundOn: true,
    taskIndex: 0,
    rounds: [],
    selected: emptySelection(),
    lockedCodes: new Set(),
    matched: 0,
    colorIndex: 0,
    connections: [],
    taskMistakes: 0,
    totalMistakes: 0,
    totalMatched: 0,
    results: [],
    busy: false,
    reviewOpen: false,
  };

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const prefersReducedMotion = () => motionQuery.matches;

  /* ------------------------------------------------------------------------
     Вспомогательные функции
     ------------------------------------------------------------------------ */

  function emptySelection() {
    return { country: null, capital: null, flag: null };
  }

  function currentTask() {
    return state.rounds[state.taskIndex] || { title: '', emoji: '🌍', countries: [] };
  }

  function currentTaskSize() {
    return currentTask().countries.length;
  }

  function getItem(code) {
    return currentTask().countries.find((item) => item.code === code);
  }

  function displayName(name) {
    return String(name).replace(/\u00AD/g, '');
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function plural(count, one, few, many) {
    const abs = Math.abs(count);
    const mod10 = abs % 10;
    const mod100 = abs % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function isSingle(count) {
    return count % 10 === 1 && count % 100 !== 11;
  }

  // «Все 195 стран собраны», «Все 5 стран собраны», «Собрана 1 страна»…
  function collectedPhrase(count) {
    const word = plural(count, 'страна', 'страны', 'стран');
    return isSingle(count) ? `Собрана ${count} ${word}` : `Все ${count} ${word} собраны`;
  }

  function pickOne(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function countSamePositions(a, b) {
    let same = 0;
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] === b[i]) same += 1;
    }
    return same;
  }

  function orderWithFewMatches(reference, allowed = 1) {
    let order = shuffle(reference);
    for (let attempt = 0; attempt < 40; attempt += 1) {
      if (countSamePositions(order, reference) <= allowed) break;
      order = shuffle(reference);
    }
    return order;
  }

  function makeTaskOrder(task) {
    const codes = task.countries.map((item) => item.code);
    const country = shuffle(codes);
    return {
      country,
      capital: orderWithFewMatches(country, 1),
      flag: orderWithFewMatches(country, 1),
    };
  }

  // Каждая новая игра заново перемешивает все включённые страны и раскладывает
  // их по заданиям: состав списков и порядок меняются каждый раз.
  // Если стран в конце остаётся меньше TASK_SIZE, последнее задание короче.
  function buildRounds() {
    const deck = shuffle(COUNTRIES_LIST);
    const metas = shuffle(ROUND_META);
    const roundTotal = Math.ceil(deck.length / TASK_SIZE);
    const rounds = [];

    for (let index = 0; index < roundTotal; index += 1) {
      const meta = metas[index % metas.length];
      rounds.push({
        title: meta.title,
        emoji: meta.emoji,
        countries: deck.slice(index * TASK_SIZE, (index + 1) * TASK_SIZE),
      });
    }
    return rounds;
  }

  /* Таймеры, привязанные к текущему заданию */

  const timers = new Set();

  function later(fn, ms) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function clearTimers() {
    timers.forEach((id) => window.clearTimeout(id));
    timers.clear();
  }

  /* ------------------------------------------------------------------------
     Звук (Web Audio API, без внешних файлов)
     ------------------------------------------------------------------------ */

  const Sound = (() => {
    let ctx = null;

    function ensure() {
      if (!state.soundOn) return null;
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        if (!ctx) ctx = new AudioCtor();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return ctx;
      } catch (error) {
        return null;
      }
    }

    function note(freq, start, duration, options = {}) {
      const audio = ensure();
      if (!audio) return;
      const t0 = audio.currentTime + start;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = options.type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (options.to) {
        osc.frequency.exponentialRampToValueAtTime(options.to, t0 + duration);
      }
      const volume = options.gain == null ? 0.06 : options.gain;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(volume, t0 + Math.min(0.022, duration / 3));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.04);
    }

    return {
      unlock() {
        ensure();
      },
      select() {
        note(620, 0, 0.07, { type: 'sine', gain: 0.04 });
      },
      correct() {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
          note(freq, index * 0.075, 0.2, { type: 'sine', gain: 0.07 });
        });
      },
      wrong() {
        note(270, 0, 0.15, { type: 'triangle', gain: 0.055, to: 205 });
        note(195, 0.13, 0.2, { type: 'triangle', gain: 0.05, to: 155 });
      },
      finish() {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
          note(freq, index * 0.09, 0.28, { type: 'triangle', gain: 0.055 });
        });
      },
      fanfare() {
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, index) => {
          note(freq, index * 0.11, 0.32, { type: 'triangle', gain: 0.055 });
        });
        note(1567.98, 0.62, 0.65, { type: 'sine', gain: 0.055 });
      },
    };
  })();

  /* ------------------------------------------------------------------------
     Конфетти на canvas
     ------------------------------------------------------------------------ */

  const Confetti = (() => {
    const canvas = els.confettiCanvas;
    const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles = [];
    let rafId = null;
    let lastTime = 0;

    function resize() {
      if (!ctx) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function burst(x, y, options = {}) {
      if (!ctx || prefersReducedMotion()) return;
      const count = options.count == null ? 26 : options.count;
      const power = options.power == null ? 1 : options.power;
      const angleBase = options.angle == null ? -Math.PI / 2 : options.angle;
      const spread = options.spread == null ? Math.PI * 1.2 : options.spread;
      const lift = options.lift == null ? 70 : options.lift;
      const baseTtl = options.ttl == null ? 1.4 : options.ttl;

      for (let i = 0; i < count; i += 1) {
        const angle = angleBase + (Math.random() - 0.5) * spread;
        const speed = (170 + Math.random() * 330) * power;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - lift,
          gravity: 760,
          w: 6 + Math.random() * 6,
          h: 4 + Math.random() * 5,
          color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 12,
          shape: Math.random() < 0.28 ? 'circle' : 'rect',
          wobble: Math.random() * Math.PI * 2,
          life: 0,
          ttl: baseTtl + Math.random() * 0.55,
        });
      }
      if (!rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function tick(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;
      ctx.clearRect(0, 0, width, height);

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.ttl) {
          particles.splice(i, 1);
          continue;
        }
        const drag = Math.pow(0.992, dt * 60);
        p.vx *= drag;
        p.vy = p.vy * drag + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        p.wobble += dt * 7;

        const alpha = Math.min(1, (p.ttl - p.life) / 0.35);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.w * 0.34, p.h * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const flip = 0.45 + 0.55 * Math.abs(Math.cos(p.wobble));
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * flip);
        }
        ctx.restore();
      }

      if (particles.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
        ctx.clearRect(0, 0, width, height);
      }
    }

    function clear() {
      particles = [];
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (ctx) ctx.clearRect(0, 0, width, height);
    }

    function celebrate() {
      if (prefersReducedMotion()) return;
      burst(width * 0.5, height * 0.34, {
        count: 72,
        power: 1.35,
        spread: Math.PI * 2,
        lift: 140,
        ttl: 2.2,
      });
      later(() => {
        burst(width * 0.1, height * 0.58, { count: 42, power: 1.2, angle: -Math.PI * 0.32, spread: 1.15, lift: 90, ttl: 1.9 });
      }, 180);
      later(() => {
        burst(width * 0.9, height * 0.58, { count: 42, power: 1.2, angle: -Math.PI * 0.68, spread: 1.15, lift: 90, ttl: 1.9 });
      }, 330);
    }

    resize();
    window.addEventListener('resize', resize);

    return { burst, clear, celebrate, resize };
  })();

  /* ------------------------------------------------------------------------
     Прогресс, обратная связь, переключение экранов
     ------------------------------------------------------------------------ */

  let segmentEls = [];

  function buildSegments() {
    els.taskSegments.innerHTML = '';
    segmentEls = state.rounds.map(() => {
      const segment = document.createElement('span');
      segment.className = 'segment';
      const fill = document.createElement('span');
      fill.className = 'segment__fill';
      segment.appendChild(fill);
      els.taskSegments.appendChild(segment);
      return { segment, fill };
    });
    els.taskSegments.setAttribute('aria-valuemax', String(TOTAL_COUNTRIES));
    // Для длинных тестов сегментов много — уменьшаем промежутки, чтобы
    // полоска прогресса оставалась полосатой, а не превращалась в точки.
    els.taskSegments.classList.toggle('task-segments--dense', state.rounds.length > 15);
  }

  function updateProgress() {
    if (!segmentEls.length) return;

    if (state.screen === 'results') {
      const tasksWord = plural(ROUND_COUNT, 'задания', 'заданий', 'заданий');
      els.taskCounter.textContent = `${ROUND_COUNT} из ${ROUND_COUNT} ${tasksWord}`;
      els.matchCounter.textContent = `Собрано ${TOTAL_COUNTRIES} из ${TOTAL_COUNTRIES}`;
      els.taskSegments.setAttribute('aria-valuenow', String(TOTAL_COUNTRIES));
      els.scoreValue.textContent = String(TOTAL_COUNTRIES);
      segmentEls.forEach(({ segment, fill }) => {
        segment.classList.add('is-done');
        segment.classList.remove('is-current');
        fill.style.width = '100%';
      });
      return;
    }

    if (state.screen !== 'game') return;

    const size = currentTaskSize();
    const overall = state.taskIndex * TASK_SIZE + state.matched;
    els.taskCounter.textContent = `Задание ${state.taskIndex + 1} из ${state.rounds.length}`;
    els.matchCounter.textContent = `Собрано ${state.matched} из ${size}`;
    els.taskSegments.setAttribute('aria-valuenow', String(overall));
    els.scoreValue.textContent = String(state.totalMatched);

    segmentEls.forEach(({ segment, fill }, index) => {
      segment.classList.toggle('is-done', index < state.taskIndex);
      segment.classList.toggle('is-current', index === state.taskIndex);
      let width = '0%';
      if (index < state.taskIndex) width = '100%';
      else if (index === state.taskIndex) width = `${(state.matched / Math.max(1, size)) * 100}%`;
      fill.style.width = width;
    });
  }

  function bumpScore() {
    els.scorePill.classList.remove('is-bump');
    void els.scorePill.offsetWidth;
    els.scorePill.classList.add('is-bump');
  }

  function showScreen(name) {
    state.screen = name;
    document.body.dataset.screen = name;
    Object.keys(screens).forEach((key) => {
      screens[key].hidden = key !== name;
    });
    const showProgress = name !== 'start';
    els.topProgress.hidden = !showProgress;
    els.scorePill.hidden = !showProgress;
  }

  function setFeedback(kind, icon, text, bump = true) {
    els.feedback.dataset.state = kind;
    els.feedbackIcon.textContent = icon;
    els.feedbackText.textContent = text;
    if (bump) {
      els.feedback.classList.remove('is-bump');
      void els.feedback.offsetWidth;
      els.feedback.classList.add('is-bump');
    }
  }

  function updatePromptFeedback() {
    const { country, capital, flag } = state.selected;
    const count = [country, capital, flag].filter(Boolean).length;

    if (count === 0) {
      setFeedback('idle', '🧭', 'Выбери страну, столицу и флаг — порядок не важен.');
    } else if (count === 1) {
      if (country) setFeedback('idle', '👆', 'Страна выбрана! Теперь найди её столицу или флаг.');
      else if (capital) setFeedback('idle', '👆', 'Столица выбрана! Теперь найди страну или флаг.');
      else setFeedback('idle', '👆', 'Флаг выбран! Теперь найди страну или столицу.');
    } else if (!country) {
      setFeedback('idle', '👆', 'Осталось выбрать страну!');
    } else if (!capital) {
      setFeedback('idle', '👆', 'Осталось выбрать столицу!');
    } else {
      setFeedback('idle', '👆', 'Осталось выбрать флаг!');
    }
  }

  /* ------------------------------------------------------------------------
     Задание: отрисовка карточек
     ------------------------------------------------------------------------ */

  function getCard(type, code) {
    if (!code) return null;
    return els.boardColumns.querySelector(`.card[data-type="${type}"][data-code="${code}"]`);
  }

  function renderColumns(order) {
    const task = currentTask();
    const byCode = new Map(task.countries.map((item) => [item.code, item]));

    els.boardColumns.innerHTML = COLUMN_META.map((column, colIndex) => {
      const cards = order[column.type]
        .map((code, index) => {
          const item = byCode.get(code);
          const cardStyle = `--i:${index}; --col:${colIndex}`;
          const tick = '<span class="card__tick" aria-hidden="true"><svg class="icon"><use href="#i-check"></use></svg></span><span class="card__badge" aria-hidden="true"></span>';

          if (column.type === 'flag') {
            const desc = escapeHtml(item.flagDesc);
            return `<button class="card card--flag" type="button" data-type="flag" data-code="${escapeHtml(code)}" style="${cardStyle}" aria-pressed="false" aria-label="Флаг: ${desc}" title="Флаг: ${desc}">
              <span class="flag-frame"><img src="assets/flags/${encodeURIComponent(code)}.svg" alt="" draggable="false"></span>${tick}
            </button>`;
          }

          const label = escapeHtml(column.type === 'country' ? item.country : item.capital);
          return `<button class="card" type="button" data-type="${column.type}" data-code="${escapeHtml(code)}" style="${cardStyle}" aria-pressed="false">
            <span class="card__label">${label}</span>${tick}
          </button>`;
        })
        .join('');

      return `<div class="column" data-type="${column.type}">
        <div class="column__head">
          <span class="column__icon" aria-hidden="true"><svg class="icon"><use href="${column.icon}"></use></svg></span>
          <h2 class="column__title">${column.title}</h2>
        </div>
        <div class="column__cards">${cards}</div>
      </div>`;
    }).join('');
  }

  function setInert(on) {
    if (on) {
      els.quizContent.setAttribute('inert', '');
      els.quizContent.inert = true;
    } else {
      els.quizContent.removeAttribute('inert');
      els.quizContent.inert = false;
    }
  }

  function hideFinish() {
    els.finishOverlay.classList.remove('is-visible');
    els.finishOverlay.hidden = true;
    setInert(false);
  }

  function loadTask(index) {
    clearTimers();
    hideFinish();

    state.taskIndex = index;
    state.selected = emptySelection();
    state.lockedCodes = new Set();
    state.matched = 0;
    state.colorIndex = 0;
    state.connections = [];
    state.taskMistakes = 0;
    state.busy = false;

    const task = currentTask();
    const order = makeTaskOrder(task);

    els.taskTitleText.textContent = task.title;
    els.themeEmoji.textContent = task.emoji;
    els.boardLines.innerHTML = '';
    els.boardLines.removeAttribute('viewBox');

    renderColumns(order);
    equalizeRows();
    setFeedback('idle', '🧭', 'Выбери страну, столицу и флаг — порядок не важен.', false);
    updateProgress();

    // После анимации появления карточек пересчитываем линии, если они уже есть.
    later(() => {
      if (state.screen === 'game' && state.taskIndex === index && !state.busy) {
        equalizeRows();
        if (state.connections.length > 0) redrawConnections();
      }
    }, 1000);
  }

  /* ------------------------------------------------------------------------
     Соединения-линии между карточками
     ------------------------------------------------------------------------ */

  function syncSvgSize() {
    const rect = els.boardLines.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    els.boardLines.setAttribute('viewBox', `0 0 ${rect.width.toFixed(2)} ${rect.height.toFixed(2)}`);
    return true;
  }

  function getBoardPoint(element, side) {
    const svgRect = els.boardLines.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return {
      x: (side === 'right' ? rect.right : rect.left) - svgRect.left + (side === 'right' ? 1 : -1),
      y: rect.top + rect.height / 2 - svgRect.top,
    };
  }

  function connectorPath(a, b) {
    const dx = b.x - a.x;
    const curve = Math.max(10, Math.abs(dx) * 0.5);
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${(a.x + curve).toFixed(1)} ${a.y.toFixed(1)}, ${(b.x - curve).toFixed(1)} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }

  function drawConnection(connection, animate) {
    const country = getCard('country', connection.code);
    const capital = getCard('capital', connection.code);
    const flag = getCard('flag', connection.code);
    if (!country || !capital || !flag) return;

    const p1 = getBoardPoint(country, 'right');
    const p2 = getBoardPoint(capital, 'left');
    const p3 = getBoardPoint(capital, 'right');
    const p4 = getBoardPoint(flag, 'left');
    const color = MATCH_COLORS[connection.colorIndex % MATCH_COLORS.length];

    [[p1, p2], [p3, p4]].forEach(([a, b]) => {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', connectorPath(a, b));
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', '5');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('data-code', connection.code);
      els.boardLines.appendChild(path);

      if (animate && typeof path.getTotalLength === 'function') {
        let length = 0;
        try {
          length = path.getTotalLength();
        } catch (error) {
          length = 0;
        }
        if (length > 0) {
          path.style.strokeDasharray = String(length);
          path.style.strokeDashoffset = String(length);
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              path.style.transition = 'stroke-dashoffset 0.42s cubic-bezier(0.22, 0.8, 0.3, 1)';
              path.style.strokeDashoffset = '0';
            });
          });
        }
      }
    });
  }

  // Полная перерисовка линий. Если передан animateCode, линия этой тройки
  // появляется с анимацией; остальные рисуются сразу.
  function redrawConnections(animateCode) {
    if (state.screen !== 'game') return;
    if (!syncSvgSize()) return;
    els.boardLines.innerHTML = '';
    state.connections.forEach((connection) => {
      drawConnection(connection, Boolean(animateCode) && connection.code === animateCode);
    });
  }

  // Выравнивает высоту карточек в пределах одного ряда, чтобы строки
  // в трёх столбцах оставались на одной высоте даже с длинными названиями.
  function equalizeRows() {
    const columns = Array.from(els.boardColumns.querySelectorAll('.column__cards'));
    if (columns.length < 3) return;

    const rows = columns.map((column) => Array.from(column.querySelectorAll('.card')));
    const rowCount = Math.min(...rows.map((row) => row.length));

    for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
      const cards = rows.map((row) => row[rowIndex]).filter(Boolean);
      cards.forEach((card) => {
        card.style.minHeight = '';
      });
      const maxHeight = Math.max(...cards.map((card) => card.getBoundingClientRect().height));
      if (maxHeight > 0) {
        const value = `${Math.ceil(maxHeight)}px`;
        cards.forEach((card) => {
          card.style.minHeight = value;
        });
      }
    }
  }

  let redrawRaf = null;

  function scheduleRedraw() {
    if (redrawRaf) return;
    redrawRaf = window.requestAnimationFrame(() => {
      redrawRaf = null;
      if (state.screen !== 'game') return;
      equalizeRows();
      if (state.connections.length > 0) {
        redrawConnections();
      }
    });
  }

  function burstFromBoard(count) {
    const rect = els.board.getBoundingClientRect();
    Confetti.burst(rect.left + rect.width / 2, rect.top + rect.height * 0.42, {
      count,
      power: 0.9,
      spread: Math.PI * 1.75,
      lift: 70,
      ttl: 1.25,
    });
  }

  /* ------------------------------------------------------------------------
     Выбор карточек, проверка и блокировка троек
     ------------------------------------------------------------------------ */

  function clearSelectionClasses() {
    ['country', 'capital', 'flag'].forEach((type) => {
      const code = state.selected[type];
      if (!code) return;
      const card = getCard(type, code);
      if (card) {
        card.classList.remove('is-selected', 'is-wrong');
        card.setAttribute('aria-pressed', 'false');
      }
    });
    state.selected = emptySelection();
  }

  function getFirstUnlockedCard() {
    return els.boardColumns.querySelector('.card:not(:disabled)');
  }

  function onCardClick(event) {
    const card = event.target.closest ? event.target.closest('.card') : null;
    if (!card || !els.boardColumns.contains(card)) return;
    if (state.screen !== 'game' || state.busy) return;
    if (card.disabled || card.classList.contains('is-matched')) return;

    const type = card.dataset.type;
    const code = card.dataset.code;
    if (!type || !code) return;

    const previousCode = state.selected[type];

    // Повторное нажатие на выбранную карточку снимает выбор.
    if (previousCode === code) {
      state.selected[type] = null;
      card.classList.remove('is-selected');
      card.setAttribute('aria-pressed', 'false');
      Sound.select();
      updatePromptFeedback();
      return;
    }

    if (previousCode) {
      const previousCard = getCard(type, previousCode);
      if (previousCard) {
        previousCard.classList.remove('is-selected');
        previousCard.setAttribute('aria-pressed', 'false');
      }
    }

    state.selected[type] = code;
    card.classList.add('is-selected');
    card.setAttribute('aria-pressed', 'true');
    Sound.select();

    const count = ['country', 'capital', 'flag'].filter((key) => Boolean(state.selected[key])).length;
    if (count < 3) {
      updatePromptFeedback();
      return;
    }

    state.busy = true;
    const chosen = { ...state.selected };
    later(() => checkTriplet(chosen), 200);
  }

  function checkTriplet(chosen) {
    if (state.screen !== 'game') return;

    const isCorrect = Boolean(chosen.country) && chosen.country === chosen.capital && chosen.country === chosen.flag;

    if (isCorrect) {
      const code = chosen.country;
      clearSelectionClasses();
      lockTriplet(code);

      if (state.matched >= currentTaskSize()) {
        scheduleFinish();
      } else {
        state.busy = false;
      }
      return;
    }

    state.taskMistakes += 1;
    state.totalMistakes += 1;
    Sound.wrong();

    ['country', 'capital', 'flag'].forEach((type) => {
      const card = getCard(type, chosen[type]);
      if (card) card.classList.add('is-wrong');
    });

    setFeedback('wrong', '🤔', 'Не совсем! Столица или флаг не подходят к этой стране. Попробуй ещё раз.');

    later(() => {
      if (state.screen !== 'game') return;
      ['country', 'capital', 'flag'].forEach((type) => {
        const card = getCard(type, chosen[type]);
        if (card) {
          card.classList.remove('is-wrong', 'is-selected');
          card.setAttribute('aria-pressed', 'false');
        }
      });
      state.selected = emptySelection();
      state.busy = false;
    }, 560);
  }

  function lockTriplet(code) {
    const taskIndexAtLock = state.taskIndex;
    const item = getItem(code);
    if (!item || state.lockedCodes.has(code)) return;

    const hadCardFocus = Boolean(
      document.activeElement &&
      document.activeElement.classList &&
      document.activeElement.classList.contains('card')
    );

    const colorIndex = state.colorIndex % MATCH_COLORS.length;
    state.colorIndex += 1;
    state.lockedCodes.add(code);
    state.matched += 1;
    state.totalMatched += 1;
    const number = String(state.matched);

    const cards = ['country', 'capital', 'flag']
      .map((type) => getCard(type, code))
      .filter(Boolean);

    cards.forEach((card) => {
      card.classList.remove('is-selected', 'is-wrong');
      card.classList.add('is-matched', `match-${colorIndex}`, 'just-matched');
      card.disabled = true;
      card.setAttribute('aria-pressed', 'false');
      const badge = card.querySelector('.card__badge');
      if (badge) badge.textContent = number;
    });

    state.selected = emptySelection();

    const connection = { code, colorIndex };
    state.connections.push(connection);
    updateProgress();
    bumpScore();

    const countryName = displayName(item.country);
    const capitalName = displayName(item.capital);
    Sound.correct();
    setFeedback('correct', '🎉', `${pickOne(PRAISE)} ${countryName} — ${capitalName}.`);
    burstFromBoard(24);

    const shouldAnimate = !prefersReducedMotion();
    window.requestAnimationFrame(() => {
      if (state.screen !== 'game' || state.taskIndex !== taskIndexAtLock) return;
      redrawConnections(shouldAnimate ? code : null);
    });

    // Если фокус был на карточке, которая стала недоступна, переводим его
    // на следующую доступную карточку.
    if (hadCardFocus) {
      const nextCard = getFirstUnlockedCard();
      if (nextCard) nextCard.focus({ preventScroll: true });
    }
  }

  /* ------------------------------------------------------------------------
     Завершение задания
     ------------------------------------------------------------------------ */

  function scheduleFinish(delay = 900) {
    later(() => {
      if (state.screen === 'game') showFinish();
    }, delay);
  }

  function burstFinish() {
    const rect = els.quizCard.getBoundingClientRect();
    const y = rect.top + Math.min(rect.height * 0.38, 280);
    Confetti.burst(rect.left + rect.width * 0.18, y, {
      count: 26,
      power: 1.05,
      angle: -Math.PI * 0.32,
      spread: 1.1,
      lift: 80,
      ttl: 1.5,
    });
    Confetti.burst(rect.left + rect.width * 0.82, y, {
      count: 26,
      power: 1.05,
      angle: -Math.PI * 0.68,
      spread: 1.1,
      lift: 80,
      ttl: 1.5,
    });
  }

  function showFinish() {
    const size = currentTaskSize();
    if (state.screen !== 'game' || state.matched < size) return;

    const taskIndex = state.taskIndex;
    const isLast = taskIndex === state.rounds.length - 1;

    state.results[taskIndex] = {
      mistakes: state.taskMistakes,
    };

    els.finishTitle.textContent = `Задание ${taskIndex + 1} пройдено!`;
    els.finishText.textContent = isLast
      ? `${collectedPhrase(TOTAL_COUNTRIES)}! Путешествие завершено.`
      : `${collectedPhrase(size)}! Отправляемся дальше.`;

    const chip = state.taskMistakes === 0
      ? '<span class="stat-chip stat-chip--good">Без ошибок!</span>'
      : `<span class="stat-chip stat-chip--warn">Ошибок: ${state.taskMistakes}</span>`;
    els.finishStats.innerHTML = chip;
    els.nextTaskLabel.textContent = isLast ? 'Показать результат' : 'Следующее задание';

    setInert(true);
    els.finishOverlay.hidden = false;
    window.requestAnimationFrame(() => {
      els.finishOverlay.classList.add('is-visible');
    });

    Sound.finish();
    burstFinish();

    later(() => {
      if (!els.finishOverlay.hidden) els.nextTaskBtn.focus({ preventScroll: true });
    }, 90);
  }

  function onNextTask() {
    if (els.finishOverlay.hidden) return;
    Sound.select();
    hideFinish();

    if (state.taskIndex >= state.rounds.length - 1) {
      showResults();
      return;
    }

    loadTask(state.taskIndex + 1);
    window.requestAnimationFrame(() => {
      els.taskTitle.focus({ preventScroll: true });
    });
  }

  /* ------------------------------------------------------------------------
     Результаты
     ------------------------------------------------------------------------ */

  const RESULT_COPY = {
    3: () => ({
      title: 'Ты отлично знаешь страны!',
      lead: `${collectedPhrase(TOTAL_COUNTRIES)}! Столицы и флаги нашлись без труда — так держать!`,
    }),
    2: () => ({
      title: 'Отличное путешествие!',
      lead: `${collectedPhrase(TOTAL_COUNTRIES)}! Ты уже много знаешь — загляни в шпаргалку и попробуй ещё раз, чтобы получить три звезды.`,
    }),
    1: () => ({
      title: 'Путешествие завершено!',
      lead: `Ты познакомился с ${TOTAL_COUNTRIES} ${isSingle(TOTAL_COUNTRIES) ? 'страной' : 'странами'} мира. Загляни в шпаргалку, запомни пары — и смело отправляйся в новый полёт!`,
    }),
  };

  function computeStars() {
    if (state.totalMistakes <= THREE_STARS_MAX) return 3;
    if (state.totalMistakes <= TWO_STARS_MAX) return 2;
    return 1;
  }

  function buildReviewGroups() {
    const byRegion = new Map();
    COUNTRIES_LIST.forEach((item) => {
      if (!byRegion.has(item.region)) byRegion.set(item.region, []);
      byRegion.get(item.region).push(item);
    });

    const known = REGION_META
      .map((group) => group.region)
      .filter((region) => byRegion.has(region));
    const extra = Array.from(byRegion.keys()).filter((region) => !known.includes(region));

    return [...known, ...extra].map((region) => {
      const meta = REGION_META.find((group) => group.region === region);
      return {
        title: region,
        emoji: meta ? meta.emoji : '🌍',
        countries: byRegion.get(region),
      };
    });
  }

  function renderResults() {
    const stars = computeStars();
    const copy = RESULT_COPY[stars]();
    const perfectTasks = state.results.filter((entry) => entry && entry.mistakes === 0).length;

    els.resultStars.setAttribute('aria-label', `Оценка: ${stars} из 3 звёзд`);
    let starsHtml = '';
    for (let index = 0; index < 3; index += 1) {
      const filled = index < stars;
      const classes = filled ? 'result-star is-filled is-popping' : 'result-star';
      const delay = (0.25 + index * 0.16).toFixed(2);
      starsHtml += `<svg class="${classes}" style="--d:${delay}s" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-star"></use></svg>`;
    }
    els.resultStars.innerHTML = starsHtml;

    els.resultTitle.textContent = copy.title;
    els.resultLead.textContent = copy.lead;

    const stats = [
      { value: `${state.totalMatched} / ${TOTAL_COUNTRIES}`, label: 'соединений', tone: 'blue' },
      { value: String(state.totalMistakes), label: 'ошибок', tone: 'coral' },
      { value: `${perfectTasks} / ${state.rounds.length}`, label: 'заданий без ошибок', tone: 'mint' },
    ];
    els.resultStats.innerHTML = stats
      .map((stat) => `<div class="result-stat result-stat--${stat.tone}">
        <span class="result-stat__value">${stat.value}</span>
        <span class="result-stat__label">${stat.label}</span>
      </div>`)
      .join('');

    els.reviewGrid.innerHTML = buildReviewGroups().map((group) => `<div class="review-group">
      <h3 class="review-group__title"><span aria-hidden="true">${group.emoji}</span><span>${escapeHtml(group.title)}</span></h3>
      ${group.countries
        .map((item) => `<div class="review-item">
          <span class="review-item__flag flag-frame"><img src="assets/flags/${encodeURIComponent(item.code)}.svg" alt="" loading="lazy"></span>
          <span class="review-item__country">${escapeHtml(item.country)}</span>
          <span class="review-item__dash" aria-hidden="true">—</span>
          <span class="review-item__capital">${escapeHtml(item.capital)}</span>
        </div>`)
        .join('')}
    </div>`).join('');

    state.reviewOpen = false;
    els.reviewPanel.hidden = true;
    els.reviewBtn.setAttribute('aria-expanded', 'false');
    els.reviewBtnLabel.textContent = 'Повторить страны';
  }

  function showResults() {
    clearTimers();
    hideFinish();
    state.totalMatched = TOTAL_COUNTRIES;

    showScreen('results');
    updateProgress();
    renderResults();

    window.scrollTo({ top: 0, behavior: 'auto' });
    window.requestAnimationFrame(() => {
      els.resultTitle.focus({ preventScroll: true });
    });

    Sound.fanfare();
    later(() => {
      if (state.screen === 'results') Confetti.celebrate();
    }, 180);
  }

  function toggleReview() {
    state.reviewOpen = !state.reviewOpen;
    els.reviewPanel.hidden = !state.reviewOpen;
    els.reviewBtn.setAttribute('aria-expanded', String(state.reviewOpen));
    els.reviewBtnLabel.textContent = state.reviewOpen ? 'Скрыть шпаргалку' : 'Повторить страны';

    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    if (state.reviewOpen) {
      window.requestAnimationFrame(() => {
        els.reviewPanel.scrollIntoView({ behavior, block: 'start' });
      });
    } else {
      els.reviewBtn.scrollIntoView({ behavior, block: 'center' });
    }
  }

  /* ------------------------------------------------------------------------
     Звук: переключатель и сохранение настройки
     ------------------------------------------------------------------------ */

  function applySoundUI() {
    els.soundBtn.setAttribute('aria-pressed', String(state.soundOn));
    els.soundBtn.setAttribute('aria-label', state.soundOn ? 'Выключить звук' : 'Включить звук');
    els.soundBtn.title = state.soundOn ? 'Звук включён' : 'Звук выключен';
  }

  function initSoundPreference() {
    let stored = null;
    try {
      stored = window.localStorage.getItem(SOUND_KEY);
    } catch (error) {
      stored = null;
    }
    state.soundOn = stored !== '0';
    applySoundUI();
  }

  function setSound(on) {
    state.soundOn = Boolean(on);
    applySoundUI();
    try {
      window.localStorage.setItem(SOUND_KEY, state.soundOn ? '1' : '0');
    } catch (error) {
      // Настройка просто не сохранится — игра продолжает работать.
    }
  }

  function onSoundToggle() {
    const next = !state.soundOn;
    setSound(next);
    if (next) {
      Sound.unlock();
      Sound.select();
    }
  }

  /* ------------------------------------------------------------------------
     Запуск, возврат на главную, события
     ------------------------------------------------------------------------ */

  function startGame() {
    if (!TOTAL_COUNTRIES) return;
    clearTimers();
    Confetti.clear();
    hideFinish();

    state.selected = emptySelection();
    state.lockedCodes = new Set();
    state.matched = 0;
    state.colorIndex = 0;
    state.connections = [];
    state.taskMistakes = 0;
    state.totalMistakes = 0;
    state.totalMatched = 0;
    state.results = [];
    state.reviewOpen = false;
    state.taskIndex = 0;
    state.busy = false;
    state.rounds = buildRounds();

    Sound.unlock();
    showScreen('game');
    window.scrollTo({ top: 0, behavior: 'auto' });
    loadTask(0);

    window.requestAnimationFrame(() => {
      els.taskTitle.focus({ preventScroll: true });
    });
  }

  function goHome() {
    clearTimers();
    Confetti.clear();
    hideFinish();

    state.reviewOpen = false;
    els.reviewPanel.hidden = true;
    els.reviewBtn.setAttribute('aria-expanded', 'false');
    els.reviewBtnLabel.textContent = 'Повторить страны';

    showScreen('start');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function trapFinishFocus(event) {
    if (event.key !== 'Tab' || els.finishOverlay.hidden) return;

    const focusable = els.finishOverlay.querySelectorAll('button:not(:disabled)');
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (!els.finishOverlay.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function bindEvents() {
    els.startBtn.addEventListener('click', () => {
      Sound.unlock();
      startGame();
    });

    els.boardColumns.addEventListener('click', onCardClick);
    els.nextTaskBtn.addEventListener('click', onNextTask);

    els.restartBtn.addEventListener('click', () => {
      Sound.unlock();
      startGame();
    });

    els.homeBtn.addEventListener('click', goHome);
    els.reviewBtn.addEventListener('click', toggleReview);
    els.soundBtn.addEventListener('click', onSoundToggle);

    els.finishOverlay.addEventListener('keydown', trapFinishFocus);
    window.addEventListener('resize', scheduleRedraw);

    // Настройки могли изменить в соседней вкладке или на странице настроек,
    // а затем вернуться назад кэшированной страницей.
    window.addEventListener('pageshow', (event) => {
      if (event.persisted && Store && Store.readSavedRaw() !== STORAGE_SIGNATURE) {
        window.location.reload();
      }
    });
    window.addEventListener('storage', (event) => {
      if (Store && event.key === Store.STORAGE_KEY && Store.readSavedRaw() !== STORAGE_SIGNATURE) {
        window.location.reload();
      }
    });

    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(scheduleRedraw);
      observer.observe(els.board);
    }

    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(scheduleRedraw).catch(() => {});
    }
  }

  // Подставляет в тексты страницы числа из countries.config.js, чтобы
  // после комментирования стран интерфейс не врал про «50 стран».
  function applyConfigText() {
    const tasksWord = plural(ROUND_COUNT, 'задание', 'задания', 'заданий');
    const countriesWord = plural(TOTAL_COUNTRIES, 'страна', 'страны', 'стран');
    const pairsWord = plural(TOTAL_COUNTRIES, 'пара', 'пары', 'пар');
    const taskCountriesWord = plural(TASK_SIZE, 'страну', 'страны', 'стран');

    if (els.scoreTotal) els.scoreTotal.textContent = `/${TOTAL_COUNTRIES}`;
    if (els.heroTasksMeta) els.heroTasksMeta.textContent = `${ROUND_COUNT} ${tasksWord}`;
    if (els.heroCountriesMeta) els.heroCountriesMeta.textContent = `${TOTAL_COUNTRIES} ${countriesWord}`;
    if (els.reviewLead) {
      els.reviewLead.textContent = `Все ${TOTAL_COUNTRIES} ${pairsWord} из теста. Листай, запоминай и возвращайся за тремя звёздами!`;
    }
    if (els.heroSettingsLabel) {
      els.heroSettingsLabel.textContent = IS_CUSTOM_SET
        ? 'Набор изменён в настройках — изменить'
        : 'Настроить список стран';
    }

    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute('content', `Флаг-тур — интерактивный тест по географии для детей: ${ROUND_COUNT} ${tasksWord}, в каждом нужно соединить ${TASK_SIZE} ${taskCountriesWord}, их столицы и флаги.`);
    }

    if (!TOTAL_COUNTRIES) {
      if (els.heroLead) {
        els.heroLead.textContent = IS_CUSTOM_SET
          ? 'В настройках не отмечено ни одной страны. Нажми на шестерёнку вверху и выбери хотя бы одну — или сбрось настройки к файлу.'
          : 'В файле countries.config.js не включено ни одной страны. Раскомментируйте хотя бы одну строку — и можно начинать!';
      }
      els.startBtn.disabled = true;
      return;
    }

    if (els.heroLead) {
      els.heroLead.textContent = `${ROUND_COUNT} ${tasksWord} и ${TOTAL_COUNTRIES} ${countriesWord} мира! Нажимай на карточки в трёх столбцах и находи тройки, которые подходят друг другу.`;
    }
  }

  function init() {
    state.rounds = buildRounds();
    buildSegments();
    applyConfigText();
    initSoundPreference();
    bindEvents();
    showScreen('start');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
