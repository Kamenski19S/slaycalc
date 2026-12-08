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
const fileInput = document.querySelector("#profile-file");
const profile = document.querySelector("#profile");
const status = document.querySelector("#import-status");
const mode = document.querySelector("#mode");
const spells = document.querySelector("#spells");
const metrics = document.querySelector("#metrics");
const summary = document.querySelector("#profile-summary");
const emptySpells = document.querySelector("#empty-spells");
let magic = [];
let importVersion = 0;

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

function renderProfile(exported) {
  const character = exported?.character;
  const values = Object.entries(stats).filter(([key]) => Number.isFinite(character?.combat?.[key]));
  if (!values.length) {
    throw new Error("В JSON нет боевых показателей SlayLands.");
  }

  metrics.replaceChildren(...values.map(([key, label]) => {
    const block = document.createElement("div");
    block.className = "metric";
    const formatter = key === "cooldownReduction" ? percent : number;
    block.append(makeElement("dt", label), makeElement("dd", formatter.format(character.combat[key])));
    return block;
  }));

  const details = [];
  if (typeof exported.user?.firstName === "string" && exported.user.firstName.trim()) {
    details.push(exported.user.firstName.trim());
  }
  if (Number.isFinite(character.level)) details.push("Уровень " + number.format(character.level));
  if (Number.isFinite(character.currentWave)) details.push("Волна " + number.format(character.currentWave));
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

fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  fileInput.value = "";
  if (!file) return;
  const version = ++importVersion;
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
    showStatus(profile.hidden ? message : message + " Показан предыдущий профиль.", true);
  }
});

mode.addEventListener("change", renderSpells);
document.querySelector("#clear-profile").addEventListener("click", () => {
  importVersion += 1;
  profile.hidden = true;
  metrics.replaceChildren();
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
