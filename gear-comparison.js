"use strict";

const gearComparison = (() => {
  const panel = document.querySelector("#gear-comparison");
  const save = document.querySelector("#gear-save");
  const compare = document.querySelector("#gear-compare");
  const name = document.querySelector("#gear-name");
  const choice = document.querySelector("#gear-choice");
  const remove = document.querySelector("#gear-remove");
  const status = document.querySelector("#gear-status");
  const results = document.querySelector("#gear-results");
  const limit = 8;
  let profileId;
  let snapshots = [];

  const storageKey = () => "slaycalc-gear-v1:" + profileId;

  function refreshChoices(selected = choice.value) {
    choice.replaceChildren(...snapshots.map(item => new Option(item.name, item.name)));
    if (snapshots.some(item => item.name === selected)) choice.value = selected;
    for (const button of compare.querySelectorAll("button")) button.disabled = snapshots.length === 0;
    choice.disabled = snapshots.length === 0;
  }

  function invalidate() {
    results.replaceChildren();
    status.textContent = "";
  }

  function sync(calculation) {
    const target = calculation?.target;
    panel.hidden = !target?.titan && !target?.clan;
    invalidate();
    const currentId = profile.dataset.id;
    if (currentId === profileId) return;
    profileId = currentId;
    snapshots = [];
    name.value = "";
    try {
      const records = JSON.parse(localStorage.getItem(storageKey()) ?? "[]");
      if (Array.isArray(records)) snapshots = records.filter(item => typeof item?.name === "string" && item.combat &&
        typeof item.combat === "object" && Number.isFinite(item.combat.maxHp)).slice(0, limit);
    } catch {
      // Equipment comparison can still use the current session.
    }
    refreshChoices();
  }

  function update(next, message, selected) {
    snapshots = next;
    refreshChoices(selected);
    results.replaceChildren();
    status.textContent = message;
    try {
      localStorage.setItem(storageKey(), JSON.stringify(snapshots));
    } catch {
      status.textContent = "Хранилище недоступно. Варианты доступны до закрытия калькулятора.";
    }
  }

  save.addEventListener("submit", event => {
    event.preventDefault();
    const title = name.value.trim();
    if (!title || panel.hidden || !combatCharacter || !profileId) return;
    const remaining = snapshots.filter(item => item.name !== title);
    if (remaining.length >= limit) {
      status.textContent = "Можно сохранить до 8 вариантов. Удали один из сохранённых.";
      return;
    }
    const { combat, baseStats } = combatCharacter;
    update([{ name: title, combat, baseStats }, ...remaining], "Вариант сохранён.", title);
    name.value = "";
  });

  remove.addEventListener("click", () => {
    if (panel.hidden || !profileId || !choice.value) return;
    update(snapshots.filter(item => item.name !== choice.value), "Вариант удалён.");
  });

  choice.addEventListener("change", () => results.replaceChildren());

  function simulate(build, target, movement) {
    const time = analysisSeconds(build.mode, target);
    const circle = fightView.value === "circle" && battleFormulas.circlingRun(build, target, time, movement);
    return circle || (battleFormulas.stationaryRun(build, target, time) ??
      battleFormulas.practiceRun(build, target, 1, time));
  }

  compare.addEventListener("submit", event => {
    event.preventDefault();
    const saved = snapshots.find(item => item.name === choice.value);
    const calculation = getCalculation();
    if (!saved || panel.hidden || !calculation) return;
    if (analysisOutput.hidden) {
      status.textContent = "Сначала примени новые параметры в «Разборе сборки».";
      return;
    }
    const { build, target } = calculation;
    const alternative = battleFormulas.loadout({
      ...combatCharacter, combat: saved.combat, baseStats: saved.baseStats,
    }, build.mode, undefined, build.allyAuras, build.auraUptime);
    const runs = [build, alternative].map(item => simulate(item, target, calculation.movement));
    results.replaceChildren();
    if (runs.some(run => !run)) {
      status.textContent = "Для расчёта не хватает боевых характеристик профиля.";
      return;
    }
    const damage = runs.map(run => run.fight?.damageDealt ?? run.totalDamage ?? 0);
    const table = makeElement("table", "", "arena-score");
    const header = table.createTHead().insertRow();
    for (const title of ["Экипировка", "Личный урон", "Время боя", "Мин. мана", "HP на финише"]) {
      const cell = makeElement("th", title);
      cell.scope = "col";
      header.append(cell);
    }
    const body = table.createTBody();
    runs.forEach((run, index) => {
      const row = body.insertRow();
      const label = makeElement("th", index ? saved.name : "Текущая экипировка");
      label.scope = "row";
      if (index) label.setAttribute("translate", "no");
      row.append(label);
      for (const value of [
        compactNumber.format(damage[index]), number.format(run.duration) + " с",
        compactNumber.format(run.minimum), run.fight ? compactNumber.format(run.fight.hp) : "—",
      ]) row.append(makeElement("td", value));
    });
    const wrapper = makeElement("div", "", "matrix-scroll");
    wrapper.append(table);
    const winner = damage[0] === damage[1] ? "В модели урон одинаковый." :
      damage[0] > damage[1] ? "В модели больше урона у текущей экипировки." : "В модели больше урона у сохранённого варианта.";
    results.append(wrapper, makeElement("p", winner, "analysis-note"));
    status.textContent = "Сравнение использует одинаковые заклинания и параметры боя. Изменения талантов и усилений между снимками тоже влияют на результат.";
  });

  return { sync, invalidate };
})();
