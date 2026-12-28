/* Флаг-тур — общие функции конфигурации и пользовательских настроек.

   Источник стран по умолчанию — countries.config.js. Страница настроек
   (settings.html) сохраняет выбор пользователя в localStorage этого браузера:
   какие страны включены, сколько стран в задании и данные дополнительных
   (закомментированных в файле) стран. Главная страница при загрузке
   накладывает эти настройки поверх файла. */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'flagtur-settings';
  const STORAGE_VERSION = 1;
  const MAX_TASK_SIZE = 5;
  const DEFAULT_TASK_SIZE = 5;

  // Разделы шпаргалки и списка настроек. Незнакомые регионы показываются
  // в конце с эмодзи земного шара.
  const REGION_META = [
    { region: 'Европа', emoji: '🏰' },
    { region: 'Азия', emoji: '🏯' },
    { region: 'Африка', emoji: '🦁' },
    { region: 'Северная Америка', emoji: '🗽' },
    { region: 'Южная Америка', emoji: '🌴' },
    { region: 'Австралия и Океания', emoji: '🦘' },
  ];

  function normalizeTaskSize(value) {
    const size = Math.floor(Number(value));
    if (!Number.isFinite(size) || size < 1) return DEFAULT_TASK_SIZE;
    return Math.min(size, MAX_TASK_SIZE);
  }

  function ratioOrDefault(value, fallback) {
    const ratio = Number(value);
    return Number.isFinite(ratio) && ratio >= 0 ? ratio : fallback;
  }

  function normalizeCountries(list) {
    const seen = new Set();
    const result = [];
    (Array.isArray(list) ? list : []).forEach((entry) => {
      if (!entry || !entry.code || !entry.country || !entry.capital) return;
      const code = String(entry.code).trim();
      if (!code || seen.has(code)) return;
      seen.add(code);
      result.push({
        code,
        country: String(entry.country),
        capital: String(entry.capital),
        region: String(entry.region || 'Другие страны'),
        flagDesc: String(entry.flagDesc || 'флаг страны'),
      });
    });
    return result;
  }

  function getRawConfig() {
    return typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG ? GAME_CONFIG : {};
  }

  function getRawCountries() {
    return typeof COUNTRIES !== 'undefined' && Array.isArray(COUNTRIES) ? COUNTRIES : [];
  }

  function buildConfig(rawConfig, taskSizeValue) {
    const source = rawConfig || {};
    const ratios = source.starRatios || {};
    return {
      taskSize: normalizeTaskSize(taskSizeValue === undefined || taskSizeValue === null ? source.taskSize : taskSizeValue),
      starRatios: {
        three: ratioOrDefault(ratios.three, 0.1),
        two: ratioOrDefault(ratios.two, 0.25),
      },
    };
  }

  // Настройки из файла countries.config.js без пользовательских правок.
  function getBase() {
    const rawConfig = getRawConfig();
    return {
      config: buildConfig(rawConfig, rawConfig.taskSize),
      countries: normalizeCountries(getRawCountries()),
    };
  }

  function readSavedRaw() {
    try {
      return global.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return null;
    }
  }

  function readSaved() {
    const raw = readSavedRaw();
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      if (!data || data.v !== STORAGE_VERSION || !Array.isArray(data.selected)) return null;
      return {
        taskSize: normalizeTaskSize(data.taskSize),
        selected: data.selected.map((code) => String(code)),
        extras: normalizeCountries(data.extras),
      };
    } catch (error) {
      return null;
    }
  }

  function writeSaved(settings) {
    const source = settings || {};
    const payload = {
      v: STORAGE_VERSION,
      taskSize: normalizeTaskSize(source.taskSize),
      selected: Array.from(new Set((Array.isArray(source.selected) ? source.selected : []).map((code) => String(code)))),
      extras: normalizeCountries(source.extras),
    };
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (error) {
      return false;
    }
  }

  function clearSaved() {
    try {
      global.localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      // Хранилище недоступно — файл всё равно остаётся источником по умолчанию.
    }
  }

  // Итоговый набор для игры: файл + сохранённые настройки браузера.
  function resolveEffective() {
    const base = getBase();
    const saved = readSaved();
    const config = buildConfig(base.config, saved ? saved.taskSize : base.config.taskSize);

    if (!saved) {
      return { config, countries: base.countries, isCustom: false, saved: null, baseCodes: base.countries.map((item) => item.code) };
    }

    const baseCodes = new Set(base.countries.map((item) => item.code));
    const extras = saved.extras.filter((item) => !baseCodes.has(item.code));
    const pool = base.countries.concat(extras);
    const chosen = new Set(saved.selected);
    return {
      config,
      countries: pool.filter((item) => chosen.has(item.code)),
      isCustom: true,
      saved,
      baseCodes: Array.from(baseCodes),
    };
  }

  global.FlagTurStore = {
    STORAGE_KEY,
    MAX_TASK_SIZE,
    DEFAULT_TASK_SIZE,
    REGION_META,
    normalizeTaskSize,
    normalizeCountries,
    getBase,
    readSavedRaw,
    readSaved,
    writeSaved,
    clearSaved,
    resolveEffective,
  };
})(window);
