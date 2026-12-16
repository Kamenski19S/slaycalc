"use strict";

const inventoryView = (() => {
  const input = document.querySelector("#inventory-file");
  const exportForm = document.querySelector("#inventory-export");
  const source = document.querySelector("#inventory-source");
  const summary = document.querySelector("#inventory-status");
  const list = document.querySelector("#inventory-items");
  const advice = document.querySelector("#inventory-advice");
  const kinds = {
    wand: "Жезл", staff: "Посох", dagger: "Кинжал", bow: "Лук", sword: "Меч", axe: "Топор", mace: "Булава",
    shield: "Щит", helmet: "Шлем", chest_armor: "Доспех", pants: "Штаны", boots: "Сапоги", belt: "Пояс",
    bracers: "Наручи", gloves: "Перчатки", ring: "Кольцо", amulet: "Амулет",
  };
  const labels = {
    attack: "Атака", magicPower: "Сила магии", attackSpeed: "Скорость атаки",
    attackPercent: "Атака (%)", magicPowerPercent: "Сила магии (%)", bossDamage: "Урон по боссам",
    focus: "Фокусирование", armorPenetration: "Пробивание брони", lifeSteal: "Кража жизни", rage: "Ярость",
    maxHp: "Макс. здоровье", maxMp: "Максимальная мана", defense: "Защита", mres: "Сопротивление магии",
    manaRegeneration: "Регенерация маны", healthRegeneration: "Регенерация HP", absorption: "Поглощение",
    strength: "Сила", vitality: "Здоровье", intelligence: "Интеллект", agility: "Ловкость", luck: "Удача",
    accuracy: "Точность", evasion: "Уклонение", criticalResistance: "Стойкость", crushing: "Сокрушение",
    cooldownReduction: "Сокращение КД", doubleStrike: "Двойной удар", stun: "Оглушение",
  };
  const attributes = ["stats", "percentStats", "superiorModifiers"];
  let profileId;
  let profileItems = [];
  let importedItems = [];
  let showImported = false;

  function sanitize(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 500).filter(item => typeof item?.itemType === "string").map(item => ({
      itemType: item.itemType.slice(0, 35),
      equipped: item.equipped === true,
      equippedSlot: typeof item.equippedSlot === "string" ? item.equippedSlot.slice(0, 25) : "",
      tier: Number.isFinite(item.tier) ? item.tier : undefined,
      enhancementLevel: Number.isFinite(item.enhancementLevel) ? item.enhancementLevel : undefined,
      ...Object.fromEntries(attributes.map(key => [key,
        (Array.isArray(item[key]) ? item[key].slice(0, 40) : [])
          .filter(stat => typeof stat?.type === "string" && Number.isFinite(stat.value))
          .map(stat => ({ type: stat.type.slice(0, 40), value: stat.value }))])),
    }));
  }

  const title = item => kinds[item.itemType] ?? item.itemType;
  const slot = item => {
    const explicit = item.equippedSlot.replace(/^ring\d+$/, "ring");
    if (explicit) return explicit;
    if (["bow", "wand", "staff", "dagger", "sword", "axe", "mace"].includes(item.itemType)) return "weapon";
    return ({ chest_armor: "chest", shield: "offhand" })[item.itemType] ?? item.itemType;
  };
  const stats = item => attributes.flatMap(key => item[key]);
  const amount = (item, key) => stats(item).reduce((total, stat) => stat.type === key ? total + stat.value : total, 0);

  function render(items) {
    list.replaceChildren();
    advice.replaceChildren();
    summary.textContent = items.length
      ? showImported ? "Показан сохранённый список вещей." : "Вещи загружены вместе с профилем."
      : "В загруженном профиле нет списка вещей.";
    source.hidden = !profileItems.length || !importedItems.length;
    source.textContent = showImported ? "Показать вещи из профиля" : "Показать сохранённый список";
    for (const item of [...items].sort((a, b) => Number(b.equipped) - Number(a.equipped))) {
      const card = document.createElement("li");
      const titleLine = makeElement("strong", title(item));
      const state = makeElement("span", item.equipped ? "Надето" : "В инвентаре");
      const level = [item.tier === undefined ? "" : "T" + item.tier,
        item.enhancementLevel === undefined ? "" : "+" + item.enhancementLevel].filter(Boolean);
      card.append(titleLine, " · ", state, ...(level.length ? [" · " + level.join(" · ")] : []));
      const properties = makeElement("ul", "");
      for (const stat of stats(item)) {
        const line = makeElement("li", "");
        line.append(makeElement("span", labels[stat.type] ?? stat.type), " " + number.format(stat.value));
        properties.append(line);
      }
      if (properties.childElementCount) card.append(properties);
      list.append(card);
    }
    const candidates = items.filter(item => !item.equipped);
    if (!items.length) return;
    const equipped = items.filter(item => item.equipped);
    const recommended = makeElement("ul", "", "spell-notes");
    for (const item of candidates) {
      const peers = equipped.filter(current => slot(current) === slot(item));
      if (!peers.length) continue;
      const priorities = ["bossDamage", "magicPower", "attack", "attackSpeed", "armorPenetration", "focus",
        "manaRegeneration", "absorption"];
      const better = priorities.filter(key => amount(item, key) > Math.max(...peers.map(peer => amount(peer, key))));
      if (!better.length) continue;
      const row = makeElement("li", "");
      row.append(makeElement("strong", title(item)), " · ",
        makeElement("span", "Стоит сравнить по указанным свойствам"));
      for (const key of better) row.append(" · ", makeElement("span", labels[key]));
      recommended.append(row);
    }
    if (recommended.childElementCount) {
      advice.append(makeElement("p", "Подсказки по предметам", "analysis-note"), recommended,
        makeElement("p", "Подсказки сравнивают свойства вещей. Итог боя проверь по двум снимкам экипировки.", "analysis-note"));
    } else {
      advice.append(makeElement("p", candidates.length ? "По имеющимся свойствам явных кандидатов на замену нет." :
        "В профиле видны надетые вещи. Чтобы сравнить замену, переодень героя в игре и снова загрузи профиль.", "analysis-note"));
    }
  }

  const key = id => "slaycalc-inventory-v1:" + id;
  function setProfile(id, supplied) {
    profileId = id;
    exportForm.hidden = !id;
    if (id) exportForm.action = "https://slaylands.top/api/profile/" + encodeURIComponent(id) + "/view";
    else exportForm.removeAttribute("action");
    profileItems = sanitize(supplied);
    importedItems = [];
    if (id) {
      try { importedItems = sanitize(JSON.parse(localStorage.getItem(key(id)) ?? "[]")); } catch { /* Optional storage. */ }
    }
    showImported = !profileItems.length && importedItems.length > 0;
    render(showImported ? importedItems : profileItems);
  }

  source.addEventListener("click", () => {
    showImported = !showImported;
    render(showImported ? importedItems : profileItems);
  });

  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    const id = profileId;
    input.value = "";
    if (!file || !id) return;
    try {
      if (file.size > 4 * 1024 * 1024) throw new Error();
      const data = JSON.parse(await file.text());
      if (id !== profileId) return;
      const owner = data.user?.id ?? data._userId;
      if (owner != null && String(owner) !== id) {
        summary.textContent = "Этот файл относится к другому игровому ID.";
        return;
      }
      const items = sanitize(data.character?.inventory ?? data.inventory);
      if (!items.length) throw new Error();
      importedItems = items;
      showImported = true;
      render(items);
      try { localStorage.setItem(key(id), JSON.stringify(items)); } catch { /* Session-only import. */ }
    } catch {
      if (id === profileId) summary.textContent = "В файле не найден список вещей SlayLands.";
    }
  });

  return { setProfile };
})();
