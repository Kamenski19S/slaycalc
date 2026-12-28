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
const spellMode = document.querySelector("#spell-mode");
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
let combatCharacter;
const selectedWaves = new Map();
const selectedEncounters = new Map();
const selectedMovement = new Map();
let overviewProfile;
let lookupVersion = 0;
let activeLookup;
let profileIdEdited = false;
let telegramLaunch = false;
let telegramProfileId;
let savedTelegramProfile;
const lastProfileKey = "slaycalc-last-profile-id";
const telegramProfileKey = () => lastProfileKey + ":telegram:" + telegramProfileId;
const telegramCloudProfileKey = "slaycalc-profile-id";
const defaultTelegramProfile = "telegram";
let profilePreferenceVersion = 0;
const localProfileKey = () => telegramLaunch ? lastProfileKey + ":telegram" : lastProfileKey;

const profileLaunchActions = document.querySelector("#profile-launch-actions");
const profileLaunchSave = document.querySelector("#profile-launch-save");

for (const [key, label] of Object.entries(modes)) {
  mode.add(new Option(label, key));
  spellMode.add(new Option(label, key));
}

function makeElement(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

const dungeonWaveInput = document.querySelector("#dungeon-wave");
const dungeonProfileStatus = document.querySelector("#dungeon-profile-status");
const dungeonFactorOutput = document.querySelector("#dungeon-factor");
const dungeonCpFactorOutput = document.querySelector("#dungeon-cp-factor");
const dungeonSummary = document.querySelector("#dungeon-summary");

const dungeonForm = document.querySelector("#dungeon-run");
const dungeonMode = document.querySelector("#dungeon-mode");
const dungeonStarter = document.querySelector("#dungeon-start");
const dungeonPack = document.querySelector("#dungeon-pack");
const dungeonChests = document.querySelector("#dungeon-chests");
const dungeonCrystals = document.querySelector("#dungeon-crystals");
const dungeonPackByMode = new Map();
const dungeonRunStatus = document.querySelector("#dungeon-run-status");
const dungeonRunResult = document.querySelector("#dungeon-run-result");
const dungeonSubmit = document.querySelector("#dungeon-submit");
const dungeonName = id => spellTitle({ id });
let dungeonRequest = 0;
let dungeonBusy = false;

function invalidateDungeonRun() {
  dungeonRequest++;
  dungeonBusy = false;
  dungeonRunResult.hidden = true;
  dungeonSubmit.disabled = !dungeonStarter.options.length;
  dungeonRunStatus.textContent = dungeonSubmit.disabled
    ? "Загрузи профиль с изученными заклинаниями на главной." : "";
}

function syncDungeonStarter() {
  const previous = dungeonStarter.value;
  const owned = [...new Set(magic.filter(entry => entry.level > 0 && spellCalculator.find(entry.id))
    .map(entry => spellCalculator.find(entry.id).id))];
  owned.sort((a, b) => dungeonName(a).localeCompare(dungeonName(b), "ru"));
  dungeonStarter.replaceChildren(...owned.map(id => new Option(dungeonName(id), id)));
  if (owned.includes(previous)) dungeonStarter.value = previous;
  dungeonStarter.disabled = owned.length === 0;
  compactSelects.refresh(dungeonStarter);
  invalidateDungeonRun();
}

function syncDungeonMode() {
  const mode = dungeonMode.value;
  const tomb = mode === "tomb";
  const { min, max, defaultSize } = dungeonSimulator.crowdRules[mode];
  dungeonPack.min = String(min);
  dungeonPack.max = String(max);
  dungeonPack.value = String(dungeonPackByMode.get(mode) ?? defaultSize);
  document.querySelector("#dungeon-pack-hint").textContent = tomb
    ? "Гробница · " + min + "–" + max + " врагов в группе."
    : "Шахта · " + min + "–" + max + " врагов в группе.";
  document.querySelector("#dungeon-boss-lineup").textContent = tomb
    ? "Некромант — 6-я минута, Каменный гигант — 7-я, Кристальный голем — 8-я."
    : "Пепельный Демон появляется при входе в его комнату.";
  document.querySelector("#dungeon-boss-field").hidden = tomb;
  document.querySelector("#dungeon-boss-time").disabled = tomb;
  dungeonChests.closest("label").hidden = tomb;
  dungeonChests.disabled = tomb;
  dungeonCrystals.closest("label").hidden = !tomb;
  dungeonCrystals.disabled = !tomb;
  document.querySelector("#dungeon-card-hint").textContent = tomb
    ? "Карты открываются за опыт от врагов и подобранных кристаллов. Доля подбора влияет на частоту выбора."
    : "Карты открываются за опыт. Ящики по пути дают по 1–10 кристаллов, в прогоне они подбираются до встречи с Пепельным Демоном.";
}

function renderDungeonRun(config, selected, ranked) {
  const rows = document.querySelector("#dungeon-rank");
  const rankedList = ranked.slice(0, 5);
  if (!rankedList.includes(selected)) rankedList.push(selected);
  const winRate = entry => percent.format(entry.wins / entry.samples);
  const draws = entry => entry.wins + " / " + entry.samples;
  const winner = ranked[0];
  const modeName = config.mode === "mine" ? "Шахта" : "Гробница";
  document.querySelector("#dungeon-run-context").textContent =
    modeName + " · глубина " + config.depth + " · врагов в группе " + config.pack +
    " · старт «" + dungeonName(selected.start) + "»";
  document.querySelector("#dungeon-odds").replaceChildren(...[
    ["Побед в модели", winRate(selected), draws(selected) + " прогонов"],
    ["Боссов побеждено", number.format(selected.bosses), "в среднем за забег"],
    ["Время забега", number.format(Math.round(selected.time)) + " с", "в среднем"],
  ].map(([label, value, note]) => {
    const card = makeElement("div", "");
    card.className = "metric";
    card.append(makeElement("dt", label), makeElement("dd", value), makeElement("p", note));
    return card;
  }));
  const sameWins = winner.wins === selected.wins;
  let improvement = "";
  if (winner.start === selected.start) {
    improvement = "Текущее первое заклинание показало лучший результат среди проверенных.";
  } else if (!sameWins && winner.wins) {
    improvement = "На старте поставь «" + dungeonName(winner.start) + "». Побед в модели " +
      draws(selected) + " → " + draws(winner) + ".";
  } else if (winner.progress > selected.progress + .005) {
    improvement = "На старте проверь «" + dungeonName(winner.start) + "». Эта сборка дальше прошла подземелье при том же числе побед.";
  } else {
    const difference = winner.wins ? selected.winTime - winner.winTime : winner.time - selected.time;
    improvement = Math.abs(difference) >= .5 ? "На старте проверь «" + dungeonName(winner.start) + "». " +
      (winner.wins ? "Победный забег быстрее примерно на " : "Забег длился примерно на ") +
      number.format(Math.abs(difference)) + (winner.wins ? " с." : " с дольше.") :
      "У выбранного старта и «" + dungeonName(winner.start) + "» близкие результаты.";
  }
  if (winner.start !== selected.start && winner.waits !== selected.waits) {
    improvement += " Ману ждали в " + selected.waits + " → " + winner.waits + " из " + selected.samples + " прогонов.";
  }
  document.querySelector("#dungeon-recommendation").textContent = improvement;
  rows.replaceChildren(...rankedList.map(entry => {
    const row = document.createElement("tr");
    row.dataset.selected = String(entry === selected);
    const title = makeElement("th", dungeonName(entry.start));
    title.scope = "row";
    row.append(title, makeElement("td", draws(entry)), makeElement("td", entry.waits + " / " + entry.samples));
    return row;
  }));
  document.querySelector("#dungeon-mana").replaceChildren(...metricCards({
    start: "Мана на старте", spent: "Расход за забег", lowest: "Мин. остаток",
  }, { start: selected.initialMana, spent: selected.spent, lowest: selected.minMana }));
  const delayNote = selected.first
    ? "Маны не хватало в " + selected.waits + " из " + selected.samples +
      " прогонов. Чаще ждали: " + selected.delays.slice(0, 3).map(([id]) => "«" + dungeonName(id) + "»").join(", ") + "."
    : "В проверенных прогонах заклинания не ждали ману.";
  document.querySelector("#dungeon-delays").textContent = delayNote;
  document.querySelector("#dungeon-spending").replaceChildren(...selected.spending.map(([id, amount]) => {
    const row = document.createElement("tr");
    const title = makeElement("th", dungeonName(id));
    title.scope = "row";
    row.append(title, makeElement("td", number.format(amount)));
    return row;
  }));
  const chestNote = config.mode === "mine" && config.chests
    ? " Из ящиков подобрано в среднем " + number.format(selected.chestCrystals) + " кристаллов."
    : "";
  const cardNote = selected.cards
    ? "В среднем за забег — " + number.format(selected.cards) + " выборов карт, из них заклинаний и их улучшений — " +
      number.format(selected.magicCards) + ". Когда опыта хватало, первый выбор появлялся примерно на " +
      number.format(Math.round(selected.firstChoice)) + " с."
    : "В этих прогонах опыта для первого выбора карт не хватило.";
  document.querySelector("#dungeon-progression").textContent = cardNote + chestNote;
  document.querySelector("#dungeon-picks").textContent = selected.picks.length
    ? "Из выпавших карт модель чаще выбирала " +
      selected.picks.slice(0, 4).map(([id, count]) => "«" + dungeonName(id) + "» (" + count + " из " + selected.samples + ")").join(", ") +
      ". Новое заклинание занимает следующий свободный слот. При низкой мане модель чаще берёт восстановление, при низком здоровье — лечение и защиту."
    : "В этих прогонах дополнительные заклинания не были выбраны. Модель берёт доступные карты усиления по ходу забега.";
  dungeonRunResult.hidden = false;
}

dungeonMode.addEventListener("change", syncDungeonMode);
dungeonPack.addEventListener("input", () => {
  if (dungeonPack.validity.valid) dungeonPackByMode.set(dungeonMode.value, dungeonPack.valueAsNumber);
});
dungeonForm.addEventListener("input", invalidateDungeonRun);
dungeonWaveInput.addEventListener("input", invalidateDungeonRun);
syncDungeonMode();

dungeonForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (dungeonBusy || dungeonSubmit.disabled || !combatCharacter) return;
  if (!dungeonWaveInput.validity.valid || !(dungeonWaveInput.valueAsNumber > 0)) {
    dungeonRunStatus.textContent = "Укажи максимальную волну в блоке выше.";
    return;
  }
  const config = {
    mode: dungeonMode.value,
    depth: document.querySelector("#dungeon-depth").valueAsNumber,
    wave: dungeonWaveInput.valueAsNumber,
    bossTime: document.querySelector("#dungeon-boss-time").valueAsNumber * 60,
    chests: dungeonChests.disabled ? 0 : dungeonChests.valueAsNumber,
    crystalShare: dungeonCrystals.disabled ? 0 : dungeonCrystals.valueAsNumber / 100,
    pack: dungeonPack.valueAsNumber,
    interval: document.querySelector("#dungeon-interval").valueAsNumber,
    tactic: document.querySelector("#dungeon-tactic").value,
    combat: combatCharacter.combat,
    owned: [...dungeonStarter.options].map(option => option.value),
  };
  if (!["maxHp", "maxMp", "healthPerSecond", "manaPerSecond", "magicPower", "defense", "mres"]
    .every(key => Number.isFinite(config.combat[key])) ||
      ![config.combat.physicalPower, config.combat.damage].some(Number.isFinite)) {
    dungeonRunStatus.textContent = "В профиле не хватает стартовых характеристик для симуляции.";
    return;
  }
  const request = ++dungeonRequest;
  const start = dungeonStarter.value;
  dungeonBusy = true;
  dungeonSubmit.disabled = true;
  dungeonRunResult.hidden = true;
  const comparisons = [];
  const starters = [start, ...config.owned.filter(id => id !== start)];
  const samples = 32;
  try {
    for (const id of starters) {
      dungeonRunStatus.textContent = "Сравниваю старты · " + comparisons.length + " / " + starters.length;
      await new Promise(resolve => setTimeout(resolve, 0));
      if (request !== dungeonRequest) return;
      comparisons.push(dungeonSimulator.evaluate(config, id, samples));
    }
    const selected = comparisons[0];
    comparisons.sort((a, b) => b.wins - a.wins || b.progress - a.progress ||
      (a.wins ? a.winTime - b.winTime : b.time - a.time) || a.waits - b.waits);
    renderDungeonRun(config, selected, comparisons);
    dungeonRunStatus.textContent = "Проверено стартовых заклинаний: " + comparisons.length + ".";
  } catch (error) {
    if (request === dungeonRequest) {
      console.error(error);
      dungeonRunStatus.textContent = "Не удалось рассчитать забег. Проверь параметры и попробуй снова.";
    }
  } finally {
    if (request === dungeonRequest) {
      dungeonBusy = false;
      dungeonSubmit.disabled = false;
    }
  }
});

function renderDungeonEstimate() {
  const enteredWave = dungeonWaveInput.valueAsNumber;
  if (!Number.isFinite(enteredWave) || enteredWave < 1) {
    dungeonFactorOutput.textContent = "—";
    dungeonCpFactorOutput.textContent = "—";
    dungeonSummary.textContent = "Введи максимальную волну, чтобы увидеть расчёт.";
    return;
  }

  const maxWave = Math.trunc(enteredWave);
  const factor = dungeonSimulator.multiplier(maxWave);
  const cpFactor = factor ** 2;
  dungeonFactorOutput.textContent = "×" + number.format(factor);
  dungeonCpFactorOutput.textContent = "×" + number.format(cpFactor);
  dungeonSummary.textContent = maxWave < 200
    ? "До 200-й волны действует базовый множитель ×1."
    : "При рекорде " + number.format(maxWave) + " волн множитель характеристик — ×" +
      number.format(factor) + ", а боевой мощи — ×" + number.format(cpFactor) + ".";
}

function syncDungeonWave(maxWave) {
  if (Number.isFinite(maxWave) && maxWave >= 1) {
    dungeonWaveInput.value = String(Math.trunc(maxWave));
    dungeonProfileStatus.textContent = "Рекорд взят из загруженного профиля. Его можно изменить вручную.";
  } else {
    dungeonWaveInput.value = "";
    dungeonProfileStatus.textContent = "В профиле нет рекорда волн. Введи его вручную.";
  }
  renderDungeonEstimate();
  syncDungeonStarter();
}

dungeonWaveInput.addEventListener("input", () => {
  dungeonProfileStatus.textContent = combatCharacter
    ? "Ручной расчёт. Чтобы вернуть рекорд профиля, загрузи профиль ещё раз."
    : "Ручной расчёт без загруженного профиля.";
  renderDungeonEstimate();
});
renderDungeonEstimate();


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

const screenHelp = document.querySelector("#screen-help");
const screenHelpTitle = document.querySelector("#screen-help-title");
const screenHelpBody = screenHelp.querySelector(".screen-help-body");
for (const button of document.querySelectorAll("[data-screen-help]")) {
  button.addEventListener("click", () => {
    screenHelpTitle.textContent = slayLanguage.originalAttribute(button, "aria-label");
    for (const page of screenHelpBody.children) page.hidden = page.dataset.helpPage !== button.dataset.screenHelp;
    screenHelp.showModal();
    screenHelpBody.scrollTop = 0;
  });
}

const releaseNotes = document.querySelector("#release-notes");
document.querySelector("#show-release-notes").addEventListener("click", () => {
  releaseNotes.showModal();
  releaseNotes.querySelector(".release-notes-body").scrollTop = 0;
});

