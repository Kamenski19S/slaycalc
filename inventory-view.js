"use strict";

const inventoryView = (() => {
  const reset = document.querySelector("#inventory-reset");
  const summary = document.querySelector("#inventory-status");
  const list = document.querySelector("#inventory-items");
  const note = document.querySelector("#inventory-advice");
  const kinds = {
    wand: "Жезл", staff: "Посох", dagger: "Кинжал", bow: "Лук", sword: "Меч", axe: "Топор", mace: "Булава", spear: "Копьё", knife: "Нож",
    shield: "Щит", helmet: "Шлем", chest_armor: "Доспех", pants: "Штаны", boots: "Сапоги", belt: "Пояс",
    bracers: "Наручи", gloves: "Перчатки", ring: "Кольцо", amulet: "Амулет",
  };
  const labels = {
    attack: "Атака", magicPower: "Сила магии", attackSpeed: "Скорость атаки",
    magic: "Сила магии", bossDamage: "Урон по боссам",
    focus: "Фокусирование", armorPenetration: "Пробивание брони", lifeSteal: "Кража жизни", rage: "Ярость",
    maxHp: "Макс. здоровье", maxMp: "Максимальная мана", defense: "Защита", mres: "Сопротивление магии",
    manaRegeneration: "Регенерация маны", healthRegeneration: "Регенерация HP", absorption: "Поглощение",
    strength: "Сила", vitality: "Здоровье", intelligence: "Интеллект", agility: "Ловкость", luck: "Удача",
    accuracy: "Точность", evasion: "Уклонение", criticalResistance: "Стойкость", crushing: "Сокрушение",
    cooldownReduction: "Сокращение КД", doubleStrike: "Двойной удар", stun: "Оглушение",
    wisdom: "Мудрость", pickupRadius: "Радиус подбора", attackRange: "Дальность атаки",
    observation: "Наблюдательность", movementSpeed: "Скорость передвижения",
  };
  const attributes = ["stats", "percentStats", "superiorModifiers"];
  const slots = {
    weapon: "Основное оружие", offhand: "Вторая рука", helmet: "Шлем", chest: "Доспех",
    gloves: "Перчатки", bracers: "Наручи", belt: "Пояс", pants: "Штаны", boots: "Сапоги",
    amulet: "Амулет", ring1: "Кольцо 1", ring2: "Кольцо 2", ring3: "Кольцо 3", ring4: "Кольцо 4",
  };
  const historyLimit = 120;
  let character;
  let original = new Map();
  let equipped = new Map();
  let available = [];
  const selections = new Map();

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
  const group = slot => /^ring[1-4]$/.test(slot) ? "ring" : slot;
  const naturalSlot = item => {
    if (item.equippedSlot && Object.hasOwn(slots, item.equippedSlot)) return group(item.equippedSlot);
    if (["wand", "dagger", "shield"].includes(item.itemType)) return "offhand";
    if (["bow", "staff", "knife", "sword", "axe", "mace", "spear"].includes(item.itemType)) return "weapon";
    return item.itemType === "chest_armor" ? "chest" : item.itemType;
  };
  const signature = item => JSON.stringify([
    item.itemType, item.tier, item.enhancementLevel,
    ...attributes.map(key => item[key].map(({ type, value }) => type + ":" + value).sort()),
  ]);
  const stats = item => attributes.flatMap(key => item[key].map(stat => ({
    ...stat, percent: key === "percentStats" || stat.type.endsWith("Percent"),
  })));
  const statLabel = type => labels[type.replace(/Percent$/, "")] ?? type;
  const describe = item => [
    title(item), Number.isFinite(item.tier) ? "T" + item.tier : "",
    Number.isFinite(item.enhancementLevel) ? "+" + item.enhancementLevel : "",
  ].filter(Boolean).join(" · ");

  function card(item, empty) {
    const box = makeElement("div", "", "inventory-card");
    if (!item) {
      box.append(makeElement("p", empty, "analysis-note"));
      return box;
    }
    box.append(makeElement("strong", describe(item)));
    const properties = makeElement("ul", "");
    for (const stat of stats(item)) {
      const line = makeElement("li", "");
      line.append(makeElement("span", statLabel(stat.type)), " " + number.format(stat.value) + (stat.percent ? "%" : ""));
      properties.append(line);
    }
    box.append(properties);
    return box;
  }

  function candidates(slot) {
    const wearing = new Set([...equipped.values()].map(signature));
    return available.filter(item => naturalSlot(item) === group(slot) && !wearing.has(signature(item)));
  }

  function change(slot, item, side) {
    if (item) equipped.set(slot, item);
    else equipped.delete(slot);
    applyEquipmentPreview(gearProjection.apply(character, original, equipped));
    render();
    const row = list.querySelector('[data-equipment-slot="' + slot + '"]');
    row?.querySelector(side === "put-on" ? ".inventory-take-off" : ".inventory-put-on")?.focus({ preventScroll: true });
  }

  function renderSlot(slot, label) {
    const row = makeElement("li", "", "inventory-slot");
    row.dataset.equipmentSlot = slot;
    const title = makeElement("h3", label);
    const columns = makeElement("div", "", "inventory-columns");
    const current = equipped.get(slot);
    const left = makeElement("div", "", "inventory-side");
    const right = makeElement("div", "", "inventory-side");

    const remove = makeElement("button", "Снять", "text-button inventory-take-off");
    remove.type = "button";
    remove.disabled = !current;
    remove.addEventListener("click", () => change(slot, undefined, "take-off"));
    left.append(makeElement("div", "Надето", "mode-label"), remove, card(current, "Пустой слот"));

    const options = candidates(slot);
    const picker = document.createElement("select");
    picker.setAttribute("aria-label", "Запасная вещь");
    const selected = options.find(item => signature(item) === selections.get(slot)) ?? options[0];
    const equip = makeElement("button", "Надеть", "text-button inventory-put-on");
    equip.type = "button";
    equip.disabled = !selected;
    equip.addEventListener("click", () => {
      const item = options[Number(picker.value)] ?? selected;
      if (item) change(slot, item, "put-on");
    });
    right.append(makeElement("div", "Запасная вещь", "mode-label"), equip);
    if (options.length > 1) {
      picker.replaceChildren(...options.map((item, index) => {
        const option = new Option(describe(item), String(index));
        option.selected = item === selected;
        return option;
      }));
      picker.addEventListener("change", () => {
        const item = options[Number(picker.value)];
        if (!item) return;
        selections.set(slot, signature(item));
        right.lastElementChild.replaceWith(card(item, "Нет запасной вещи"));
      });
      right.append(picker);
    }
    right.append(card(selected, "Нет запасной вещи"));
    columns.append(left, right);
    row.append(title, columns);
    return row;
  }

  function render() {
    const changed = original.size !== equipped.size || [...original].some(([slot, item]) => equipped.get(slot) !== item);
    reset.hidden = !changed;
    summary.textContent = !original.size ? "В загруженном профиле нет списка вещей." :
      changed ? "Примерка экипировки активна." : "Вещи загружены вместе с профилем.";
    const seenSpare = [...original.keys()].some(slot => candidates(slot).length);
    note.textContent = !original.size ? "" : seenSpare
      ? "Запасные вещи появляются из данных профиля и ранее загруженной экипировки. В примерке характеристики и урон расчётные."
      : "Чтобы добавить новую запасную вещь, один раз надень её в игре и загрузи профиль. SlayCalc запомнит её для примерки.";
    const rows = Object.entries(slots).filter(([slot]) => original.has(slot) || equipped.has(slot) || candidates(slot).length);
    list.replaceChildren(...rows.map(([slot, label]) => renderSlot(slot, label)));
  }

  reset.addEventListener("click", () => {
    equipped = new Map(original);
    applyEquipmentPreview(character);
    render();
  });

  function setProfile(id, supplied, loaded, imported = []) {
    character = loaded;
    const items = sanitize(supplied);
    const key = "slaycalc-gear-items-v1:" + id;
    let previous = [];
    if (id) {
      try {
        const data = JSON.parse(localStorage.getItem(key) ?? "[]");
        const legacy = JSON.parse(localStorage.getItem("slaycalc-inventory-v1:" + id) ?? "[]");
        previous = [...sanitize(data), ...sanitize(legacy)];
      } catch { /* Optional history. */ }
    }
    original = new Map(items.filter(item => item.equipped && Object.hasOwn(slots, item.equippedSlot))
      .map(item => [item.equippedSlot, item]));
    equipped = new Map(original);
    selections.clear();
    const distinct = new Map();
    for (const item of [...items, ...imported, ...previous]) {
      const identity = group(naturalSlot(item)) + ":" + signature(item);
      if (!distinct.has(identity)) distinct.set(identity, item);
    }
    available = [...distinct.values()];
    if (id && (items.length || imported.length)) {
      try { localStorage.setItem(key, JSON.stringify(available.slice(0, historyLimit))); } catch { /* Optional history. */ }
    }
    render();
  }

  function readSnapshotItems(raw) {
    return sanitize(raw).filter(item => {
      const slot = naturalSlot(item);
      return slot === "ring" || Object.hasOwn(slots, slot);
    });
  }

  return { setProfile, readSnapshotItems };
})();
