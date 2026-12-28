"use strict";

const buildAdvice = (() => {
  const number = new Intl.NumberFormat("ru", { maximumFractionDigits: 2 });
  const won = run => run?.outcome === "victory" || run?.outcome === "survived";
  const name = id => spellTitle({ id });
  const isLearned = spell => Number.isInteger(spell?.level) && spell.level > 0 && spellCalculator.find(spell.id);

  function simulator({ character, calculation, seconds, circling, result }) {
    const { build, target, movement } = calculation;
    return (magic, combat = character.combat) => {
      const updated = battleFormulas.loadout({ ...character, combat, magic }, build.mode, undefined, build.allyAuras, build.auraUptime);
      if (!result.fight) return battleFormulas.practiceRun(updated, target, calculation.practiceTargets ?? 1, seconds);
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
    const score = ({ estimate }) => (context.calculation.target.titan || (context.calculation.target.night && !context.calculation.target.wavePack))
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

  function* slotChanges(magic, mode) {
    const slots = Array.from({ length: 10 }, (_, index) => magic.find(spell => spell[mode] === index + 1));
    const available = magic.filter(spell => isLearned(spell) && !(spell[mode] > 0) && spell.id !== "arcane-echo");
    for (const [index, equipped] of slots.entries()) {
      const slot = index + 1;
      for (const spell of available) {
        const suggestion = equipped
          ? "Поставь «" + name(spell.id) + "» вместо «" + name(equipped.id) + "» в слот " + slot + "."
          : "Поставь «" + name(spell.id) + "» в свободный слот " + slot + ".";
        const action = spell.remembered ? suggestion + " Уровень из памяти: " + spell.level + "." : suggestion;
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

  function* catalogueChanges(magic, mode, refine) {
    const known = new Set(magic.filter(isLearned).map(spell => spellCalculator.find(spell.id).id));
    const slots = Array.from({ length: 10 }, (_, index) => magic.find(spell => spell[mode] === index + 1));
    for (const { id } of spellCatalog) {
      if (known.has(id) || id === "arcane-echo" || (refine && id !== refine.id)) continue;
      const levels = refine ? Array.from({ length: refine.level - 1 }, (_, index) => index + 1) : [1, 10, 20];
      for (const level of levels) {
        for (const [index, equipped] of slots.entries()) {
          const slot = index + 1;
          if (refine && slot !== refine.slot) continue;
          const action = "Расчётный вариант · «" + name(id) + "» · ур. " + level + " · слот " +
            slot + (equipped ? " вместо «" + name(equipped.id) + "»." : ".");
          const spells = magic.filter(spell => spellCalculator.find(spell.id)?.id !== id)
            .map(spell => spell === equipped ? { ...spell, [mode]: 0 } : spell);
          spells.push({ id, level, [mode]: slot });
          yield { action, spells, level, id, slot };
        }
      }
    }
  }

  function* currentChanges(magic, mode, smallUpgrade = false) {
    for (const change of slotChanges(magic, mode)) {
      yield { ...change, spells: magic.map(spell =>
        change.changes.has(spell) ? { ...spell, [mode]: change.changes.get(spell) } : spell) };
    }
    for (const spell of magic.filter(entry => entry[mode] > 0 && isLearned(entry) && entry.level < 20 && entry.id !== "arcane-echo")) {
      for (const level of new Set([Math.min(spell.level + 2, 20), 20])) {
        yield { level, addedLevels: level - spell.level, action: "Оставь «" + name(spell.id) + "» в слоте " + spell[mode] +
          " и подними до " + level + "-го уровня.",
        spells: magic.map(entry => entry === spell ? { ...spell, level } : entry) };
      }
    }
  }

  const compareScores = (a, b) => {
    for (const [index, value] of a.entries()) {
      if (Math.abs(value - b[index]) > .00001) return value - b[index];
    }
    return 0;
  };

  async function findImprovement(changes, simulate, baseline, score, isCurrent) {
    let best;
    let checked = 0;
    for (const change of changes) {
      if (++checked % 8 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      if (!isCurrent()) return null;
      const run = simulate(change.spells);
      if (!run) continue;
      const value = score(run);
      if (compareScores(value, baseline) <= 0) continue;
      const comparison = best ? compareScores(value, best.score) : 1;
      if (comparison > 0 || (comparison === 0 && (change.level ?? 0) < (best.level ?? 0))) {
        best = { action: change.action, level: change.level, id: change.id, slot: change.slot, run, score: value };
      }
    }
    return best;
  }

  const waits = run => run.spells.reduce((sum, spell) => sum + spell.delays, 0);
  const practiceDamage = run => run.spells.reduce((sum, spell) => sum + (spell.practiceDamage ?? 0), 0);
  const sec = value => number.format(value) + " с";
  const signed = value => (value > 0 ? "+" : value < 0 ? "−" : "") + number.format(Math.abs(value));

  function fieldScore(run, target) {
    if (!run.fight) return [-waits(run), practiceDamage(run)];
    if (target.wavePack) {
      if (run.outcome === "victory") return [2, -run.duration];
      return [Number(run.outcome === "timeout"), run.fight.nightKills, run.duration];
    }
    if (target.night) return [run.duration];
    if (target.titan) return [run.duration, run.fight.damageDealt];
    const hpRemoved = 1 - run.fight.bossHp / run.fight.enemyMaxHp;
    if (run.outcome === "victory") return [2, -run.duration];
    if (run.outcome === "timeout") return [1, hpRemoved];
    return [0, run.duration, hpRemoved];
  }

  function fieldOutcome(run, original, target) {
    if (!run.fight) {
      const damage = practiceDamage(run) - practiceDamage(original);
      return "В проверке сборки число задержек " + waits(original) + " → " + waits(run) +
        ". Урон магии " + signed(damage) + ".";
    }
    if (target.titan || (target.night && !target.wavePack)) {
      const time = run.duration - original.duration;
      return "В модели " + sec(run.duration) + " выживания (" + signed(time) + " с)." +
        (target.titan ? " Урон Титану " + signed(run.fight.damageDealt - original.fight.damageDealt) + "." : "");
    }
    if (run.outcome === "victory") return "Победа в модели за " + sec(run.duration) +
      (original.outcome === "victory" ? " (" + signed(run.duration - original.duration) + " с)." : ".");
    if (target.wavePack) return "В модели побеждено " + run.fight.nightKills + " из " + target.nightPackSize + " мобов.";
    const health = new Intl.NumberFormat("ru", { style: "percent", maximumFractionDigits: 2 });
    return "В модели герой продержался " + sec(run.duration) + " (" + signed(run.duration - original.duration) +
      " с). У цели осталось " + health.format(run.fight.bossHp / run.fight.enemyMaxHp) + " HP.";
  }

  async function catalogueImprovement(magic, mode, simulate, baseline, score, isCurrent) {
    const preview = await findImprovement(catalogueChanges(magic, mode), simulate, baseline, score, isCurrent);
    if (!preview || preview.level === 1 || !isCurrent()) return preview;
    const lower = await findImprovement(catalogueChanges(magic, mode, preview), simulate, baseline, score, isCurrent);
    return lower && compareScores(lower.score, preview.score) >= 0 ? lower : preview;
  }

  async function modeSpellAdvice(context, simulate, isCurrent, catalogueOnly = false) {
    const { character: { magic }, calculation: { build: { mode }, target }, result } = context;
    const baseline = fieldScore(result, target);
    const score = run => !result.fight && practiceDamage(run) < baseline[1] - .01
      ? baseline : fieldScore(run, target);
    const current = catalogueOnly ? null : await findImprovement(currentChanges(magic, mode), simulate, baseline, score, isCurrent);
    const preview = await catalogueImprovement(magic, mode, simulate, baseline, score, isCurrent);
    return [current, preview].filter(Boolean).map(option => option.action + " " + fieldOutcome(option.run, result, target));
  }

  const protectedArenaProfiles = new Set(["524955666", "1200589114"]);

  function arenaAdviceAvailable(entries, index) {
    const opponent = entries[1 - index];
    return Boolean(opponent) && ![opponent.id, opponent.profileId].some(id =>
      protectedArenaProfiles.has(String(id ?? "").replace(/^0+(?=\d)/, "")));
  }

  async function arenaAdvice(entries, scenarios, index, isCurrent) {
    if (!arenaAdviceAvailable(entries, index)) return [];
    const { character } = entries[index];
    const mode = "pvpSlot";
    const magic = Array.isArray(character.magic) ? character.magic : [];
    const builds = entries.map(({ character }) => battleFormulas.loadout(character, mode));
    const total = samples => samples.reduce((sum, sample) => sum + sample.count, 0);
    const wins = samples => samples.reduce((sum, sample) => sum + sample.wins[index], 0);
    const manaDelays = samples => samples.reduce((sum, sample) => sum + sample.delays[index], 0);
    const sumForPlayer = (samples, key) => samples.reduce((sum, sample) => sum + sample[key][index], 0);
    const score = samples => [
      wins(samples),
      -sumForPlayer(samples, "closeWins"),
      -manaDelays(samples),
      sumForPlayer(samples, "lowestHp"),
      samples.reduce((sum, sample) => sum + sample.margin * (index === 0 ? 1 : -1), 0),
    ];
    const estimate = updated => scenarios.map(scenario =>
      battleFormulas.arenaSample(updated, scenario.tactics, Math.min(scenario.count, 3), scenario));
    const baseline = score(scenarios);
    const shortlist = [];
    const sortRanked = (first, second) => compareScores(second.rank, first.rank) ||
      (first.addedLevels ?? 0) - (second.addedLevels ?? 0);
    let checked = 0;
    function* changes() {
      yield* currentChanges(magic, mode, true);
      for (const change of catalogueChanges(magic, mode)) if (change.level === 1) yield change;
    }
    for (const change of changes()) {
      if (++checked % 2 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      if (!isCurrent()) return [];
      const updated = builds.map((build, position) => position === index
        ? battleFormulas.loadout({ ...character, magic: change.spells }, mode) : build);
      const rank = score(estimate(updated));
      shortlist.push({ ...change, updated, rank });
      shortlist.sort(sortRanked);
      if (shortlist.length > 10) shortlist.pop();
    }
    const verified = [];
    for (const change of shortlist) {
      const samples = [];
      for (const scenario of scenarios) {
        await new Promise(resolve => setTimeout(resolve, 0));
        if (!isCurrent()) return [];
        samples.push(battleFormulas.arenaSample(change.updated, scenario.tactics, scenario.count, scenario));
      }
      const rank = score(samples);
      const improved = compareScores(rank, baseline) > 0;
      const beforeLow = sumForPlayer(scenarios, "lowestHp") / scenarios.length;
      const afterLow = sumForPlayer(samples, "lowestHp") / samples.length;
      const format = value => number.format(value * 100) + " %";
      const metrics = [
        ["Победы в серии", wins(scenarios) + " → " + wins(samples) + " из " + total(samples)],
        ["Средний минимум HP", format(beforeLow) + " → " + format(afterLow)],
      ];
      const closeBefore = sumForPlayer(scenarios, "closeWins");
      const closeAfter = sumForPlayer(samples, "closeWins");
      if (closeBefore || closeAfter) metrics.push(["Победы с HP ≤ 20 %", closeBefore + " → " + closeAfter]);
      if (manaDelays(scenarios) || manaDelays(samples)) metrics.push([
        "Ожидание маны", manaDelays(scenarios) + " → " + manaDelays(samples),
      ]);
      verified.push({ ...change, rank, improved, metrics });
    }
    verified.sort(sortRanked);
    const improvements = verified.filter(option => option.improved);
    return improvements.length ? improvements.slice(0, 3) : verified.slice(0, 2);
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

    for (const change of slotChanges(magic, mode)) {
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
    if (!best.length) advice.push("Проверенные замены, перестановки и уровни известных заклинаний не продлили бой при этих настройках.");
    if (alternative?.duration > result.duration + .01) {
      advice.push((circling ? "Бой стоя" : "Бег по кругу") + " с текущей сборкой · " + time(alternative) + " в модели.");
    }
    return advice;
  }

  function lack(context, simulate, testedSpells = false) {
    const { result, alternative, paths, calculation: { target }, circling } = context;
    const advice = [];
    if (!result.fight) {
      if (!result.spells.length) return ["Для расчёта расхода маны поставь активное заклинание в сборку этого режима."];
      if (result.firstDelay) {
        advice.push(...manaDelayNotes(result));
        const mana = manaOption(context, simulate);
        const swap = testedSpells ? undefined : swapOption(context, simulate);
        if (mana) advice.push(mana);
        if (swap) advice.push(swap);
        if (!mana && !swap && !testedSpells) advice.push("Среди проверенных прибавок маны и замен заклинаний подходящего улучшения не нашлось.");
      } else {
        advice.push("Для расхода заклинаний маны хватило за весь прогон.");
      }
      advice.push("Эта проверка оценивает только ману. Исход боя и выживаемость зависят от параметров противника, которых нет в загруженном профиле.");
      return advice;
    }
    if (won(result) && !result.firstDelay) {
      return [result.outcome === "survived"
        ? "Герой выдержал весь прогон, и заклинания не ждали ману."
        : "В этом бою хватило маны, урона и защиты."];
    }
    if (result.outcome === "survived") advice.push("Герой выдержал весь прогон.");
    else if (result.outcome === "victory") advice.push("Ты выиграл этот бой.");
    else if (target.titan) advice.push("Проклятие остановило попытку раньше 3 минут.");
    else if (target.wavePack) advice.push("Побеждено " + result.fight.nightKills + " из " + target.nightPackSize + " мобов.");
    else if (target.night) advice.push(result.fight.fatal?.source === "Молния"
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
    const swap = testedSpells ? undefined : swapOption(context, simulate);
    if (won(result)) {
      if (swap) advice.push(swap);
      return advice;
    }
    if (won(alternative)) {
      advice.push((circling ? "Попробуй бой стоя." : "Попробуй бег по кругу.") +
        " " + outcomeText(alternative));
    }
    if (swap) advice.push(swap);
    const level = testedSpells ? undefined : levelOption(context, simulate);
    if (level) advice.push(level);
    if (won(alternative) || swap || level) return advice;

    const path = paths?.[0];
    const factor = amount => number.format(Math.round(amount * 100)) + " %";
    const upgrade = path && {
      health: () => "Подними максимум здоровья до " + number.format(Math.ceil(context.character.combat.maxHp * path.factor)) + " HP.",
      damage: () => "Усиль урон оружия и заклинаний примерно на " + factor(path.factor - 1) + ".",
      incoming: () => "Уменьши получаемый урон примерно на " + factor(1 - path.factor) + ".",
      combined: () => "Усиль урон примерно на " + factor(path.factor - 1) +
        " и уменьши получаемый урон на " + factor(1 - path.incomingFactor) + ".",
    }[path.skill]();
    if (upgrade) advice.push(upgrade + " С таким изменением модель показала победу.");
    else if (!testedSpells) advice.push("Среди проверенных замен и уровней заклинаний подходящего варианта пока не нашлось.");
    return advice;
  }

  function surplus(context) {
    const { result, calculation: { build } } = context;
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
    advice.push("Остаток маны относится к текущей сборке. Изменение максимальной маны может повлиять на восстановление через «Медитацию» и на стоимость некоторых заклинаний.");
    return advice;
  }

  const slotsOf = (magic, mode) => Array.from({ length: 10 }, (_, index) =>
    magic.find(spell => spell[mode] === index + 1)?.id);

  async function searchSlotBuilds(start, mode, simulate, compare, locked, isCurrent, width = 3) {
    const keyOf = magic => slotsOf(magic, mode).join("|");
    const seen = new Set([keyOf(start.magic)]);
    let leaders = [start];
    let checked = 0;
    for (let round = 0; round < 3; round++) {
      const trials = leaders.slice();
      for (const candidate of leaders) {
        for (const { changes } of slotChanges(candidate.magic, mode)) {
          const spells = candidate.magic.map(spell =>
            changes.has(spell) ? { ...spell, [mode]: changes.get(spell) } : spell);
          if (locked.some(spell => !spells.some(entry => entry.id === spell.id && entry[mode] > 0))) continue;
          const key = keyOf(spells);
          if (seen.has(key)) continue;
          seen.add(key);
          if (++checked % 12 === 0) await new Promise(resolve => setTimeout(resolve, 0));
          if (!isCurrent()) return [];
          const run = simulate(spells);
          if (run) trials.push({ magic: spells, run });
        }
      }
      trials.sort(compare);
      // Retain distinct spell combinations so one priority order cannot crowd out other builds.
      const sets = new Set();
      leaders = trials.filter(trial => {
        const set = slotsOf(trial.magic, mode).sort().join("|");
        if (sets.has(set)) return false;
        sets.add(set);
        return true;
      }).slice(0, width);
    }
    return leaders;
  }

  function slotNotes(original, updated, mode) {
    const previous = slotsOf(original, mode);
    return slotsOf(updated, mode).flatMap((spell, index) => {
      if (previous[index] === spell) return [];
      const from = previous[index];
      const action = spell ? "поставь «" + name(spell) + "»" + (from ? " вместо «" + name(from) + "»" : "") :
        "сними «" + name(from) + "»";
      return ["Слот " + (index + 1) + " · " + action + "."];
    });
  }

  async function frontierAdvice(context, isCurrent) {
    const { character, calculation: { build, target, frontierGroupSize }, result, seconds } = context;
    const { magic } = character;
    const count = frontierGroupSize;
    const comparisonCount = count === 1 ? 5 : count;
    const lockedIds = new Set(["magic-shield", "emergency-barrier", "minor-heal", "reflection",
      "freeze", "time-warp", "curse", "berserk", "arcane-echo"]);
    const locked = magic.filter(spell => spell[build.mode] > 0 && lockedIds.has(spell.id));
    const evaluate = (spells, targets, duration) => battleFormulas.practiceRun(
      battleFormulas.loadout({ ...character, magic: spells }, build.mode), target, targets, duration);
    const score = run => [-waits(run), practiceDamage(run), run.minimum];
    const compare = (a, b) => compareScores(score(b.run), score(a.run));
    const sample = 60;
    const start = { magic, run: evaluate(magic, count, sample) };
    const leaders = await searchSlotBuilds(start, build.mode,
      spells => evaluate(spells, count, sample), compare, locked, isCurrent, 5);
    if (!isCurrent()) return [];
    const baseline = { magic, run: result };
    const trials = [baseline];
    for (const leader of leaders) {
      if (leader === start) continue;
      const run = evaluate(leader.magic, count, seconds);
      if (run) trials.push({ magic: leader.magic, run });
    }
    trials.sort(compare);
    const best = trials[0];
    const compact = new Intl.NumberFormat("ru", { notation: "compact", maximumFractionDigits: 2 });
    const describe = ({ magic, run }) => {
      const single = count === 1 ? run : evaluate(magic, 1, seconds);
      const group = count === comparisonCount ? run : evaluate(magic, comparisonCount, seconds);
      const dpm = estimate => compact.format(practiceDamage(estimate) * 60 / seconds);
      return "в минуту по одной цели " + dpm(single) + ", по " + comparisonCount + " целям " + dpm(group) +
        ". За 8 минут задержек маны " + waits(run) + ", нижний запас " + number.format(Math.round(run.minimum)) + ".";
    };
    const notes = ["Текущая сборка · " + describe(baseline)];
    const gain = practiceDamage(best.run) - practiceDamage(result);
    const meaningful = gain >= Math.max(1, practiceDamage(result) * .01);
    if (best !== baseline && (waits(best.run) < waits(result) || meaningful)) {
      notes.push("Лучший из проверенных вариантов · " + describe(best), ...slotNotes(magic, best.magic, build.mode));
    } else if (gain > 0) {
      notes.push("Прибавка урона от найденных перестановок меньше 1%. Для выбранного числа целей можно оставить текущие слоты.");
    } else {
      notes.push("Среди проверенных замен и перестановок не нашлось варианта с большим уроном без дополнительных задержек маны.");
    }
    if (locked.length) notes.push("Подбор сохраняет важные для боя заклинания: " +
      locked.map(spell => "«" + name(spell.id) + "»").join(", ") + ".");
    return notes;
  }

  async function championsAdvice(context, isCurrent) {
    const { scenario, id, run: baseline } = context.champions;
    const hero = scenario.teams.flat().find(entry => entry.id === id);
    const mode = clanChampions.mode;
    const equipped = hero.character.magic;
    const equippedIds = new Set(equipped.filter(spell => spell[mode] > 0).map(spell => spell.id));
    const learnt = new Map(context.character.magic.map(spell => [spell.id, { ...spell, [mode]: 0 }]));
    for (const spell of equipped) {
      if (equippedIds.has(spell.id) || !learnt.has(spell.id)) learnt.set(spell.id, spell);
    }
    const magic = [...learnt.values()];
    const compact = new Intl.NumberFormat("ru", { notation: "compact", maximumFractionDigits: 2 });
    const describe = result => compact.format(result.damage) + " урона за бой, " +
      compact.format(result.blocked) + " урона сдержано, " + compact.format(result.healed) +
      " HP восстановлено, в среднем " + number.format(result.support * 100) + "% HP в бою. " +
      "Минимум маны " + compact.format(result.minMana) + ", задержек за бой " + number.format(result.delays) + ".";
    const notes = ["Текущая сборка · " + describe(baseline)];
    if (baseline.delayedSpells.size) notes.push("В текущей сборке ждут ману · " +
      [...baseline.delayedSpells].map(([id, count]) => "«" + name(id) + "» (" + count + ")").join(", ") + ".");
    const copy = (changes) => magic.map(spell => changes.has(spell) ? { ...spell, [mode]: changes.get(spell) } : spell);
    const candidates = [...slotChanges(magic, mode)].map(change => ({ magic: copy(change.changes), change }));
    // Also test removing an aura, since its mana reserve can outweigh its shared bonus.
    for (const spell of magic.filter(entry => entry[mode] > 0 && entry.id.startsWith("aura-of-"))) {
      candidates.push({ magic: copy(new Map([[spell, 0]])), change: { key: spell.id, slot: spell[mode] } });
    }
    const score = (result, base, focus) => {
      const damage = (result.damage - base.damage) / Math.max(hero.character.combat.maxHp / 4, base.damage);
      const defense = (result.support - base.support) / Math.max(.15, base.support) +
        .5 * (result.teamHp - base.teamHp) / Math.max(1, base.teamHp);
      const mana = .04 * Math.max(0, result.delays - base.delays, result.delays / 4);
      return focus === "damage" ? damage + .4 * defense - mana : defense + .4 * damage - mana;
    };
    const screen = { limit: 20, maxWins: 1 };
    const quickBase = clanChampions.simulate(scenario, id, undefined, screen);
    const checked = [];
    for (const [index, candidate] of candidates.entries()) {
      if (index % 2 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      if (!isCurrent()) return [];
      checked.push({ ...candidate, estimate: clanChampions.simulate(scenario, id, candidate.magic, screen) });
    }
    const finalists = new Set();
    for (const focus of ["defense", "damage"]) {
      checked.sort((a, b) => score(b.estimate, quickBase, focus) - score(a.estimate, quickBase, focus));
      const picked = new Set();
      for (const candidate of checked) {
        if (picked.has(candidate.change.key)) continue;
        finalists.add(candidate);
        picked.add(candidate.change.key);
        if (picked.size === 5) break;
      }
    }
    for (const candidate of finalists) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (!isCurrent()) return [];
      candidate.run = clanChampions.simulate(scenario, id, candidate.magic);
    }
    const best = focus => [...finalists].filter(({ run }) => {
      const objectiveImproved = focus === "damage" ? run.damage > baseline.damage * 1.01 + 1 :
        run.support > baseline.support + .01 || run.teamHp > baseline.teamHp + .03;
      return objectiveImproved && run.delays <= baseline.delays + .01 &&
        run.support >= baseline.support * .8 && run.damage >= baseline.damage * .8 &&
        score(run, baseline, focus) > 0;
    }).sort((a, b) => score(b.run, baseline, focus) - score(a.run, baseline, focus))[0];
    const defense = best("defense");
    const damage = best("damage");
    if (defense) notes.push((defense === damage ? "Защита и урон" : "Для защиты") + " · " +
      describe(defense.run), ...slotNotes(magic, defense.magic, mode));
    if (damage && damage !== defense) notes.push("Для урона · " + describe(damage.run), ...slotNotes(magic, damage.magic, mode));
    if (!defense && !damage) notes.push("Можно оставить текущие слоты. Среди проверенных вариантов улучшения без дополнительных задержек маны не нашлось.");
    notes.push("Варианты проверены на тех же позициях и составах. Для аур учитывается эффект на союзников и резерв маны владельца.");
    return notes;
  }

  async function clanAdvice(context, simulate, isCurrent) {
    const { character: { magic }, calculation: { build: { mode }, target }, result } = context;
    const damage = run => run.fight?.damageDealt ?? run.totalDamage ?? practiceDamage(run);
    // Tower advice prioritizes actual damage, not zero mana delays at any cost.
    const score = run => target.clan === "tower"
      ? [damage(run), -(run.fight?.deaths ?? 0), -waits(run), run.minimum]
      : [Number(run.outcome !== "defeat"), damage(run), -waits(run), run.minimum];
    const compare = (a, b) => compareScores(score(b.run), score(a.run));
    const start = { magic, run: result };
    const locked = magic.filter(spell => spell[mode] > 0 && (
      spell.id === "arcane-echo" || (target.clan === "boss" &&
        (spell.id === "curse" || (spell.id === "magic-shield" && !Number.isFinite(target.receivedHit))))));
    const [best] = await searchSlotBuilds(start, mode, simulate, compare, locked, isCurrent);
    if (!best) return [];
    const names = new Intl.NumberFormat("ru", { notation: "compact", maximumFractionDigits: 2 });
    const describe = run => names.format(damage(run)) + " урона за " + sec(run.duration) +
      ", задержек маны " + waits(run) + ", минимум маны " + number.format(Math.round(run.minimum)) + ".";
    const advice = ["Текущая сборка · " + describe(result)];
    if (target.clan === "tower") advice.push("Одиночная модель: урон и ауры союзников не учтены. Сравнение условное; укажи фактический этаж и баф.");
    const improved = target.clan === "tower"
      ? damage(best.run) > damage(result) + .01 || (damage(best.run) >= damage(result) && waits(best.run) < waits(result))
      : (best.run.outcome !== "defeat" && result.outcome === "defeat") ||
        damage(best.run) > damage(result) + .01 || (damage(best.run) >= damage(result) && waits(best.run) < waits(result));
    if (best !== start && improved) {
      advice.push((target.clan === "tower" ? "С кандидатом в одиночной модели · " : "С проверенной сборкой в модели · ") + describe(best.run), ...slotNotes(magic, best.magic, mode));
    } else {
      advice.push("Среди проверенных замен и перестановок известных заклинаний выигрыш по урону или мане не найден.");
    }
    if (target.clan === "boss" && !Number.isFinite(target.receivedHit) && locked.some(spell => spell.id === "magic-shield")) {
      advice.push("Магический щит сохранён в кандидатах, пока нет данных об ответных ударах.");
    }
    if (target.clan === "boss") {
      advice.push("Подбор для одной попытки до 60 с. Убитый босс не возрождается внутри боя.");
      if (!result.fight) advice.push("Без HP босса рассчитан потенциальный общий урон за 60 с: обычные атаки, заморозка и проклятие учтены; ответные удары и бонусы за низкое HP цели не учтены.");
    }
    if (target.clan === "boss" && (!Number.isFinite(target.defense) || !Number.isFinite(target.mres))) advice.push("Защита и сопротивление босса не заданы: урон оценочный. Сам уровень пока не определяет характеристики автоматически.");
    if (target.clanBuff) advice.push(target.clan === "tower" ? "Учтён «Штурм» · +20% урона." : "Учтён «Натиск» · +20% урона.");
    return advice;
  }

  const storyOutcomes = { victory: "Победа", timeout: "Вышло время", defeat: "Поражение" };
  const storyResultRank = { victory: 3, mobPhase: 2, timeout: 2, defeat: 1 };

  function storyAdviceScore({ approach, boss, shadow }, survival) {
    if (shadow) {
      const [hero, enemy] = shadow.sides;
      return [storyResultRank[shadow.outcome], shadow.outcome === "victory" ? -shadow.duration : shadow.duration,
        hero.hp, hero.mana, shadow.recovery.mana, -enemy.hp];
    }
    const finish = approach.outcome === "victory";
    return [
      storyResultRank[boss?.outcome] ?? 0,
      boss?.outcome === "victory" ? -boss.storyElapsed : -(boss?.fight.bossHp ?? 0),
      boss?.fight.hp ?? 0,
      storyResultRank[approach.outcome] ?? 0,
      survival || !finish ? approach.fight.storyCleared : -approach.duration,
      approach.fight.hp, -(waits(approach) + (boss ? waits(boss) : 0)),
      boss ? Math.min(approach.minimum, boss.minimum) : approach.minimum,
    ];
  }

  function storyAdviceSummary({ approach, boss, shadow }) {
    const stat = value => number.format(Math.round(value));
    const elapsed = run => storyOutcomes[run.outcome] + " · " + sec(run.storyElapsed ?? run.duration);
    if (shadow) {
      const [hero, enemy] = shadow.sides;
      const result = shadow.outcome === "mobPhase" ? "Дожил до появления мобов · 1:00" : elapsed(shadow);
      const lines = [result + ", HP героя " + stat(hero.hp) + ", HP Тени " + stat(enemy.hp) +
        ", минимум маны " + stat(hero.minMana) + "."];
      if (shadow.outcome === "mobPhase") {
        lines.push("HP после колодца здоровья" + " · " + stat(shadow.recovery.hp) + ". " +
          "Мана после колодца маны" + " · " + stat(shadow.recovery.mana) + ".");
      }
      return lines;
    }
    const mana = run => ", минимум маны " + stat(run.minimum) + ", задержек " + waits(run) + ".";
    const lines = ["Подход по кругу · " + elapsed(approach) + ", групп зачищено " + approach.fight.storyCleared +
      ", HP героя " + stat(approach.fight.hp) + mana(approach)];
    if (boss) lines.push("К концу главы · " + elapsed(boss) + ", HP босса " + stat(boss.fight.bossHp) +
      ", HP героя " + stat(boss.fight.hp) + mana(boss));
    else lines.push("До босса не дошёл.");
    return lines;
  }

  async function storyAdvice(context, isCurrent) {
    const { character, calculation: { build, movement }, story } = context;
    const { targets, options, count, packs, champion } = story;
    const { mission, mob } = targets;
    const baseline = { approach: story.running, boss: story.bossRunning, shadow: story.shadow };
    const mode = build.mode;
    const score = run => storyAdviceScore(run, mission.survival);
    const notes = ["Подбор использует изученные навыки и их текущие известные уровни."];
    if (mission.mirror) {
      notes.push("На 1:00 появляются мобы. Если герой переживёт их атаку, он сможет добить Тень.", "Колодец маны полностью восстанавливает доступную ману героя.", "Колодец здоровья появляется во время бега и полностью восстанавливает HP героя.", "Итог после появления мобов зависит от их ударов и момента использования колодцев.");
    } else {
      notes.push("Бой со стражем использует остаток общего таймера в 30 минут.");
      if (mission.needsObjectiveTime && !Number.isFinite(options.objectiveTime)) notes.push("Время задачи оценивается по времени зачистки групп. Можно ввести своё время.");
      if (mission.needsStone && !(options.stoneTime > 0)) notes.push("Без введённого времени на плите страж считается уязвимым до конца таймера.");
    }
    notes.push("Текущая сборка", ...storyAdviceSummary(baseline));

    const baselineScore = score(baseline);
    const orderKey = magic => slotsOf(magic, mode).filter(Boolean).join("|");
    const seenOrders = new Set([orderKey(character.magic)]);
    let best;
    let checked = 0;
    for (const change of slotChanges(character.magic, mode)) {
      const magic = character.magic.map(spell => change.changes.has(spell)
        ? { ...spell, [mode]: change.changes.get(spell) } : spell);
      const key = orderKey(magic);
      if (seenOrders.has(key)) continue;
      seenOrders.add(key);
      if (mission.mirror || ++checked % 4 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      if (!isCurrent()) return [];
      const candidate = battleFormulas.loadout({ ...character, magic }, mode, undefined, build.allyAuras, build.auraUptime);
      let trial;
      if (mission.mirror) {
        const shadow = battleFormulas.storyShadowRun(candidate);
        if (!shadow) continue;
        trial = { shadow };
      } else {
        const approach = battleFormulas.storyApproach(candidate, mob, battleFormulas.storyDuration,
          count, packs, movement, champion);
        if (!approach?.fight) continue;
        const boss = battleFormulas.storyBossRun(candidate, targets, approach, movement, options);
        trial = { approach, boss };
      }
      const rating = score(trial);
      if (compareScores(rating, best?.rating ?? baselineScore) > 0) {
        best = { action: change.action, trial, rating };
      }
    }
    if (best) notes.push(best.action, "После изменения", ...storyAdviceSummary(best.trial));
    else notes.push("Среди проверенных перестановок и замен на текущих уровнях улучшения не нашлось.");
    return notes;
  }

  async function spellAdvice(context, simulate, isCurrent) {
    const { target } = context.calculation;
    const nightDefeat = target.night && !target.wavePack && context.result.outcome === "defeat";
    const options = await modeSpellAdvice(context, simulate, isCurrent, nightDefeat);
    if (!isCurrent()) return [];
    if (nightDefeat) return [...await nightSurvivalAdvice(context, simulate, isCurrent), ...options];
    if (!options.length) return lack(context, simulate);
    return [...options, ...lack(context, simulate, true)];
  }

  async function learnedWaveAdvice(context, simulate, isCurrent) {
    const { character: { magic }, calculation: { build: { mode }, target }, result } = context;
    const score = run => [...fieldScore(run, target), run.fight?.hp ?? 0, -waits(run), run.minimum];
    const compare = (a, b) => compareScores(score(b.run), score(a.run));
    const [best] = await searchSlotBuilds({ magic, run: result }, mode, simulate, compare, [], isCurrent, 2);
    if (!isCurrent()) return [];
    const notes = result.firstDelay ? manaDelayNotes(result) : [];
    if (result.firstDelay) notes.push(manaAdvice(context));
    if (!best || compare(best, { run: result }) >= 0) {
      return [...notes, "Среди проверенных перестановок и замен на текущих уровнях улучшения не нашлось."];
    }
    const outcome = best.run.outcome === "victory"
      ? "В боевом тесте все выбранные цели побеждены."
      : fieldOutcome(best.run, result, target);
    return [...slotNotes(magic, best.magic, mode), outcome, ...notes];
  }

  function modeAdvice(kind, context, isCurrent) {
    if (context?.calculation.build?.mode === "storySlot") {
      if (!context.story) return ["Сначала нажми «Рассчитать сюжет». Подсказка использует выбранную главу, круг и группы."];
      if (!context.story.running?.fight && !context.story.shadow) return ["В профиле не хватает данных для расчёта боя."];
      if (kind === "shortage") return storyAdvice(context, isCurrent);
    }
    if (!context?.result) return ["В профиле не хватает данных для оценки маны. Обнови профиль и попробуй снова."];
    if (context.calculation.target.champions) {
      const match = context.champions;
      if (!match) return ["Сначала нажми «Рассчитать 5 на 5»."];
      if (kind === "shortage") return championsAdvice(context, isCurrent);
      return ["Самый низкий запас маны за матч — " + number.format(Math.round(match.run.minMana)) +
        ". Задержек из-за маны — " + number.format(match.run.delays) + "."];
    }
    if (kind !== "shortage") return surplus(context);
    if (context.calculation.target.frontier) return frontierAdvice(context, isCurrent);
    const simulate = simulator(context);
    if (["slot", "bossSlot"].includes(context.calculation.build.mode)) return learnedWaveAdvice(context, simulate, isCurrent);
    return context.calculation.target.clan ? clanAdvice(context, simulate, isCurrent) :
      spellAdvice(context, simulate, isCurrent);
  }

  async function get(kind, context, isCurrent = () => true) {
    const advice = await modeAdvice(kind, context, isCurrent);
    const mode = context?.calculation?.build?.mode;
    if (!advice.length || !["slot", "bossSlot"].includes(mode)) return advice;
    const intro = [];
    if (kind === "shortage") intro.push("Подбор использует изученные навыки и их текущие известные уровни.");
    if (mode === "slot") intro.push("В игре нужно собрать 20 кристаллов для перехода на следующую волну.");
    return [...intro, ...advice];
  }

  // A separate search for players who cannot increase their stats or upgrade spells.
  async function manaCompensation(context, isCurrent = () => true) {
    if (!context?.result?.firstDelay) return ["В выбранной проверке задержек маны нет."];
    const { character: { magic }, calculation: { build: { mode } }, result } = context;
    const simulate = simulator(context);
    const protectedIds = new Set(["magic-shield", "emergency-barrier", "minor-heal", "reflection",
      "freeze", "time-warp", "mana-overflow", "berserk", "arcane-echo"]);
    // No-response tests cannot establish whether removing defensive or unknown spells is safe.
    const locked = magic.filter(spell => spell[mode] > 0 &&
      (protectedIds.has(spell.id) || !isLearned(spell)));
    const damage = run => run.fight?.damageDealt ?? run.totalDamage ?? practiceDamage(run);
    const baseDamage = damage(result);
    const compact = new Intl.NumberFormat("ru", { notation: "compact", maximumFractionDigits: 2 });
    const score = run => [Number(!run.firstDelay), -waits(run),
      run.firstDelay?.time ?? run.duration, damage(run), run.minimum];
    // For fully funded candidates maximize output, not the remaining mana.
    const compare = (a, b) => {
      if (!a.run.firstDelay && !b.run.firstDelay) return damage(b.run) - damage(a.run) ||
        b.run.minimum - a.run.minimum;
      return compareScores(score(b.run), score(a.run));
    };
    const seen = new Set([slotsOf(magic, mode).join("|")]);
    const start = { magic, run: result };
    let leaders = [start];
    let best = start;
    let partial;
    let checked = 0;
    const budget = 360;
    function* variants(spells) {
      // Test removing eligible spells even if the substitution search reaches its budget.
      for (const spell of spells.filter(entry => entry[mode] > 0 && isLearned(entry))) {
        yield { changes: new Map([[spell, 0]]) };
      }
      yield* slotChanges(spells, mode);
    }
    for (let round = 0; round < 2 && checked < budget; round++) {
      const trials = leaders.slice();
      for (const leader of leaders) {
        for (const { changes } of variants(leader.magic)) {
          if (checked >= budget) break;
          if (!isCurrent()) return [];
          const next = leader.magic.map(spell => changes.has(spell) ? { ...spell, [mode]: changes.get(spell) } : spell);
          if (locked.some(spell => !next.some(entry => entry.id === spell.id && entry[mode] === spell[mode]))) continue;
          const key = slotsOf(next, mode).join("|");
          if (seen.has(key)) continue;
          seen.add(key);
          if (++checked % 8 === 0) await new Promise(resolve => setTimeout(resolve, 0));
          if (!isCurrent()) return [];
          const run = simulate(next);
          if (!run || !run.spells.some(spell => spell.casts > 0) ||
            (baseDamage > 0 && damage(run) <= 0)) continue;
          // Do not call an earlier death or a lost victory a mana improvement.
          if (result.fight && (won(result) && !won(run) ||
            !won(run) && run.duration + .01 < result.duration)) continue;
          const candidate = { magic: next, run };
          if (compare(candidate, best) < 0) best = candidate;
          if (run.firstDelay && waits(run) < waits(result) && (!partial || damage(run) > damage(partial.run))) partial = candidate;
          trials.push(candidate);
        }
      }
      trials.sort(compare);
      leaders = trials.slice(0, 3);
    }
    if (!isCurrent()) return [];
    const notes = ["Без повышения характеристик и уровней заклинаний. Защитные и неизвестные заклинания оставлены на своих местах."];
    if (locked.some(spell => !isLearned(spell))) notes.push("Расход неизвестных заклинаний не учтён.");
    if (best === start || !slotNotes(magic, best.magic, mode).length) {
      return [...notes, "Среди проверенных перестановок, замен и снятий улучшения маны не найдено."];
    }
    const { run } = best;
    const change = baseDamage > 0 ? 100 * (damage(run) / baseDamage - 1) : 0;
    const status = !run.firstDelay ? "Задержек маны нет в повторном расчёте." :
      "Дефицит остался: первое ожидание на " + sec(run.firstDelay.time) + ".";
    notes.push(...slotNotes(magic, best.magic, mode), status,
      "Ожиданий маны: " + number.format(waits(result)) + " → " + number.format(waits(run)) + ".",
      "Урон: " + compact.format(baseDamage) + " → " + compact.format(damage(run)) +
        (baseDamage > 0 ? " (" + signed(Math.round(change * 10) / 10) + "%)." : "."),
      "Минимум маны: " + compact.format(result.minimum) + " → " + compact.format(run.minimum) + "");
    if (!run.firstDelay && partial && damage(partial.run) > damage(run) * 1.05) {
      notes.push("Альтернатива с большим уроном, но оставшимися задержками:",
        ...slotNotes(magic, partial.magic, mode),
        "Ожиданий маны: " + number.format(waits(result)) + " → " + number.format(waits(partial.run)) +
          ". Урон: " + compact.format(baseDamage) + " → " + compact.format(damage(partial.run)) + ".");
    }
    if (best.magic.some(spell => spell[mode] > 0 && spell.remembered)) notes.push("В сборке есть уровни из памяти; проверь их в игре.");
    if (!result.fight) notes.push("Тест расхода не учитывает ответные удары. Проверь выживаемость в боевом сценарии.");
    return notes;
  }

  function manaAdvice(context) {
    if (!context?.result?.firstDelay) return "";
    return manaOption(context, simulator(context)) ??
      "Проверенные прибавки маны не убрали все задержки. Проверь более дешёвые заклинания, скидки на ману и порядок слотов.";
  }

  return { get, manaAdvice, manaCompensation, arenaAdvice, arenaAdviceAvailable };
})();