const splash = document.querySelector("#splash");
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  let seen = false;
  try {
    seen = sessionStorage.getItem("slaycalc-gate-impact-intro") === "1";
  } catch {
    // The animation can still play when storage is disabled.
  }
  if (!seen) {
    const started = performance.now();
    splash.querySelector("img").decode().then(() => {
      if (performance.now() - started > 600) return;
      splash.addEventListener("animationend", event => {
        if (event.target === splash) splash.hidden = true;
      });
      splash.hidden = false;
      try {
        sessionStorage.setItem("slaycalc-gate-impact-intro", "1");
      } catch {
        // Storage is optional.
      }
    }).catch(() => { /* The calculator is available if the artwork fails to load. */ });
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
    const heading = makeElement("th", key ? "" : title);
    heading.scope = "col";
    if (key) {
      const button = makeElement("button", shortModes[key] ?? title);
      button.type = "button";
      button.className = "matrix-mode";
      button.title = title;
      button.setAttribute("aria-label", title);
      button.addEventListener("click", () => {
        if (mode.value === key) return;
        mode.value = key;
        mode.dispatchEvent(new Event("change", { bubbles: true }));
      });
      heading.append(button);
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
    cell.querySelector(".matrix-mode")?.setAttribute("aria-pressed", String(current));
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
  const displayedMagic = key === clanChampions.mode ? clanChampions.profilePreset(combatCharacter) : magic;
  const assigned = assignedTo(displayedMagic, key);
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
  const calculation = getCalculation();
  spellMode.value = key;
  compactSelects.refresh(spellMode);
  spellCalculator.setCalculation(calculation);
  syncScenario(calculation);
  renderRotation(calculation);
  renderAnalysis(calculation);
  renderHomeTrial();
}

const analysisDuration = document.querySelector("#analysis-duration");
const durationsByMode = new Map();

function analysisSeconds(key, target) {
  if (target?.titan) return battleFormulas.titanRules.duration;
  if (target?.frontier) return 480;
  if (target?.champions) return 120;
  if (target?.clan === "boss") return 60;
  return durationsByMode.get(key) ?? (target?.clan === "tower" ? 540 : target?.clan ? 60 : 30);
}
const compactNumber = new Intl.NumberFormat("ru", { notation: "compact", maximumFractionDigits: 2 });

const rotationPanel = document.querySelector("#build-rotation");
const slotPanel = document.querySelector("#build-slots");
const rotationTargets = [...document.querySelectorAll("[data-targets]")];
const buildViews = [...document.querySelectorAll("[data-build-view]")];
const rotationSummary = document.querySelector("#rotation-summary");
const rotationOutcome = document.querySelector("#rotation-outcome");
const rotationMana = document.querySelector("#rotation-mana");
const rotationAdvice = document.querySelector("#rotation-advice");
const rotationCompensation = document.querySelector("#rotation-compensation");
const analysisCompensation = document.querySelector("#analysis-compensation");
const minuteChecks = new WeakMap();
const rotationGroupNote = document.querySelector("#rotation-group-note");
const rotationRows = document.querySelector("#rotation-rows");
let groupSize = 1;
let frontierGroupSize = 5;
const frontierTargets = [...document.querySelectorAll("[data-frontier-targets]")];

function selectFrontierTargets(count) {
  frontierGroupSize = count;
  invalidateScenarioComparisons();
  const calculation = getCalculation();
  renderRotation(calculation);
  renderAnalysis(calculation);
}

for (const choice of frontierTargets) {
  choice.addEventListener("click", () => selectFrontierTargets(Number(choice.dataset.frontierTargets)));
}

for (const view of buildViews) {
  view.addEventListener("click", () => {
    rotationPanel.hidden = view.dataset.buildView !== rotationPanel.id;
    slotPanel.hidden = !rotationPanel.hidden;
    for (const choice of buildViews) choice.setAttribute("aria-pressed", String(choice === view));
    if (slotPanel.hidden) renderRotation(getCalculation());
    else renderMatrixView(true);
  });
}
for (const choice of rotationTargets) {
  choice.addEventListener("click", () => {
    if (mode.value === "frontierSlot") {
      selectFrontierTargets(Number(choice.dataset.targets));
    } else {
      groupSize = Number(choice.dataset.targets);
      invalidateScenarioComparisons();
      const calculation = getCalculation();
      renderRotation(calculation);
      renderAnalysis(calculation);
    }
  });
}

const spellRoles = {
  reflection: "Ответ на удар",
  "magic-shield": "Щит",
  "minor-heal": "Лечение",
  freeze: "Контроль",
  "time-warp": "Ослабление цели",
  curse: "Уязвимость цели",
  berserk: "Усиление героя",
  "mana-overflow": "Пассивно · мана и урон",
  "emergency-barrier": "Пассивно · щит",
  "arcane-echo": "Пассивно · повтор",
};

function minuteCheck(calculation) {
  if (!calculation) return undefined;
  if (minuteChecks.has(calculation)) return minuteChecks.get(calculation);
  const { build, target } = calculation;
  const count = battleFormulas.singleTargetMode(build.mode) ? 1 : target.frontier ? frontierGroupSize : groupSize;
  const result = battleFormulas.practiceRun(build, target, count, 60);
  const unsupported = result ? build.skills.filter(skill => !spellCalculator.find(skill.id) &&
    !result.spells.some(spell => spell.skill.slot === skill.slot)).map(skill => spellTitle(skill)) : [];
  const check = { count, result, unsupported };
  minuteChecks.set(calculation, check);
  return check;
}

function minuteManaAdvice(calculation, check) {
  if (!check?.result?.firstDelay) return "";
  if (check.advice !== undefined) return check.advice;
  const { result, count } = check;
  const character = calculation.character ?? combatCharacter;
  check.advice = buildAdvice.manaAdvice({
    character, calculation: { ...calculation, practiceTargets: count }, result, seconds: 60,
  });
  return check.advice;
}

function renderRotation(calculation) {
  renderSpellMinutes(calculation);
  if (!calculation || rotationPanel.hidden) return;
  const { build, target } = calculation;
  const solo = battleFormulas.singleTargetMode(build.mode);
  const check = minuteCheck(calculation);
  const { count, result: estimate } = check;
  for (const choice of rotationTargets) {
    choice.disabled = solo && Number(choice.dataset.targets) > 1;
    choice.setAttribute("aria-pressed", String(Number(choice.dataset.targets) === count));
  }
  const casts = new Map(estimate?.spells.map(spell => [spell.skill.slot, spell]));
  const total = estimate?.totalDamage ?? estimate?.spells.reduce((sum, spell) => sum + spell.practiceDamage, 0);
  const delay = estimate?.firstDelay;
  const manaNote = delay ? "Маны не хватает с " + number.format(delay.time) + " с" : "Маны хватило на прогон";
  const summary = estimate && (estimate.spells.length || target.clan === "boss")
    ? manaNote + " · Расход " + compactNumber.format(estimate.spent) + (target.clan === "boss" ? " · Общий урон " : " · Урон магии ") + compactNumber.format(total)
    : estimate ? "В этом режиме нет активных заклинаний." : "Для расчёта минуты не хватает данных профиля.";
  rotationOutcome.textContent = summary;
  rotationSummary.dataset.shortage = String(Boolean(delay));
  rotationMana.hidden = !estimate?.spells.length;
  if (!rotationMana.hidden) {
    const restored = Math.max(0, estimate.spent + estimate.mana - build.usableMana);
    rotationMana.textContent = "Старт " + compactNumber.format(build.usableMana) +
      " · Восстановилось " + compactNumber.format(restored) + " · Осталось " + compactNumber.format(estimate.mana);
  }
  rotationCompensation.hidden = !delay;
  rotationAdvice.hidden = !delay && !check.unsupported.length;
  rotationAdvice.textContent = (delay ? "Первым ждало: " + spellTitle({ id: delay.skill }) +
    " · не хватило " + number.format(Math.ceil(delay.needed)) + " маны. " +
    minuteManaAdvice(calculation, check) : "") + (check.unsupported.length ?
    " Не учтены неизвестные заклинания: " + check.unsupported.join(", ") + "." : "");
  rotationGroupNote.hidden = count === 1 && !target.frontier && !target.champions && target.clan !== "boss";
  rotationGroupNote.textContent = target.clan === "boss"
    ? "Оценка за 60 с: обычные атаки и эффекты заклинаний включены. Без ответных ударов и ограничения по HP; урон обычных атак входит в итог, но не в строки заклинаний."
    : target.champions
    ? "Тренировка урона по целям без сопротивления с базовым множителем 5 на 5. Командный расчёт ниже."
    : target.frontier
    ? "Выбери здесь, по скольким целям сравнивать сборки. Верхняя таблица показывает урон за минуту."
    : target.night
    ? "Здесь число целей задаёт проверку урона за минуту. Число мобов в бою задаётся в параметрах Ночи."
    : build.mode === "slot" ? "Выбранная группа используется в расчёте минуты и в разборе боя ниже."
      : "Группа учитывается в этой таблице.";
  rotationRows.replaceChildren(...build.skills.map(skill => {
    const row = document.createElement("tr");
    const title = document.createElement("th");
    title.scope = "row";
    title.append(spellButton(skill, "spell-link"));
    const spell = casts.get(skill.slot);
    const perCast = spell?.plan.reduce((sum, event) => sum + event.damage, 0) ?? 0;
    const role = spellRoles[skill.id] ?? (skill.id.startsWith("aura-of-") ? "Аура" : "");
    const damage = makeElement("td", perCast > 0 ? compactNumber.format(perCast) : role || "—");
    if (perCast > 0) damage.title = number.format(perCast);
    const rate = makeElement("td", spell ? number.format(spell.casts) : "—");
    if (spell?.delays) {
      rate.dataset.delayed = "true";
      rate.title = "Ожиданий маны за минуту: " + spell.delays;
      rate.append(makeElement("span", " *"));
      rate.setAttribute("aria-label", spell.casts + " применений, ожиданий маны: " + spell.delays);
    }
    const minute = makeElement("td", perCast > 0 ? compactNumber.format(spell.practiceDamage) : "—");
    if (perCast > 0) minute.title = number.format(spell.practiceDamage);
    row.append(title, damage, rate, minute);
    return row;
  }));
}

const spellMinutes = document.querySelector("#spell-minute");
const spellMinuteTargets = document.querySelector("#spell-minute-targets");
const spellMinuteRows = document.querySelector("#spell-minute-rows");
const spellMinuteNote = document.querySelector("#spell-minute-note");
spellMinutes.addEventListener("toggle", () => renderSpellMinutes(getCalculation()));
spellMinuteTargets.addEventListener("change", () => renderSpellMinutes(getCalculation()));

function renderSpellMinutes(calculation) {
  if (!spellMinutes.open) return;
  if (!calculation) {
    spellMinuteRows.replaceChildren();
    spellMinuteNote.textContent = "";
    return;
  }
  const { build, target } = calculation;
  const singleTarget = battleFormulas.singleTargetMode(build.mode);
  spellMinuteTargets.disabled = singleTarget;
  compactSelects.refresh(spellMinuteTargets);
  const count = singleTarget ? 1 : Number(spellMinuteTargets.value);
  spellMinuteNote.textContent = singleTarget ? "Для этого режима считается одна цель." : "";
  const learned = new Map();
  for (const entry of combatCharacter.magic ?? []) {
    if (typeof entry?.id !== "string" || !(entry.level > 0)) continue;
    const skill = battleFormulas.normalize(entry);
    const previous = learned.get(skill.id);
    if (!previous || (previous.remembered && !entry.remembered) ||
        (Boolean(previous.remembered) === Boolean(entry.remembered) && skill.level > previous.skill.level)) {
      learned.set(skill.id, { skill, remembered: entry.remembered });
    }
  }
  const rows = spellCatalog.map(entry => {
    const known = learned.get(entry.id);
    const spell = known && battleFormulas.spellMinute(known.skill, build, target, count);
    return { entry, known, spell, damage: spell?.practiceDamage ?? 0 };
  });
  rows.sort((a, b) => b.damage - a.damage || Number(Boolean(b.known)) - Number(Boolean(a.known)) ||
    a.entry.name.localeCompare(b.entry.name, "ru"));
  spellMinuteRows.replaceChildren(...rows.map(({ entry, known, spell, damage }) => {
    const row = document.createElement("tr");
    const header = makeElement("th", "");
    header.scope = "row";
    header.append(spellButton(entry, "spell-link"));
    if (known?.remembered) header.append(makeElement("small", " · Последний известный уровень"));
    const hit = spell?.plan.reduce((sum, event) => sum + event.damage, 0) ?? 0;
    const value = (amount, formatter = number) => Number.isFinite(amount) ? formatter.format(amount) : "—";
    row.append(header, makeElement("td", known ? number.format(known.skill.level) : "—"),
      makeElement("td", value(spell?.cd)), makeElement("td", value(spell?.mana, compactNumber)),
      makeElement("td", hit > 0 ? compactNumber.format(hit) : "—"),
      makeElement("td", value(spell?.casts)), makeElement("td", hit > 0 ? compactNumber.format(damage) : "—"));
    return row;
  }));
}

function encounterKey(mode, target) {
  return target?.waveBoss ? mode + ":" + target.waveBoss.id : mode;
}

function getCalculation() {
  if (!combatCharacter) return undefined;
  const key = mode.value;
  const championsCharacter = key === clanChampions.mode ?
    { ...combatCharacter, magic: clanChampions.profilePreset(combatCharacter) } : undefined;
  const baseTarget = key === "storySlot" ? { ...battleFormulas.storyTargets(Number(storyFields.chapter.value), Number(storyFields.circle.value)).mob,
    wave: undefined, health: undefined, attackPower: undefined } : battleFormulas.targetForMode(combatCharacter, key, selectedWaves.get(key), selectedWaveBoss);
  const custom = selectedEncounters.get(encounterKey(key, baseTarget)) ?? {};
  const build = battleFormulas.loadout(championsCharacter ?? combatCharacter, key, undefined, custom.allyAuras, custom.auraUptime);
  const settings = { ...baseTarget, ...custom };
  const target = baseTarget.night ? battleFormulas.nightTarget(settings) :
    baseTarget.clan ? battleFormulas.clanTarget(settings) : battleFormulas.adventureTarget(settings);
  const qualifier = target.champions ? " · 5 на 5" : target.frontier ? " · урон и мана" : target.titan ? " · общая цель" : target.night ? " · старт " + nightClock(target.nightStart) + " · волна " + number.format(target.nightWave) : target.wave
    ? " · волна " + number.format(target.wave) : target.adventure
      ? (Number.isFinite(target.health) ? " · заданный сценарий" : " · проверка маны") : " · до сопротивления цели";
  const clanLabel = target.clanBuff ? " · с бафом" : " · без бафа";
  const label = modes[key] + (target.waveBoss ? " · " + target.waveBoss.title : "") + (target.clan
    ? (target.clan === "tower" ? " · этаж " + number.format(target.clanFloor) : Number.isFinite(target.clanBossLevel) ? " · уровень " + number.format(target.clanBossLevel) : "") + clanLabel : qualifier);
  const movement = selectedMovement.get(key) ?? battleFormulas.circleDefaults;
  return { build, target, label, baseTarget, custom, movement, frontierGroupSize, character: championsCharacter ?? combatCharacter };
}

const scenarioForm = document.querySelector("#analysis-scenario");
const waveInput = document.querySelector("#analysis-wave");
const waveBossSelect = document.querySelector("#wave-boss");
let selectedWaveBoss = "auto";
for (const boss of battleFormulas.waveBosses) waveBossSelect.add(new Option(boss.title, boss.id));
compactSelects.refresh(waveBossSelect);
const titanCurseInput = document.querySelector("#titan-curse");
const titanAllies = document.querySelector("#titan-allies");
const raidAuraUptime = document.querySelector("#raid-aura-uptime");
const titanAllyInputs = [...titanAllies.querySelectorAll("[data-ally-aura]")];
const circleSettings = document.querySelector("#circle-settings");
const circleAvoidInput = document.querySelector("#circle-avoid");
const circleRangeInput = document.querySelector("#circle-range");
const fightView = document.querySelector("#fight-view");
const enemyInputs = {
  health: document.querySelector("#enemy-health"),
  receivedHit: document.querySelector("#enemy-hit"),
  attackInterval: document.querySelector("#enemy-interval"),
};
const adventureInputs = {
  rawAttackPower: document.querySelector("#enemy-raw-power"),
  baseDefense: document.querySelector("#enemy-base-defense"),
  baseMres: document.querySelector("#enemy-base-mres"),
};
const clanTowerInputs = {
  clanFloor: document.querySelector("#clan-tower-floor"),
  guardianHp: document.querySelector("#clan-guardian-hp"),
};
const clanBossInputs = {
  clanBossLevel: document.querySelector("#clan-boss-level"),
  defense: document.querySelector("#clan-boss-defense"),
  mres: document.querySelector("#clan-boss-mres"),
  health: document.querySelector("#clan-boss-hp"),
  clanBossAttempts: document.querySelector("#clan-boss-attempts"),
};
const clanBuffButtons = [...document.querySelectorAll("[data-clan-buff]")];
for (const button of clanBuffButtons) {
  button.addEventListener("click", () => {
    if (!scenarioForm.reportValidity()) return;
    const custom = selectedEncounters.get(mode.value) ?? {};
    selectedEncounters.set(mode.value, { ...custom, clanBuff: button.dataset.clanBuff === "on" });
    scenarioForm.requestSubmit();
  });
}

const nightStartInput = document.querySelector("#night-start");
const nightInputs = {
  nightPackSize: document.querySelector("#night-pack-size"),
  nightPackInterval: document.querySelector("#night-pack-interval"),
};

function nightClock(seconds) {
  const ms = Math.round(seconds * 1000);
  const minutes = Math.floor(ms / 60_000);
  const whole = String(Math.floor(ms / 1000) % 60).padStart(2, "0");
  const fraction = ms % 1000;
  return minutes + ":" + whole + (fraction ? "," + String(fraction).padStart(3, "0") : "");
}

function parseNightStart(value) {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const match = /^(?:(\d{1,2}):([0-5]?\d)([.,]\d{1,3})?|(\d{1,4}(?:[.,]\d{1,3})?))$/.exec(trimmed);
  if (!match) return NaN;
  const seconds = match[4] ? Number(match[4].replace(",", ".")) :
    Number(match[1]) * 60 + Number((match[2] + (match[3] ?? "")).replace(",", "."));
  return seconds <= 2700 ? seconds : NaN;
}

nightStartInput.addEventListener("input", () => nightStartInput.setCustomValidity(""));

const pillarOption = document.querySelector("#enemy-pillars");
const scenarioStatus = document.querySelector("#analysis-status");
const analysisOutput = document.querySelector("#analysis-output");

function markScenarioPending(event) {
  if (event.target === analysisDuration || event.target === waveBossSelect || !event.target.matches("input, select, textarea")) return;
  if (!analysisOutput.hidden) invalidateScenarioComparisons();
  if (mode.value === "storySlot") {
    storyResult = undefined;
    if (adviceContext) adviceContext = { ...adviceContext, story: undefined, result: undefined };
    adviceCache.clear();
  }
  gearComparison.invalidate();
  analysisOutput.hidden = true;
  scenarioStatus.classList.remove("error");
  scenarioStatus.textContent = "Параметры изменены. Нажми «" + slayLanguage.originalText(document.querySelector("#analysis-submit")) + "».";
}

const championsReplay = document.querySelector("#champions-replay");
const championsAdvice = document.querySelector("#champions-advice");
let championsMatch;
let championsRunning = false;

championsReplay.addEventListener("input", () => {
  championsMatch = undefined;
  scenarioStatus.textContent = "";
  scenarioStatus.classList.remove("error");
});

const storyFields = Object.fromEntries(["chapter", "circle", "count", "packs", "champion"].map(key =>
  [key, document.querySelector("#story-" + key)]));
const storyObjectiveTime = document.querySelector("#story-objective-time");
const storyStoneTime = document.querySelector("#story-stone-time");
battleFormulas.storyChapters.forEach(({ title }, index) => {
  const name = "Акт " + (index < 7 ? "I" : "II") + " · глава " + (index % 7 + 1);
  storyFields.chapter.add(new Option(name + " · " + title, index + 1));
});

function storyOptions() {
  return { objectiveTime: storyObjectiveTime.valueAsNumber, stoneTime: storyStoneTime.valueAsNumber };
}

function syncStoryControls() {
  const mission = battleFormulas.storyChapters[Number(storyFields.chapter.value) - 1];
  const fields = [
    [storyFields.count, !mission.mirror],
    [storyFields.packs, !mission.mirror && !mission.survival],
    [storyFields.champion, !mission.mirror],
    [storyObjectiveTime, !!mission.needsObjectiveTime],
    [storyStoneTime, !!mission.needsStone],
  ];
  for (const [field, visible] of fields) {
    field.disabled = !visible;
    field.closest("label").hidden = !visible;
  }
  document.querySelector("#story-objective").textContent = mission.objective;
  document.querySelector("#story-groups-note").hidden = !!mission.mirror;
}

storyFields.chapter.addEventListener("change", () => {
  storyObjectiveTime.value = "";
  storyStoneTime.value = "";
  syncStoryControls();
  const mirror = !!battleFormulas.storyChapters[Number(storyFields.chapter.value) - 1].mirror;
  circleSettings.hidden = mirror;
  circleAvoidInput.disabled = circleRangeInput.disabled = mirror;
});
storyFields.chapter.value = "12";
let storyResult;
scenarioForm.addEventListener("input", markScenarioPending);
scenarioForm.addEventListener("change", markScenarioPending);
waveBossSelect.addEventListener("change", () => {
  if (mode.value !== "bossSlot" || !combatCharacter) return;
  if (waveInput.validity.valid && Number.isInteger(waveInput.valueAsNumber)) {
    selectedWaves.set("bossSlot", waveInput.valueAsNumber);
  }
  selectedWaveBoss = waveBossSelect.value;
  invalidateScenarioComparisons();
  const calculation = getCalculation();
  spellCalculator.setCalculation(calculation);
  syncScenario(calculation);
  renderRotation(calculation);
  renderAnalysis(calculation);
});

function syncScenario(calculation) {
  const showWaveBoss = calculation?.build.mode === "bossSlot";
  document.querySelector("#wave-boss-field").hidden = !showWaveBoss;
  waveBossSelect.disabled = !showWaveBoss;
  waveBossSelect.value = selectedWaveBoss;
  compactSelects.refresh(waveBossSelect);
  const titan = !!calculation?.target.titan;
  const night = !!calculation?.target.night;
  const hasWave = Number.isFinite(calculation?.target.wave);
  const clan = calculation?.target.clan;
  const frontier = !!calculation?.target.frontier;
  const story = calculation?.build.mode === "storySlot";
  document.querySelector("#story-options").hidden = !story;
  for (const field of [...Object.values(storyFields), storyObjectiveTime, storyStoneTime]) field.disabled = !story;
  if (story) syncStoryControls();
  const champions = !!calculation?.target.champions;
  document.querySelector("#champions-options").hidden = !champions;
  document.querySelector("#frontier-options").hidden = !frontier;
  const fullTower = analysisDuration.querySelector('option[value="540"]');
  fullTower.hidden = fullTower.disabled = clan !== "tower";
  analysisDuration.value = String(analysisSeconds(mode.value, calculation?.target));
  if (!analysisDuration.value) analysisDuration.value = "30";
  analysisOutput.hidden = false;
  compactSelects.refresh(analysisDuration);
  document.querySelector("#clan-options").hidden = !clan;
  document.querySelector("#clan-tower-fields").hidden = clan !== "tower";
  document.querySelector("#clan-boss-fields").hidden = clan !== "boss";
  document.querySelector("#clan-boss-advanced").hidden = clan !== "boss";
  for (const [field, input] of Object.entries(clanTowerInputs)) {
    input.disabled = clan !== "tower";
    input.value = clan === "tower" ? calculation.target[field] ?? "" : "";
  }
  for (const [field, input] of Object.entries(clanBossInputs)) {
    input.disabled = clan !== "boss";
    input.value = clan === "boss" ? calculation.target[field] ?? (field === "clanBossAttempts" ? 9 : "") : "";
  }
  const enabled = !!calculation?.target.clanBuff;
  for (const button of clanBuffButtons) {
    button.setAttribute("aria-pressed", String((button.dataset.clanBuff === "on") === enabled));
  }
  document.querySelector("#clan-buff-note").textContent = (clan === "tower" ? "Штурм" : "Натиск") +
    " · +" + battleFormulas.clanBuffPercent + "% урона";
  document.querySelector("#analysis-duration-field").hidden = titan || frontier || champions || story || clan === "boss";
  document.querySelector("#titan-duration").hidden = !titan;
  document.querySelector("#titan-curse-field").hidden = !titan;
  document.querySelector("#analysis-overrides").hidden = titan || night || frontier || champions || story || clan === "tower";
  document.querySelector("#night-settings").hidden = !night;
  nightStartInput.disabled = !night;
  nightStartInput.setCustomValidity("");
  nightStartInput.closest("label").hidden = !night;
  nightStartInput.value = night ? nightClock(calculation.target.nightStart) : "";
  for (const [field, input] of Object.entries(nightInputs)) {
    input.disabled = !night;
    input.value = night ? calculation.target[field] : "";
  }
  circleAvoidInput.value = String(calculation?.movement.avoidedPercent ?? battleFormulas.circleDefaults.avoidedPercent);
  circleRangeInput.value = String(calculation?.movement.inRangePercent ?? battleFormulas.circleDefaults.inRangePercent);
  const party = titan || clan === "tower";
  titanAllies.hidden = !party;
  for (const input of titanAllyInputs) {
    input.disabled = !party;
    input.value = party ? calculation.build.allyAuras.find(aura => aura.id === input.dataset.allyAura)?.level ?? "" : "";
  }
  raidAuraUptime.disabled = !party;
  raidAuraUptime.value = party ? String(Math.round(calculation.build.auraUptime * 100)) : "100";
  titanCurseInput.disabled = !titan;
  titanCurseInput.value = titan ? String(calculation.target.cursePercent) : "";
  document.querySelector("#analysis-wave-field").hidden = !hasWave;
  waveInput.required = hasWave;
  waveInput.value = hasWave ? String(calculation.target.wave) : "";
  for (const [key, input] of Object.entries(enemyInputs)) {
    const inputValue = calculation?.custom[key];
    input.disabled = titan || night || frontier || champions || story || clan === "tower" || (clan === "boss" && key === "health");
    input.closest("label").hidden = clan === "boss" && key === "health";
    input.value = Number.isFinite(inputValue) ? String(inputValue) : "";
    const typical = calculation?.baseTarget[key];
    input.placeholder = Number.isFinite(typical) ? String(typical) : "Необязательно";
  }
  const adventure = calculation?.target.adventure;
  document.querySelector("#adventure-fields").hidden = !adventure;
  document.querySelector("#adventure-mechanics").hidden = !adventure;
  pillarOption.disabled = !adventure?.pillars;
  pillarOption.closest("label").hidden = pillarOption.disabled;
  pillarOption.checked = calculation?.custom.attackPillars ?? true;
  for (const [key, input] of Object.entries(adventureInputs)) {
    input.disabled = !adventure;
    input.value = calculation?.custom[key] ?? "";
  }
  document.querySelector("#enemy-input-hint").textContent = clan === "boss"
    ? "Если знаешь силу и интервал ответных ударов босса, заполни эти поля. При пустых полях считаем только твой урон."
    : calculation?.target.waveBoss
    ? "Оставь поля пустыми, чтобы брать характеристики выбранного босса по номеру волны."
    : adventure
    ? "Для боя достаточно здоровья босса и урона его обычного удара по герою без щита. Вместо урона можно указать базовую силу атаки. Защита и сопротивление нужны для расчёта твоего урона. Пустой интервал использует 0,5 с как допущение для обычных ударов."
    : "Оставь поля пустыми для автоматического расчёта. На волнах берутся данные типовой цели. В других режимах при отсутствии данных противника доступна проверка маны по сборке.";
  if (adventure) {
    const notes = adventure.attacks.map(attack => attack.title + ". " + attack.note);
    if (calculation.target.waveBoss) {
      if (adventure.note) notes.push(adventure.note);
      notes.push("Дистанция, траектории и телепорты в боевом тесте приближённые.");
    } else notes.push("Коэффициенты босса: здоровье ×58,8, сила атаки ×1,45, защита ×" +
      number.format(adventure.defense) + ", сопротивление магии ×" + number.format(adventure.mres) + ".");
    if (adventure.pillars) notes.push("Три столба по 6 % HP босса. Пока стоит хотя бы один, Голем поглощает 40 % урона. Первый призыв — с 5 с, перезарядка — 14 с.");
    document.querySelector("#adventure-attacks").replaceChildren(...notes.map(note => makeElement("li", note)));
  }
  scenarioStatus.textContent = "";
  scenarioStatus.classList.remove("error");
}

function renderTitan(calculation, result, heading, sheet, explanation, limit) {
  limit.textContent = "Расчёт показывает личный урон. Эффект аур союзников учитывается по значениям, указанным в сценарии.";
  if (!result?.fight) {
    heading.textContent = "Для оценки нужны HP и мана из профиля";
    explanation.textContent = "Попытка длится 180 секунд. Проклятие снимает долю максимального HP каждую секунду.";
    return;
  }
  const { fight } = result;
  const fullAttempt = result.outcome === "survived";
  heading.textContent = fullAttempt ? "Выдержал 3 минуты в модели" : "Проклятие остановило попытку на " + number.format(result.duration) + " с";
  sheet.append(...metricCards({
    damage: "Личный урон", player: "HP на финише", curse: "Проклятие за тик",
  }, { damage: Math.round(fight.damageDealt), player: Math.round(fight.hp), curse: Math.round(fight.incoming) }));
  if (calculation.build.allyAuras.length) {
    const soloBuild = battleFormulas.loadout(combatCharacter, "titanSlot");
    const solo = battleFormulas.stationaryRun(soloBuild, calculation.target, battleFormulas.titanRules.duration);
    if (solo) sheet.append(...metricCards({ solo: "Урон без аур союзников" },
      { solo: Math.round(solo.fight.damageDealt) }));
  }
  if (fullAttempt) {
    explanation.textContent = "Щиты поглотили " + number.format(Math.round(fight.blocked)) +
      " HP проклятия, исцеление и регенерация вернули " + number.format(Math.round(fight.healed)) + " HP.";
  } else {
    const gap = Math.max(1, Math.floor(fight.fatal.hit - fight.fatal.health) + 1);
    explanation.textContent = "На последний тик не хватило " + number.format(gap) +
      " HP или поглощения. Осталось " + number.format(Math.max(0, battleFormulas.titanRules.duration - result.duration)) + " с попытки.";
  }
}

const fightOutcomes = { survived: "Выжил", defeat: "Поражение", victory: "Победа", timeout: "Вышло время" };

function shadowOutcomeLabel(run) {
  const result = run.outcome === "mobPhase" ? "Дожил до появления мобов" : fightOutcomes[run.outcome];
  return result + " · " + nightClock(run.duration);
}

const waveTestOutcomes = { victory: "Цели побеждены", defeat: "Герой погиб", timeout: "Цели остались" };

function renderCircleComparison(standing, circle, movement, target, waveTest) {
  const panel = document.querySelector("#circle-comparison");
  const results = document.querySelector("#circle-results");
  panel.hidden = !standing?.fight || !circle?.fight;
  results.replaceChildren();
  if (panel.hidden) return;
  const night = !!standing.fight.nightMobs;
  document.querySelector("#circle-title").textContent = night ? "Тактики против групп мобов" : "Тактики против одной цели";
  const rows = [
    ["Исход", result => (waveTest ? waveTestOutcomes : fightOutcomes)[result.outcome]],
    ["Время", result => number.format(result.duration) + " с"],
    ["HP героя", result => compactNumber.format(Math.round(result.fight.hp))],
    !night
      ? ["HP цели", result => compactNumber.format(Math.round(result.fight.bossHp))]
      : ["Мобов побеждено", result => result.fight.nightKills],
    ["Получено ударов", result => result.fight.enemyHits],
  ];
  rows.forEach(([label, format], index) => {
    const row = results.insertRow();
    const header = makeElement("th", label);
    header.scope = "row";
    row.append(header);
    for (const result of [standing, circle]) {
      const cell = makeElement("td", format(result));
      if (index === 0) cell.dataset.outcome = result.outcome === "survived" ? "victory" : result.outcome;
      row.append(cell);
    }
  });
  document.querySelector("#circle-assumptions").textContent =
    "В модели бега мимо проходит " + movement.avoidedPercent +
    "% ударов, цель в радиусе " + movement.inRangePercent + "% времени. Эти оценки можно менять." +
    (target?.night && !target.storyPack && !target.wavePack ? " Тьма усиливается, если долго никого не убивать." : "");
}

function renderFight(result, calculation, seconds, circling) {
  const card = document.querySelector("#fight-summary");
  const heading = document.querySelector("#fight-result");
  const sheet = document.querySelector("#fight-metrics");
  const explanation = document.querySelector("#fight-explanation");
  const limit = document.querySelector("#fight-limit");
  const alternatives = document.querySelector("#fight-alternatives");
  alternatives.replaceChildren();
  alternatives.hidden = true;
  const towerBreakdown = document.querySelector("#tower-breakdown");
  towerBreakdown.hidden = !result?.towerMinutes?.length;
  document.querySelector("#tower-minutes").replaceChildren(...(result?.towerMinutes ?? []).map(minute => {
    const row = makeElement("tr", "");
    const clock = seconds => Math.floor(seconds / 60) + ":" + String(Math.round(seconds % 60)).padStart(2, "0");
    row.append(makeElement("th", clock(minute.start) + "–" + clock(minute.time)),
      makeElement("td", compactNumber.format(minute.damage)), makeElement("td", minute.floors),
      makeElement("td", minute.deaths));
    row.firstChild.scope = "row";
    return row;
  }));
  card.hidden = !calculation;
  if (!calculation) return;
  card.dataset.outcome = result?.outcome === "survived" ? "victory" : result?.outcome ?? "";
  sheet.replaceChildren();
  if (calculation.build.mode === "storySlot") {
    const targets = battleFormulas.storyTargets(Number(storyFields.chapter.value), Number(storyFields.circle.value));
    heading.textContent = targets.mission.title + " · сила волны " + number.format(targets.wave);
    const estimate = storyResult?.character === combatCharacter ? storyResult : undefined;
    if (targets.mission.mirror) {
      const run = estimate?.shadow;
      explanation.textContent = !estimate ? "Нажми «Рассчитать сюжет», чтобы оценить дуэль с Тенью." :
        !run ? "В профиле не хватает данных для расчёта боя." :
        shadowOutcomeLabel(run);
      if (run?.outcome === "mobPhase") {
        const [hero] = run.sides;
        sheet.append(...metricCards({
          hp: "HP героя на 1:00", mana: "Мана героя на 1:00",
          healedHp: "HP после колодца здоровья", restoredMana: "Мана после колодца маны",
        }, { hp: Math.round(hero.hp), mana: Math.round(hero.mana),
          healedHp: Math.round(run.recovery.hp), restoredMana: Math.round(run.recovery.mana) }));
      }
      limit.replaceChildren(...[
        "На 1:00 появляются мобы. Если герой переживёт их атаку, он сможет добить Тень.",
        "Колодец маны полностью восстанавливает доступную ману героя.",
        "Колодец здоровья появляется во время бега и полностью восстанавливает HP героя.",
        ...(run?.outcome === "mobPhase" ? ["Итог после появления мобов зависит от их ударов и момента использования колодцев."] : []),
      ].map(note => makeElement("div", note)));
      return;
    }
    const mana = (run) => number.format(Math.round(run.minimum));
    const describe = run => fightOutcomes[run.outcome] + " · " + nightClock(run.duration) +
      ", групп зачищено " + run.fight.storyCleared + (targets.mission.survival ? "" : " из " + estimate.packs) +
      ", урон после щитов " + compactNumber.format(run.fight.received) +
      ", щиты поглотили " + compactNumber.format(run.fight.blocked) +
      ", минимум маны " + mana(run);
    const { hit, volley, blast } = battleFormulas.storyIncoming(calculation.build, targets.mob,
      Number(storyFields.count.value), storyFields.champion.checked);
    sheet.append(...metricCards({ mob: "HP типового моба", boss: "HP босса · " + targets.name,
      incoming: "Удар моба до щитов", volley: "Вся группа по 1 удару до щитов", blast: "Взрыв до щитов" },
      { mob: targets.mob.health, boss: targets.boss.health, incoming: Math.round(hit),
        volley: Math.round(volley), blast: Math.round(blast) }));
    const approach = (label, run) => run?.fight ? label + " — " + describe(run) + "." : "";
    const bossFight = (label, run, approachRun) => {
      if (!approachRun?.fight) return "";
      if (!run?.fight) return label + " — До босса не дошёл.";
      return label + " — " + fightOutcomes[run.outcome] + " · " + nightClock(run.storyElapsed) +
        " / 30:00 · Получено ударов " + number.format(run.fight.enemyHits) + ".";
    };
    if (estimate) {
      explanation.replaceChildren(
        makeElement("span", [approach("Подход стоя", estimate.standing), approach("По кругу", estimate.running)].filter(Boolean).join(" ")),
        document.createElement("br"),
        makeElement("span", "Бой со стражем использует остаток общего таймера в 30 минут."),
        document.createElement("br"),
        makeElement("span", [bossFight("Стоя", estimate.bossStanding, estimate.standing), bossFight("По кругу", estimate.bossRunning, estimate.running)].filter(Boolean).join(" ")),
      );
      if (!estimate.running?.fight && !estimate.standing?.fight) {
        explanation.textContent = "В профиле не хватает данных для расчёта боя.";
      }
    } else {
      explanation.textContent = "Нажми «Рассчитать сюжет», чтобы оценить подход и бой с боссом.";
    }
    const notes = ["В сюжетных группах учитываются радиус притяжения «Чёрной дыры» и примерное расстояние до героя при отходе."];
    if (estimate && targets.mission.needsObjectiveTime) {
      notes.push(Number.isFinite(estimate.options.objectiveTime)
        ? "После выполнения задачи расчёт боя со стражем начинается с полными HP и маной." : "Время задачи оценивается по времени зачистки групп. Можно ввести своё время.");
    }
    if (estimate && targets.mission.needsStone) notes.push(estimate.options.stoneTime > 0
      ? "Бой со стражем рассчитан только на указанный отрезок уязвимости на плите." : "Без введённого времени на плите страж считается уязвимым до конца таймера.");
    if (targets.mission.survival) notes.push("Интервалы появления групп оценочные. Усиление героя за убитых врагов вне модели.");
    limit.replaceChildren(...notes.map(note => makeElement("div", note)));
    return;
  }
  if (calculation.target.champions) {
    const match = championsMatch?.id === profile.dataset.id ? championsMatch : undefined;
    heading.textContent = match ? (match.scenario.practice ? "Тренировка 5 на 5" : "Матч по составам из реплея") :
      "Командный бой 5 на 5";
    const ownTeam = match?.scenario.teams.findIndex(team => team.some(hero => hero.id === match.id));
    explanation.textContent = match ? "Счёт в модели (твоя команда — соперник) " +
      [match.run.wins[ownTeam], match.run.wins[1 - ownTeam]].join(" : ") +
      ". Время по боям " + match.run.rounds.map(round => number.format(round.duration) + " с").join(" / ") + "." :
      "Нажми «Рассчитать 5 на 5», чтобы сравнить сборки. Ниже — проверка маны без ответных ударов.";
    limit.textContent = match ? "Карточки показывают средние результаты твоего героя за бой. В модели используются средние попадания и приближённое движение." :
      "Два выигранных боя, до 120 с на каждый. Для реальных составов можно вставить данные реплея.";
    if (match) sheet.append(...metricCards({
      damage: "Урон / бой", blocked: "Урон сдержан", healed: "Лечение",
      hpShare: "Среднее HP", spent: "Мана на умения", minMana: "Мин. мана",
    }, { ...Object.fromEntries(["damage", "blocked", "healed", "spent", "minMana"].map(key => [key, Math.round(match.run[key])])),
      hpShare: number.format(match.run.support * 100) + "%" }));
    return;
  }
  if (calculation.target.titan) {
    renderTitan(calculation, result, heading, sheet, explanation, limit);
    return;
  }
  if (calculation.target.frontier) {
    heading.textContent = "Урон и мана на Рубеже";
    if (result) {
      const damage = run => run.spells.reduce((sum, spell) => sum + spell.practiceDamage, 0);
      const one = calculation.frontierGroupSize === 1 ? result :
        battleFormulas.practiceRun(calculation.build, calculation.target, 1, seconds);
      const group = calculation.frontierGroupSize === 1 ?
        battleFormulas.practiceRun(calculation.build, calculation.target, 5, seconds) : result;
      const count = calculation.frontierGroupSize === 1 ? 5 : calculation.frontierGroupSize;
      sheet.append(...metricCards({
        single: "Урон по 1 цели / мин", crowd: "Урон по " + count + " целям / мин",
      }, { single: Math.round(damage(one) * 60 / seconds), crowd: Math.round(damage(group) * 60 / seconds) }));
    }
    explanation.textContent = "Подбор сравнит позиции заклинаний и проверит запас маны за все 8 минут.";
    limit.textContent = "Урон считается по условным целям до сопротивления. В бою результат зависит от волны и полученных усилений.";
    return;
  }
  if (calculation.target.clan) {
    const { target } = calculation;
    const tower = target.clan === "tower";
    heading.textContent = tower ? "Личный урон в Башне" : "Личный урон по клановому боссу";
    if (!result) {
      explanation.textContent = "Для расчёта не хватает боевых характеристик профиля.";
      limit.textContent = "";
      return;
    }
    const fight = result.fight;
    const damage = fight?.damageDealt ?? result.totalDamage ?? result.spells.reduce((sum, spell) => sum + spell.practiceDamage, 0);
    if (tower && calculation.build.allyAuras.length && calculation.build.auraUptime > 0) {
      const solo = battleFormulas.loadout(combatCharacter, "clanTowerSlot");
      const withoutAllies = battleFormulas.stationaryRun(solo, target, seconds);
      if (withoutAllies) sheet.append(...metricCards({ solo: "Урон без аур союзников" },
        { solo: Math.round(withoutAllies.fight.damageDealt) }));
    }
    const attempts = Math.max(1, Math.min(9, Math.trunc(target.clanBossAttempts ?? 9)));
    const labels = tower ? { damage: "Урон за прогон", kills: "Этажей пройдено", last: "Текущий этаж" }
      : { damage: fight ? "Урон за попытку" : "Оценка урона за попытку", duration: "Длительность, с",
          ...(attempts > 1 ? { totalDamage: "Урон за " + attempts + " попыток (оценка)" } : {}), ...(fight ? { last: "Остаток HP босса" } : {}) };
    sheet.append(...metricCards(labels, { damage: Math.round(damage), kills: fight?.clanKills,
      last: tower ? fight?.towerEnemy.clanFloor : Math.round(fight?.bossHp ?? 0),
      duration: result.duration, totalDamage: Math.round(damage * attempts) }));
    explanation.textContent = tower
      ? "Смертей за прогон: " + number.format(fight?.deaths ?? 0) + ". Щиты поглотили " + number.format(Math.round(fight?.blocked ?? 0)) + " урона."
      : fight
        ? (result.outcome === "victory" ? "Босс побеждён, попытка завершена. " : "") + "Один бой до 60 с; после убийства босс не возрождается. " + (attempts > 1 ? "Сумма — оценка для одинаковых независимых попыток." : "")
        : "Оценка одного боя за 60 с без ограничения по HP, ответных ударов и бонусов за низкое HP цели. Укажи HP босса для расчёта досрочного завершения. " + (attempts > 1 ? "Сумма предполагает одинаковые независимые попытки." : "");
    limit.textContent = tower
      ? "Страж атакует физически каждые 0,5 с и магией каждые 3 с. После смерти герой возвращается через 10 с. Считается личный заход."
      : "Уровень — для обозначения сценария; автоматическая формула характеристик не подтверждена. " +
        (!Number.isFinite(target.defense) || !Number.isFinite(target.mres) ? "Без введённой защиты и сопротивления урон оценочный. " : "") +
        "Урон и ауры соклановцев, изменение уровня босса между попытками и недельный зачёт игры могут изменить итог.";
    return;
  }
  if (!result?.fight) {
    heading.textContent = "Проверка маны по сборке";
    explanation.textContent = "Заклинания применяются по готовности и порядку слотов. Ниже видно, хватает ли маны и какое заклинание первым ждёт.";
    limit.textContent = "Для оценки победы и выживаемости нужны данные противника. В загруженном профиле их нет.";
    return;
  }
  const waveTest = calculation.build.mode === "slot";
  if (calculation.target.night) {
    const { fight } = result;
    const wavePack = calculation.target.wavePack;
    const outcome = wavePack ? waveTestOutcomes[result.outcome] : result.outcome === "survived" ? "выжил в модели" : "погиб в модели";
    heading.textContent = (circling ? "По кругу" : "Стоя") + " · " + outcome.toLowerCase() + " · " + number.format(result.duration) + " с";
    sheet.append(...metricCards({ player: "HP героя", kills: "Мобов побеждено", crowd: "Макс. мобов рядом",
      shield: "Поглощено щитами", ...(wavePack ? {} : { darkness: "Ударов тьмы" }) }, {
      player: Math.round(fight.hp), kills: fight.nightKills, crowd: fight.peakNightMobs,
      shield: Math.round(fight.blocked), darkness: fight.totalDarknessHits,
    }));
    const gap = fight.fatal ? Math.max(1, Math.floor(fight.fatal.hit - fight.fatal.health) + 1) : 0;
    explanation.textContent = fight.fatal
      ? "Последний удар — «" + fight.fatal.source + "». Не хватило " + number.format(gap) + " HP или поглощения."
      : "Щиты поглотили " + number.format(Math.round(fight.blocked)) + " урона. Восстановлено " +
        number.format(Math.round(fight.healed)) + " HP.";
    limit.textContent = wavePack ? "Всего в тесте: " + number.format(calculation.target.nightPackSize) +
      " типовых противников. На старте до трёх, остальные появляются по одному." : "Мобы усиливаются по игровому времени. После 8 с без убийств с момента встречи " +
      "тьма бьёт раз в секунду, начиная с 2 % максимального HP до щита. " +
      "Расстановка, движение и атаки конкретных мобов остаются приближёнными.";
    return;
  }
  const fight = result.fight;
  let paths = [];
  const title = { defeat: "Поражение в модели", victory: "Победа в модели", timeout: "Цель не побеждена за отведённое время" };
  const outcome = (waveTest ? waveTestOutcomes : title)[result.outcome];
  heading.textContent = (circling ? "По кругу" : "Стоя") + " · " + outcome.toLowerCase() + " · " + number.format(result.duration) + " с";
  sheet.append(...metricCards({ player: "HP героя", enemy: "HP цели", hit: "Базовый входящий удар" }, {
    player: Math.round(fight.hp), enemy: Math.round(fight.bossHp), hit: Math.round(fight.incoming),
  }));
  const remaining = percent.format(fight.bossHp / fight.enemyMaxHp);
  if (result.outcome === "defeat") {
    const buffer = Math.max(1, Math.floor(fight.fatal.hit - fight.fatal.health) + 1);
    explanation.textContent = "Для последнего удара не хватило " + number.format(buffer) +
      " HP или эквивалентного поглощения. У противника осталось " + remaining + " HP." +
      (fight.fatal.source ? " Последняя атака — «" + fight.fatal.source + "»." : "");
  } else if (result.outcome === "timeout") {
    const dps = fight.bossHp / Math.max(1, result.duration);
    explanation.textContent = "У цели осталось " + remaining + " HP. Для победы за это время нужно ещё около " +
      number.format(Math.ceil(dps)) + " урона/с при тех же условиях.";
  } else {
    explanation.textContent = "Щиты поглотили " + number.format(Math.round(fight.blocked)) +
      " урона, восстановлено " + number.format(Math.round(fight.healed)) + " HP.";
  }
  if (result.outcome !== "victory") {
    const labels = {
      health: factor => "+" + percent.format(factor - 1) + " к максимуму HP",
      damage: factor => "+" + percent.format(factor - 1) + " к урону атак и магии",
      incoming: factor => "на " + percent.format(1 - factor) + " меньше входящего урона",
      combined: (factor, incoming) => "+" + percent.format(factor - 1) + " к урону и на " +
        percent.format(1 - incoming) + " меньше входящего урона",
    };
    paths = battleFormulas.winScenarios(calculation.build, calculation.target, seconds, result, circling ? calculation.movement : undefined);
    alternatives.hidden = false;
    alternatives.replaceChildren(makeElement("p", paths.length
      ? (waveTest ? "Цель побеждена в отдельных повторных тестах" : "Дали победу в отдельных повторных расчётах")
      : "В проверенном диапазоне характеристик цель не побеждена."));
    if (paths.length) {
      const list = document.createElement("ul");
      for (const { skill, factor, incomingFactor, duration } of paths) {
        list.append(makeElement("li", labels[skill](factor, incomingFactor) + " · " + number.format(duration) + " с"));
      }
      alternatives.append(list);
    }
  }
  if (calculation.target.adventure) {
    if (fight.reinforcementsSpawned) sheet.append(...metricCards(
      { adds: "Призвано копейщиков" }, { adds: fight.reinforcementsSpawned }));
    limit.textContent = "Модель получила попаданий спецатак: " + number.format(fight.specialHits) + "." +
      (fight.pillars ? " Призывов столбов: " + number.format(fight.pillarWaves) + "." : "") +
      " Ответные атаки считаются по готовности. Движение, траектории и телепорты упрощены." +
      (Number.isFinite(calculation.target.mres) && Number.isFinite(calculation.target.defense)
        ? "" : " Урон героя оценён без недостающих параметров защиты.");
    return paths;
  }
  if (circling) {
    limit.textContent = "Герой ушёл от " + number.format(fight.avoidedStrikes) +
      " ударов в этой модели. Траектория, отдельные спецатаки и новые враги остаются вне расчёта.";
    return paths;
  }
  limit.textContent = calculation.target.reference
    ? "Одна типовая цель, оба стоят в радиусе удара. Считаются базовые ответные удары. Спецатаки, уклонение и появление новых врагов вне модели."
    : "Оба стоят в радиусе удара. Ответные удары считаются по введённому урону и интервалу. Особые фазы и спецатаки вне модели.";
  return paths;
}

const adviceDialog = document.querySelector("#build-advice");
const adviceContent = document.querySelector("#advice-content");
const adviceCache = new Map();
let adviceContext;
let adviceRequest = 0;

for (const help of document.querySelectorAll("[data-advice]")) {
  help.addEventListener("click", () => {
    const request = ++adviceRequest;
    const kind = help.dataset.advice;
    const context = adviceContext;
    document.querySelector("#advice-title").textContent = kind === "shortage" ? "Что улучшить" : "Что можно сэкономить";
    document.querySelector("#advice-scenario").textContent = (context?.story || context?.result)
      ? (context.story ? context.story.targets.mission.title + " · сила волны " + number.format(context.story.targets.wave) :
        context.calculation.label + (context.champions
        ? (context.champions.scenario.practice ? " · условные команды" : " · составы из реплея")
        : (context.result?.fight && !context.calculation.target.titan
        ? (context.circling ? " · по кругу" : " · стоя") : "") +
        " · " + number.format(context.result.duration) + " с")) : "";
    const render = items => adviceContent.replaceChildren(...items.map(text => makeElement("p", text)));
    render(adviceCache.get(kind) ?? ["Проверяю варианты для этой сборки…"]);
    adviceDialog.showModal();
    if (adviceCache.has(kind)) return;
    const isCurrent = () => adviceDialog.open && request === adviceRequest && context === adviceContext;
    requestAnimationFrame(() => requestAnimationFrame(async () => {
      if (!isCurrent()) return;
      const items = await buildAdvice.get(kind, context, isCurrent);
      if (!isCurrent()) return;
      adviceCache.set(kind, items);
      render(items);
    }));
  });
}
for (const button of [rotationCompensation, analysisCompensation]) {
  button.addEventListener("click", async () => {
    const current = adviceContext;
    const calculation = getCalculation();
    if (!calculation) return;
    const check = minuteCheck(calculation);
    const realScenario = button === analysisCompensation && current?.result?.firstDelay &&
      !current.story && !current.champions && calculation.build.mode !== "storySlot";
    const context = realScenario ? current : {
      character: calculation.character ?? combatCharacter,
      calculation: { ...calculation, practiceTargets: check.count },
      result: check.result, seconds: 60,
    };
    if (!context.result?.firstDelay) return;
    const request = ++adviceRequest;
    const identity = combatCharacter;
    document.querySelector("#advice-title").textContent = "Компенсация маны без прокачки";
    document.querySelector("#advice-scenario").textContent = calculation.label + (realScenario
      ? " · боевой сценарий · " + number.format(context.result.duration) + " с"
      : " · 60 с без ответных ударов");
    adviceContent.replaceChildren(makeElement("p", "Проверяю замены и порядок слотов…"));
    adviceDialog.showModal();
    const isCurrent = () => adviceDialog.open && request === adviceRequest &&
      identity === combatCharacter && mode.value === calculation.build.mode && current === adviceContext;
    await new Promise(resolve => setTimeout(resolve, 0));
    if (!isCurrent()) return;
    try {
      const items = await buildAdvice.manaCompensation(context, isCurrent);
      if (isCurrent()) adviceContent.replaceChildren(...items.map(text => makeElement("p", text)));
    } catch (error) {
      console.error(error);
      if (isCurrent()) adviceContent.replaceChildren(makeElement("p", "Не удалось рассчитать компенсацию маны."));
    }
  });
}
adviceDialog.addEventListener("click", event => {
  if (event.target !== adviceDialog) return;
  const { top, bottom, left, right } = adviceDialog.getBoundingClientRect();
  if (event.clientY < top || event.clientY > bottom || event.clientX < left || event.clientX > right) adviceDialog.close();
});

function renderAnalysis(calculation) {
  // The 60-second rotation and selected combat scenario are different tests.
  const minuteCalculation = calculation;
  const minute = minuteCheck(calculation);
  const storyMode = calculation?.build.mode === "storySlot";
  const waveTest = calculation?.build.mode === "slot";
  if (waveTest && groupSize > 1) {
    calculation = { ...calculation, target: battleFormulas.waveGroupTarget("slot", calculation.target, groupSize) };
  }
  gearComparison.sync(calculation);
  const pills = document.querySelector("#analysis-metrics");
  const targetLabel = document.querySelector("#analysis-target");
  const shortage = document.querySelector("#shortage");
  const surplus = document.querySelector("#surplus");
  const castResults = document.querySelector("#cast-results");
  const castDetails = document.querySelector("#analysis-spells");
  const chart = document.querySelector("#mana-chart");
  const bars = document.querySelector("#mana-bars");
  const frontier = !!calculation?.target.frontier;
  const seconds = analysisSeconds(calculation?.build.mode, calculation?.target);
  if (frontier) {
    for (const choice of frontierTargets) {
      choice.setAttribute("aria-pressed", String(Number(choice.dataset.frontierTargets) === frontierGroupSize));
    }
  }
  const standing = calculation && !storyMode ? battleFormulas.stationaryRun(calculation.build, calculation.target, seconds) : undefined;
  const circle = standing && battleFormulas.circlingRun(calculation.build, calculation.target, seconds, calculation.movement);
  renderCircleComparison(standing, circle, calculation?.movement, calculation?.target, waveTest);
  const circling = Boolean(circle && fightView.value === "circle");
  const encounter = circling ? circle : standing;
  const story = storyMode && storyResult?.character === combatCharacter ? storyResult : undefined;
  const mirror = storyMode && !!battleFormulas.storyChapters[Number(storyFields.chapter.value) - 1].mirror;
  const result = mirror ? undefined : story?.running ?? encounter ?? (calculation && battleFormulas.practiceRun(calculation.build, calculation.target, frontier ? frontierGroupSize : calculation.target.wavePack ? groupSize : 1, seconds));
  circleSettings.hidden = mirror || (!storyMode && !circle?.fight);
  circleAvoidInput.disabled = circleSettings.hidden;
  circleRangeInput.disabled = circleSettings.hidden;
  document.querySelector("#analysis-submit").hidden = frontier;
  document.querySelector("#analysis-submit").textContent = calculation?.build.mode === "storySlot" ? "Рассчитать сюжет" : calculation?.target.champions
    ? "Рассчитать 5 на 5" : calculation?.target.titan
    ? "Оценить попытку" : calculation?.target.night && !calculation.target.wavePack ? "Рассчитать выживание" : waveTest ? "Проверить бой на волне" : calculation?.target.waveBoss ? "Проверить босса" : calculation?.target.wave ? "Рассчитать волну" : "Пересчитать";
  const singleFight = encounter?.fight && !calculation.target.titan && !calculation.target.night && !calculation.target.clan;
  targetLabel.textContent = (calculation?.label ?? "") + (calculation?.target.wavePack ? " · " + number.format(calculation.target.nightPackSize) + " противников" : singleFight ? " · 1 противник" : "");
  const waveNote = document.querySelector("#wave-test-note");
  waveNote.hidden = !waveTest;
  if (waveTest) {
    const record = combatCharacter?.maxWave;
    const knownRecord = Number.isFinite(record) && record > 0;
    waveNote.textContent = (knownRecord ? "Рекорд из игрового профиля:" + " " + number.format(record) + ". " : "") +
      (knownRecord && calculation.target.wave > record ? "Выбранная волна выше этого рекорда. " : "") +
      "В игре нужно собрать 20 кристаллов до конца таймера. Здесь оценивается бой с выбранными противниками. Для групп мобы появляются постепенно. Подбор кристаллов и особые атаки в расчёт не входят.";
  }
  const paths = renderFight(storyMode ? story?.running : calculation?.target.clan || frontier || calculation?.target.champions ? result : encounter,
    calculation, seconds, circling) ?? [];
  const match = calculation?.target.champions && championsMatch?.id === profile.dataset.id ? championsMatch : undefined;
  championsAdvice.disabled = !match;
  adviceContext = (storyMode || result) ? {
    character: { ...(calculation.character ?? combatCharacter), magic: calculation.character?.magic ?? magic },
    calculation: { ...calculation, practiceTargets: frontier ? frontierGroupSize : calculation.target.wavePack ? groupSize : 1 }, seconds, circling, result,
    alternative: circling ? standing : circle, paths, champions: match, story,
  } : undefined;
  adviceCache.clear();
  pills.replaceChildren();
  castResults.replaceChildren();
  bars.replaceChildren();
  castDetails.hidden = !result?.spells.length;
  chart.hidden = !result?.spells.length;
  const shortageTitle = document.querySelector("#shortage-title");
  const needsMana = Boolean(match ? match.run.delays : result?.firstDelay);
  const minuteDelay = minute?.result?.firstDelay;
  const minuteShortage = Boolean(minuteDelay);
  analysisCompensation.hidden = !minuteShortage && !(result?.firstDelay && !storyMode && !match);
  shortageTitle.textContent = needsMana ? "Не хватает маны в этом прогоне" :
    minuteShortage ? "В тесте минуты не хватает маны" :
    minute?.unsupported?.length ? "Не все заклинания учтены" :
    (match || result?.spells.length) ? (storyMode && !story ? "Предварительная проверка маны" : "Маны хватило в этом прогоне") : "Мана";
  shortage.closest(".shortage").dataset.mana = needsMana || minuteShortage || minute?.unsupported?.length ? "shortage" : result ? "enough" : "";
  if (!result) {
    shortage.textContent = minuteShortage
      ? "В 60-секундном тесте заклинания ждут ману с " + number.format(minuteDelay.time) + " с. " +
        minuteManaAdvice(minuteCalculation, minute)
      : mirror ? "" : "Профиль не вернул все характеристики для расчёта маны.";
    surplus.textContent = "Нет данных для оценки.";
    return;
  }
  const { build } = calculation;
  pills.append(...metricCards({ pool: "Доступно маны", regen: "Базовая мана/с", min: "Минимум маны" },
    { pool: build.usableMana, regen: build.regen, min: result.minimum }));
  if (calculation.target.night || calculation.target.clan || frontier) {
    pills.append(...metricCards({ spent: "Потрачено маны" }, { spent: result.spent }));
  }
  const delay = result.firstDelay;
  shortage.textContent = delay
    ? spellTitle({ id: delay.skill }) + " ждёт ману с " + number.format(delay.time) + " с. Не хватило " +
      number.format(Math.ceil(delay.needed)) + " маны."
    : result.spells.length ? "До " + number.format(result.duration) + " с задержек из-за маны не было." : "В режиме нет активных заклинаний.";
  surplus.textContent = build.excessCooldown > 1e-8
    ? "Ауры и фокусирование дают " + percent.format(build.excessCooldown) + " сверх лимита КД 60%."
    : "После прогона осталось " + number.format(Math.round(result.mana)) + " маны.";
  if (match) {
    shortage.textContent = match.run.delays
      ? "Ждали ману за матч · " + [...match.run.delayedSpells].map(([id, count]) =>
        spellTitle({ id }) + " (" + count + ")").join(", ") + "."
      : "В командном расчёте заклинания успевали получить ману.";
    surplus.textContent = "Самый низкий запас за матч в модели — " + number.format(Math.round(match.run.minMana)) + " маны.";
  }
  if (storyMode && !story && result.spells.length) shortage.textContent = "Предварительный тест, не полный сюжет. " + shortage.textContent;
  if (minuteShortage) {
    shortage.textContent += " Отдельный тест на 60 с без ответных ударов: «" +
      spellTitle({ id: minuteDelay.skill }) + "» ждёт ману с " + number.format(minuteDelay.time) + " с. " +
      minuteManaAdvice(minuteCalculation, minute);
  } else if (needsMana && !match && !storyMode && result.firstDelay) {
    const current = adviceContext;
    shortage.textContent += " Проверяю прибавку маны…";
    requestAnimationFrame(() => setTimeout(() => {
      if (current !== adviceContext) return;
      const tip = buildAdvice.manaAdvice(current);
      if (current === adviceContext) shortage.textContent =
        shortage.textContent.replace(" Проверяю прибавку маны…", " " + tip);
    }, 0));
  } else if (needsMana) {
    shortage.textContent += " Нажми «?» для рекомендаций по этому сценарию.";
  }
  if (minute?.unsupported?.length) shortage.textContent += " Не учтены неизвестные заклинания: " + minute.unsupported.join(", ") + ".";
  if (!result.spells.length) return;
  bars.setAttribute("aria-label", "Запас маны от 0 до " + number.format(result.duration) + " секунд. Минимум " + number.format(Math.round(result.minimum)));
  document.querySelector("#mana-chart-end").textContent = number.format(result.duration) + " с";
  bars.replaceChildren(...result.trace.map(point => {
    const bar = document.createElement("span");
    bar.style.setProperty("--fill", String(Math.max(.02, point.mana / build.usableMana)));
    bar.title = number.format(point.time) + " с · " + number.format(Math.round(point.mana));
    return bar;
  }));
  castResults.replaceChildren(...result.spells.map(spell => {
    const row = document.createElement("tr");
    const name = makeElement("th", "");
    name.scope = "row";
    name.append(spellButton(spell.skill, "spell-link"));
    const baseDamage = spell.skill.id === "reflection" && !calculation.target.titan ? spell.extraHit : spell.hit;
    const damage = Number.isFinite(baseDamage) ? baseDamage * battleFormulas.clanDamageMultiplier(calculation.target) : undefined;
    row.append(name, makeElement("td", compactNumber.format(spell.mana)),
      makeElement("td", number.format(spell.cd) + " с"),
      makeElement("td", spell.casts), makeElement("td", Number.isFinite(damage) ? compactNumber.format(damage) : "—"));
    return row;
  }));
}

analysisDuration.addEventListener("change", () => {
  durationsByMode.set(mode.value, Number(analysisDuration.value));
  invalidateScenarioComparisons();
  renderAnalysis(getCalculation());
});
fightView.addEventListener("change", () => {
  invalidateScenarioComparisons();
  renderAnalysis(getCalculation());
});
function saveMovementSettings(modeKey) {
  const defaults = battleFormulas.circleDefaults;
  selectedMovement.set(modeKey, {
    avoidedPercent: Number.isFinite(circleAvoidInput.valueAsNumber) ? circleAvoidInput.valueAsNumber : defaults.avoidedPercent,
    inRangePercent: Number.isFinite(circleRangeInput.valueAsNumber) ? circleRangeInput.valueAsNumber : defaults.inRangePercent,
  });
}

scenarioForm.addEventListener("submit", event => {
  event.preventDefault();
  if (!combatCharacter) return;
  const key = mode.value;
  if (key === "storySlot") {
    const values = Object.fromEntries(Object.entries(storyFields).map(([field, input]) => [field, Number(input.value)]));
    saveMovementSettings(key);
    const { build, movement } = getCalculation();
    const targets = battleFormulas.storyTargets(values.chapter, values.circle);
    const { mob, mission } = targets;
    if (mission.mirror) {
      storyResult = { character: combatCharacter, targets, shadow: battleFormulas.storyShadowRun(build) };
      analysisOutput.hidden = false;
      scenarioStatus.textContent = "Расчёт сюжета обновлён.";
      invalidateScenarioComparisons();
      renderAnalysis(getCalculation());
      return;
    }
    if (values.count < 1 || (!mission.survival && values.packs < 1)) return;
    const options = storyOptions();
    const champion = storyFields.champion.checked;
    const approach = tactic => battleFormulas.storyApproach(build, mob, battleFormulas.storyDuration,
      values.count, values.packs, tactic, champion);
    const standing = approach();
    const running = approach(movement);
    storyResult = {
      character: combatCharacter, targets, mob, count: values.count, packs: values.packs, champion, standing, running, options,
      bossStanding: battleFormulas.storyBossRun(build, targets, standing, undefined, options),
      bossRunning: battleFormulas.storyBossRun(build, targets, running, movement, options),
    };
    analysisOutput.hidden = false;
    scenarioStatus.textContent = "Расчёт сюжета обновлён.";
    invalidateScenarioComparisons();
    renderAnalysis(getCalculation());
    return;
  }
  if (key === clanChampions.mode) {
    if (championsRunning) return;
    const id = profile.dataset.id;
    const replayText = championsReplay.value.trim();
    const currentCharacter = combatCharacter;
    championsRunning = true;
    scenarioStatus.textContent = "Рассчитываю командный бой…";
    scenarioStatus.classList.remove("error");
    requestAnimationFrame(() => setTimeout(() => {
      try {
        if (mode.value !== key || combatCharacter !== currentCharacter || championsReplay.value.trim() !== replayText) return;
        if (!replayText && !clanChampions.validCharacter(currentCharacter)) throw Error("В профиле не хватает боевых параметров.");
        let scenario;
        if (replayText) {
          let replay;
          try { replay = JSON.parse(replayText); } catch { throw Error("Вставь полный JSON реплея завершённого матча."); }
          scenario = clanChampions.roster(replay?.match ?? replay);
        } else scenario = clanChampions.sparring(currentCharacter, id);
        if (!scenario.teams.flat().some(hero => hero.id === id)) throw Error("Загруженного героя нет в составе этого матча.");
        const run = clanChampions.simulate(scenario, id);
        championsMatch = { scenario, id, run };
        analysisOutput.hidden = false;
        invalidateScenarioComparisons();
        renderAnalysis(getCalculation());
        scenarioStatus.textContent = scenario.practice ? "Тренировка на условных составах готова." : "Расчёт по снимкам обоих составов готов.";
      } catch (error) {
        championsMatch = undefined;
        renderAnalysis(getCalculation());
        scenarioStatus.textContent = error.message;
        scenarioStatus.classList.add("error");
      } finally { championsRunning = false; }
    }, 0));
    return;
  }
  const wave = waveInput.valueAsNumber;
  const previous = getCalculation()?.baseTarget;
  let custom = key === "titanSlot" ? {
    cursePercent: Number.isFinite(titanCurseInput.valueAsNumber) ? titanCurseInput.valueAsNumber : battleFormulas.titanRules.baseCursePercent,
  } : Object.fromEntries(Object.entries({ ...enemyInputs, ...adventureInputs, ...nightInputs,
    ...(key === "clanTowerSlot" ? clanTowerInputs : key === "clanBossSlot" ? clanBossInputs : {}) })
    .filter(([, input]) => !input.disabled && Number.isFinite(input.valueAsNumber))
    .map(([field, input]) => [field, input.valueAsNumber]));
  if (key === "clanBossSlot" || key === "clanTowerSlot") {
    custom.clanBuff = !!selectedEncounters.get(key)?.clanBuff;
  }
  if (key === "titanSlot" || key === "clanTowerSlot") {
    custom.allyAuras = titanAllyInputs.filter(input => !input.disabled && Number.isInteger(input.valueAsNumber))
      .map(input => ({ id: input.dataset.allyAura, level: input.valueAsNumber }));
    custom.auraUptime = Number.isFinite(raidAuraUptime.valueAsNumber) ? raidAuraUptime.valueAsNumber / 100 : 1;
  }
  if (key === "nightSlot") {
    const start = parseNightStart(nightStartInput.value);
    if (!Number.isFinite(start)) {
      nightStartInput.setCustomValidity(slayLanguage.translate("Введи время до 45:00 в формате минуты:секунды, например 23:23,920."));
      nightStartInput.reportValidity();
      return;
    }
    custom.nightStart = start;
  }
  if (!waveInput.closest("label").hidden && Number.isInteger(wave)) selectedWaves.set(key, wave);
  if (!pillarOption.disabled) custom.attackPillars = pillarOption.checked;
  const next = battleFormulas.targetForMode(combatCharacter, key, selectedWaves.get(key), selectedWaveBoss);
  const fieldKey = encounterKey(key, next);
  if (encounterKey(key, previous) !== fieldKey) custom = selectedEncounters.get(fieldKey) ?? {};
  selectedEncounters.set(fieldKey, custom);
  if (!circleAvoidInput.disabled) saveMovementSettings(key);
  const calculation = getCalculation();
  spellCalculator.setCalculation(calculation);
  syncScenario(calculation);
  renderRotation(calculation);
  renderAnalysis(calculation);
  clearHomeTrialComparison();
  const result = adviceContext?.result;
  scenarioStatus.textContent = result?.fight ? "Расчёт боя обновлён."
    : result ? "Проверка маны обновлена." : "В профиле не хватает данных для расчёта.";
  scenarioStatus.classList.toggle("error", !result);
});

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

function renderCombatMetrics(character) {
  const primary = metricCards(stats, character?.combat);
  const additional = metricCards(additionalStats, character?.combat);
  if (!primary.length && !additional.length) {
    throw new Error("В профиле нет боевых показателей SlayLands.");
  }
  metrics.replaceChildren(...primary);
  extraMetrics.replaceChildren();
  appendMetricGroup("Дополнительные боевые показатели", additional);
  appendMetricGroup("Базовые характеристики", metricCards(baseStats, character?.baseStats));
  const headline = metricCards({ cp: "Боевая мощь", maxHp: "Здоровье", maxMp: "Мана", magicPower: "Сила магии" },
    { ...character.combat, magicPower: character.combat.cp === undefined ? character.combat.magicPower : undefined });
  document.querySelector("#headline-metrics").replaceChildren(...headline);
}

function applyEquipmentPreview(character) {
  const previous = combatCharacter;
  combatCharacter = character;
  combat = character.combat;
  championsMatch = undefined;
  for (const entry of homeTrialEntries.values()) {
    if (entry.profile !== previous) continue;
    entry.profile = character;
    entry.character = { ...entry.character, combat, baseStats: character.baseStats };
  }
  invalidateScenarioComparisons();
  renderCombatMetrics(character);
  document.querySelector("#equipment-preview-status").hidden = character === overviewProfile?.data.character;
  renderSpells();
}

function renderProfile(exported, playerId, importedItems) {
  const character = exported?.character;
  renderCombatMetrics(character);
  document.querySelector("#equipment-preview-status").hidden = true;
  const profileTitle = document.querySelector("#profile-title");
  const playerName = exported.user?.firstName?.trim();
  if (playerName) profileTitle.setAttribute("translate", "no");
  else profileTitle.removeAttribute("translate");
  profileTitle.textContent = playerName || "Персонаж";
  if (profile.dataset.id !== playerId) {
    clearSnapshotImport();
    selectedWaves.clear();
    selectedEncounters.clear();
    selectedMovement.clear();
  }
  profile.dataset.id = playerId;
  inventoryView.setProfile(playerId, character.inventory ?? exported.inventory, character, importedItems);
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
  championsMatch = undefined;
  championsReplay.value = "";
  homeTrialEntries.clear();
  combatCharacter = character;
  magic = Array.isArray(character.magic) ? character.magic.filter(spell => typeof spell?.id === "string") : [];
  mode.value = "slot";
  compactSelects.refresh(mode);
  spellCalculator.setProfile(magic, getCalculation());
  renderMatrix();
  matrixScroll.scrollLeft = 0;
  renderSpells();
  profile.hidden = false;
  syncDungeonWave(character.maxWave);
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

const isStoredProfileId = slayProfileId.isValid;
const loadingMessage = "Загружаю профиль из SlayLands. При первом запуске это может занять до минуты…";

function readSpellProgress(spell) {
  const spellId = typeof spell?.id === "string" && spellCalculator.find(spell.id)?.id;
  if (!spellId || !Number.isInteger(spell.level) || spell.level < 1 || spell.level > 20) return undefined;
  const entry = { id: spellId, level: spell.level };
  if (Array.isArray(spell.mastery) && spell.mastery.length === 6 &&
      spell.mastery.every((rank, index) => Number.isInteger(rank) && rank >= 0 && rank <= (index % 2 ? 1 : 2))) {
    entry.mastery = [...spell.mastery];
  }
  if (entry.level === 20 && /^e[1-3]$/.test(spell.evolution)) entry.evolution = spell.evolution;
  return entry;
}

function rememberProfileSpells(id, character, imported = []) {
  const key = "slaycalc-spells-v1:" + id;
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? "[]");
  } catch {
    saved = [];
  }

  const remembered = new Map();
  for (const spell of Array.isArray(saved) ? saved : []) {
    const entry = readSpellProgress(spell);
    if (entry) remembered.set(entry.id, entry);
  }
  for (const entry of imported) {
    if (!remembered.has(entry.id) || remembered.get(entry.id).level <= entry.level) {
      remembered.set(entry.id, entry);
    }
  }

  const fresh = Array.isArray(character.magic) ? character.magic : [];
  const present = new Set();
  for (const spell of fresh) {
    const spellId = spellCalculator.find(spell?.id)?.id;
    if (!spellId) continue;
    present.add(spellId);
    const entry = readSpellProgress(spell);
    if (entry) remembered.set(spellId, entry);
    else if (spell.level === 0) remembered.delete(spellId);
  }

  const records = [...remembered.values()];
  try {
    localStorage.setItem(key, JSON.stringify(records));
  } catch { /* Optional storage. */ }

  // Reuse progress only. Slot assignments always come from the new profile.
  return { ...character, magic: [...fresh, ...records
    .filter(spell => !present.has(spell.id))
    .map(spell => ({ ...spell, remembered: true }))] };
}

