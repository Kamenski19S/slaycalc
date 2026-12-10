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
  stoneGiantSlot: "Каменный гигант",
  golemSlot: "Кристальный голем",
  clanBossSlot: "Клановый босс",
  titanSlot: "Титан",
  pvpSlot: "PvP",
  nightSlot: "Бесконечная ночь",
  clanTowerSlot: "Клановая башня",
  frontierSlot: "Рубеж",
  clanChampionsSlot: "Чемпионы кланов",
  storySlot: "Сюжет",
};

const shortModes = {
  stoneGiantSlot: "Кам. гигант",
  golemSlot: "Крист. голем",
  clanBossSlot: "Клан. босс",
  nightSlot: "Беск. ночь",
  clanTowerSlot: "Клан. башня",
  clanChampionsSlot: "Чемп. кланов",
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
const profile = document.querySelector("#profile");
const status = document.querySelector("#lookup-status");
const mode = document.querySelector("#mode");
const spells = document.querySelector("#spells");
const matrixView = document.querySelector("#matrix-view");
const matrixScroll = document.querySelector(".matrix-scroll");
const metrics = document.querySelector("#metrics");
const summary = document.querySelector("#profile-summary");
const emptySpells = document.querySelector("#empty-spells");
const extraMetrics = document.createElement("div");
metrics.parentElement.after(extraMetrics);
let magic = [];
let combat = {};
let overviewProfile;
let lookupVersion = 0;
let activeLookup;

for (const [key, label] of Object.entries(modes)) {
  mode.add(new Option(label, key));
}

function makeElement(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

const screenButtons = [...document.querySelectorAll(".bottom-nav [data-go]")];

function openScreen(name) {
  for (const screen of document.querySelectorAll(".screen")) screen.hidden = screen.id !== name;
  for (const button of screenButtons) {
    if (button.dataset.go === name) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  document.body.dataset.screen = name;
  if (name === "simulation" && !profile.hidden) {
    const first = document.querySelector("#fighter-one");
    if (!first.value) first.value = profile.dataset.id ?? "";
  }
  window.scrollTo(0, 0);
}

for (const button of document.querySelectorAll("[data-go]")) {
  button.addEventListener("click", () => openScreen(button.dataset.go));
}

const splash = document.querySelector("#splash");
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  let seen = false;
  try {
    seen = sessionStorage.getItem("slaycalc-white-gate-intro") === "1";
    sessionStorage.setItem("slaycalc-white-gate-intro", "1");
  } catch {
    // The animation can still play when storage is disabled.
  }
  if (!seen) {
    splash.hidden = false;
    splash.addEventListener("animationend", event => {
      if (event.target === splash) splash.hidden = true;
    });
  }
}

function isAssigned(spell, key) {
  return Number.isInteger(spell?.[key]) && spell[key] > 0;
}

function assignedTo(entries, key) {
  return entries.filter(spell => isAssigned(spell, key)).sort((a, b) => a[key] - b[key]);
}

function spellTitle(spell) {
  return spellCalculator.find(spell.id)?.name ?? spellNames[spell.id] ?? spell.id;
}

function spellButton(spell, className) {
  const button = makeElement("button", spellTitle(spell));
  button.className = className;
  button.type = "button";
  button.disabled = !spellCalculator.find(spell.id);
  button.addEventListener("click", () => {
    openScreen("settings");
    spellCalculator.open(spell);
  });
  return button;
}

function renderMatrix() {
  const keys = Object.keys(modes);
  const rows = magic.filter(spell => keys.some(key => isAssigned(spell, key)));
  rows.sort((a, b) => (a.slot || Infinity) - (b.slot || Infinity) || spellTitle(a).localeCompare(spellTitle(b), "ru"));
  const head = document.createElement("thead");
  const headings = head.insertRow();
  const columns = [["Заклинание", ""], ...Object.entries(modes).map(([key, title]) => [title, key])];
  for (const [title, key] of columns) {
    const heading = makeElement("th", shortModes[key] ?? title);
    heading.scope = "col";
    if (shortModes[key]) {
      heading.title = title;
      heading.setAttribute("aria-label", title);
    }
    heading.dataset.mode = key;
    headings.append(heading);
  }
  const body = document.createElement("tbody");
  for (const spell of rows) {
    const row = body.insertRow();
    const label = document.createElement("th");
    label.scope = "row";
    label.append(spellButton(spell, "spell-link"));
    if (Number.isFinite(spell.level)) {
      const meter = document.createElement("div");
      meter.className = "level-meter";
      meter.dataset.kind = spellCalculator.find(spell.id)?.kind ?? "";
      const progress = document.createElement("progress");
      progress.value = spell.level;
      progress.max = 20;
      progress.setAttribute("aria-label", spellTitle(spell) + " · уровень из 20");
      const level = makeElement("span", "ур. " + spell.level);
      level.title = "Уровень " + spell.level + " из 20";
      meter.append(progress, level);
      label.append(meter);
    }
    row.append(label);
    for (const key of keys) {
      const cell = row.insertCell();
      cell.dataset.mode = key;
      if (isAssigned(spell, key)) {
        const slot = makeElement("span", spell[key]);
        slot.className = "slot-number";
        slot.setAttribute("aria-label", "Слот " + spell[key]);
        cell.append(slot);
      } else {
        cell.textContent = "—";
      }
    }
  }
  spells.replaceChildren(head, body);
  document.querySelector(".matrix-fold").hidden = !rows.length;
}

function renderMatrixView(reveal) {
  const key = mode.value;
  const single = matrixView.checked;
  spells.classList.toggle("single-mode", single);
  for (const cell of spells.querySelectorAll("[data-mode]")) {
    const current = cell.dataset.mode === key;
    cell.dataset.current = String(current);
    cell.hidden = single && cell.dataset.mode !== "" && !current;
  }
  if (!reveal) return;
  if (single) {
    matrixScroll.scrollLeft = 0;
    return;
  }
  const header = [...spells.querySelectorAll("thead th")].find(cell => cell.dataset.mode === key);
  if (!header || !matrixScroll.clientWidth) return;
  const leading = spells.querySelector("thead th");
  const area = matrixScroll.getBoundingClientRect();
  const column = header.getBoundingClientRect();
  const availableLeft = area.left + matrixScroll.clientLeft + leading.offsetWidth;
  const availableRight = area.left + matrixScroll.clientLeft + matrixScroll.clientWidth;
  if (column.left < availableLeft || column.right > availableRight) {
    matrixScroll.scrollLeft += column.left - availableLeft;
  }
}

function renderSpells(reveal = false) {
  const key = mode.value;
  const assigned = assignedTo(magic, key);
  const slots = document.querySelector("#mode-slots");
  slots.replaceChildren(...assigned.map(spell => {
    const button = spellButton(spell, "slot-card");
    const slot = makeElement("span", spell[key]);
    slot.className = "slot-number";
    button.prepend(slot);
    return button;
  }));
  emptySpells.hidden = assigned.length > 0;
  renderMatrixView(reveal);
  const activeCdrLimit = .6;
  const cooldown = combat.cooldownReduction;
  const hasCdr = Number.isFinite(cooldown);
  document.querySelector("#shortage").textContent = assigned.length
    ? "Чтобы оценить нехватку маны и выживаемости, нужен расчёт боя для этого режима."
    : "В режиме «" + modes[key] + "» в профиле пустой набор заклинаний.";
  document.querySelector("#surplus").textContent = hasCdr && cooldown > activeCdrLimit
    ? "Сокращение КД в профиле " + percent.format(cooldown) + " при лимите 60% для активной магии."
    : "По доступным параметрам превышение лимита КД не обнаружено.";
  if (!hasCdr) document.querySelector("#surplus").textContent = "В профиле нет данных о сокращении КД.";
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

function renderProfile(exported, playerId) {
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

  document.querySelector("#profile-title").textContent = exported.user?.firstName?.trim() || "Персонаж";
  profile.dataset.id = playerId;
  const details = [];
  if (Number.isFinite(character.level)) details.push("Уровень " + number.format(character.level));
  if (Number.isFinite(character.currentWave)) {
    details.push("Волна " + number.format(character.currentWave));
  }
  if (Number.isFinite(character.maxWave) && character.maxWave !== character.currentWave) {
    details.push("Макс. волна " + number.format(character.maxWave));
  }
  summary.textContent = details.join(" · ");

  combat = character.combat ?? {};
  const headline = metricCards({ cp: "Боевая мощь", maxHp: "Здоровье", maxMp: "Мана" }, combat);
  document.querySelector("#headline-metrics").replaceChildren(...headline);
  magic = Array.isArray(character.magic) ? character.magic.filter(spell => typeof spell?.id === "string") : [];
  spellCalculator.setProfile(magic);
  mode.value = "slot";
  renderMatrix();
  matrixScroll.scrollLeft = 0;
  renderSpells();
  profile.hidden = false;
}

function showStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function beginLoad() {
  activeLookup?.abort();
  return ++lookupVersion;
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

const validId = /^[1-9]\d{0,19}$/;
const loadingMessage = "Загружаю профиль из SlayLands. При первом запуске это может занять до минуты…";

async function fetchProfile(id, controller) {
  const timeout = setTimeout(() => controller.abort(), 75000);
  try {
    const response = await fetch("https://slaycalc-api-test.onrender.com/profile/" + id, {
      signal: controller.signal,
      credentials: "omit",
    });
    if (!response.ok) throw new Error(lookupError(response.status));
    const data = await response.json();
    if (!data?.character || !Object.values(data.character.combat ?? {}).some(Number.isFinite)) {
      throw new Error("В профиле нет боевых показателей SlayLands.");
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

function loadError(error) {
  if (error.name === "AbortError") return "SlayLands долго отвечает. Попробуй ещё раз.";
  if (error instanceof TypeError || error instanceof SyntaxError) return "Не удалось получить профиль из SlayLands.";
  return error.message;
}

lookup.addEventListener("submit", async event => {
  event.preventDefault();
  const version = beginLoad();
  const playerId = playerIdInput.value.trim();
  if (!validId.test(playerId)) {
    showLoadError("Введи игровой ID цифрами.");
    return;
  }
  showStatus(loadingMessage);
  const controller = new AbortController();
  activeLookup = controller;
  try {
    const data = await fetchProfile(playerId, controller);
    if (version !== lookupVersion) return;
    renderProfile(data, playerId);
    overviewProfile = { id: playerId, data, loadedAt: Date.now() };
    showStatus("Профиль загружен из SlayLands.");
  } catch (error) {
    if (version === lookupVersion) showLoadError(loadError(error));
  } finally {
    if (activeLookup === controller) activeLookup = undefined;
  }
});

for (const form of document.querySelectorAll("[data-fighter]")) {
  const input = form.querySelector("input");
  const message = form.querySelector(".status");
  const card = form.querySelector(".fighter-card");
  let active;
  form.addEventListener("submit", async event => {
    event.preventDefault();
    active?.abort();
    active = undefined;
    card.replaceChildren();
    const id = input.value.trim();
    message.classList.toggle("error", !validId.test(id));
    if (!validId.test(id)) {
      message.textContent = "Введи игровой ID цифрами.";
      return;
    }
    const controller = new AbortController();
    active = controller;
    message.textContent = loadingMessage;
    try {
      const current = overviewProfile;
      const data = current?.id === id && Date.now() - current.loadedAt < 60_000
        ? current.data : await fetchProfile(id, controller);
      if (active !== controller) return;
      const character = data.character;
      const name = data.user?.firstName?.trim() || "Игрок " + id;
      const metricsList = document.createElement("dl");
      metricsList.className = "metrics headline";
      metricsList.append(...metricCards({ cp: "Боевая мощь", maxHp: "Здоровье", maxMp: "Мана" }, character.combat));
      const pvp = assignedTo(Array.isArray(character.magic) ? character.magic : [], "pvpSlot");
      const list = document.createElement("ol");
      for (const spell of pvp) {
        const item = makeElement("li", spellTitle(spell));
        item.value = spell.pvpSlot;
        list.append(item);
      }
      card.append(makeElement("h3", name), metricsList, makeElement("p", pvp.length ? "Сборка PvP" : "Сборка PvP пуста."));
      if (pvp.length) card.append(list);
      message.textContent = "";
    } catch (error) {
      if (active !== controller) return;
      message.textContent = loadError(error);
      message.classList.add("error");
    } finally {
      if (active === controller) active = undefined;
    }
  });
}

const shardInputs = ["current", "target", "next", "step", "stock"].map(key => document.querySelector("#shard-" + key));
const shardResult = document.querySelector("#shard-result");

function renderShardPlan() {
  const [current, target, next, step, stock] = shardInputs.map(input => input.valueAsNumber);
  if (shardInputs.some(input => !input.validity.valid) || target < current) {
    shardResult.textContent = "Укажи целые значения. Целевой уровень должен быть не ниже текущего.";
    return;
  }
  if (current === target) {
    shardResult.textContent = "Для этого уровня осколки не требуются.";
    return;
  }
  if (![current, target, next, step, stock].every(Number.isInteger)) {
    shardResult.textContent = "Введи цену следующего уровня из игры. Прибавку можно изменить.";
    return;
  }
  const levels = target - current;
  const total = levels * next + (levels * (levels - 1) / 2) * step;
  shardResult.textContent = "Всего " + number.format(total) + " осколков. " +
    (total > stock ? "Не хватает " + number.format(total - stock) + "." : "Запаса достаточно.");
}

for (const input of shardInputs) input.addEventListener("input", renderShardPlan);
document.querySelector("#spell-select").addEventListener("spell-profile", event => {
  const current = event.detail.level;
  shardInputs[0].value = String(Number.isInteger(current) && current >= 1 && current <= 20 ? current : 1);
  shardInputs[2].value = "";
  renderShardPlan();
});
renderShardPlan();

mode.addEventListener("change", () => renderSpells(true));
matrixView.addEventListener("change", () => renderMatrixView(true));
document.querySelector(".matrix-fold").addEventListener("toggle", event => {
  if (event.currentTarget.open) renderMatrixView(true);
});
document.querySelector("#clear-profile").addEventListener("click", () => {
  beginLoad();
  profile.hidden = true;
  overviewProfile = undefined;
  delete profile.dataset.id;
  metrics.replaceChildren();
  extraMetrics.replaceChildren();
  spells.replaceChildren();
  summary.textContent = "";
  magic = [];
  combat = {};
  playerIdInput.value = "";
  showStatus("");
  spellCalculator.setProfile(magic);
  playerIdInput.focus();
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
