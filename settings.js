/* Флаг-тур — страница настроек списка стран */

(function () {
  'use strict';

  const Store = window.FlagTurStore;
  if (!Store) return;

  const els = {
    count: document.getElementById('settingsCount'),
    tasks: document.getElementById('settingsTasks'),
    source: document.getElementById('settingsSource'),
    status: document.getElementById('settingsStatus'),
    downloadBtn: document.getElementById('downloadBtn'),
    resetBtn: document.getElementById('resetBtn'),
    search: document.getElementById('countrySearch'),
    taskSizeOptions: document.getElementById('taskSizeOptions'),
    selectAllBtn: document.getElementById('selectAllBtn'),
    clearAllBtn: document.getElementById('clearAllBtn'),
    notice: document.getElementById('settingsNotice'),
    empty: document.getElementById('settingsEmpty'),
    groups: document.getElementById('settingsGroups'),
  };

  const state = {
    pool: [],        // все страны: активные из файла + закомментированные + сохранённые дополнительные
    selected: new Set(),
    taskSize: Store.DEFAULT_TASK_SIZE,
    source: 'file',  // 'file' — значения из countries.config.js, 'custom' — настройки браузера
    baseConfig: {},
    parsedOk: false, // удалось ли прочитать исходный текст countries.config.js
    query: '',
  };

  /* ------------------------------------------------------------------------
     Вспомогательные функции
     ------------------------------------------------------------------------ */

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeSearch(value) {
    return String(value)
      .replace(/\u00AD/g, '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function plural(count, one, few, many) {
    const abs = Math.abs(count);
    const mod10 = abs % 10;
    const mod100 = abs % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  /* ------------------------------------------------------------------------
     Разбор countries.config.js, чтобы показать и закомментированные страны
     ------------------------------------------------------------------------ */

  function unescapeJsString(value) {
    return String(value).replace(/\\(u[0-9a-fA-F]{4}|['"\\/bfnrt])/g, (match, seq) => {
      if (seq.charAt(0) === 'u') return String.fromCharCode(parseInt(seq.slice(1), 16));
      const simple = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', '0': '\0' };
      return Object.prototype.hasOwnProperty.call(simple, seq) ? simple[seq] : seq;
    });
  }

  function parseConfigText(text) {
    const entries = [];
    String(text || '').split(/\r?\n/).forEach((line) => {
      // Строка вида: { code: 'fr', ... }, или // { code: 'tw', ... }, // заметка
      const match = line.match(/^\s*(\/\/\s*)?\{([^{}]*)\}\s*,?\s*(?:\/\/\s*(.*))?$/);
      if (!match) return;

      const fields = {};
      // Понимаем и одинарные, и двойные кавычки — на случай, если файл
      // правили вручную в другом стиле.
      const fieldRe = /([A-Za-z_$][\w$]*)\s*:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;
      let fieldMatch;
      while ((fieldMatch = fieldRe.exec(match[2]))) {
        const raw = fieldMatch[2] !== undefined ? fieldMatch[2] : fieldMatch[3];
        fields[fieldMatch[1]] = unescapeJsString(raw);
      }
      if (!fields.code || !fields.country || !fields.capital) return;

      entries.push({
        code: fields.code.trim(),
        country: fields.country,
        capital: fields.capital,
        region: fields.region || 'Другие страны',
        flagDesc: fields.flagDesc || 'флаг страны',
        commentedInFile: Boolean(match[1]),
        fileNote: (match[3] || '').trim(),
      });
    });
    return entries;
  }

  async function loadParsedConfig() {
    // По file:// браузер не отдаёт текст соседнего файла через fetch,
    // поэтому не ждём ошибки в консоли и сразу переходим к резервному режиму.
    if (window.location.protocol === 'file:') {
      return { ok: false, entries: [] };
    }
    try {
      const response = await fetch('countries.config.js', { cache: 'no-store' });
      if (!response.ok) return { ok: false, entries: [] };
      const text = await response.text();
      return { ok: true, entries: parseConfigText(text) };
    } catch (error) {
      return { ok: false, entries: [] };
    }
  }

  function buildPool(baseCountries, parsed, saved) {
    const runtimeByCode = new Map(baseCountries.map((item) => [item.code, item]));
    const pool = [];
    const seen = new Set();

    const add = (entry, optional, fileNote) => {
      if (!entry || !entry.code || seen.has(entry.code)) return;
      seen.add(entry.code);
      pool.push({
        code: String(entry.code),
        country: String(entry.country),
        capital: String(entry.capital),
        region: String(entry.region || 'Другие страны'),
        flagDesc: String(entry.flagDesc || 'флаг страны'),
        optional: Boolean(optional),
        fileNote: fileNote || '',
      });
    };

    // Сначала идём по порядку файла: так сохранённый конфиг остаётся
    // сгруппированным по регионам и алфавиту, как оригинал.
    parsed.forEach((entry) => {
      if (entry.commentedInFile) {
        add(entry, true, entry.fileNote);
      } else {
        const runtime = runtimeByCode.get(entry.code);
        if (runtime) add(runtime, false, entry.fileNote);
      }
    });
    baseCountries.forEach((entry) => add(entry, false, ''));
    (saved ? saved.extras : []).forEach((entry) => add(entry, !runtimeByCode.has(entry.code), ''));
    return pool;
  }

  /* ------------------------------------------------------------------------
     Отрисовка списка
     ------------------------------------------------------------------------ */

  function getRegionGroups(pool) {
    const byRegion = new Map();
    pool.forEach((item) => {
      if (!byRegion.has(item.region)) byRegion.set(item.region, []);
      byRegion.get(item.region).push(item);
    });
    const known = Store.REGION_META.map((meta) => meta.region).filter((region) => byRegion.has(region));
    const extra = Array.from(byRegion.keys()).filter((region) => !known.includes(region));
    return [...known, ...extra].map((region) => {
      const meta = Store.REGION_META.find((item) => item.region === region);
      return { region, emoji: meta ? meta.emoji : '🌍', items: byRegion.get(region) };
    });
  }

  function pickHtml(item) {
    const checked = state.selected.has(item.code);
    const searchText = normalizeSearch(`${item.country} ${item.capital} ${item.code}`);
    const flagSrc = `assets/flags/${encodeURIComponent(item.code)}.svg`;
    const tag = item.optional
      ? '<span class="pick__tag" title="Страна закомментирована в countries.config.js. Отметь её, чтобы добавить в игру.">доп.</span>'
      : '';
    return (
      `<label class="pick${checked ? ' is-checked' : ''}" data-code="${escapeHtml(item.code)}" data-search="${escapeHtml(searchText)}">` +
        `<span class="flag-frame pick__flag"><img src="${flagSrc}" alt="" loading="lazy" decoding="async" width="34" height="22"></span>` +
        '<span class="pick__text">' +
          `<span class="pick__country">${escapeHtml(item.country)}</span>` +
          `<span class="pick__capital">${escapeHtml(item.capital)}</span>` +
        '</span>' +
        tag +
        `<input class="pick__input" type="checkbox" data-code="${escapeHtml(item.code)}"${checked ? ' checked' : ''}>` +
      '</label>'
    );
  }

  function renderGroups() {
    const groups = getRegionGroups(state.pool);
    els.groups.innerHTML = groups.map((group) => {
      const selectedCount = group.items.filter((item) => state.selected.has(item.code)).length;
      const allSelected = group.items.length > 0 && selectedCount === group.items.length;
      return (
        `<section class="pick-group" data-region="${escapeHtml(group.region)}">` +
          '<div class="pick-group__head">' +
            '<label class="pick-group__toggle">' +
              `<input class="pick-group__check" type="checkbox" data-region="${escapeHtml(group.region)}"${allSelected ? ' checked' : ''} title="Выбрать весь раздел">` +
              `<span class="pick-group__title"><span class="pick-group__emoji" aria-hidden="true">${group.emoji}</span> ${escapeHtml(group.region)}</span>` +
            '</label>' +
            `<span class="pick-group__count">${selectedCount} из ${group.items.length}</span>` +
          '</div>' +
          `<div class="pick-group__grid">${group.items.map(pickHtml).join('')}</div>` +
        '</section>'
      );
    }).join('');

    groups.forEach((group) => syncGroupUI(group.region));
  }

  function findGroupEl(region) {
    const nodes = els.groups.querySelectorAll('.pick-group');
    for (let index = 0; index < nodes.length; index += 1) {
      if (nodes[index].dataset.region === region) return nodes[index];
    }
    return null;
  }

  function syncGroupUI(region) {
    const groupEl = findGroupEl(region);
    if (!groupEl) return;
    const items = state.pool.filter((item) => item.region === region);
    const selectedCount = items.filter((item) => state.selected.has(item.code)).length;
    const check = groupEl.querySelector('.pick-group__check');
    if (check) {
      check.checked = items.length > 0 && selectedCount === items.length;
      check.indeterminate = selectedCount > 0 && selectedCount < items.length;
    }
    const counter = groupEl.querySelector('.pick-group__count');
    if (counter) counter.textContent = `${selectedCount} из ${items.length}`;
  }

  function syncAllUI() {
    els.groups.querySelectorAll('.pick').forEach((item) => {
      const on = state.selected.has(item.dataset.code);
      item.classList.toggle('is-checked', on);
      const input = item.querySelector('.pick__input');
      if (input && input.checked !== on) input.checked = on;
    });
    getRegionGroups(state.pool).forEach((group) => syncGroupUI(group.region));
  }

  function applyFilter() {
    const tokens = normalizeSearch(state.query).split(' ').filter(Boolean);
    let visible = 0;

    els.groups.querySelectorAll('.pick-group').forEach((groupEl) => {
      let groupVisible = 0;
      groupEl.querySelectorAll('.pick').forEach((item) => {
        const haystack = item.dataset.search || '';
        const matches = tokens.every((token) => haystack.includes(token));
        item.hidden = !matches;
        if (matches) {
          groupVisible += 1;
          visible += 1;
        }
      });
      groupEl.hidden = groupVisible === 0;
    });

    if (!state.pool.length) {
      els.empty.hidden = false;
      els.empty.textContent = 'В файле countries.config.js нет ни одной страны. Добавь строки в файл — или раскомментируй готовые.';
    } else if (!visible) {
      els.empty.hidden = false;
      els.empty.textContent = 'Ничего не найдено. Попробуй изменить запрос.';
    } else {
      els.empty.hidden = true;
    }
  }

  /* ------------------------------------------------------------------------
     Сводка и сохранение
     ------------------------------------------------------------------------ */

  function showStatus(text, tone) {
    els.status.hidden = false;
    els.status.textContent = text;
    els.status.dataset.tone = tone || 'ok';
  }

  function hideStatus() {
    if (els.status.hidden) return;
    els.status.hidden = true;
    els.status.textContent = '';
    delete els.status.dataset.tone;
  }

  function selectedCount() {
    let count = 0;
    state.pool.forEach((item) => {
      if (state.selected.has(item.code)) count += 1;
    });
    return count;
  }

  function updateSummary() {
    const count = selectedCount();
    const taskSize = state.taskSize;
    const tasks = count ? Math.ceil(count / taskSize) : 0;
    const countriesWord = plural(count, 'страна', 'страны', 'стран');

    els.count.textContent = `Выбрано: ${count} ${countriesWord}`;
    els.count.classList.toggle('is-empty', count === 0);

    let tasksText;
    if (!count) {
      tasksText = 'Пока ничего не выбрано — игра не запустится.';
    } else if (count <= taskSize) {
      tasksText = `1 задание: ${count} ${countriesWord}${count < taskSize ? ' (задание короче обычного)' : ''}`;
    } else {
      const remainder = count % taskSize;
      const tail = remainder
        ? `, в последнем — ${remainder} ${plural(remainder, 'страна', 'страны', 'стран')}`
        : '';
      tasksText = `${tasks} ${plural(tasks, 'задание', 'задания', 'заданий')} по ${taskSize} ${plural(taskSize, 'стране', 'страны', 'стран')}${tail}`;
    }
    els.tasks.textContent = tasksText;
    els.tasks.classList.toggle('is-warning', count === 0);

    els.source.textContent = state.source === 'custom'
      ? 'Действуют твои настройки из этого браузера — на главной уже используется новый набор.'
      : 'Действуют настройки из файла countries.config.js.';
    els.source.classList.toggle('is-custom', state.source === 'custom');

    els.resetBtn.disabled = state.source !== 'custom';
    els.downloadBtn.disabled = count === 0 || !state.parsedOk;
    if (!state.parsedOk) {
      els.downloadBtn.title = 'Скачивание файла работает, когда игра открыта через локальный сервер (http://localhost…)';
    } else if (count === 0) {
      els.downloadBtn.title = 'Сначала выбери хотя бы одну страну';
    } else {
      els.downloadBtn.removeAttribute('title');
    }

    if (els.notice) {
      els.notice.hidden = state.parsedOk;
      if (!state.parsedOk) {
        els.notice.textContent =
          'Игра открыта как локальный файл: браузер не даёт прочитать комментарии из countries.config.js, поэтому здесь только уже включённые страны, а скачивание файла недоступно. Открой игру через локальный сервер (например, python3 -m http.server) — и появятся все страны из файла.';
      }
    }
  }

  function persist() {
    hideStatus();
    const ok = Store.writeSaved({
      taskSize: state.taskSize,
      selected: Array.from(state.selected),
      extras: state.pool.filter((item) => item.optional),
    });
    if (ok) {
      state.source = 'custom';
    } else {
      showStatus('Не удалось сохранить настройки в браузере. Проверь, не отключено ли хранилище сайта.', 'error');
    }
    updateSummary();
  }

  /* ------------------------------------------------------------------------
     Скачивание countries.config.js
     ------------------------------------------------------------------------ */

  function jsString(value) {
    return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  }

  function buildConfigText() {
    const ratios = state.baseConfig.starRatios || { three: 0.1, two: 0.25 };
    const count = selectedCount();
    const groups = getRegionGroups(state.pool);
    const lines = [];

    lines.push('/*');
    lines.push('  Таблица стран для игры «Флаг-тур».');
    lines.push('');
    lines.push(`  Файл скачан со страницы настроек: включено ${count} ${plural(count, 'страна', 'страны', 'стран')},`);
    lines.push(`  стран в одном задании — ${state.taskSize}.`);
    lines.push('');
    lines.push('  Чтобы исключить страну из игры, закомментируй её строку: поставь // в начало.');
    lines.push('  Закомментированные ниже страны не входят в игру — убери // в начале строки,');
    lines.push('  чтобы вернуть страну.');
    lines.push('  Порядок строк не важен: перед каждой игрой страны всё равно перемешиваются.');
    lines.push('');
    lines.push('  Поля:');
    lines.push('    code     — код флага (файл assets/flags/<code>.svg)');
    lines.push('    country  — название страны, как оно показывается в игре');
    lines.push('    capital  — столица');
    lines.push('    region   — раздел шпаргалки в результатах');
    lines.push('    flagDesc — описание флага для озвучивания (не должно называть страну)');
    lines.push('');
    lines.push('  В длинных названиях стоят невидимые мягкие переносы (U+00AD):');
    lines.push('  они не видны в игре, но помогают переносить слова на узких экранах.');
    lines.push('*/');
    lines.push('');
    lines.push('const GAME_CONFIG = {');
    lines.push(`  taskSize: ${state.taskSize}, // сколько стран в одном задании (от 1 до 5)`);
    lines.push('  starRatios: {');
    lines.push(`    three: ${Number(ratios.three)}, // 3 звезды: ошибок не больше 10% от числа стран`);
    lines.push(`    two: ${Number(ratios.two)}, // 2 звезды: ошибок не больше 25% от числа стран`);
    lines.push('  },');
    lines.push('};');
    lines.push('');
    lines.push('const COUNTRIES = [');

    groups.forEach((group) => {
      lines.push('');
      lines.push('  // ========================================');
      lines.push(`  // ${group.region}`);
      lines.push('  // ========================================');
      group.items.forEach((item) => {
        const row =
          `  { code: '${jsString(item.code)}', country: '${jsString(item.country)}', capital: '${jsString(item.capital)}', ` +
          `region: '${jsString(item.region)}', flagDesc: '${jsString(item.flagDesc)}' },`;
        if (state.selected.has(item.code)) {
          lines.push(item.fileNote ? `${row} // ${item.fileNote}` : row);
        } else {
          lines.push(`  // ${row.trim()} // ${item.fileNote || 'не выбрана на странице настроек'}`);
        }
      });
    });

    lines.push('];');
    lines.push('');
    return lines.join('\n');
  }

  function onDownload() {
    if (!selectedCount() || !state.parsedOk) return;
    const text = buildConfigText();
    const blob = new Blob([text], { type: 'text/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'countries.config.js';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showStatus(
      'Файл countries.config.js сохранён в загрузки. Замени им файл в папке игры, а затем нажми «Сбросить к файлу» — и новый набор будет действовать в любом браузере.',
      'ok'
    );
  }

  function onReset() {
    Store.clearSaved();
    window.location.reload();
  }

  /* ------------------------------------------------------------------------
     События и запуск
     ------------------------------------------------------------------------ */

  function bindEvents() {
    els.groups.addEventListener('change', (event) => {
      const target = event.target;
      if (target.classList.contains('pick-group__check')) {
        const region = target.dataset.region;
        const groupEl = target.closest('.pick-group');
        state.pool.forEach((item) => {
          if (item.region !== region) return;
          if (target.checked) state.selected.add(item.code);
          else state.selected.delete(item.code);
        });
        if (groupEl) {
          groupEl.querySelectorAll('.pick').forEach((item) => {
            const on = state.selected.has(item.dataset.code);
            item.classList.toggle('is-checked', on);
            const input = item.querySelector('.pick__input');
            if (input && input.checked !== on) input.checked = on;
          });
        }
        syncGroupUI(region);
        persist();
        return;
      }

      if (target.classList.contains('pick__input')) {
        const itemEl = target.closest('.pick');
        if (!itemEl) return;
        const code = itemEl.dataset.code;
        if (target.checked) state.selected.add(code);
        else state.selected.delete(code);
        itemEl.classList.toggle('is-checked', target.checked);
        const entry = state.pool.find((item) => item.code === code);
        if (entry) syncGroupUI(entry.region);
        persist();
      }
    });

    els.taskSizeOptions.addEventListener('change', (event) => {
      const input = event.target;
      if (!input || input.name !== 'taskSize') return;
      state.taskSize = Store.normalizeTaskSize(input.value);
      persist();
    });

    els.search.addEventListener('input', () => {
      state.query = els.search.value;
      applyFilter();
    });

    els.selectAllBtn.addEventListener('click', () => {
      state.pool.forEach((item) => state.selected.add(item.code));
      syncAllUI();
      persist();
    });

    els.clearAllBtn.addEventListener('click', () => {
      state.selected.clear();
      syncAllUI();
      persist();
    });

    els.downloadBtn.addEventListener('click', onDownload);
    els.resetBtn.addEventListener('click', onReset);
  }

  async function init() {
    const base = Store.getBase();
    state.baseConfig = base.config;

    const saved = Store.readSaved();
    const parsedResult = await loadParsedConfig();
    state.parsedOk = parsedResult.ok;
    state.pool = buildPool(base.countries, parsedResult.entries, saved);

    const baseCodes = base.countries.map((item) => item.code);
    if (saved) {
      state.source = 'custom';
      const allowed = new Set(baseCodes.concat(saved.extras.map((item) => item.code)));
      state.selected = new Set(saved.selected.filter((code) => allowed.has(code)));
      state.taskSize = Store.normalizeTaskSize(saved.taskSize);
    } else {
      state.source = 'file';
      state.selected = new Set(baseCodes);
      state.taskSize = Store.normalizeTaskSize(base.config.taskSize);
    }

    const radio = els.taskSizeOptions.querySelector(`input[value="${state.taskSize}"]`);
    if (radio) radio.checked = true;

    renderGroups();
    updateSummary();
    applyFilter();
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