const snapshotForm = document.querySelector("#snapshot-import");
const snapshotText = document.querySelector("#snapshot-text");
const snapshotStatus = document.querySelector("#snapshot-status");
const snapshotFile = document.querySelector("#snapshot-file");
let pendingSnapshotFile;

function clearSnapshotImport() {
  pendingSnapshotFile = undefined;
  snapshotForm.reset();
  snapshotStatus.textContent = "";
}

document.querySelector("#snapshot-pick-file").addEventListener("click", () => snapshotFile.click());
snapshotText.addEventListener("invalid", () => {
  snapshotText.closest("details").open = true;
});
snapshotText.addEventListener("input", () => {
  pendingSnapshotFile = undefined;
  snapshotStatus.textContent = "";
});

snapshotFile.addEventListener("change", async () => {
  const file = snapshotFile.files[0];
  if (!file) return;
  snapshotFile.value = "";
  pendingSnapshotFile = file;
  snapshotStatus.textContent = "Читаю JSON-файл…";
  try {
    const limit = snapshotText.maxLength;
    // UTF-8 needs at most three bytes per UTF-16 code unit. Allow a UTF-8 BOM.
    if (file.size > limit * 3 + 3) throw new RangeError();
    const text = await file.text();
    if (pendingSnapshotFile !== file) return;
    if (text.length > limit) throw new RangeError();
    if (!text.trim()) {
      snapshotStatus.textContent = "Выбранный JSON-файл пуст.";
      return;
    }
    snapshotText.value = text;
    snapshotStatus.textContent = "Файл прочитан. Нажми «Добавить в калькулятор».";
  } catch (error) {
    if (pendingSnapshotFile !== file) return;
    snapshotStatus.textContent = error instanceof RangeError ?
      "JSON-файл слишком большой для импорта." : "Не удалось прочитать выбранный JSON-файл.";
  } finally {
    if (pendingSnapshotFile === file) pendingSnapshotFile = undefined;
  }
});

