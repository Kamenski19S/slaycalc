"use strict";

const stats = {
  cp: "Боевая мощь",
  magicPower: "Сила магии",
  maxMp: "Запас маны",
  manaPerSecond: "Мана в секунду",
  maxHp: "Запас здоровья",
  defense: "Защита",
  mres: "Маг. сопротивление",
  cooldownReduction: "Сокращение КД",
};

const additionalStats = {
  attack: "Атака",
  damage: "Урон",
  healthPerSecond: "Здоровье в секунду",
  aps: "Атак в секунду",
  attackDelayMs: "Интервал атаки, мс",
  armorPenetration: "Пробивание брони",
  hitRating: "Рейтинг точности",
  dodgeRating: "Рейтинг уклонения",
  crushing: "Сокрушение",
  criticalResistance: "Сопротивление крит. ударам",
  absorptionRatio: "Поглощение",
  doubleStrikeChance: "Шанс двойного удара",
  stunChance: "Шанс оглушения",
  lifeStealRatio: "Вампиризм",
  rageMultiplier: "Множитель ярости",
  bossDamageMultiplier: "Множитель урона по боссам",
  moveSpeedMultiplier: "Множитель скорости движения",
  pickupMultiplier: "Множитель радиуса подбора",
  attackRangeMultiplier: "Множитель дальности атаки",
  experienceMultiplier: "Множитель опыта",
  moneyMultiplier: "Множитель денег",
  rangedAttack: "Дальняя атака",
};

const baseStats = {
  strength: "Сила",
  agility: "Ловкость",
  vitality: "Живучесть",
  intelligence: "Интеллект",
  luck: "Удача",
};

const percentageStats = new Set([
  "cooldownReduction", "absorptionRatio", "doubleStrikeChance", "stunChance", "lifeStealRatio",
]);

const modes = {
  slot: "Волны",
  bossSlot: "Босс волн",
  pvpSlot: "PvP",
  stoneGiantSlot: "Каменный гигант",
  golemSlot: "Кристальный голем",
  nightSlot: "Бесконечная ночь",
  clanBossSlot: "Клановый босс",
  clanTowerSlot: "Клановая башня",
  frontierSlot: "Рубеж",
  clanChampionsSlot: "Чемпионы кланов",
  titanSlot: "Титан",
  storySlot: "Сюжет",
};

const spellNames = {
  "arcane-beam": "Магический луч",
  "black-hole": "Чёрная дыра",
  "chain-lightning": "Цепная молния",
  curse: "Проклятие",
  freeze: "Заморозка",
  meteor: "Метеор",
  "magic-missile": "Магическая стрела",
  "magic-shield": "Магический щит",
  reflection: "Отражение",
};

