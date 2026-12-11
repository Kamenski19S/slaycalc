"use strict";

const buildAdvice = (() => {
  const number = new Intl.NumberFormat("ru", { maximumFractionDigits: 2 });
  const won = run => run?.outcome === "victory" || run?.outcome === "survived";
  const name = id => spellTitle({ id });
  const isLearned = spell => Number.isInteger(spell?.level) && spell.level > 0 && spellCalculator.find(spell.id);

  function simulator({ character, calculation, seconds, circling, result }) {
    const { build, target, movement } = calculation;
    return (magic, combat = character.combat) => {
      const updated = battleFormulas.loadout({ ...character, combat, magic }, build.mode);
      if (!result.fight) return battleFormulas.practiceRun(updated, target, 1, seconds);
      return circling
        ? battleFormulas.circlingRun(updated, target, seconds, movement)
        : battleFormulas.stationaryRun(updated, target, seconds);
    };
  }

  function manaDelayNotes(result) {
    const { skill, time, needed } = result.firstDelay;
    const pending = result.spells.filter(spell => spell.delays > 0);
    const first = "Первым ждало заклинание «" + name(skill) + "». " +
      (time === 0 ? "На старте" : "На " + number.format(time) + " с") +
      " ему не хватило " + number.format(Math.ceil(needed)) + " маны.";
    if (pending.length <= 1) return [first];
    const names = pending.map(spell => "«" + name(spell.skill.id) + "»").join(", ");
    return [first, "За весь прогон ману ждали: " + names + "."];
  }

  function manaOption(context, simulate) {
    const { character: { combat, magic }, result } = context;
    const focus = result.spells.find(spell => spell.skill.id === result.firstDelay.skill);
    const damage = run => run.fight?.damageDealt ?? run.spells.reduce((sum, spell) => sum + spell.practiceDamage, 0);
    const baselineDamage = damage(result);
    let removesDelay;
    let partial;
    for (const [stat, scale, unit] of [
      ["maxMp", [1.05, 1.1, 1.2, 1.35, 1.5, 1.75, 2, 3], "запас маны"],
      ["manaPerSecond", [1.1, 1.25, 1.5, 2, 3], "восстановление маны"],
    ]) {
      if (!(combat[stat] > 0)) continue;
      for (const factor of scale) {
        const value = Math.ceil(combat[stat] * factor);
        const estimate = simulate(magic, { ...combat, [stat]: value });
        if (!estimate) continue;
        const amount = number.format(value) + (stat === "maxMp" ? "" : " в секунду");
        const action = "Подними " + unit + " в профиле до " + amount + ".";
        if (!estimate.firstDelay && won(estimate)) return action + " В повторном расчёте маны хватило на " +
          (estimate.outcome === "survived" ? "весь прогон." : "победу.");
        if (!estimate.firstDelay && !result.fight) return action + " В расчёте расхода заклинания перестали ждать ману.";
        if (!estimate.firstDelay && !won(result) && !removesDelay &&
            (estimate.outcome === "timeout" || estimate.duration >= result.duration)) {
          removesDelay = action + " В модели ожидание маны исчезло. Для победы понадобится ещё изменение сборки.";
        }
        const updated = estimate.spells.find(spell => spell.skill.slot === focus?.skill.slot);
        const output = damage(estimate);
        const comparable = !result.fight || (won(result)
          ? won(estimate) && estimate.duration <= result.duration && output >= baselineDamage
          : won(estimate) || estimate.outcome === result.outcome &&
            estimate.duration >= result.duration && output >= baselineDamage);
        const gainedCasts = focus && updated && updated.casts > focus.casts;
        const gainedDamage = baselineDamage > 0 && output >= 1.1 * baselineDamage;
        if (comparable && (gainedCasts || gainedDamage) &&
            (!partial || factor < partial.factor || factor === partial.factor && output > partial.output)) {
          partial = { action, factor, estimate, gainedCasts, casts: updated?.casts, output };
        }
      }
    }
    if (removesDelay) return removesDelay;
    if (!partial) return undefined;
    const improvement = partial.gainedCasts
      ? " Число срабатываний «" + name(focus.skill.id) + "» выросло с " +
        number.format(focus.casts) + " до " + number.format(partial.casts) + "."
      : " Урон за прогон вырос примерно на " + number.format(Math.round(100 * (partial.output / baselineDamage - 1))) + " %.";
    const limit = partial.estimate.firstDelay ? " Часть задержек сохраняется." : "";
    const outcome = result.fight && !won(partial.estimate) ? " Этого изменения до победы не хватило." : "";
    return "Проверенный вариант. " + partial.action + improvement + limit + outcome;
  }

  function swapOption(context, simulate) {
    const { result, character: { magic }, calculation: { build: { mode } } } = context;
    const equipped = magic.filter(spell => spell[mode] > 0);
    const available = magic.filter(spell => isLearned(spell) && !(spell[mode] > 0));
    let best;
    for (const old of equipped) {
      for (const replacement of available) {
        const estimate = simulate(magic.map(spell => {
          if (spell === old) return { ...spell, [mode]: 0 };
          if (spell === replacement) return { ...spell, [mode]: old[mode] };
          return spell;
        }));
        if (!estimate || !estimate.spells.some(spell => spell.casts > 0)) continue;
        const helps = result.fight
          ? won(estimate) && (!won(result) || !estimate.firstDelay && estimate.duration <= result.duration &&
            estimate.fight.damageDealt >= result.fight.damageDealt - .01)
          : !estimate.firstDelay;
        if (!helps) continue;
        const score = estimate.outcome === "victory" ? -estimate.duration :
          estimate.fight?.damageDealt ?? -estimate.spent;
        if (!best || score > best.score) best = { old, replacement, estimate, score };
      }
    }
    if (!best) return undefined;
    return "Поставь «" + name(best.replacement.id) + "» вместо «" + name(best.old.id) +
      "» в слот " + best.old[mode] + ". " + (result.fight ? outcomeText(best.estimate)
      : "В проверке расхода после этой замены заклинания перестали ждать ману.");
  }

  function outcomeText(estimate) {
    return estimate.outcome === "survived"
      ? "С этим изменением в модели герой продержался " + number.format(estimate.duration) + " с."
      : "Этого изменения в модели хватило для победы за " + number.format(estimate.duration) + " с.";
  }

  function levelOption(context, simulate) {
    const { character: { magic }, calculation: { build: { mode } } } = context;
    const skills = magic.filter(spell => spell[mode] > 0 && isLearned(spell) && spell.level < 20);
    const preview = (first, level, second, otherLevel) => simulate(magic.map(spell => {
      if (spell === first) return { ...spell, level };
      if (spell === second) return { ...spell, level: otherLevel };
      return spell;
    }));
    let best;
    const atMax = [];
    for (const spell of skills) {
      const estimate = preview(spell, 20);
      if (estimate) atMax.push({ spell, estimate });
      for (const level of new Set([Math.min(20, spell.level + 4), 20])) {
        const run = level === 20 ? estimate : preview(spell, level);
        if (!won(run)) continue;
        let chosen = { level, run };
        for (let next = spell.level + 1; next < level; next++) {
          const earlier = preview(spell, next);
          if (!won(earlier)) continue;
          chosen = { level: next, run: earlier };
          break;
        }
        if (!best || chosen.level - spell.level < best.level - best.spell.level) {
          best = { spell, ...chosen };
        }
        break;
      }
    }
    const change = (spell, level) => "«" + name(spell.id) + "» до " + level + "-го уровня";
    if (best) return "Прокачай " + change(best.spell, best.level) + ". " + outcomeText(best.run);
    // Limit combination checks to equipped spells whose individually tested level 20 gives the best result.
    const score = ({ estimate }) => (context.calculation.target.titan || context.calculation.target.night)
      ? estimate.duration : (estimate.outcome === "timeout" ? 1 : 0) - estimate.fight.bossHp / estimate.fight.enemyMaxHp;
    const candidates = atMax.sort((a, b) => score(b) - score(a)).slice(0, 4);
    for (const [index, { spell }] of candidates.entries()) {
      for (const { spell: other } of candidates.slice(index + 1)) {
        const result = preview(spell, 20, other, 20);
        if (won(result)) {
          return "Прокачай вместе " + change(spell, 20) + " и " + change(other, 20) +
            ". " + outcomeText(result);
        }
      }
    }
    return undefined;
  }

  function* nightSlotChanges(magic, mode) {
    const slots = Array.from({ length: 10 }, (_, index) => magic.find(spell => spell[mode] === index + 1));
    const available = magic.filter(spell => isLearned(spell) && !(spell[mode] > 0) && spell.id !== "arcane-echo");
    for (const [index, equipped] of slots.entries()) {
      const slot = index + 1;
      for (const spell of available) {
        const action = equipped
          ? "Поставь «" + name(spell.id) + "» вместо «" + name(equipped.id) + "» в слот " + slot + "."
          : "Поставь «" + name(spell.id) + "» в свободный слот " + slot + ".";
        yield { action, changes: new Map([[spell, slot], ...(equipped ? [[equipped, 0]] : [])]),
          key: spell.id, slot };
      }
      if (!equipped) continue;
      for (let otherIndex = index + 1; otherIndex < slots.length; otherIndex++) {
        const other = slots[otherIndex];
        if (!other) continue;
        const otherSlot = otherIndex + 1;
        yield { action: "Поменяй местами «" + name(equipped.id) + "» (слот " + slot + ") и «" +
          name(other.id) + "» (слот " + otherSlot + ").",
        changes: new Map([[equipped, otherSlot], [other, slot]]), key: "порядок" };
      }
    }
  }

  async function nightSurvivalAdvice(context, simulate, isCurrent) {
    const { character: { magic }, calculation: { build: { mode } }, result, alternative, circling } = context;
    const time = run => number.format(run.duration) + " с";
    const advice = [`Текущая сборка продержалась ${time(result)}. Последний удар в модели — «${result.fight.fatal.source}».`];
    if (result.firstDelay) advice.push(...manaDelayNotes(result));
    const candidates = [];
    let checked = 0;
    async function evaluate(spells) {
      if (++checked % 16 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      return isCurrent() ? simulate(spells) : null;
    }
    const runChanges = changes => evaluate(magic.map(spell =>
      changes.has(spell) ? { ...spell, [mode]: changes.get(spell) } : spell));
    const compare = (a, b) => b.estimate.duration - a.estimate.duration ||
      b.estimate.fight.hp - a.estimate.fight.hp || b.estimate.minimum - a.estimate.minimum;

    for (const change of nightSlotChanges(magic, mode)) {
      const estimate = await runChanges(change.changes);
      if (!isCurrent()) return [];
      if (estimate?.fight) candidates.push({ ...change, estimate });
    }
    candidates.sort(compare);
    const improves = ({ estimate }) => estimate.duration > result.duration + .01;
    const best = [];
    const shown = new Set();
    for (const candidate of candidates) {
      if (!improves(candidate)) break;
      if (shown.has(candidate.key)) continue;
      best.push(candidate);
      shown.add(candidate.key);
      if (best.length === 3) break;
    }

    if (!best.length) {
      // Check pairs of distinct, compatible replacements drawn from the strongest single trials.
      const replacements = candidates.filter(candidate => candidate.slot);
      const shortList = [...new Set(replacements.map(candidate => candidate.key))].slice(0, 8);
      for (const [index, firstKey] of shortList.entries()) {
        const first = replacements.find(candidate => candidate.key === firstKey);
        for (const secondKey of shortList.slice(index + 1)) {
          const second = replacements.find(candidate => candidate.key === secondKey && candidate.slot !== first.slot);
          if (!second) continue;
          const estimate = await runChanges(new Map([...first.changes, ...second.changes]));
          if (!isCurrent()) return [];
          if (!estimate?.fight) continue;
          const pair = { estimate, action: first.action + " " + second.action };
          if (improves(pair) && (!best.length || compare(pair, best[0]) < 0)) best[0] = pair;
        }
      }
    }

    if (!best.length) {
      const upgrades = [];
      for (const skill of magic.filter(spell => spell[mode] > 0 && isLearned(spell))) {
        for (let level = skill.level + 1; level <= 20; level++) {
          const estimate = await evaluate(magic.map(spell => spell === skill ? { ...spell, level } : spell));
          if (!isCurrent()) return [];
          if (estimate?.fight && improves({ estimate })) {
            upgrades.push({ estimate, skill, level,
              action: "Оставь «" + name(skill.id) + "» в слоте " + skill[mode] + " и подними до " + level + "-го уровня." });
          }
        }
      }
      upgrades.sort((a, b) => compare(a, b) || a.level - b.level);
      if (upgrades.length) {
        advice.push("Из проверенных изменений время выживания увеличила прокачка.");
        const strongest = upgrades[0];
        const earlier = upgrades.filter(option => option.skill === strongest.skill && option.level < strongest.level &&
          option.estimate.duration >= result.duration + .5).sort((a, b) => a.level - b.level)[0];
        if (earlier) best.push(earlier);
        best.push(strongest);
      }
    }

    for (const { action, estimate } of best) {
      const duration = estimate.outcome === "survived" ? "выдержал все " : "продержался ";
      const mana = estimate.firstDelay ? " Ману первым ждало «" + name(estimate.firstDelay.skill) + "»." : "";
      advice.push(action + " В модели герой " + duration + time(estimate) +
        " (+" + number.format(estimate.duration - result.duration) + " с)." + mana);
    }
    if (!best.length) advice.push("Проверенные замены, перестановки и уровни изученных заклинаний не продлили бой при этих настройках.");
    if (alternative?.duration > result.duration + .01) {
      advice.push((circling ? "Бой стоя" : "Бег по кругу") + " с текущей сборкой · " + time(alternative) + " в модели.");
    }
    return advice;
  }

  function lack(context, simulate) {
    const { result, alternative, paths, calculation: { target }, circling } = context;
    const advice = [];
    if (!result.fight) {
      if (!result.spells.length) return ["Для расчёта расхода маны поставь активное заклинание в сборку этого режима."];
      if (result.firstDelay) {
        advice.push(...manaDelayNotes(result));
        const mana = manaOption(context, simulate);
        const swap = swapOption(context, simulate);
        if (mana) advice.push(mana);
        if (swap) advice.push(swap);
        if (!mana && !swap) advice.push("Среди проверенных прибавок маны и замен заклинаний подходящего улучшения не нашлось.");
      } else {
        advice.push("Для расхода заклинаний маны хватило за весь прогон.");
      }
      advice.push("Эта проверка оценивает только ману. Исход боя и выживаемость зависят от параметров противника, которых нет в загруженном профиле.");
      return advice;
    }
    if (won(result) && !result.firstDelay) {
      return [result.outcome === "survived"
        ? "Герой выдержал весь прогон, и заклинания не ждали ману. Для этого сценария сборку можно оставить как есть."
        : "В этом бою хватило маны, урона и защиты. Для выбранной цели сборку можно оставить как есть."];
    }
    if (result.outcome === "survived") advice.push("Герой выдержал весь прогон.");
    else if (result.outcome === "victory") advice.push("Ты выиграл этот бой.");
    else if (target.titan) advice.push("Проклятие остановило попытку раньше 3 минут.");
    else if (target.night) advice.push(result.fight.fatal.source === "Молния"
      ? "Герой погиб от молнии. Для этого сценария сравни защиту от входящего урона, щиты и лечение."
      : "Герой погиб от удара моба. Проверь, продержится ли он дольше со щитом или контролем.");
    else if (result.outcome === "defeat") advice.push("Герой погиб от удара врага прежде, чем успел добить его.");
    else advice.push("Урон не успел добить цель за выбранное время.");
    if (!result.firstDelay) advice.push("Маны до конца прогона хватило.");
    else {
      advice.push(...manaDelayNotes(result));
      const tip = manaOption(context, simulate);
      if (tip) advice.push(tip);
    }
    const swap = swapOption(context, simulate);
    if (won(result)) {
      if (swap) advice.push(swap);
      return advice;
    }
    if (won(alternative)) {
      advice.push((circling ? "Попробуй бой стоя." : "Попробуй бег по кругу.") +
        " " + outcomeText(alternative));
    }
    if (swap) advice.push(swap);
    const level = levelOption(context, simulate);
    if (level) advice.push(level);
    if (won(alternative) || swap || level) return advice;

    const path = paths[0];
    const factor = amount => number.format(Math.round(amount * 100)) + " %";
    const upgrade = path && {
      health: () => "Подними максимум здоровья до " + number.format(Math.ceil(context.character.combat.maxHp * path.factor)) + " HP.",
      damage: () => "Усиль урон оружия и заклинаний примерно на " + factor(path.factor - 1) + ".",
      incoming: () => "Уменьши получаемый урон примерно на " + factor(1 - path.factor) + ".",
      combined: () => "Усиль урон примерно на " + factor(path.factor - 1) +
        " и уменьши получаемый урон на " + factor(1 - path.incomingFactor) + ".",
    }[path.skill]();
    if (upgrade) advice.push(upgrade + " С таким изменением модель показала победу.");
    else advice.push("Среди проверенных замен и уровней заклинаний подходящего варианта пока не нашлось.");
    return advice;
  }

  function surplus(context, simulate) {
    const { result, calculation: { build }, character: { combat, magic } } = context;
    const advice = [];
    const excessCooldown = build.excessCooldown >= .00005;
    if (excessCooldown) {
      advice.push("Ускорение заклинаний уже дошло до потолка 60 %. Свыше него набралось ещё " +
        number.format(build.excessCooldown * 100) + " п. п. При той же сборке часть фокусирования можно заменить, сохранив общий бонус 60 %.");
    }
    if (result.firstDelay) {
      advice.push("В ходе боя заклинания ждали ману. Даже если к концу осталась мана, запас лучше пока оставить.");
      return advice;
    }
    if (!result.spells.some(spell => spell.casts > 0)) {
      advice.push("В этом прогоне активные заклинания не применялись. По остатку маны оценить запас сборки нельзя.");
      return advice;
    }
    advice.push("К концу прогона осталось " + number.format(Math.round(result.mana)) +
      " маны. Самый низкий запас за весь прогон — " + number.format(Math.round(result.minimum)) + ".");
    if (!won(result)) return advice;
    for (const factor of [.7, .8, .9, .95]) {
      const maxMp = Math.ceil(combat.maxMp * factor);
      const estimate = simulate(magic, { ...combat, maxMp });
      if (won(estimate) && !estimate.firstDelay && estimate.duration <= result.duration &&
          estimate.fight.hp >= result.fight.hp - .01 &&
          (!context.calculation.target.titan || estimate.fight.damageDealt >= result.fight.damageDealt - .01) &&
          (!context.calculation.target.night || estimate.fight.nightKills >= result.fight.nightKills)) {
        advice.push("В модели хватило бы и " + number.format(maxMp) +
          " максимальной маны в профиле при том же восстановлении. Это запас для этой цели и выбранной тактики.");
        return advice;
      }
    }
    advice.push("С проверенными меньшими запасами результат ухудшился или заклинания начинали ждать. Пока оставь текущий запас.");
    return advice;
  }

  function get(kind, context, isCurrent = () => true) {
    if (!context?.result) return ["В профиле не хватает данных для оценки маны. Обнови профиль и попробуй снова."];
    const simulate = simulator(context);
    if (kind === "shortage" && context.calculation.target.night && context.result.outcome === "defeat") {
      return nightSurvivalAdvice(context, simulate, isCurrent);
    }
    return kind === "shortage" ? lack(context, simulate) : surplus(context, simulate);
  }

  return { get };
})();