function readProfileSnapshot(text, activeId, exportedId) {
  const value = JSON.parse(text);
  const original = value?._export ?? value;
  const character = value?.character ?? value;
  const snapshotId = String(value?._userId ?? original?.user?.id ?? "");
  if (!character?.combat || typeof character.combat !== "object" || !Array.isArray(character.magic) || !isStoredProfileId(snapshotId)) {
    throw new Error("Не удалось прочитать снимок профиля SlayStats.");
  }
  if (snapshotId !== activeId && snapshotId !== String(exportedId ?? "")) {
    throw new Error("Игровой ID в снимке не совпадает с открытым профилем.");
  }
  const spells = character.magic.slice(0, 500).flatMap(spell => {
    if (!spell || (typeof spell.level !== "number" && typeof spell.level !== "string")) return [];
    const mastery = Array.isArray(spell.mastery) ? spell.mastery.slice(0, 6).map(rank =>
      typeof rank === "number" || (typeof rank === "string" && rank.trim()) ? Number(rank) : NaN) : undefined;
    const entry = readSpellProgress({ ...spell, level: Number(spell.level), mastery });
    return entry ? [entry] : [];
  });
  const inventory = character.inventory ?? original?.character?.inventory ?? original?.inventory;
  const items = inventoryView.readSnapshotItems(inventory);
  if (!items.length && !spells.length) throw new Error("В снимке нет подходящих вещей или изученных навыков.");
  return { items, spells };
}