const number = new Intl.NumberFormat("ru", { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("ru", { style: "percent", maximumFractionDigits: 2 });
const lookup = document.querySelector("#profile-lookup");
const playerIdInput = document.querySelector("#player-id");
const fileInput = document.querySelector("#profile-file");
const profile = document.querySelector("#profile");
const status = document.querySelector("#import-status");
const mode = document.querySelector("#mode");
const spells = document.querySelector("#spells");
const metrics = document.querySelector("#metrics");
const summary = document.querySelector("#profile-summary");
const emptySpells = document.querySelector("#empty-spells");
const extraMetrics = document.createElement("div");
metrics.after(extraMetrics);
let magic = [];
let importVersion = 0;
let activeLookup;

for (const [key, label] of Object.entries(modes)) {
  mode.add(new Option(label, key));
}

function makeElement(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function renderSpells() {
  const modeKey = mode.value;
  const assigned = magic
    .filter(spell => spell && typeof spell.id === "string" &&
      Number.isInteger(spell[modeKey]) && spell[modeKey] > 0)
    .sort((left, right) => left[modeKey] - right[modeKey]);

  spells.replaceChildren(...assigned.map(spell => {
    const row = document.createElement("li");
    const title = Object.hasOwn(spellNames, spell.id) ? spellNames[spell.id] : spell.id;
    row.append(
      makeElement("span", spell[modeKey]),
      makeElement("span", title),
      makeElement("span", Number.isFinite(spell.level) ? "Ур. " + spell.level : ""),
    );
    return row;
  }));
  emptySpells.hidden = assigned.length > 0;
}

function metricCards(labels, data) {
  const values = data && typeof data === "object" ? data : {};
  const cards = [];

  for (const [key, label] of Object.entries(labels)) {
    const value = values[key];
    let formatted;
    if (key === "rangedAttack" && typeof value === "boolean") {
      formatted = value ? "Да" : "Нет";
    } else if (Number.isFinite(value)) {
      if (percentageStats.has(key)) {
        formatted = percent.format(value);
      } else {
        const prefix = key.endsWith("Multiplier") ? "×" : "";
        formatted = prefix + number.format(value);
      }
    } else {
      continue;
    }
    const card = document.createElement("div");
    card.className = "metric";
    card.append(makeElement("dt", label), makeElement("dd", formatted));
    cards.push(card);
  }
  return cards;
}

function appendMetricGroup(title, cards) {
  if (!cards.length) return;
  const group = document.createElement("details");
  group.className = "spell-panel";
  const list = document.createElement("dl");
  list.className = "metrics";
  list.append(...cards);
  group.append(makeElement("summary", title), list);
  extraMetrics.append(group);
}

function renderProfile(exported, live = false) {
  const character = exported?.character;
  const primary = metricCards(stats, character?.combat);
  const additional = metricCards(additionalStats, character?.combat);
  if (!primary.length && !additional.length) {
    throw new Error("В профиле нет боевых показателей SlayLands.");
  }

  metrics.replaceChildren(...primary);
  extraMetrics.replaceChildren();
  appendMetricGroup("Дополнительные боевые показатели", additional);
  appendMetricGroup("Базовые характеристики", metricCards(baseStats, character?.baseStats));

  const details = [];
  if (typeof exported.user?.firstName === "string" && exported.user.firstName.trim()) {
    details.push(exported.user.firstName.trim());
  }
  if (Number.isFinite(character.level)) details.push("Уровень " + number.format(character.level));
  if (Number.isFinite(character.currentWave)) {
    details.push((live ? "Волна " : "Волна в экспорте ") + number.format(character.currentWave));
  }
  if (Number.isFinite(character.maxWave) && character.maxWave !== character.currentWave) {
    details.push((live ? "Макс. волна " : "Макс. волна в экспорте ") + number.format(character.maxWave));
  }
  summary.textContent = details.join(" · ");

  magic = Array.isArray(character.magic) ? character.magic : [];
  mode.value = "slot";
  renderSpells();
  profile.hidden = false;
}

function showStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function beginLoad() {
  activeLookup?.abort();
  return ++importVersion;
}

function showLoadError(message) {
  showStatus(profile.hidden ? message : message + " Показан предыдущий профиль.", true);
}

function lookupError(statusCode) {
  if (statusCode === 404) return "Профиль по этому ID не найден.";
  if (statusCode === 401 || statusCode === 403) return "SlayLands ограничил доступ к профилю.";
  if (statusCode === 504) return "SlayLands долго отвечает. Попробуй ещё раз.";
  if (statusCode === 429) return "Слишком много запросов. Попробуй чуть позже.";
  return "SlayLands временно не может загрузить профиль.";
}

lookup.addEventListener("submit", async event => {
  event.preventDefault();
  const version = beginLoad();
  const playerId = playerIdInput.value.trim();
  if (!/^[1-9]\d{0,19}$/.test(playerId)) {
    showLoadError("Введи игровой ID цифрами.");
    return;
  }

  showStatus("Загружаю профиль из SlayLands. При первом запуске это может занять до минуты…");
  const controller = new AbortController();
  activeLookup = controller;
  const timeout = setTimeout(() => controller.abort(), 75000);
  try {
    const url = "https://slaycalc-api-test.onrender.com/profile/" + playerId;
    const response = await fetch(url, {
      signal: controller.signal,
      credentials: "omit",
    });
    if (version !== importVersion) return;
    if (!response.ok) {
      showLoadError(lookupError(response.status));
      return;
    }
    const data = await response.json();
    if (version !== importVersion) return;
    renderProfile(data, true);
    showStatus("Профиль загружен из SlayLands.");
  } catch (error) {
    if (version !== importVersion) return;
    const message = error.name === "AbortError"
      ? "SlayLands долго отвечает. Попробуй ещё раз."
      : "Не удалось получить профиль из SlayLands.";
    showLoadError(message);
  } finally {
    clearTimeout(timeout);
    if (activeLookup === controller) activeLookup = undefined;
  }
});

fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  fileInput.value = "";
  if (!file) return;
  const version = beginLoad();
  showStatus("Читаю файл…");
  try {
    const content = await file.text();
    if (version !== importVersion) return;
    renderProfile(JSON.parse(content));
    showStatus("Профиль загружен.");
  } catch (error) {
    if (version !== importVersion) return;
    const message = error instanceof SyntaxError
      ? "Файл не удалось прочитать как JSON."
      : error.message;
    showLoadError(message);
  }
});

mode.addEventListener("change", renderSpells);
document.querySelector("#clear-profile").addEventListener("click", () => {
  beginLoad();
  profile.hidden = true;
  metrics.replaceChildren();
  extraMetrics.replaceChildren();
  spells.replaceChildren();
  summary.textContent = "";
  magic = [];
  showStatus("");
  fileInput.focus();
});

// Telegram puts its launch parameters in the URL fragment. The standalone
// page can run offline and does not need the Telegram bridge.
const launchParams = new URLSearchParams(location.hash.slice(1));
if (launchParams.has("tgWebAppVersion") || launchParams.has("tgWebAppData")) {
  const bridge = document.createElement("script");
  bridge.src = "https://telegram.org/js/telegram-web-app.js";
  bridge.onload = () => {
    window.Telegram?.WebApp?.ready();
    window.Telegram?.WebApp?.expand();
  };
  document.head.append(bridge);
}
