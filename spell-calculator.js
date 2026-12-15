"use strict";

const spellCalculator = (() => {
  const aliases = { berserker: "berserk", "aura-of-vulnerability": "aura-of-frailty" };
  const byId = new Map(spellCatalog.map(spell => [spell.id, spell]));
  const find = id => byId.get(aliases[id] ?? id);
  const number = new Intl.NumberFormat("ru", { maximumFractionDigits: 3 });
  const units = {
    "%": {
      actionSlow:"Замедление действий", actionSlowBoss:"Замедление действий босса", activeCdr:"Сокращение КД активной магии",
      areaSlow:"Замедление в области", areaSlowBoss:"Замедление босса в области", areaSlowElite:"Замедление элиты в области",
      attackSpeed:"Скорость обычных атак", bossBonus:"Бонус против босса", centerBonus:"Бонус урона в центре", chance:"Шанс срабатывания",
      conditionalBonus:"Условный бонус", constantBonus:"Постоянный бонус урона", critResistance:"Критическая стойкость",
      critStunBonus:"Усиление оглушения при крите", defense:"Бонус защиты", defenseLoss:"Снижение защиты",
      echoChance:"Шанс второго повтора", echoPower:"Сила повтора", echoPower2:"Сила второго повтора",
      enemyReduction:"Снижение урона врагов", enemyReductionBoss:"Снижение урона босса",
      execBonus:"Бонус казни", execThreshold:"Порог казни", floorPercent:"Минимальная доля максимального бонуса",
      healPercent:"Восстановление HP", hitChance:"Шанс попадания", highBonus:"Бонус при высокой мане", hpRegen:"Бонус регенерации HP", initialShare:"Доля эффекта при наложении",
      lateBonus:"Бонус позднего попадания", lateVuln:"Дополнительная уязвимость", lateVulnBoss:"Дополнительная уязвимость босса",
      longBonus:"Бонус дальнего прыжка", lowHp:"Порог усиленного лечения", lowThreshold:"Порог низкого HP",
      magicBonus:"Бонус магического урона", magicReduction:"Снижение магического урона",
      manaBurn:"Сжигание маны цели", manaPoolBonus:"Бонус максимальной маны", manaRegen:"Бонус регенерации маны",
      manaSpend:"Расход маны для усиления", manaThreshold:"Порог запаса маны",
      maxBonus:"Максимальный бонус урона", minBonus:"Минимальный бонус урона", movement:"Бонус скорости движения", mres:"Бонус магического сопротивления",
      nthBonus:"Бонус усиленного попадания", personalBonus:"Личный бонус владельца", physicalBonus:"Бонус физического урона",
      projectileSlow:"Замедление снарядов", reduction:"Снижение входящего урона", reflect:"Доля отражения", regen:"Бонус регенерации HP",
      regenThreshold:"Порог регенерации маны", reserve:"Резерв маны", resistLoss:"Снижение магического сопротивления",
      retention:"Сохранение урона за скачок", returnReduction:"Защита до возврата", shieldBonus:"Урон по щитам",
      slow:"Замедление", slowBoss:"Замедление босса", slowElite:"Замедление элиты", stunnedBonus:"Урон по оглушённой цели",
      threshold:"Порог срабатывания", transferShare:"Доля эффекта при передаче", vuln:"Уязвимость", vulnBoss:"Уязвимость босса", vulnElite:"Уязвимость элиты",
    },
    " с": {
      cd:"Перезарядка", delay:"Задержка", dotDuration:"Длительность периодического урона", duration:"Длительность",
      effectDuration:"Длительность дополнительного эффекта", evoRepeatDelay:"Задержка повтора эволюции",
      evolutionHotDuration:"Длительность лечения эволюции", extraInterval:"Интервал дополнительных снарядов",
      extraVulnTime:"Уязвимость сверх базового оглушения", freeze:"Заморозка обычной цели",
      freezeBoss:"Заморозка босса", freezeElite:"Заморозка усиленной цели", guardDuration:"Длительность защиты",
      healDuration:"Длительность восстановления", hotDuration:"Длительность постепенного лечения", hpRegenDuration:"Длительность усиленной регенерации",
      icd:"Внутренняя перезарядка", immunity:"Иммунитет", interval:"Интервал", repeatDelay:"Задержка повторного попадания",
      returnDelay:"Задержка возврата", stun:"Оглушение обычной цели", stunBoss:"Оглушение босса",
      stunElite:"Оглушение усиленной цели", vulnDuration:"Длительность уязвимости",
    },
    " ед.": {
      centerRadius:"Радиус центральной зоны", extraRange:"Дальность поиска дополнительных целей",
      jumpRange:"Дальность скачка", longRange:"Минимальная дальность усиленного прыжка", pierceRange:"Дальность пробивания",
      pierceWidth:"Ширина пробивания", pullRadius:"Радиус притяжения", radius:"Радиус действия", range:"Дальность выбора цели",
      searchRadius:"Радиус поиска", splashRadius:"Радиус побочного урона", trackingRadius:"Радиус самонаведения",
      transferRange:"Радиус передачи эффекта", weaponRange:"Дальность от точки попадания оружием", width:"Полная ширина",
    },
    " пкс": { contact:"Радиус контакта", orbitX:"Орбита по горизонтали", orbitY:"Орбита по вертикали" },
    "°": { angle:"Угол сектора" },
    "": {
      beams:"Число лучей", burnHit:"Урон тика ожога", burnTicks:"Тики ожога", cap:"Лимит отражения за удар",
      chainHit:"Урон по следующей цели до затухания", dotHit:"Урон периодического попадания",
      evoExtraHit:"Урон повтора эволюции", extraHit:"Урон дополнительного попадания", extraTargets:"Дополнительные цели",
      healActual:"Мгновенное лечение", healPotential:"Потенциал мгновенного лечения", hit:"Урон основного попадания",
      hot:"Потенциал лечения со временем", lowHeal:"Потенциал лечения при 34,9% HP", impacts:"Число ударов", lastTargets:"Цели последнего залпа", mana:"Манакост",
      nth:"Каждое усиленное попадание", orbs:"Число сфер", pierceHit:"Урон пробивания", pierceTargets:"Цели пробивания",
      pool:"Общий запас отражения", repeats:"Повторные попадания", shield:"Прочность щита", splash:"Урон по соседней цели",
      targets:"Число целей", ticks:"Число тиков", volleys:"Число залпов",
    },
  };
  const labels = new Map(Object.entries(units).flatMap(([unit, group]) =>
    Object.entries(group).map(([key, title]) => [key, { unit, title }])));

  function applyEffects(stats, node, rank) {
    for (const effect of node.effects) {
      const { key, method, from, values } = effect;
      const value = values[rank - 1];
      if (value === undefined) continue;
      if (method === "set") stats[key] = value;
      if (method === "add") stats[key] = (stats[key] ?? 0) + value;
      if (method === "scale" && Number.isFinite(stats[key])) stats[key] *= value;
      if (method === "derive" && Number.isFinite(stats[from])) stats[key] = stats[from] * value;
      if (method === "addDerived" && Number.isFinite(stats[from])) stats[key] = (stats[key] ?? 0) + stats[from] * value;
    }
  }

  function evaluate(spell, level, ranks, evolution) {
    const stats = { ...spell.base, ...(level === 20 ? spell.at20 : level === spell.level + 1 ? spell.next : {}) };
    for (const [index, branch] of spell.mastery.entries()) {
      branch.forEach((node, slot) => applyEffects(stats, node, ranks[index * 2 + slot]));
    }
    if (spell.id === "aura-of-power" && stats.personalBonus) {
      stats.physicalBonus += stats.personalBonus;
      stats.magicBonus += stats.personalBonus;
      delete stats.personalBonus;
    }
    if (level === 20 && spell.evolutions[evolution]) {
      applyEffects(stats, spell.evolutions[evolution], 1);
      if (spell.id === "cleave-splash" && evolution === 1) stats.width *= 1 + .2 * ranks[2];
    }
    if (spell.healCap) {
      const range = (min, max) => number.format(min) + "–" + number.format(max);
      stats.healActual = range(Math.min(stats.healMin, spell.healCap), stats.healMax);
      stats.healPotential = range(stats.healMin, stats.healMax);
      if (Number.isFinite(stats.hotMin)) stats.hot = range(stats.hotMin, stats.hotMax);
      for (const key of ["healMin","healMax","hotMin","hotMax"]) delete stats[key];
    }
    if (calculation) {
      // The reference healing strings were derived from a fixed HP pool.
      if (spell.healCap) for (const key of ["healActual", "healPotential", "hot"]) delete stats[key];
      const current = { id: spell.id, level, ranks, evolution: level === 20 ? evolution : -1 };
      Object.assign(stats, battleFormulas.calculate(current, calculation.build, calculation.target));
    }
    return stats;
  }

  const select = document.querySelector("#spell-select");
  const loadout = document.querySelector("#spell-loadout");
  const levelSelect = document.querySelector("#spell-level");
  const evolutionSelect = document.querySelector("#spell-evolution");
  const mastery = document.querySelector("#spell-mastery");
  const points = document.querySelector("#spell-points");
  const context = document.querySelector("#spell-context");
  const body = document.querySelector("#spell-results");
  const notes = document.querySelector("#spell-notes");
  const evolutionNote = document.querySelector("#spell-evolution-note");
  const preset = document.querySelector("#spell-preset");
  const kinds = { active: "Активное", aura: "Аура", passive: "Пассивное" };
  const zero = [0, 0, 0, 0, 0, 0];
  const branchNames = ["I", "II", "III"];
  let profileSpells = [];
  let calculation;
  let spell;
  let ranks;

  const battleButton = document.querySelector("#spell-battle-run");
  const battleWave = document.querySelector("#spell-battle-wave");
  const battleStatus = document.querySelector("#spell-battle-status");
  const battleResults = document.querySelector("#spell-battle-results");
  let battlePreview;
  let battleRequest = 0;

  function source(entry) {
    return entry?.level > 0 ? (entry.remembered ? "из памяти" : "из профиля") : "расчётный";
  }

  function comparison() {
    const known = profileSpells.find(entry => find(entry.id)?.id === spell.id && entry.level > 0);
    const original = known && battleFormulas.normalize(known);
    const level = Number(levelSelect.value);
    const evolution = level === 20 ? Number(evolutionSelect.value) : -1;
    const same = original?.level === level && (level < 20 || original.evolution === evolution) &&
      ranks.every((rank, index) => rank === original.ranks[index]);
    const title = original
      ? spell.name + " · уровень " + original.level + " → " + level + ". "
      : "";
    return { known, original, level, evolution, same, title };
  }

  function resetBattlePreview() {
    battleRequest++;
    battleResults.replaceChildren();
    const { title, original, same } = comparison();
    battleStatus.textContent = !calculation ? "Загрузи профиль, чтобы сравнить сборки."
      : !original ? "В профиле нет данных об этом заклинании. Для сравнения сборок добавь его через «Примерить сборку»."
      : title + (same ? "Выбери другой уровень, ветку мастерства или эволюцию." : "Готово к сравнению.");
    battleButton.disabled = !calculation || !original || same;
  }

  battleWave.addEventListener("input", resetBattlePreview);
  battleButton.addEventListener("click", async () => {
    if (!battlePreview || !battleWave.reportValidity()) return;
    const { title, level, evolution, original, same } = comparison();
    if (!original || same) return;
    if (ranks.reduce((sum, rank) => sum + rank, 0) > Math.floor(level / 4)) {
      battleStatus.textContent = title + "Для выбранных веток не хватает очков мастерства на этом уровне.";
      return;
    }
    const request = ++battleRequest;
    const selection = { id: spell.id, level, mastery: [...ranks], evolution: evolution < 0 ? undefined : "e" + (evolution + 1) };
    const wave = battleWave.valueAsNumber;
    battleButton.disabled = true;
    battleResults.replaceChildren();
    battleStatus.textContent = title + "Сравниваю сборки по режимам…";
    try {
      const rows = await battlePreview(selection, wave, () => request === battleRequest);
      if (request !== battleRequest) return;
      battleResults.replaceChildren(...rows.map(({ title, message }) => {
        const row = element("li");
        row.append(element("strong", title), element("div", message));
        return row;
      }));
      battleStatus.textContent = title + "Сравнение в модели с выбранными ветками и эволюцией.";
    } catch (error) {
      console.error(error);
      if (request === battleRequest) battleStatus.textContent = "Не удалось закончить сравнение. Попробуй ещё раз.";
    } finally {
      if (request === battleRequest) battleButton.disabled = !calculation;
    }
  });

  function element(tag, text) {
    const result = document.createElement(tag);
    if (text !== undefined) result.textContent = text;
    return result;
  }

  function renderResults() {
    resetBattlePreview();
    const { known, original, level, evolution } = comparison();
    const used = ranks.reduce((sum, rank) => sum + rank, 0);
    const budget = Math.floor(level / 4);
    points.textContent = "Очки мастерства · " + used + " / " + budget +
      (used > budget ? ". Для этой комбинации нужно ещё " + (used - budget) + " очк." : "");
    points.dataset.exceeded = String(used > budget);
    evolutionNote.textContent = level === 20 ? spell.evolutions[evolution]?.description ?? "" : "";
    const fromProfile = calculation && original;
    document.querySelector("#spell-before-heading").textContent = fromProfile
      ? (known.remembered ? "Из памяти" : "Из профиля") + " · ур. " + original.level : "Без мастерства · ур. " + level;
    document.querySelector("#spell-after-heading").textContent = (calculation && !original ? "Расчётный · ур. " : "Примерка · ур. ") + level;
    const baseline = fromProfile ? evaluate(spell, original.level, original.ranks, original.evolution)
      : evaluate(spell, level, zero, -1);
    const result = evaluate(spell, level, ranks, evolution);
    const keys = new Set([...Object.keys(result), ...Object.keys(baseline)]);
    const rows = [...keys].filter(key => result[key] != null || baseline[key] != null).map(key => {
      const { title, unit } = labels.get(key) ?? { title: key, unit: "" };
      const format = value => value == null ? "—" : typeof value === "number" ? number.format(value) + unit : value;
      const row = element("tr");
      const heading = element("th", title);
      heading.scope = "row";
      const before = element("td", format(baseline[key]));
      const after = element("td", format(result[key]));
      after.dataset.changed = String(before.textContent !== after.textContent);
      row.append(heading, before, after);
      return row;
    });
    rows.sort((a, b) => Number(b.lastChild.dataset.changed === "true") - Number(a.lastChild.dataset.changed === "true"));
    body.replaceChildren(...rows);
  }

  function renderMastery() {
    mastery.replaceChildren(...spell.mastery.map((branch, branchIndex) => {
      const field = element("fieldset");
      field.append(element("legend", "Ветка " + branchNames[branchIndex]));
      branch.forEach((node, slot) => {
        const index = 2 * branchIndex + slot;
        const label = element("label", node.name);
        const input = element("select");
        input.add(new Option("Без ранга", "0"));
        for (let rank = 1; rank <= (slot === 0 ? 2 : 1); rank++) input.add(new Option("Ранг " + rank, rank));
        input.value = String(ranks[index]);
        input.disabled = slot === 1 && ranks[index - 1] < 2;
        input.addEventListener("change", () => {
          ranks[index] = Number(input.value);
          if (slot === 0) {
            const next = field.querySelectorAll("select")[1];
            next.disabled = ranks[index] < 2;
            if (next.disabled) {
              ranks[index + 1] = 0;
              next.value = "0";
            }
          }
          renderResults();
        });
        label.append(input);
        compactSelects.enhance(input);
        const description = element("small", input.disabled ? node.description + " · Требуется ранг 2 предыдущего узла." : node.description);
        field.append(label, description);
        if (slot === 1) {
          field.querySelector("select").addEventListener("change", () => {
            description.textContent = input.disabled ? node.description + " · Требуется ранг 2 предыдущего узла." : node.description;
          });
        }
      });
      const full = element("button", "Вся ветка · 3 очк.");
      full.type = "button";
      full.className = "text-button";
      full.addEventListener("click", () => {
        ranks.splice(branchIndex * 2, 2, 2, 1);
        renderMastery();
        mastery.querySelectorAll(".text-button")[branchIndex].focus();
        renderResults();
      });
      field.append(full);
      return field;
    }));
  }

  function updateLevel() {
    evolutionSelect.disabled = Number(levelSelect.value) !== 20;
    renderResults();
  }

  function renderLoadout() {
    loadout.hidden = !calculation;
    const equipped = new Set(calculation?.build.skills.map(skill => find(skill.id)?.id));
    for (const option of select.options) {
      option.toggleAttribute("data-equipped", equipped.has(option.value));
    }
    compactSelects.refresh(select);
  }

  function renderContext() {
    const known = profileSpells.find(entry => find(entry.id) === spell);
    const actualLevel = known?.level > 0 ? " · " + source(known) + " · ур. " + known.level
      : calculation ? " · Расчётный · уровень для примерки" : "";
    const referenceNotice = known?.level && !calculation && ![spell.level, spell.level + 1, 20].includes(known.level)
      ? " Для этого уровня нет сохранённого примера." : "";
    context.textContent = kinds[spell.kind] + " · Тир " + spell.tier + actualLevel +
      (calculation ? " · " + calculation.label : "") + "." + referenceNotice;
    notes.replaceChildren(...[
      calculation
        ? "Урон, лечение, мана и КД рассчитаны по данным загруженного профиля. Урон означает одно попавшее попадание без условных бонусов боя."
        : "Показан сохранённый игровой предпросмотр для волны 16 107. Загрузи профиль для расчёта по своим характеристикам.",
      ...(spell.notes ?? []),
    ].map(note => element("li", note)));
  }

  function activate(id) {
    spell = find(id);
    select.value = spell.id;
    compactSelects.refresh(select);
    const known = profileSpells.find(entry => find(entry.id) === spell);
    const actualRanks = Array.isArray(known?.mastery) && known.mastery.length === 6
      ? known.mastery : undefined;
    ranks = [...(actualRanks ?? (calculation ? zero : spell.example ?? zero))];
    for (let index = 1; index < ranks.length; index += 2) {
      if (ranks[index - 1] < 2) ranks[index] = 0;
    }
    const levels = calculation ? Array.from({ length: 20 }, (_, index) => index + 1)
      : [...new Set([spell.level, ...(spell.next ? [spell.level + 1] : []), 20])];
    levelSelect.replaceChildren(...levels.map(level => new Option(String(level), level)));
    levelSelect.value = String(levels.includes(known?.level) ? known.level : spell.level);
    evolutionSelect.replaceChildren(new Option("Обычная версия", "-1"),
      ...spell.evolutions.map((item, index) => new Option(item.name, index)));
    if (/^e[1-3]$/.test(known?.evolution ?? "")) evolutionSelect.value = String(Number(known.evolution[1]) - 1);
    preset.hidden = !spell.example;
    if (known?.level && !levels.includes(known.level)) levelSelect.value = String(levels.reduce((best, level) =>
      Math.abs(level - known.level) < Math.abs(best - known.level) ? level : best));
    renderContext();
    renderMastery();
    updateLevel();
    select.dispatchEvent(new CustomEvent("spell-profile", { detail: { level: known?.level } }));
  }

  for (const entry of [...spellCatalog].sort((a, b) => a.name.localeCompare(b.name, "ru"))) {
    select.add(new Option(entry.name, entry.id));
  }
  select.addEventListener("change", () => activate(select.value));
  levelSelect.addEventListener("change", updateLevel);
  evolutionSelect.addEventListener("change", renderResults);
  preset.addEventListener("click", () => {
    ranks = [...(spell.example ?? zero)];
    renderMastery();
    renderResults();
  });
  document.querySelector("#spell-clear").addEventListener("click", () => {
    ranks = [...zero];
    renderMastery();
    renderResults();
  });
  activate("magic-missile");

  const homeSelect = document.querySelector("#home-mastery-spell");
  const homeContext = document.querySelector("#home-mastery-context");
  const homeEffects = document.querySelector("#home-mastery-effects");
  let homeMode;
  let homeEquipped = new Map();

  function renderHomeMastery() {
    const entry = find(homeSelect.value);
    const openGroups = new Set([...homeEffects.querySelectorAll("details[open]")].map(group => group.dataset.masteryGroup));
    homeEffects.replaceChildren();
    if (!entry || !calculation) return;
    const equipped = homeEquipped.get(entry.id);
    const known = profileSpells.find(skill => find(skill.id) === entry && skill.level > 0);
    const current = battleFormulas.normalize(equipped ?? known ?? { id: entry.id, level: 1 });
    const { level } = current;
    const ranks = [...current.ranks];
    const currentEvolution = level === 20 ? current.evolution : -1;
    let evolution = currentEvolution;

    homeContext.textContent = equipped ? "Слот " + equipped[homeMode] + " · уровень " + level
      : "Для настройки веток сначала поставь заклинание в «Примерить сборку».";
    if (known?.remembered) homeContext.textContent += " · Прокачка из памяти.";
    else if (!known) homeContext.textContent += " · Расчётный вариант. Прокачка в профиле неизвестна.";
    const formatter = (key, value) => value == null ? "—" :
      typeof value === "number" ? number.format(value) + (labels.get(key)?.unit ?? "") : value;
    function appendChange(parent, title, description, before, after) {
      const row = element("li");
      row.append(element("strong", title), element("div", description));
      const changes = Object.entries(after).filter(([key, value]) => labels.has(key) &&
        formatter(key, value) !== formatter(key, before[key]));
      if (changes.length) row.append(element("div", changes.map(([key, value]) =>
        labels.get(key).title + " " + formatter(key, before[key]) + " → " + formatter(key, value)).join(" · ")));
      parent.append(row);
    }
    function group(title, key) {
      const details = element("details");
      details.className = "fold";
      details.dataset.masteryGroup = key;
      details.open = openGroups.has(key);
      const summary = element("summary", title);
      const items = element("ul");
      items.className = "analysis-note";
      details.append(summary, items);
      homeEffects.append(details);
      return { details, summary, items };
    }
    const rankInputs = [];
    const branchSummaries = [];
    const points = element("p");
    points.className = "analysis-note";
    points.setAttribute("role", "status");
    points.id = "home-mastery-points";
    const apply = element("button", "Применить к примерке");
    apply.type = "button";
    apply.className = "primary";
    const cancel = element("button", "Отменить");
    cancel.type = "button";
    cancel.className = "text-button";
    const budget = Math.floor(level / 4);

    function refresh() {
      const used = ranks.reduce((sum, rank) => sum + rank, 0);
      const changed = evolution !== currentEvolution || ranks.some((rank, index) => rank !== current.ranks[index]);
      points.textContent = "Очки мастерства " + used + " / " + budget +
        (used > budget ? " · освободи " + (used - budget) + " очк." : "");
      for (const [index, summary] of branchSummaries.entries()) {
        summary.textContent = "Ветка " + branchNames[index] + " · " +
          (ranks[index * 2] > 0 ? "активна" : "неактивна");
      }
      rankInputs.forEach((input, index) => {
        input.disabled = index % 2 === 1 && ranks[index - 1] < 2;
        input.value = String(ranks[index]);
        compactSelects.refresh(input);
      });
      apply.disabled = !changed || used > budget;
      cancel.disabled = !changed;
    }

    if (equipped) homeEffects.append(points);
    for (const [index, branch] of entry.mastery.entries()) {
      const { details, summary, items } = group("Ветка " + branchNames[index], "branch-" + index);
      branchSummaries.push(summary);
      branch.forEach((node, slot) => {
        const offset = index * 2 + slot;
        if (equipped) {
          const label = element("label", node.name);
          const input = element("select");
          input.add(new Option("Неактивен", "0"));
          for (let rank = 1; rank <= (slot === 0 ? 2 : 1); rank++) input.add(new Option("Ранг " + rank, rank));
          input.addEventListener("change", () => {
            ranks[offset] = Number(input.value);
            if (slot === 0 && ranks[offset] < 2) ranks[offset + 1] = 0;
            refresh();
          });
          const field = element("div");
          field.className = "home-mastery-rank";
          label.append(input);
          field.append(label, element("small", node.description + (slot === 1 ? " Требуется ранг 2 первого таланта." : "")));
          details.insertBefore(field, items);
          compactSelects.enhance(input);
          rankInputs.push(input);
        }
        const baseline = [...ranks];
        baseline[offset] = 0;
        if (slot) baseline[offset - 1] = 2;
        else baseline[offset + 1] = 0;
        for (const rank of slot ? [1] : [1, 2]) {
          const preview = [...baseline];
          preview[offset] = rank;
          appendChange(items, node.name + " · ранг " + rank, node.description,
            evaluate(entry, level, baseline, currentEvolution), evaluate(entry, level, preview, currentEvolution));
        }
      });
    }
    const evolutions = group("Эволюции · уровень 20", "evolutions");
    if (equipped && level === 20) {
      const label = element("label", "Эволюция");
      const input = element("select");
      input.add(new Option("Без эволюции", "-1"));
      entry.evolutions.forEach((node, index) => input.add(new Option(node.name, index)));
      input.value = String(evolution);
      label.append(input);
      evolutions.details.insertBefore(label, evolutions.items);
      compactSelects.enhance(input);
      input.addEventListener("change", () => { evolution = Number(input.value); refresh(); });
    }
    const baseline = evaluate(entry, 20, current.ranks, -1);
    entry.evolutions.forEach((node, index) =>
      appendChange(evolutions.items, node.name + (currentEvolution === index ? " ✓" : ""), node.description,
        baseline, evaluate(entry, 20, current.ranks, index)));
    if (equipped) {
      const actions = element("div");
      actions.className = "catalog-actions";
      actions.append(apply, cancel);
      homeEffects.append(actions);
      apply.addEventListener("click", () => {
        homeSelect.dispatchEvent(new CustomEvent("home-mastery-apply", {
          detail: { id: entry.id, level, mastery: [...ranks], evolution: evolution < 0 ? undefined : "e" + (evolution + 1) },
        }));
      });
      cancel.addEventListener("click", renderHomeMastery);
    }
    refresh();
  }

  homeSelect.addEventListener("change", renderHomeMastery);
  function setHomeLoadout(assigned, mode) {
    const current = homeMode === mode ? homeSelect.value : "";
    homeEquipped = new Map(assigned.map(skill => [find(skill.id)?.id, skill]));
    const equipped = homeEquipped;
    homeSelect.replaceChildren(...[...spellCatalog].sort((a, b) =>
      Number(equipped.has(b.id)) - Number(equipped.has(a.id)) || a.name.localeCompare(b.name, "ru"))
      .map(entry => {
        const known = profileSpells.find(skill => find(skill.id) === entry && skill.level > 0);
        return new Option(entry.name + (equipped.has(entry.id) ? " · в сборке" : "") + " · " + source(known), entry.id);
      }));
    if (current) homeSelect.value = current;
    homeMode = mode;
    compactSelects.refresh(homeSelect);
    renderHomeMastery();
  }

  return {
    find, source, setHomeLoadout, resetBattlePreview,
    setBattlePreview(preview) { battlePreview = preview; },
    open(entry) {
      if (!find(entry.id)) return;
      activate(entry.id);
      compactSelects.focus(select);
    },
    setProfile(spells, currentCalculation) {
      profileSpells = spells.filter(entry => entry && typeof entry.id === "string");
      calculation = currentCalculation;
      renderLoadout();
      activate(select.value);
    },
    setCalculation(currentCalculation) {
      calculation = currentCalculation;
      renderLoadout();
      renderContext();
      renderResults();
    },
  };
})();