snapshotForm.addEventListener("submit", event => {
  event.preventDefault();
  if (!overviewProfile || activeLookup || pendingSnapshotFile) return;
  const { id, data } = overviewProfile;
  let imported;
  try {
    imported = readProfileSnapshot(snapshotText.value, id, data.user?.id);
  } catch (error) {
    snapshotStatus.textContent = error instanceof SyntaxError ? "Не удалось прочитать снимок профиля SlayStats." : error.message;
    return;
  }

  const source = data.character;
  const character = rememberProfileSpells(id, {
    ...source, magic: (source.magic ?? []).filter(spell => !spell?.remembered),
  }, [...(source.magic ?? []).filter(spell => spell?.remembered), ...imported.spells]);
  const selectedMode = mode.value;
  const updated = { ...data, character };
  renderProfile(updated, id, imported.items);
  overviewProfile = { ...overviewProfile, data: updated };
  mode.value = selectedMode;
  compactSelects.refresh(mode);
  renderSpells();
  snapshotText.value = "";
  snapshotStatus.textContent = "Данные из снимка добавлены. Вещи доступны в примерке, навыки — в списке изученных.";
});

async function fetchProfile(id, controller) {
  const timeout = setTimeout(() => controller.abort(), 75000);
  try {
    const response = await fetch("https://slaycalc-api-test.onrender.com/profile/" + encodeURIComponent(id), {
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok) throw new Error(lookupError(response.status));
    const data = await response.json();
    if (!data?.character || !Object.values(data.character.combat ?? {}).some(Number.isFinite)) {
      throw new Error("В профиле нет боевых показателей SlayLands.");
    }
    if (controller.signal.aborted) throw new DOMException("Profile request aborted", "AbortError");
    return { ...data, character: rememberProfileSpells(id, data.character) };
  } finally {
    clearTimeout(timeout);
  }
}

function loadError(error) {
  if (error.name === "AbortError") return "SlayLands долго отвечает. Попробуй ещё раз.";
  if (error instanceof TypeError || error instanceof SyntaxError) return "Не удалось получить профиль из SlayLands.";
  return error.message;
}

function telegramProfileStorage(method, value) {
  return new Promise(resolve => {
    const storage = window.Telegram?.WebApp?.CloudStorage;
    if (!storage?.[method]) {
      resolve(undefined);
      return;
    }
    const timeout = setTimeout(() => resolve(undefined), 1800);
    const done = (error, result) => {
      clearTimeout(timeout);
      resolve(error ? undefined : result);
    };
    try {
      if (method === "getItem") storage.getItem(telegramCloudProfileKey, done);
      else storage.setItem(telegramCloudProfileKey, value, done);
    } catch {
      done(true);
    }
  });
}

function localTelegramPreference(value) {
  try {
    localStorage.setItem(telegramProfileKey(), value);
    return true;
  } catch {
    return false;
  }
}

function setTelegramPreference(value) {
  savedTelegramProfile = isStoredProfileId(value) ? value : undefined;
  const local = localTelegramPreference(value);
  return telegramProfileStorage("setItem", value).then(synced => local || synced === true);
}

function shouldResetTelegramProfile(id) {
  return Boolean(savedTelegramProfile && (id === savedTelegramProfile || id === telegramProfileId));
}

function renderProfileLaunchAction() {
  const id = overviewProfile?.id;
  profileLaunchActions.hidden = !id;
  profileLaunchSave.textContent = shouldResetTelegramProfile(id) ? "Вернуть вход по Telegram" : "Запомнить для входа";
}

profileLaunchSave.addEventListener("click", async () => {
  const id = overviewProfile?.id;
  if (!id) return;
  const version = ++profilePreferenceVersion;
  const reset = shouldResetTelegramProfile(id);
  if (telegramProfileId) {
    profileLaunchSave.disabled = true;
    const saved = await setTelegramPreference(reset ? defaultTelegramProfile : id);
    profileLaunchSave.disabled = false;
    if (version !== profilePreferenceVersion) return;
    if (!saved) {
      showStatus("Не удалось сохранить ID на этом устройстве.", true);
      return;
    }
  } else {
    try {
      localStorage.setItem(localProfileKey(), id);
    } catch {
      showStatus("Не удалось сохранить ID на этом устройстве.", true);
      return;
    }
  }
  showStatus(reset ? "При следующем входе загрузится профиль по ID Telegram." :
    "При следующем входе загрузится профиль " + id + ".");
  renderProfileLaunchAction();
});

async function loadOverviewProfile(playerId) {
  const version = beginLoad();
  playerId = slayProfileId.normalize(playerId);
  if (!isStoredProfileId(playerId)) {
    showLoadError("Введи корректный игровой ID или ссылку на профиль SlayLands.");
    return;
  }
  playerIdInput.value = playerId;
  showStatus(loadingMessage);
  const controller = new AbortController();
  activeLookup = controller;
  try {
    const data = await fetchProfile(playerId, controller);
    if (version !== lookupVersion) return;
    renderProfile(data, playerId);
    overviewProfile = { id: playerId, data, loadedAt: Date.now() };
    renderProfileLaunchAction();
    if (!telegramLaunch) {
      try { localStorage.setItem(lastProfileKey, playerId); } catch { /* Optional storage. */ }
    }
    showStatus("Профиль загружен из SlayLands.");
  } catch (error) {
    if (version === lookupVersion) showLoadError(loadError(error));
  } finally {
    if (activeLookup === controller) activeLookup = undefined;
  }
}

playerIdInput.addEventListener("input", () => { profileIdEdited = true; });
lookup.addEventListener("submit", event => {
  event.preventDefault();
  loadOverviewProfile(playerIdInput.value.trim());
});

const arenaEntries = new Map();
const arenaAdviceUnavailable = "Автоматический подбор против этого профиля выключен.";

const arenaTacticInputs = ["arena-first-tactic", "arena-second-tactic"].map(id => document.getElementById(id));
let arenaVersion = 0;

function arenaSelect(title, options) {
  const label = makeElement("label", title);
  const select = document.createElement("select");
  for (const [value, text] of options) select.add(new Option(text, value));
  label.append(select);
  compactSelects.enhance(select);
  return { label, select };
}

const arenaHero = document.querySelector("#arena-hero");
const arenaEditor = document.querySelector("#arena-editor");
const arenaCount = document.querySelector("#arena-count");
const arenaShieldDelay = document.querySelector("#arena-shield-delay");
let arenaSeedOffset = 0;
let arenaHeroChoice;

const arenaTabs = [...document.querySelectorAll(".arena-tabs [role=tab]")];
function showArenaPane(active, focus = false) {
  arenaTabs.forEach(tab => {
    const selected = tab === active;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden = !selected;
  });
  if (focus) active.focus();
}
for (const [index, tab] of arenaTabs.entries()) {
  tab.addEventListener("click", () => showArenaPane(tab));
  tab.addEventListener("keydown", event => {
    const last = arenaTabs.length - 1;
    const target = { ArrowLeft: (index + last) % arenaTabs.length,
      ArrowRight: (index + 1) % arenaTabs.length, Home: 0, End: last }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    showArenaPane(arenaTabs[target], true);
  });
}

function arenaDetailTable(entries, rows) {
  const table = makeElement("table", "", "arena-score arena-detail");
  const header = table.createTHead().insertRow();
  for (const title of ["Параметр", ...entries.map(entry => entry.name)]) {
    const cell = makeElement("th", title);
    cell.scope = "col";
    header.append(cell);
  }
  const body = table.createTBody();
  for (const [label, ...values] of rows) {
    const row = body.insertRow();
    const cell = makeElement("th", label);
    cell.scope = "row";
    row.append(cell, ...values.map(value => makeElement("td", value)));
  }
  return table;
}

function renderArenaProfiles(entries, builds, hero) {
  const keys = ["attack", "damage", "magicPower", "defense", "mres", "aps", "armorPenetration", "hitRating",
    "dodgeRating", "crushing", "criticalResistance", "absorptionRatio", "doubleStrikeChance", "stunChance",
    "lifeStealRatio", "healthPerSecond", "manaPerSecond", "cooldownReduction", "moveSpeedMultiplier", "attackRangeMultiplier"];
  const rows = keys.filter(key => entries.some(({ character }) => Number.isFinite(character.combat?.[key]))).map(key =>
    [stats[key] ?? additionalStats[key], ...entries.map(({ character }) => {
      const value = character.combat?.[key];
      if (!Number.isFinite(value)) return "—";
      return percentageStats.has(key) ? percent.format(value) : (key.endsWith("Multiplier") ? "×" : "") + number.format(value);
    })]);
  const slots = Array.from({ length: 10 }, (_, index) => {
    const slot = index + 1;
    return ["Слот " + slot, ...builds.map(({ skills }) => {
      const spell = skills.find(item => item.slot === slot);
      return spell ? spellTitle(spell) + " · ур. " + spell.level : "—";
    })];
  });
  document.getElementById("arena-profile-stats").replaceChildren(arenaDetailTable(entries, rows));
  document.getElementById("arena-loadouts").replaceChildren(arenaDetailTable(entries, slots));
  document.getElementById("arena-build-name").textContent = "Примерка · " + entries[hero].name;
}

function renderLoadoutEditor(container, entry, modeKey, onChange) {
  const identity = item => spellCalculator.find(item.id)?.id;
  const fromGame = Array.isArray(entry.character.magic) ? entry.character.magic : [];
  const magic = entry.trial ?? fromGame;
  const byId = new Map(magic.filter(item => item.level > 0 && identity(item)).map(item => [identity(item), item]));
  const known = new Map(fromGame.filter(item => item.level > 0).map(item => [identity(item), item]));
  const equippedAt = slot => magic.find(item => item[modeKey] === slot);
  const position = arenaSelect("Слот", Array.from({ length: 10 }, (_, index) => {
    const slot = index + 1;
    const equipped = equippedAt(slot);
    return [String(slot), slot + " · " + (equipped ? spellTitle(equipped) + " (ур. " + equipped.level + ")" : "Пусто")];
  }));
  const replacement = arenaSelect("Заклинание на замену", [["", "Пусто"], ...[...spellCatalog]
    .sort((a, b) => Number(known.has(b.id)) - Number(known.has(a.id)) || a.name.localeCompare(b.name, "ru"))
    .map(({ id, name }) => [id, name + " · " + spellCalculator.source(known.get(id)) + (known.has(id) ? " · ур. " + known.get(id).level : "")])]);
  const levelLabel = makeElement("label", "Уровень для примерки");
  const level = document.createElement("input");
  level.type = "number";
  level.min = "1";
  level.max = "20";
  level.step = "1";
  level.required = true;
  levelLabel.append(level);
  const apply = makeElement("button", "Примерить и сравнить", "primary");
  apply.type = "button";
  const reset = makeElement("button", "Вернуть сборку из игры", "secondary");
  reset.type = "button";
  reset.disabled = !entry.trial;
  const currentSlot = () => Number(position.select.value);
  position.select.value = String(entry.trialSlot ?? 1);
  compactSelects.refresh(position.select);
  function updateLevel() {
    const value = replacement.select.value;
    levelLabel.hidden = !value;
    level.min = String(fromGame.find(item => identity(item) === value)?.level || 1);
    level.value = String(byId.get(value)?.level ?? 1);
    updateAction();
  }
  function updateAction() {
    const current = equippedAt(currentSlot());
    apply.disabled = (identity(current ?? {}) ?? "") === replacement.select.value &&
      (levelLabel.hidden || level.valueAsNumber === current?.level);
  }
  function showEquipped() {
    replacement.select.value = identity(equippedAt(currentSlot()) ?? {}) ?? "";
    compactSelects.refresh(replacement.select);
    updateLevel();
  }
  showEquipped();
  position.select.addEventListener("change", showEquipped);
  replacement.select.addEventListener("change", updateLevel);
  level.addEventListener("input", updateAction);
  apply.addEventListener("click", () => {
    if (!levelLabel.hidden && !level.reportValidity()) return;
    const slot = currentSlot();
    const old = equippedAt(slot);
    const id = replacement.select.value;
    const next = byId.get(id);
    const nextLevel = levelLabel.hidden ? next?.level : level.valueAsNumber;
    entry.trial = magic.filter(item => !id || identity(item) !== id || item === next).map(item => {
      if (item === next) return { ...item, level: nextLevel, [modeKey]: slot };
      if (item === old) return { ...item, [modeKey]: next?.[modeKey] ?? 0 };
      return item;
    });
    if (id && !next) entry.trial.push({ id, level: nextLevel, [modeKey]: slot });
    entry.trialSlot = slot;
    onChange(true);
  });
  reset.addEventListener("click", () => {
    entry.trial = undefined;
    onChange(false);
  });
  const fields = makeElement("div", "", "catalog-fields loadout-trial-fields");
  fields.append(position.label, replacement.label, levelLabel);
  const actions = makeElement("div", "", "catalog-actions");
  actions.append(apply, reset);
  container.replaceChildren(fields, actions);
}

function renderArenaEditor(entry) {
  renderLoadoutEditor(arenaEditor, entry, "pvpSlot", applied => {
    if (applied) showArenaPane(arenaTabs[0]);
    renderArenaComparison();
  });
}

const homeTrialEntries = new Map();
const homeTrialCompare = document.querySelector("#home-trial-all");
const homeTrialCurrent = document.querySelector("#home-trial-current");
const homeTrialReset = document.querySelector("#home-trial-reset");
const homeTrialCount = document.querySelector("#home-trial-count");
const homeTrialSlots = document.querySelector("#home-trial-slots");
const homeTrialAdvice = document.querySelector("#home-trial-advice");
const homeTrialTips = document.querySelector("#home-trial-tips");
let suggestHomeTrial;
const homeTrialResults = document.querySelector("#home-trial-results");
const homeTrialStatus = document.querySelector("#home-trial-status");
let homeTrialVersion = 0;

function profileMagicForMode(character, key) {
  return key === clanChampions.mode ? clanChampions.profilePreset(character) : (character.magic ?? []).filter(spell => typeof spell?.id === "string");
}

function renderHomeTrial() {
  const key = mode.value;
  let entry = homeTrialEntries.get(key);
  if (!entry || entry.profile !== combatCharacter) {
    entry = { profile: combatCharacter, character: { ...combatCharacter, magic: profileMagicForMode(combatCharacter, key) } };
    homeTrialEntries.set(key, entry);
  }
  const identity = item => item && battleFormulas.normalize(item).id;
  const original = entry.character.magic;
  const learned = new Map(original.filter(item => item.level > 0).map(item => [identity(item), item]));
  const before = new Map(assignedTo(original, key).map(item => [item[key], item]));
  const options = [["", "Пусто"], ...[...spellCatalog]
    .sort((a, b) => Number(learned.has(b.id)) - Number(learned.has(a.id)) || a.name.localeCompare(b.name, "ru"))
    .map(({ id, name }) => [id, name + " · " + spellCalculator.source(learned.get(id))])];
  for (const [id, item] of learned) {
    if (!spellCalculator.find(id)) options.push([id, spellTitle(item) + " · из профиля"]);
  }
  const rows = Array.from({ length: 10 }, (_, index) => {
    const slot = index + 1;
    const { label, select } = arenaSelect(String(slot), options);
    select.dataset.trialSpells = "";
    label.querySelector(".compact-select").setAttribute("aria-label", "Заклинание в слоте " + slot);
    const level = document.createElement("input");
    level.type = "number";
    level.min = "1";
    level.max = "20";
    level.step = "1";
    level.required = true;
    level.inputMode = "numeric";
    level.setAttribute("aria-label", "Уровень заклинания в слоте " + slot);
    const originalName = makeElement("small", "", "home-trial-original");
    const row = makeElement("div", "", "home-trial-row");
    row.append(label, level, originalName);
    select.addEventListener("change", () => {
      const current = entry.trial ?? original;
      const selected = current.find(item => identity(item) === select.value && item.level > 0);
      if (selected && isAssigned(selected, key) && selected[key] !== slot) {
        refresh(false);
        return;
      }
      entry.trial = current.filter(item => !select.value || identity(item) !== select.value || item === selected).map(item => {
        if (item === selected) return { ...item, [key]: slot };
        return item[key] === slot ? { ...item, [key]: 0 } : item;
      });
      if (select.value && !selected) entry.trial.push({ id: select.value, level: 1, [key]: slot });
      refresh();
    });
    level.addEventListener("change", () => {
      if (!level.reportValidity()) {
        refresh(false);
        return;
      }
      entry.trial = (entry.trial ?? original).map(item => item[key] === slot ? { ...item, level: level.valueAsNumber } : item);
      refresh();
    });
    return { slot, row, select, level, originalName };
  });

  function refresh(clearResults = true) {
    const equipped = new Map(assignedTo(entry.trial ?? original, key).map(item => [item[key], item]));
    const owners = new Map([...equipped].map(([slot, item]) => [identity(item), slot]));
    let changes = 0;
    for (const { slot, row, select, level, originalName } of rows) {
      const item = equipped.get(slot);
      const old = before.get(slot);
      const beforeMastery = old && battleFormulas.normalize(old);
      const afterMastery = item && battleFormulas.normalize(item);
      const masteryChanged = beforeMastery && afterMastery && (beforeMastery.evolution !== afterMastery.evolution ||
        beforeMastery.ranks.some((rank, index) => rank !== afterMastery.ranks[index]));
      const changed = identity(item) !== identity(old) || item?.level !== old?.level || Boolean(masteryChanged);
      changes += Number(changed);
      row.dataset.changed = String(changed);
      originalName.hidden = !changed;
      originalName.textContent = identity(item) === identity(old) && masteryChanged ? "Изменены ветки или эволюция"
        : old ? "В игре · " + spellTitle(old) + " · ур. " + old.level : "В игре · пусто";
      select.value = identity(item) ?? "";
      for (const [index, option] of [...select.options].entries()) {
        const owner = owners.get(option.value);
        option.toggleAttribute("data-trial-equipped", owner !== undefined);
        option.disabled = owner !== undefined && owner !== slot;
        const text = options[index][1] + (option.disabled ? " · слот " + owner : "");
        if (option.text !== text) option.text = text;
      }
      compactSelects.refresh(select);
      level.disabled = !item;
      level.min = String(learned.get(identity(item))?.level ?? 1);
      level.value = item?.level ?? "";
    }
    homeTrialCompare.disabled = homeTrialCurrent.disabled = homeTrialReset.disabled = changes === 0;
    homeTrialCount.textContent = changes ? modes[key] + " · изменено слотов " + changes : modes[key];
    if (clearResults) {
      clearHomeTrialComparison();
      spellCalculator.setHomeLoadout([...equipped.values()], key);
    }
  }

  homeTrialSlots.replaceChildren(...rows.map(({ row }) => row));
  refresh();
}

document.querySelector("#home-mastery-spell").addEventListener("home-mastery-apply", ({ detail }) => {
  const key = mode.value;
  const entry = homeTrialEntries.get(key);
  if (!entry || entry.profile !== combatCharacter) return;
  const magic = entry.trial ?? entry.character.magic;
  const spell = magic.find(item => isAssigned(item, key) && battleFormulas.normalize(item).id === detail.id);
  if (!spell || spell.level !== detail.level) return;
  entry.trial = magic.map(item => item === spell ? { ...spell, mastery: detail.mastery, evolution: detail.evolution } : item);
  renderHomeTrial();
  homeTrialStatus.textContent = "Ветки добавлены в примерку.";
  document.querySelector("#home-mastery-context").textContent += " · применено к примерке";
});

homeTrialReset.addEventListener("click", () => {
  const entry = homeTrialEntries.get(mode.value);
  if (entry) entry.trial = undefined;
  renderHomeTrial();
});

function clearHomeTrialComparison(message = "") {
  const hasComparison = homeTrialResults.childElementCount > 0 || slayLanguage.originalText(homeTrialStatus).includes("Сравниваю");
  homeTrialVersion++;
  homeTrialResults.replaceChildren();
  homeTrialStatus.textContent = hasComparison ? message : "";
  clearHomeTrialAdvice();
}

function invalidateScenarioComparisons() {
  clearHomeTrialComparison("Условия изменились. Сравни сборки ещё раз.");
  spellCalculator.resetBattlePreview();
}

function clearHomeTrialAdvice() {
  suggestHomeTrial = undefined;
  homeTrialAdvice.hidden = true;
  homeTrialAdvice.disabled = true;
  homeTrialTips.replaceChildren();
}

homeTrialAdvice.addEventListener("click", async () => {
  const suggest = suggestHomeTrial;
  if (!suggest) return;
  const version = homeTrialVersion;
  const isCurrent = () => version === homeTrialVersion && suggest === suggestHomeTrial;
  homeTrialAdvice.disabled = true;
  homeTrialTips.replaceChildren(makeElement("p", "Проверяю варианты для примерки…"));
  await new Promise(resolve => setTimeout(resolve, 0));
  try {
    const tips = isCurrent() && await suggest(isCurrent);
    if (!isCurrent()) return;
    homeTrialTips.replaceChildren(...(tips.length ? tips : ["В этой проверке улучшений для примерки не нашлось."])
      .map(tip => makeElement("p", tip)));
  } catch (error) {
    console.error(error);
    if (isCurrent()) homeTrialTips.replaceChildren(makeElement("p", "Подбор прервался. Попробуй ещё раз."));
  } finally {
    if (isCurrent()) homeTrialAdvice.disabled = false;
  }
});

async function compareHomeTrial(all) {
  if (analysisOutput.hidden) {
    homeTrialStatus.textContent = "Сначала примени новые параметры в «Разборе сборки».";
    return;
  }
  const key = mode.value;
  const entry = homeTrialEntries.get(key);
  if (!entry?.trial || entry.profile !== combatCharacter) return;
  const version = ++homeTrialVersion;
  const draft = entry.trial;
  const character = entry.profile;
  const previewSlots = new Map(assignedTo(draft, key).map(spell => [battleFormulas.normalize(spell).id, spell]));
  const keys = all ? Object.keys(modes) : [key];
  const wave = ["slot", "bossSlot"].includes(key) && waveInput.validity.valid ? waveInput.valueAsNumber : undefined;
  homeTrialResults.replaceChildren();
  clearHomeTrialAdvice();
  homeTrialStatus.textContent = "Сравниваю игровую сборку и примерку…";
  try {
    for (const comparisonMode of keys) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (version !== homeTrialVersion || character !== combatCharacter) return;
      const before = profileMagicForMode(character, comparisonMode);
      const after = comparisonMode === key ? draft : copyTrialToMode(before, previewSlots, key, comparisonMode);
      const { title, message, suggest } = compareConfiguredLoadouts(character, comparisonMode, before, after, {
        wave: comparisonMode === key ? wave : undefined, targets: groupSize,
      });
      if (comparisonMode === key && suggest) {
        suggestHomeTrial = suggest;
        homeTrialAdvice.hidden = false;
        homeTrialAdvice.disabled = false;
      }
      const row = makeElement("li", "");
      row.append(makeElement("strong", title), makeElement("div", message));
      homeTrialResults.append(row);
    }
    homeTrialStatus.textContent = all ? "Примерка слотов из режима «" + modes[key] + "» сверена с игровой сборкой каждого режима."
      : modes[key] + " · в игре → примерка";
  } catch (error) {
    console.error(error);
    if (version === homeTrialVersion) homeTrialStatus.textContent = "Сравнение прервалось. Попробуй ещё раз.";
  }
}

function copyTrialToMode(original, previewSlots, from, to) {
  const candidates = new Map(previewSlots);
  const updated = original.map(spell => {
    const id = battleFormulas.normalize(spell).id;
    const trial = candidates.get(id);
    if (trial) {
      candidates.delete(id);
      return { ...spell, ...trial, [to]: trial[from] };
    }
    return isAssigned(spell, to) ? { ...spell, [to]: 0 } : spell;
  });
  return updated.concat([...candidates.values()].map(spell => ({ ...spell, [to]: spell[from] })));
}

homeTrialCompare.addEventListener("click", () => compareHomeTrial(true));
homeTrialCurrent.addEventListener("click", () => compareHomeTrial(false));

function arenaComparisonTable(samples, original, hero) {
  const table = makeElement("table", "", "arena-score");
  const header = table.createTHead().insertRow();
  for (const title of ["Тактика игроков", "Победы", "Поражения", "Ничьи"]) {
    const cell = makeElement("th", title);
    cell.scope = "col";
    header.append(cell);
  }
  const tally = (value, count) => value + " / " + count +
    (value > 0 && value < count ? " · " + percent.format(value / count) : "");
  const body = table.createTBody();
  for (const [index, sample] of samples.entries()) {
    const row = body.insertRow();
    const label = makeElement("th", "");
    label.scope = "row";
    sample.tactics.forEach((value, side) => label.append(makeElement("div", (side === hero ? "Ты" : "Соперник") +
      " · " + battleFormulas.arenaTactics[value])));
    row.append(label);
    const values = item => [item.wins[hero], item.wins[1 - hero], item.count - item.wins[0] - item.wins[1]];
    values(sample).forEach((value, column) => {
      const cell = makeElement("td", tally(value, sample.count));
      if (original) cell.append(makeElement("small", "Было " + values(original[index])[column], "arena-before"));
      row.append(cell);
    });
  }
  return table;
}

function renderArenaJournal(replay, entries, duel) {
  const journal = makeElement("details", "", "fold");
  journal.append(makeElement("summary", "Первые 10 секунд и решающий удар"));
  const distance = duel.closeAt === undefined ? "За бой оба игрока не оказались одновременно в радиусе обычной атаки."
    : duel.closeAt === 0 ? "Оба игрока начали бой в радиусе обычной атаки."
    : "Оба игрока вошли в радиус обычной атаки на " + number.format(duel.closeAt) + " с.";
  journal.append(makeElement("p", distance, "analysis-note"));
  const list = makeElement("ul", "", "arena-journal");
  const events = duel.sides.flatMap((side, index) => side.journal.map(event => ({ ...event, index })))
    .sort((a, b) => a.time - b.time);
  for (const event of events) {
    const title = event.skill ? spellTitle({ id: event.skill }) : event.effects ?? "Ответный урон";
    const text = event.type === "cast" ? "применяет «" + title + "»"
      : event.type === "miss" ? "«" + title + "» промахивается"
      : event.type === "mana" ? "«" + title + "» ждёт ману"
      : [title, event.crit ? "крит" : "", event.damage ? "−" + compactNumber.format(event.damage) + " HP" : "",
        event.blocked ? "щит поглотил " + compactNumber.format(event.blocked) : "",
        event.stun ? "Оглушение · " + number.format(event.stun) + " с" : "",
        event.fatal ? "решающий удар" : "", event.noShield ? "цель без щита" : ""].filter(Boolean).join(" · ");
    const line = number.format(event.time) + " с · " + entries[event.index].name + " · " + text;
    if (event.fatal) journal.append(makeElement("p", line, "analysis-note"));
    else list.append(makeElement("li", line));
  }
  journal.append(list);
  replay.append(journal);
}

function renderArenaSeries(panel, entries, drafts, builds, samples, original, version, hero) {
  const cases = [];
  for (const sample of samples) {
    for (const index of [1 - hero, hero, 2]) {
      const seed = sample.examples[index];
      if (seed === null) continue;
      const outcome = index === 2 ? "Ничья" : "Победа · " + entries[index].name;
      cases.push({ seed, tactics: sample.tactics, shieldDelays: sample.shieldDelays,
        priority: index === 1 - hero ? 0 : 2, label: outcome + " · " + sample.tactics.map(tactic => battleFormulas.arenaTactics[tactic]).join(" / ") });
    }
    const worst = sample.worst[hero];
    if (sample.examples[1 - hero] === null && worst !== null && worst !== sample.examples[hero]) {
      cases.push({ seed: worst, tactics: sample.tactics, shieldDelays: sample.shieldDelays, priority: 1, label: "Самый низкий HP · " +
        sample.tactics.map(tactic => battleFormulas.arenaTactics[tactic]).join(" / ") });
    }
  }
  cases.sort((first, second) => first.priority - second.priority);
  const examples = arenaSelect("Пример боя в модели", cases.map(({ label }, index) => [String(index), label]));
  const example = makeElement("div", "", "arena-example");
  const renderExample = () => {
    const { seed, tactics, shieldDelays } = cases[Number(examples.select.value)];
    renderArenaDuel(example, battleFormulas.arenaFight(builds, { seed, tactics, shieldDelays }), entries);
  };
  examples.select.addEventListener("change", renderExample);
  const block = makeElement("div", "", "panel");
  const button = makeElement("button", "Подобрать для " + entries[hero].name, "secondary");
  button.type = "button";
  const output = makeElement("div", "", "arena-tips");
  output.setAttribute("role", "status");
  button.addEventListener("click", async () => {
    button.disabled = true;
    output.textContent = "Проверяю замены, порядок и уровни…";
    try {
      const options = await buildAdvice.arenaAdvice(drafts, samples, hero, () => arenaVersion === version);
      if (arenaVersion !== version) return;
      const cards = options.map(({ action, metrics, spells, improved }) => {
        const card = makeElement("div", "", "arena-tip");
        const apply = makeElement("button", "Примерить", "secondary");
        apply.type = "button";
        apply.addEventListener("click", () => {
          entries[hero].trial = spells;
          showArenaPane(arenaTabs[0]);
          renderArenaComparison();
        });
        const indicators = makeElement("dl", "", "arena-advice-metrics");
        for (const [label, value] of metrics) {
          const metric = makeElement("div", "", "metric");
          metric.append(makeElement("dt", label), makeElement("dd", value));
          indicators.append(metric);
        }
        card.append(makeElement("h4", (improved ? "" : "Для сравнения · ") + action), indicators, apply);
        return card;
      });
      const note = options.some(option => option.improved)
        ? "При равных победах подбор сравнивает запас здоровья, опасные моменты и ожидание маны."
        : "В этой серии варианты ниже не улучшили сборку. Их можно примерить и проверить в других условиях.";
      output.replaceChildren(makeElement("p", cards.length ? note : "У этого героя пока нет вариантов для сравнения."), ...cards);
    } catch (error) {
      console.error(error);
      output.textContent = "Не удалось закончить сравнение. Попробуй снова.";
      button.disabled = false;
    }
  });
  if (buildAdvice.arenaAdviceAvailable(entries, hero)) block.append(button, output);
  else block.append(makeElement("p", arenaAdviceUnavailable, "analysis-note"));

  const total = samples.reduce((sum, sample) => sum + sample.count, 0);
  const sum = key => samples.reduce((value, sample) => value + sample[key][hero], 0);
  const losses = samples.reduce((value, sample) => value + sample.wins[1 - hero], 0);
  const lossText = losses
    ? "Поражения в серии — " + losses + " из " + total + (total > 1 ? " (" + percent.format(losses / total) + "). " : ". ")
    : "Поражения в серии — 0 из " + total + ". По этой серии нельзя определить шанс проигрыша в игре. ";
  const shieldText = sum("shieldDeaths") > 0
    ? "Поражений со смертельным ударом при отсутствии щита: " + sum("shieldDeaths") + ". " : "";
  const summary = makeElement("p", lossText + shieldText + "Побед, в которых HP опускалось до 20 % или ниже: " +
    sum("closeWins") + ".", "analysis-note");
  const delay = samples[0].shieldDelays?.[hero] ?? 0;
  const note = makeElement("p", "Боёв на сочетание тактик — " + samples[0].count + "." +
    (delay ? " Проверка с задержкой первого Магического щита на " + number.format(delay) + " с." : "") +
    (original ? " «Было» показывает результаты с твоей сборкой из игры." : ""), "analysis-note");
  const tacticNotes = [];
  if (new Set(samples.map(sample => sample.tactics[hero])).size > 1) {
    const ranked = Object.keys(battleFormulas.arenaTactics).map(tactic => {
      const matchups = samples.filter(sample => sample.tactics[hero] === tactic);
      return { tactic, minimum: Math.min(...matchups.map(sample => sample.wins[hero])),
        total: matchups.reduce((sum, sample) => sum + sample.wins[hero], 0) };
    }).sort((a, b) => b.minimum - a.minimum || b.total - a.total);
    const [best, next] = ranked;
    if (best.minimum > next.minimum || best.total > next.total) {
      tacticNotes.push(makeElement("p", "У тебя в этой серии лучше работает «" +
        battleFormulas.arenaTactics[best.tactic] + "». В самом трудном сочетании " + best.minimum +
        " побед из " + samples[0].count + ".", "analysis-note"));
    }
  }
  document.getElementById("arena-recommendations").replaceChildren(block);
  const detail = makeElement("details", "", "fold arena-example-details");
  detail.append(makeElement("summary", "Разбор отдельного боя"), examples.label, example);
  const heading = makeElement("h3", "Результат серии");
  panel.replaceChildren(heading, summary, arenaComparisonTable(samples, original, hero), note, ...tacticNotes, detail);
  renderExample();
}

function renderArenaDuel(panel, duel, entries) {
  if (!duel) {
    panel.replaceChildren(makeElement("p", "В профилях не хватает боевых характеристик для расчёта."));
    return;
  }
  const time = number.format(duel.duration) + " с";
  const winner = duel.winner === null ? "Ничья" : "Победа · " + entries[duel.winner].name;
  const heading = makeElement("h3", winner + " · " + time);
  const table = document.createElement("table");
  table.className = "arena-score";
  const header = table.createTHead().insertRow();
  for (const label of ["Параметр", ...entries.map(entry => entry.name)]) {
    const cell = makeElement("th", label);
    cell.scope = "col";
    header.append(cell);
  }
  const body = table.createTBody();
  for (const [label, value] of [
    ["HP в конце", side => compactNumber.format(side.hp) + " (" + percent.format(side.hp / side.maxHp) + ")"],
    ["Минимум HP", side => percent.format(side.lowestHp)],
    ["Урон по HP", side => compactNumber.format(side.damage)],
    ["Поглощено щитом", side => compactNumber.format(side.shield)],
    ["Восстановлено HP", side => compactNumber.format(side.healed)],
    ["Потрачено маны", side => compactNumber.format(side.spent)],
    ["Минимум маны", side => compactNumber.format(side.minMana)],
    ["Первым ждало ману", side => side.firstDelay ? spellTitle({ id: side.firstDelay.skill }) + " · " +
      number.format(side.firstDelay.time) + " с" : "Задержек не было"],
  ]) {
    const row = body.insertRow();
    const labelCell = makeElement("th", label);
    labelCell.scope = "row";
    row.append(labelCell, ...duel.sides.map(side => makeElement("td", value(side))));
  }

  const scrubber = document.createElement("input");
  scrubber.type = "range";
  scrubber.min = "0";
  scrubber.max = String(duel.sides[0].timeline.length - 1);
  scrubber.value = scrubber.max;
  scrubber.setAttribute("aria-label", "Время дуэли");
  const stamp = makeElement("output", "", "duel-time");
  const replay = makeElement("div", "", "duel-replay");
  const bars = entries.map(({ name }) => {
    const wrapper = makeElement("div", "", "duel-health");
    const text = makeElement("span", "");
    const bar = document.createElement("progress");
    bar.max = 1;
    bar.setAttribute("aria-label", "Доля здоровья · " + name);
    wrapper.append(text, bar);
    replay.append(wrapper);
    return { text, bar };
  });
  const update = () => {
    const index = Number(scrubber.value);
    const at = number.format(duel.sides[0].timeline[index].time) + " с";
    stamp.textContent = at;
    scrubber.setAttribute("aria-valuetext", at);
    for (const [side, { text, bar }] of bars.entries()) {
      const hp = duel.sides[side].timeline[index].hp;
      text.textContent = entries[side].name + " · " + percent.format(hp);
      bar.value = hp;
    }
  };
  scrubber.addEventListener("input", update);
  update();
  replay.append(scrubber, stamp);
  renderArenaJournal(replay, entries, duel);
  panel.replaceChildren(heading, replay, table);
}

function arenaHeroIndex(entries) {
  return Math.max(0, entries.findIndex(entry => entry.id === (arenaHeroChoice ?? overviewProfile?.id)));
}

function arenaConditions(builds, hero) {
  const count = arenaCount.valueAsNumber;
  const shieldDelays = [0, 0];
  shieldDelays[hero] = arenaShieldDelay.valueAsNumber;
  const options = { seedOffset: arenaSeedOffset, shieldDelays };
  const choices = arenaTacticInputs.map(({ value }, index) => value === "all" ? Object.keys(battleFormulas.arenaTactics)
    : [value || battleFormulas.arenaDefaultTactic(builds[index])]);
  const tacticPairs = choices[0].flatMap(first => choices[1].map(second => [first, second]));
  return { count, options, tacticPairs };
}

async function renderArenaComparison() {
  invalidateScenarioComparisons();
  const version = ++arenaVersion;
  const panel = document.querySelector("#arena-analysis");
  const results = document.querySelector("#arena-matches");
  const duel = document.querySelector("#arena-duel");
  const entries = ["fighter-one", "fighter-two"].map(id => arenaEntries.get(id));
  panel.hidden = !entries.every(Boolean);
  results.replaceChildren();
  duel.replaceChildren();
  document.getElementById("arena-recommendations").replaceChildren();
  if (panel.hidden) return;
  if (!arenaCount.validity.valid || !arenaShieldDelay.validity.valid) {
    duel.append(makeElement("p", "Укажи от 1 до 96 боёв и задержку щита от 0 до 5 с."));
    return;
  }
  duel.append(makeElement("p", "Рассчитываю серию боёв…"));
  const mode = "pvpSlot";
  const hero = arenaHeroIndex(entries);
  const selected = entries[hero];
  if (arenaHero.options.length !== entries.length || entries.some(({ id, name }, index) =>
    arenaHero.options[index]?.value !== id || arenaHero.options[index]?.text !== name)) {
    arenaHero.replaceChildren(...entries.map(({ name, id }) => new Option(name, id)));
  }
  arenaHero.selectedIndex = hero;
  compactSelects.refresh(arenaHero);
  renderArenaEditor(selected);
  const drafts = entries.map((entry, index) => ({ ...entry, character: index === hero && entry.trial
    ? { ...entry.character, magic: entry.trial } : entry.character }));
  const builds = drafts.map(({ character }) => battleFormulas.loadout(character, mode));
  renderArenaProfiles(entries, builds, hero);
  const originalBuilds = selected.trial ? entries.map(({ character }) => battleFormulas.loadout(character, mode)) : null;
  const { count, options: arenaOptions, tacticPairs } = arenaConditions(originalBuilds ?? builds, hero);
  const samples = [];
  const original = originalBuilds ? [] : null;
  try {
    for (const tactics of tacticPairs) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (version !== arenaVersion) return;
      const sample = battleFormulas.arenaSample(builds, tactics, count, arenaOptions);
      if (!sample) {
        duel.replaceChildren(makeElement("p", "В профилях не хватает боевых характеристик для расчёта."));
        return;
      }
      samples.push(sample);
      if (original) original.push(battleFormulas.arenaSample(originalBuilds, tactics, count, arenaOptions));
    }
    renderArenaSeries(duel, entries, drafts, builds, samples, original, version, hero);
  } catch (error) {
    console.error(error);
    duel.replaceChildren(makeElement("p", "Серия боёв не рассчиталась. Измени тактику или перезагрузи профили."));
    return;
  }
  results.replaceChildren(...builds.map((build, index) => {
    const side = document.createElement("div");
    side.className = "spell-results";
    const target = battleFormulas.arenaTarget(builds[1 - index], build);
    const table = document.createElement("table");
    const header = table.createTHead().insertRow();
    for (const label of ["Заклинание", "Попадание", "Мана"]) {
      const cell = makeElement("th", label);
      cell.scope = "col";
      header.append(cell);
    }
    const rows = table.createTBody();
    for (const skill of build.skills) {
      const stats = battleFormulas.calculate(skill, build, target);
      if (!Number.isFinite(stats.hit)) continue;
      const row = rows.insertRow();
      const name = makeElement("th", spellTitle(skill));
      name.scope = "row";
      row.append(name, makeElement("td", compactNumber.format(stats.hit)), makeElement("td", compactNumber.format(stats.mana)));
    }
    side.append(makeElement("h3", entries[index].name), rows.rows.length ? table : makeElement("p", "Нет прямых атакующих заклинаний."));
    return side;
  }));
}

[...arenaTacticInputs, arenaCount, arenaShieldDelay].forEach(control => control.addEventListener("change", renderArenaComparison));
document.querySelector("#arena-rerun").addEventListener("click", () => {
  if (!arenaCount.reportValidity() || !arenaShieldDelay.reportValidity()) return;
  arenaSeedOffset += 96;
  renderArenaComparison();
});
arenaHero.addEventListener("change", () => {
  arenaHeroChoice = arenaHero.value;
  renderArenaComparison();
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
    arenaEntries.delete(input.id);
    renderArenaComparison();
    const id = slayProfileId.normalize(input.value);
    message.classList.toggle("error", !isStoredProfileId(id));
    if (!isStoredProfileId(id)) {
      message.textContent = "Введи корректный игровой ID или ссылку на профиль SlayLands.";
      return;
    }
    input.value = id;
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
      card.append(makeElement("h3", name), metricsList);
      arenaEntries.set(input.id, { id, profileId: data.user?.id, character, name });
      renderArenaComparison();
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
spellMode.addEventListener("change", () => {
  mode.value = spellMode.value;
  compactSelects.refresh(mode);
  renderSpells(true);
});
matrixView.addEventListener("change", () => renderMatrixView(true));
document.querySelector("#clear-profile").addEventListener("click", () => {
  beginLoad();
  profilePreferenceVersion++;
  if (telegramProfileId) {
    void setTelegramPreference(defaultTelegramProfile);
  } else {
    try { localStorage.removeItem(localProfileKey()); } catch { /* Optional storage. */ }
  }
  savedTelegramProfile = undefined;
  profile.hidden = true;
  overviewProfile = undefined;
  renderProfileLaunchAction();
  delete profile.dataset.id;
  clearSnapshotImport();
  inventoryView.setProfile();
  gearComparison.sync();
  metrics.replaceChildren();
  extraMetrics.replaceChildren();
  spells.replaceChildren();
  rotationRows.replaceChildren();
  spellMinuteRows.replaceChildren();
  spellMinuteNote.textContent = "";
  rotationOutcome.textContent = "";
  rotationMana.textContent = "";
  rotationAdvice.textContent = "";
  rotationAdvice.hidden = true;
  rotationCompensation.hidden = analysisCompensation.hidden = true;
  summary.textContent = "";
  magic = [];
  combat = {};
  championsMatch = undefined;
  championsReplay.value = "";
  combatCharacter = undefined;
  homeTrialEntries.clear();
  homeTrialVersion++;
  syncDungeonWave(undefined);
  selectedWaves.clear();
  selectedEncounters.clear();
  selectedMovement.clear();
  fightView.value = "standing";
  compactSelects.refresh(fightView);
  playerIdInput.value = "";
  showStatus("");
  spellCalculator.setProfile(magic);
  playerIdInput.focus();
});

function loadInitialProfile(id) {
  if (!isStoredProfileId(id) || profileIdEdited || lookupVersion !== 0 || playerIdInput.value) return;
  playerIdInput.value = id;
  loadOverviewProfile(id);
}

// Telegram user data only prefills the existing public profile lookup.
const launchParams = new URLSearchParams(location.hash.slice(1));
telegramLaunch = Boolean(window.Telegram?.WebApp?.initDataUnsafe?.user) ||
  launchParams.has("tgWebAppVersion") || launchParams.has("tgWebAppData");

function loadSavedLocalProfile() {
  let id;
  try { id = localStorage.getItem(localProfileKey()); } catch { /* Optional storage. */ }
  if (id) loadInitialProfile(id);
}

async function connectTelegram() {
  const app = window.Telegram?.WebApp;
  app?.ready?.();
  app?.expand?.();
  const id = app?.initDataUnsafe?.user?.id;
  if (!Number.isSafeInteger(id) || id <= 0) {
    loadSavedLocalProfile();
    return;
  }
  telegramProfileId = String(id);
  let local;
  try { local = localStorage.getItem(telegramProfileKey()); } catch { /* Optional storage. */ }
  if (isStoredProfileId(local) || local === defaultTelegramProfile) {
    // Keep existing preferences and migrate them for future launches with empty browser storage.
    savedTelegramProfile = isStoredProfileId(local) ? local : undefined;
    renderProfileLaunchAction();
    loadInitialProfile(savedTelegramProfile ?? telegramProfileId);
    const version = profilePreferenceVersion;
    const remote = await telegramProfileStorage("getItem");
    if (remote === "" && version === profilePreferenceVersion) {
      void telegramProfileStorage("setItem", local);
    }
    return;
  }
  const version = profilePreferenceVersion;
  const remote = await telegramProfileStorage("getItem");
  if (version !== profilePreferenceVersion) return;
  if (isStoredProfileId(remote) || remote === defaultTelegramProfile) {
    savedTelegramProfile = isStoredProfileId(remote) ? remote : undefined;
    localTelegramPreference(remote);
  }
  renderProfileLaunchAction();
  loadInitialProfile(savedTelegramProfile ?? telegramProfileId);
}

if (telegramLaunch) {
  if (window.Telegram?.WebApp) {
    connectTelegram();
  } else {
    const bridge = document.createElement("script");
    bridge.src = "https://telegram.org/js/telegram-web-app.js";
    bridge.addEventListener("load", connectTelegram, { once: true });
    bridge.addEventListener("error", loadSavedLocalProfile, { once: true });
    document.head.append(bridge);
  }
} else {
  loadSavedLocalProfile();
}

function describeUpgradeBattle(before, after, duration, limited = false, waveTest = false) {
  if (!before || !after) return "Для сравнения не хватает боевых данных.";
  const durationText = value => number.format(value) + " с";
  const stat = value => compactNumber.format(Math.round(value));
  const parts = [];
  if (before.outcome !== after.outcome) {
    const outcomes = waveTest ? waveTestOutcomes : fightOutcomes;
    parts.push("Исход в модели меняется с «" + outcomes[before.outcome] + "» на «" + outcomes[after.outcome] + "».");
  } else if (before.outcome && Math.abs(before.duration - after.duration) >= .1) {
    const label = after.outcome === "victory" ? (waveTest ? "Время до зачистки" : "Время до победы")
      : after.outcome === "defeat" ? "Время до гибели" : "Длительность";
    parts.push(label + " меняется с " + durationText(before.duration) + " до " + durationText(after.duration) + ".");
  }
  if (before.teamScore && after.teamScore && before.teamScore !== after.teamScore) {
    parts.push("Счёт твоей команды меняется с " + before.teamScore + " на " + after.teamScore + ".");
  }
  const metrics = [
    ["damage", limited ? "Урон в проверке" : "Нанесённый урон"],
    ["hp", "Здоровье к концу"],
    ["mana", "Минимум маны"],
    ["cleared", "Групп зачищено"],
    ["kills", "Побеждено врагов"],
    ["floors", "Этажей пройдено"],
    ["hits", "Получено ударов"],
    ["casts", "Применений выбранного заклинания"],
    ["delays", "Задержек из-за маны"],
  ];
  for (const [key, title] of metrics) {
    if (!Number.isFinite(before[key]) || !Number.isFinite(after[key]) || stat(before[key]) === stat(after[key])) continue;
    parts.push(title + " меняется с " + stat(before[key]) + " до " + stat(after[key]) + ".");
  }
  const prefix = limited ? "Проверка урона и маны за " + durationText(duration) + " без ответных ударов. " : "";
  if (before.casts === 0 && after.casts === 0) {
    parts.push("Заклинание ни разу не сработало в обоих прогонах.");
  }
  if (before.delays === 0 && after.delays === 0 &&
      (after.floors < before.floors || after.hp < before.hp || (before.outcome === "survived" && after.outcome === "defeat"))) {
    parts.push("В обоих прогонах маны хватало.");
  }
  return prefix + (parts.join(" ") || "В этом сценарии измеренные показатели совпали.");
}

function compareConfiguredLoadouts(character, mode, original, draft, { wave, spellId, standing = mode !== "storySlot" && fightView.value !== "circle", targets = groupSize } = {}) {
  let title = modes[mode];
  const f = battleFormulas;
  const playerId = profile.dataset.id;
  const story = Object.fromEntries(Object.entries(storyFields).map(([field, input]) => [field, Number(input.value)]));
  story.champion = storyFields.champion.checked;
  const { allyAuras, auraUptime } = selectedEncounters.get(mode) ?? {};
  const builds = [original, draft].map(magic => f.loadout({ ...character, magic }, mode, undefined, allyAuras, auraUptime));
  if (mode === "pvpSlot") {
    const entries = ["fighter-one", "fighter-two"].map(slot => arenaEntries.get(slot));
    const own = entries.findIndex(entry => entry?.id === playerId);
    if (own >= 0 && entries.every(Boolean)) {
      if (!arenaCount.validity.valid || !arenaShieldDelay.validity.valid) {
        return { title, message: "Проверь число боёв и задержку щита на вкладке «Симуляция»." };
      }
      const pairs = builds.map(build => entries.map(({ character }, index) => index === own ? build : f.loadout(character, mode)));
      const { count, options, tacticPairs } = arenaConditions(pairs[0], arenaHeroIndex(entries));
      const samples = pairs.map(pair => tacticPairs.map(tactics => f.arenaSample(pair, tactics, count, options)));
      if (samples.flat().some(result => !result)) return { title, message: "В профилях не хватает данных для дуэли." };
      const wins = samples.map(runs => runs.reduce((sum, run) => sum + run.wins[own], 0));
      const losses = samples.map(runs => runs.reduce((sum, run) => sum + run.wins[1 - own], 0));
      const total = count * tacticPairs.length;
      const canSuggest = buildAdvice.arenaAdviceAvailable(entries, own);
      return { title: "Арена · " + entries[1 - own].name, message: "Победы " + wins.join(" → ") + " из " + total +
        ". Поражения " + losses.join(" → ") + " из " + total + ". Взяты тактики, число боёв и задержка щита из «Симуляции»." +
        (canSuggest ? "" : " " + arenaAdviceUnavailable),
        suggest: canSuggest ? async isCurrent => {
          const fighters = entries.map((entry, index) => index === own ? { ...entry, character: { ...character, magic: draft } } : entry);
          const choices = await buildAdvice.arenaAdvice(fighters, samples[1], own, isCurrent);
          return choices.map(({ action, metrics, improved }) => (improved ? "" : "Для сравнения. ") +
            action + " " + metrics.map(([label, value]) => label + " " + value).join(" · "));
        } : undefined };
    }
    if (spellId) return { title, message: "Загрузи своего героя и соперника во вкладке «Симуляция»." };
  }
  if (mode === clanChampions.mode) {
    const match = championsMatch?.id === playerId ? championsMatch : undefined;
    if (match) {
      const side = match.scenario.teams.findIndex(team => team.some(hero => hero.id === playerId));
      const report = run => ({ teamScore: [run.wins[side], run.wins[1 - side]].join(" : "), damage: run.damage, mana: run.minMana });
      const hero = match.scenario.teams[side]?.find(entry => entry.id === playerId);
      const change = spellId && draft.find(entry => battleFormulas.normalize(entry).id === spellId && isAssigned(entry, mode));
      if (spellId && !hero?.character.magic.some(entry => isAssigned(entry, mode) && battleFormulas.normalize(entry).id === spellId)) {
        return { title, message: "Заклинание не стоит в сборке этого матча." };
      }
      const alternative = spellId ? hero.character.magic.map(entry => isAssigned(entry, mode) &&
        battleFormulas.normalize(entry).id === spellId ? { ...entry, ...change, [mode]: entry[mode] } : entry) : draft;
      const before = spellId ? match.run : clanChampions.simulate(match.scenario, playerId, original);
      const after = clanChampions.simulate(match.scenario, playerId, alternative);
      return { title: title + (match.scenario.practice ? " · тренировка 5 на 5" : " · из реплея"), message: describeUpgradeBattle(report(before), report(after)),
        suggest: isCurrent => {
          const teams = match.scenario.teams.map(team => team.map(hero => hero.id === playerId
            ? { ...hero, character: { ...hero.character, magic: draft } } : hero));
          const champions = { scenario: { ...match.scenario, teams }, id: playerId, run: after };
          return buildAdvice.get("shortage", { character: { ...character, magic: draft },
            calculation: { target: { champions: true } }, result: after, champions }, isCurrent);
        } };
    }
    if (spellId) return { title, message: "Сначала рассчитай матч 5 на 5 на «Главной»." };
  }
  const waveMode = mode === "slot" || mode === "bossSlot";
  const scenarioWave = waveMode && Number.isInteger(wave) ? wave : selectedWaves.get(mode);
  const base = f.targetForMode(character, mode, scenarioWave, selectedWaveBoss);
  const settings = { ...base, ...selectedEncounters.get(encounterKey(mode, base)) };
  const target = base.night ? f.nightTarget(settings) : base.clan ? f.clanTarget(settings)
    : f.waveGroupTarget(mode, f.adventureTarget(settings), targets);
  const movement = selectedMovement.get(mode) ?? f.circleDefaults;
  const time = analysisSeconds(mode, target);
  const count = target.frontier ? frontierGroupSize : battleFormulas.singleTargetMode(mode) ? 1 : targets;
  const suggest = (result, extra = {}) => isCurrent => buildAdvice.get("shortage", {
    character: { ...character, magic: draft },
    calculation: { build: builds[1], target, movement, frontierGroupSize, practiceTargets: count },
    seconds: time, result, ...extra,
  }, isCurrent);
  const report = run => run && ({
    duration: run.duration, outcome: run.outcome, hp: run.fight?.hp,
    damage: run.fight?.damageDealt ?? run.totalDamage ?? run.spells.reduce((sum, spell) => sum + (spell.practiceDamage ?? 0), 0),
    mana: run.minimum, cleared: mode === "storySlot" ? run.fight?.storyCleared : undefined,
    kills: target.night ? run.fight?.nightKills : target.clan === "boss" ? run.fight?.clanKills : undefined,
    floors: target.clan === "tower" ? run.fight?.clanKills : undefined,
    hits: run.fight?.enemyHits, casts: run.spells.find(spell => spell.skill.id === spellId)?.casts,
    delays: run.spells.reduce((sum, spell) => sum + spell.delays, 0),
  });
  if (mode === "storySlot") {
    const targets = f.storyTargets(story.chapter, story.circle);
    const { mob, wave, mission } = targets;
    if (mission.mirror) {
      const runs = builds.map(build => f.storyShadowRun(build));
      if (runs.some(run => !run)) return { title: mission.title, message: "В профиле не хватает данных для расчёта боя." };
      const message = runs.map(shadowOutcomeLabel).join(" → ");
      const caveat = runs.some(run => run.outcome === "mobPhase") ? " Итог после появления мобов зависит от их ударов и момента использования колодцев." : "";
      return { title: mission.title, message: message + caveat };
    }
    const scenario = { mob, count: story.count || 20, packs: story.packs || 3, champion: story.champion };
    const tactic = standing ? undefined : movement;
    const approach = builds.map(build => f.storyApproach(build, mob, f.storyDuration, scenario.count, scenario.packs,
      tactic, scenario.champion));
    const options = storyOptions();
    const bossRuns = builds.map((build, index) => f.storyBossRun(build, targets, approach[index], tactic, options));
    const bossComparison = bossRuns.every(Boolean) ? " Бой с боссом. " + describeUpgradeBattle(...bossRuns.map(report)) : "";
    const caveat = mission.needsObjectiveTime && !Number.isFinite(options.objectiveTime)
      ? " Время задачи оценивается по времени зачистки групп. Можно ввести своё время."
      : mission.needsStone && !(options.stoneTime > 0) ? " Без введённого времени на плите страж считается уязвимым до конца таймера." : "";
    return { title: title + " · волна " + number.format(wave),
      message: "Подход. " + describeUpgradeBattle(...approach.map(report)) + bossComparison + caveat,
      suggest: suggest(approach[1], { story: { ...scenario, running: approach[1] }, circling: !standing,
        calculation: { build: builds[1], target, movement: standing ? undefined : movement } }) };
  }
  if (target.clan === "tower") title += " · этаж " + number.format(target.clanFloor);
  if (target.clan === "boss" && Number.isFinite(target.clanBossLevel)) title += " · уровень " + number.format(target.clanBossLevel);
  if (target.waveBoss) title += " · " + target.waveBoss.title;
  if (target.wave) title += " · волна " + number.format(target.wave);
  if (target.wavePack) title += " · " + number.format(target.nightPackSize) + " противников";
  if (target.night && !target.wavePack) title += " · волна " + number.format(target.nightWave);
  const circles = !standing && builds.map(build => f.circlingRun(build, target, time, movement));
  const circling = Boolean(circles && circles.every(Boolean));
  const fights = circling ? circles : builds.map(build => f.stationaryRun(build, target, time));
  if (fights.every(Boolean)) {
    const waveTest = mode === "slot";
    return { title: waveTest ? title + " · Боевой тест" : title,
      message: describeUpgradeBattle(...fights.map(report), time, false, waveTest),
      suggest: waveMode
        ? suggest(fights[0], { circling, character: { ...character, magic: original },
          calculation: { build: builds[0], target, movement } })
        : suggest(fights[1], { circling }) };
  }
  const practice = builds.map(build => f.practiceRun(build, target, count, time));
  return { title, message: describeUpgradeBattle(...practice.map(report), time, true), suggest: suggest(practice[1]) };
}

spellCalculator.setBattlePreview(async (selection, wave, isCurrent) => {
  const character = combatCharacter;
  const results = [];
  if (!character) return results;
  const canonical = entry => battleFormulas.normalize(entry).id;
  for (const mode of Object.keys(modes)) {
    await new Promise(resolve => setTimeout(resolve, 0));
    if (!isCurrent() || character !== combatCharacter) return [];
    const source = profileMagicForMode(character, mode);
    const chosen = source.find(entry => canonical(entry) === selection.id && isAssigned(entry, mode));
    if (!chosen) {
      results.push({ title: modes[mode], message: "Заклинание не стоит в сборке этого режима." });
      continue;
    }
    const after = source.map(entry => entry === chosen ? { ...entry, ...selection } : entry);
    results.push(compareConfiguredLoadouts(character, mode, source, after, { wave, spellId: selection.id }));
  }
  return results;
});
