"use strict";

const battleFormulas = (() => {
  // Spell prices and cooldowns from the client tables. The last three pairs
  // are the evolution's price multiplier and its replacement cooldown.
  const active = {
    fireball:          [45, .02,   3,   2.65,  [[1.25, 3], [1.25, 3.4], [1.25, 3]]],
    "chain-lightning": [55, .03,   4,   3.6,   [[1.25, 4.6], [1.25, 4.5], [1.25, 4.6]]],
    meteor:            [110, .05, 10,   8.8,   [[1.25, 11.5], [1.25, 11.5], [1.25, 11.5]]],
    blizzard:          [85, .045,  9,   8.1,   [[1.25, 10.3], [1.25, 8], [1.25, 10.3]]],
    "frozen-orb":       [70, .03,   7,   6.2,   [[1.25, 7], [1.25, 7], [1.25, 7]]],
    "arcane-beam":      [20, .03,   4.5, 4,     [[1.2, 5.2], [1.25, 5.2], [.9, 5.2]]],
    implosion:         [90, .04,  10,   8.8,   [[1.25, 10.5], [1.25, 10.5], [1.25, 10.5]]],
    doom:              [50, .03,   8,   7.2,   [[1.25, 8.5], [1.25, 8.5], [1.25, 8.5]]],
    "blade-storm":      [95, .03,  12,   8,     [[1.25, 12], [1.25, 11], [1.25, 8]]],
    "echo-stomp":       [75, .04,   8,   8,     [[1.25, 9.2], [1.25, 8], [1.25, 9]]],
    "cleave-splash":    [30, .01,   2.2, 1.9,   [[1.25, 2.5], [1.25, 2.5], [1.1, 2.2]]],
    "magic-missile":    [25, .015,  1.8, 1.6,   [[1.25, 2.1], [1.25, 2.1], [1.2, 2]]],
    "orbital-magic":    [100, .05, 18,   16,    [[1.25, 18.5], [1.25, 18.5], [1.25, 18.5]]],
    freeze:            [75, .02,  13,   11.5,  [[1.25, 14], [.75, 7], [1.15, 11.5]]],
    "time-warp":        [60, .0175,14,   12,    [[1.2, 14], [1.2, 15], [1.25, 16]]],
    curse:             [40, 0,     8,   7,     [[1.25, 8], [1.25, 9.2], [1.2, 9.2]]],
    "magic-shield":     [80, .025, 15,   13.5,  [[1.2, 15.5], [1.15, 15], [1.2, 15]]],
    reflection:        [55, .025, 11,   9.9,   [[1.2, 12], [1.2, 11.5], [1.2, 12]]],
    "minor-heal":       [55, .025,  6,   5.3,   [[.75, 3.4], [1.3, 7], [1.15, 6.2]]],
    "blink-strike":     [45, .03,   5,   4.4,   [[1.25, 5.75], [1.25, 5.75], [1.25, 5.75]]],
    berserk:           [60, .025, 16,   14,    [[1.2, 17], [1.2, 17], [1.2, 18]]],
    "black-hole":       [115, .07, 18,   16,    [[1.25, 19], [1.25, 19], [1.25, 19]]],
  };
  const damageBases = {
    fireball: 1.4, "chain-lightning": 1.5, meteor: 3.2, blizzard: .23, "frozen-orb": .31,
    "arcane-beam": 1.4, implosion: 2.4, doom: 4.2, "blade-storm": .15, "echo-stomp": 1.3,
    "cleave-splash": 2.5, "magic-missile": 1.53, "orbital-magic": .36, reflection: 2.4,
    "blink-strike": 3, "black-hole": 1,
  };
  const weaponSpells = new Set(["blade-storm", "cleave-splash"]);
  const echoExcluded = new Set(["arcane-beam", "blade-storm", "blink-strike", "freeze", "time-warp", "berserk"]);
  const accuracySpells = new Set(["fireball", "chain-lightning", "frozen-orb", "arcane-beam", "doom",
    "cleave-splash", "magic-missile", "curse", "blink-strike"]);
  const duelCoefficients = {
    "chain-lightning": 1.35, meteor: 1.45, blizzard: 1.7, "frozen-orb": 1.25, implosion: 1.4,
    "blade-storm": 1.8, "echo-stomp": 1.35, "cleave-splash": 1.55, "orbital-magic": 1.35,
    "black-hole": 1.55, reflection: .8,
  };
  const auraRadius = spellCatalog.find(spell => spell.id === "aura-of-haste").base.radius;
  const hostileAuraIds = new Set(["aura-of-weakness", "aura-of-frailty", "aura-of-slowness"]);
  const inAuraRange = distance => distance >= 0 && distance <= auraRadius;
  const smallReserveDiscount = new Set(["aura-of-haste", "aura-of-weakness", "aura-of-slowness"]);
  const arenaRules = Object.freeze({ duration: 120, step: 10, damage: 1.35, healing: .7, outgoingDamage: .025 });
  const nightRules = Object.freeze({
    nightStart: 0, nightPackSize: 4, nightPackInterval: 6, firstContact: 3,
    waveGrowth: 1.75, waveGrowthSeconds: 120, darknessGrace: 8, darknessStep: .02,
  });
  const titanRules = Object.freeze({ duration: 180, baseCursePercent: 2, maxCursePercent: 4 });
  const circleDefaults = Object.freeze({ avoidedPercent: 85, inRangePercent: 80 });
  const adventures = {
    stoneGiantSlot: {
      defense: 1.15, mres: 1.75, melee: 1,
      attacks: [
        { id: "boulder", title: "Валун", first: 1.1, period: 3.2, power: 12 / 8,
          note: "Магический снаряд, перезарядка 3,2 с." },
        { id: "orbit", title: "Круговой залп", first: 8, period: 12, power: 12 / 8, travel: 1.1,
          note: "Три валуна в разные стороны, перезарядка 12 с. В прогоне учитывается один снаряд, который может попасть в героя." },
        { id: "stomp", title: "Топот", first: 4, period: 8, power: 1.3, travel: .8, stun: 1.2, near: true,
          note: "Удар по области через 0,8 с после предупреждения, оглушает на 1,2 с." },
      ],
    },
    golemSlot: {
      defense: 1.75, mres: 1.15, melee: .75,
      pillars: { first: 5, period: 14, amount: 3, hpShare: .06, absorption: .4 },
      attacks: [
        { id: "missile", title: "Магический снаряд", first: 4, period: 4, power: 1.53, travel: .48, stun: .25,
          note: "Перезарядка 4 с. При попадании оглушает на 0,25 с." },
        { id: "blizzard", title: "Метель", first: 8, period: 11, power: .23, ticks: 6, slow: 1.15, near: true,
          note: "Шесть магических тиков за 6 с с замедлением, перезарядка 11 с." },
      ],
    },
  };
  // Wave rotation and encounter coefficients from the SlayLands build.
  // The shared adventure engine approximates timing and geometric hit conditions.
  const waveBosses = [
    {
      id: "necromancer", title: "Некромант", unlock: 5, hp: 1, power: 1.275, melee: .75,
      attacks: [
        { id: "fireball", title: "Огненный шар", first: .5, period: 1.8, power: 1.5, travel: .35, near: true,
          note: "Магический снаряд средней дальности. Период в тесте приближённый." },
        { id: "barrage", title: "Дальний залп", first: .5, period: 1.8, power: 3, far: true,
          note: "Залп из 12 снарядов на большой дистанции. В тесте оценивается попадание одного снаряда." },
      ],
      note: "Телепортируется каждые 5 с. Траектория телепорта вне боевого теста.",
    },
    {
      id: "stone_giant", title: "Каменный гигант", unlock: 150, hp: 1, power: 1.45 * .4, melee: 1, noDodge: true,
      attacks: adventures.stoneGiantSlot.attacks,
    },
    {
      id: "golem", title: "Кристальный голем", unlock: 300, hp: .7, power: 1.45 * .62, melee: .75,
      magicDefense: 1.15 / 1.75, noDodge: true, pillars: adventures.golemSlot.pillars,
      attacks: adventures.golemSlot.attacks.map(attack => attack.id === "blizzard" ? { ...attack, near: false } : attack),
      note: "Телепортируется каждые 5 с. Траектория телепорта вне боевого теста.",
    },
    {
      id: "demon", title: "Демон", unlock: 450, hp: 1, power: .972 * .4, melee: .5 / .4, noDodge: true,
      summons: { first: 8, period: 13, count: 3, cap: 6 },
      attacks: [
        { id: "rift", title: "Пространственный удар", first: 8, period: 7, power: 8.8 / 8, travel: .55, far: true,
          note: "Рывок к цели на дистанции 5–12 ед. Предупреждение 0,55 с, радиус удара 1,8 ед." },
        { id: "nova", title: "Огненное кольцо", first: 3, period: 6, power: 1.4, travel: .8, near: true,
          note: "Взрыв вокруг Демона в радиусе 5 ед. Предупреждение 0,8 с." },
        { id: "meteors", title: "Метеоритный дождь", first: 6, period: 9, power: 3.2, travel: 1.1, ticks: 3, tickInterval: .18,
          note: "Три удара около цели. Первый через 1,1 с, следующие с интервалом 0,18 с." },
      ],
      note: "Призывает до 6 копейщиков. В тесте учитываются их удары и приблизительный урон по ним от навыков по площади.",
    },
  ];

  function waveBossTarget(wave, bossId) {
    const reference = waveTarget(wave, true);
    if (!Number.isFinite(reference.wave)) return reference;
    const available = waveBosses.filter(boss => boss.unlock <= reference.wave);
    const boss = waveBosses.find(boss => boss.id === bossId) ??
      available.find(boss => boss.unlock === reference.wave) ??
      available[Math.floor(reference.wave / 5) % available.length] ?? waveBosses[0];
    const rawWavePower = reference.attackPower / (1.275 * .75);
    return {
      ...reference, waveBoss: boss, adventure: boss,
      health: Math.round(reference.health * boss.hp),
      rawWavePower, attackPower: rawWavePower * boss.power * boss.melee,
      dodgeRating: boss.noDodge ? 0 : reference.dodgeRating,
      mres: reference.mres * (boss.magicDefense ?? 1),
    };
  }

  const selfCasts = new Set(["magic-shield", "reflection", "minor-heal"]);
  const still = Object.freeze({ hitShare: 1, attackShare: 1 });
  const bossModes = new Set(["bossSlot", "stoneGiantSlot", "golemSlot", "clanBossSlot", "clanTowerSlot"]);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const nonnegative = value => Math.max(0, Number.isFinite(value) ? value : 0);
  const number = new Intl.NumberFormat("ru", { maximumFractionDigits: 3 });
  const points = level => level - 1;
  const damageLevel = level => 1 + .035 * points(level);
  const utilityLevel = level => 1 + .03 * points(level);
  const recoveryLevel = level => 1 - .01 * points(level);
  const expect = (evolution, values, fallback = 1) => values[evolution] ?? fallback;

  function normalize(entry) {
    const aliases = { berserker: "berserk", "aura-of-vulnerability": "aura-of-frailty" };
    const id = aliases[entry.id] ?? entry.id;
    const level = clamp(Math.trunc(entry.level) || 1, 1, 20);
    const ranks = Array.from({ length: 6 }, (_, index) =>
      clamp(Math.trunc(entry.mastery?.[index]) || 0, 0, index % 2 ? 1 : 2));
    return { id, level, ranks, evolution: /^e[1-3]$/.test(entry.evolution) ? Number(entry.evolution[1]) - 1 : -1 };
  }

  function auraEffects(skill) {
    const { id, level, ranks: [first, finisher, discount, efficiency, personal, capstone], evolution } = skill;
    const result = {};
    let reserve = .25;
    const rankMultiplier = finisher ? 1.15 : 1;
    const power = .08 + .005 * points(level);
    const protection = .08 + .004 * points(level);
    if (id === "aura-of-power") {
      const shared = (power + .015 * first) * rankMultiplier;
      const bonus = shared + .02 * personal + .04 * capstone;
      result.physicalBonus = bonus * expect(evolution, [.5, 1.6, .7]);
      result.magicBonus = bonus * expect(evolution, [1.6, .5, .7]);
      if (evolution === 2) {
        result.bossBonus = 1.8 * shared;
        reserve = .3;
      }
    } else if (id === "aura-of-protection") {
      result.reduction = (protection + .01 * first) * rankMultiplier * expect(evolution, [.75, .8]);
      result.defense = result.mres = (1 + .05 * personal) * (evolution === 0 ? 1.25 : 1) - 1;
      result.critResistance = .1 * capstone;
      if (evolution === 1) result.manaRegen = .3;
      if (evolution === 2) reserve = .3;
    } else if (id === "aura-of-haste") {
      result.attackSpeed = (power + .015 * first) * rankMultiplier * expect(evolution, [1.7, .5, .75]);
      result.activeCdr = (.04 + .003 * points(level) + .005 * first) * rankMultiplier * expect(evolution, [.5, 1.7, .75]);
      result.movement = (1 + .03 * personal + .05 * capstone) * (evolution === 2 ? 1.2 : 1) - 1;
      reserve = expect(evolution, [.25, .25, .2], .2);
    } else if (id === "aura-of-weakness") {
      const value = (protection + .01 * first) * rankMultiplier * (evolution === 0 ? 1.4 : 1);
      result.enemyReduction = value * (evolution === 1 ? .7 : 1);
      result.enemyReductionBoss = value * ((evolution === 1 ? 1 : .5) + .1 * personal + .15 * capstone);
      reserve = expect(evolution, [.3, .25, .25], .2);
    } else if (id === "aura-of-frailty") {
      const value = (power + .015 * first) * rankMultiplier;
      result.vuln = value * expect(evolution, [1.5, .6, .8]);
      result.vulnElite = result.vuln * (1 + .1 * personal);
      result.vulnBoss = value * expect(evolution, [1.5, 1.8, .8]) * (1 + .1 * personal) * (1 + .15 * capstone);
      if (evolution === 2) result.defenseLoss = result.resistLoss = .2;
      reserve = expect(evolution, [.35, .3, .3], .25);
    } else if (id === "aura-of-slowness") {
      result.slow = (.1 + .005 * points(level) + .015 * first) * rankMultiplier * expect(evolution, [1.8, .6, .85]);
      result.actionSlow = (protection + .01 * first) * rankMultiplier * expect(evolution, [.6, 1.6, .85]);
      const bossShare = (.4 + .1 * personal) * (capstone ? 1.25 : 1);
      result.slowBoss = result.slow * bossShare;
      result.actionSlowBoss = result.actionSlow * bossShare;
      reserve = evolution < 0 ? .2 : .25;
    }
    const discountPerFinisher = smallReserveDiscount.has(id) ? .02 : .03;
    result.reserve = Math.max(0, reserve - .02 * discount - discountPerFinisher * efficiency);
    return result;
  }

  function combineAuras(skills) {
    const groups = new Map();
    for (const skill of skills) {
      const best = groups.get(skill.id) ?? {};
      for (const [effect, value] of Object.entries(auraEffects(skill))) {
        if (effect !== "reserve") best[effect] = Math.max(best[effect] ?? 0, value);
      }
      groups.set(skill.id, best);
    }
    return [...groups.values()];
  }

  function auraPressure(build, target) {
    return target.auraEffects ?? (target.auraDistance === undefined || inAuraRange(target.auraDistance) ? build.auras : []);
  }

  function hostileAuraSlow(build, target, movement = false) {
    if (target.titan) return 0;
    const key = movement ? (target.boss ? "slowBoss" : "slow") : (target.boss ? "actionSlowBoss" : "actionSlow");
    return 1 - auraPressure(build, target).reduce((share, aura) => share * (1 - (aura[key] ?? 0)), 1);
  }

  function loadout(character, mode, nearbyAuras, allyAuras = [], auraUptime = 1) {
    const combat = character?.combat ?? {};
    const entries = Array.isArray(character?.magic) ? character.magic : [];
    const skills = entries.filter(entry => typeof entry?.id === "string" && Number.isInteger(entry[mode]) && entry[mode] > 0)
      .sort((a, b) => a[mode] - b[mode])
      .map(entry => ({ ...normalize(entry), slot: entry[mode] }));
    const ownAuraSkills = skills.filter(skill => skill.id.startsWith("aura-of-"));
    const ownAuras = ownAuraSkills.map(auraEffects);
    let auras = nearbyAuras ? combineAuras(nearbyAuras) : ownAuras;
    if (!nearbyAuras && allyAuras.length && auraUptime > 0) {
      const solo = combineAuras(ownAuraSkills);
      const combined = combineAuras([...ownAuraSkills, ...allyAuras.map(normalize)]);
      auras = combined.map((effects, index) => Object.fromEntries(Object.entries(effects).map(([key, value]) => {
        const own = solo[index]?.[key] ?? 0;
        return [key, own + (value - own) * auraUptime];
      })));
    }
    const overflow = skills.find(skill => skill.id === "mana-overflow");
    const freeShare = ownAuras.reduce((value, aura) => value * (1 - aura.reserve), 1);
    const add = key => auras.reduce((sum, aura) => sum + (aura[key] ?? 0), 0);
    const multiply = key => auras.reduce((product, aura) => product * (1 + (aura[key] ?? 0)), 1);
    const maxMana = Math.max(1, Math.round(combat.maxMp * (1 + .05 * (overflow?.ranks[2] ?? 0))));
    const cooldownBeforeCap = nonnegative(combat.cooldownReduction) + add("activeCdr");
    return {
      combat, skills, auras, overflow, mode, allyAuras, auraUptime,
      luck: combat.luck ?? (Number.isFinite(character?.baseStats?.luck) ? 3 * character.baseStats.luck : undefined),
      maxMana, usableMana: Math.max(1, Math.round(maxMana * freeShare)),
      // SlayLands tower rules (Uc -> Hc): reserveReducesManaRegen = false.
      // Auras still reserve the usable mana pool, but not regeneration in the tower.
      freeShare, regen: combat.manaPerSecond * (mode === "clanTowerSlot" ? 1 : freeShare) * multiply("manaRegen"),
      cooldown: Math.min(.6, cooldownBeforeCap),
      excessCooldown: Math.max(0, cooldownBeforeCap - .6),
      attackDelay: Math.max(.1, combat.attackDelayMs / 1000 / multiply("attackSpeed")),
      physical: multiply("physicalBonus"), magical: multiply("magicBonus"), boss: multiply("bossBonus"),
      movement: multiply("movement"),
    };
  }

  function price(skill, build) {
    if (!Object.hasOwn(active, skill.id)) return {};
    const [flat, fractional, base, faster, evolutions] = active[skill.id];
    const isFireball = skill.id === "fireball";
    const rank = skill.ranks[isFireball ? 2 : 4];
    const cooldownTalent = skill.ranks[isFireball ? 3 : 5];
    const [evolutionPrice, cooldown] = evolutions[skill.evolution] ?? [1, cooldownTalent ? faster : base];
    const byPower = Object.hasOwn(damageBases, skill.id) && !weaponSpells.has(skill.id) && skill.id !== "reflection";
    const costBasis = byPower ? 6 * (build.combat.manaPriceMagicPower ?? build.combat.magicPower) : build.usableMana;
    const beamPrice = skill.id === "arcane-beam" ? skill.evolution === 2 ? 2.5 : 1.5 : 1;
    return {
      cd: Math.max(.05, cooldown * recoveryLevel(skill.level) * (1 - build.cooldown)),
      mana: (flat + (fractional ? fractional * costBasis : 0)) * (1 - .08 * rank) * evolutionPrice * beamPrice,
    };
  }

  function waveTarget(wave, boss = false) {
    if (!Number.isFinite(wave)) return { boss };
    wave = clamp(Math.trunc(wave), 1, 1_000_000);
    const budget = ((wave + 50) / 51) ** 2;
    const ramp = .05 + .95 * clamp((wave - 1) / 21, 0, 1);
    const defense = Math.max(1, 4 * (budget * ramp) ** .9 * (boss ? 1.4 : 1));
    const rating = (1 + .2 * (wave - 1) + .5 * Math.max(0, budget - (100 / 51) ** 2)) * (boss ? 1.25 : 1);
    const enemyPower = Math.max(1, 4.2 * budget * ramp * (boss ? 1.5 : 1));
    return {
      boss, wave, defense, mres: defense, luck: 3 * rating,
      hitRating: 2.4 * rating, dodgeRating: (boss ? 2.15 : 2.2) * rating,
      criticalResistance: .2 * Math.max(0, wave - 100) * (boss ? 1.25 : 1),
      // A reference creature. Server-side wave snapshots can override this template.
      health: Math.max(5, Math.round(240 * budget * ramp * (boss ? 29.4 : 1))),
      attackPower: enemyPower * (boss ? 1.275 * .75 : 1),
      attackInterval: .5,
      reference: true,
    };
  }

  const storyWaves = [
    [[8,14,22,35,55,90,150], [190,245,310,390,480,600,730], [900,1100,1350,1650,2000,2500,3000], [3700,4500,5500,6700,8100,9900,12000]],
    [[150,190,235,290,350,420,500], [730,880,1050,1250,1450,1700,2000], [3000,3500,4100,4700,5400,6100,7000], [12000,13200,14400,15700,17000,18400,20000]],
  ];
  const storyMobScale = [[1.35,1.35,.95,1.5], [1.26,1.04,1.47,2.1]];
  const storyBossHp = [1,1,1,.7,1,1.2,1,1,.7,1.5,1,.85,1.2,1];
  const storyBossPower = [1,.7,.4,.58,.8,1,.31,.8,.58,.9,.8,.58,.8,1];
  const storyChapters = [
    { title: "Погост", guardian: "Некромант", objective: "Победи Некроманта среди поднятых им мертвецов." },
    { title: "Курганы", guardian: "Палач врат", objective: "Сломай три печати, чтобы открыть врата.", needsObjectiveTime: true },
    { title: "Пепельные шахты", guardian: "Каменный гигант", objective: "Удерживай ворот, пока поднимается клеть, затем спустись к стражу.", needsObjectiveTime: true },
    { title: "Хрустальная жила", guardian: "Кристальный голем", objective: "Разбей три кристальных сердца.", needsObjectiveTime: true },
    { title: "Волчья пустошь", guardian: "Вожак стаи", objective: "Найди Вожака стаи, который меняет логово.", needsObjectiveTime: true },
    { title: "Древняя гробница", guardian: "Хозяин гробницы", objective: "Найди Хозяина в одной из трёх гробниц. Две другие — ловушки.", needsObjectiveTime: true },
    { title: "Пепельный трон", guardian: "Владыка пепла", objective: "Одолей трёх хранителей печатей, затем Владыку пепла.", needsObjectiveTime: true },
    { title: "Караванный тракт", guardian: "Атаман Сборщиков", objective: "Иди рядом с караваном, защищай бочки и расчищай путь.", needsObjectiveTime: true },
    { title: "Мёртвый оазис", guardian: "Песчаный голем", objective: "Защити колодец от врагов с трёх направлений, уничтожь разломы и зажги сигнальные башни.", needsObjectiveTime: true },
    { title: "Песчаная буря", guardian: "Заклинатель бури", objective: "Доберись до логова, пока буря не сомкнулась.", needsObjectiveTime: true },
    { title: "Яма", guardian: "Распорядитель Ямы", objective: "Продержись 4 минуты до появления Распорядителя.", survival: 240 },
    { title: "Поле зеркал", guardian: "Стеклянный страж", objective: "Зажги три обелиска так, чтобы все горели одновременно.", needsObjectiveTime: true },
    { title: "Погребённый город", guardian: "Пожиратель теней", objective: "Вымани червя на каменную плиту. Он уязвим только на ней.", needsStone: true },
    { title: "Чёрный зенит", guardian: "Твоя Тень", objective: "На 1:00 активируй колодец с жидкостью, чтобы стянуть мобов и ранить Тень.", mirror: true },
  ];

  function storyTargets(chapter, circle) {
    const act = Math.floor((chapter - 1) / 7);
    const index = circle - 1;
    const wave = storyWaves[act][index][(chapter - 1) % 7];
    const mob = waveTarget(wave);
    const boss = waveTarget(wave, true);
    const flow = chapter === 9 ? .65 : chapter === 11 ? .38 : 1;
    const strength = chapter === 8 ? .8 : chapter === 10 ? 1.25 : 1;
    const scale = chapter === 1 && circle === 1 ? 1 : storyMobScale[act][index] * flow * strength;
    const hp = Math.round(mob.health * scale);
    const champion = [8.4,8.4,10.5,24.5][index];
    const mission = storyChapters[chapter - 1];
    return { wave, mission, name: mission.guardian,
      mob: { ...mob, health: hp, attackPower: mob.attackPower * scale, storyChampionHp: champion, storySurvival: mission.survival },
      boss: { ...boss, health: Math.round(Math.max(boss.health * storyBossHp[chapter - 1] *
        [1,1,.6,1.3][index], chapter === 1 && circle === 1 ? 0 : hp * champion * 1.7 * 1.5)),
        attackPower: boss.attackPower * storyBossPower[chapter - 1] * [.65,.65,.4,.75][index] },
    };
  }

  function storyChampion(mob) {
    return { ...mob, health: Math.round(mob.health * mob.storyChampionHp * 1.7),
      defense: mob.defense * 1.25 * 1.4, mres: mob.mres * 1.25, attackPower: mob.attackPower * 1.5 };
  }

  function storyIncoming(build, mob, count, includeChampion) {
    const hit = incomingHit(build, mob);
    if (!includeChampion) return { hit, volley: hit * count };
    const champion = storyChampion(mob);
    return { hit, volley: hit * (count - 1) + incomingHit(build, champion),
      blast: incomingHit(build, champion, true) };
  }

  const maxMobCount = 50;
  const storyDuration = 30 * 60;

  function waveGroupTarget(mode, target, count) {
    if (mode !== "slot" || !(count > 1)) return target;
    return { ...target, wavePack: true, night: true, firstContact: .3,
      nightPackSize: clamp(Math.trunc(count), 1, maxMobCount) };
  }

  function storyApproach(build, mob, seconds, count, packs, movement, includeChampion = false) {
    const champion = includeChampion ? storyChampion(mob) : undefined;
    const survival = mob.storySurvival;
    const target = { ...mob, storyPack: true, night: true, firstContact: 3,
      nightPackSize: clamp(Math.trunc(count) || 1, 1, maxMobCount),
      storyPackLimit: survival ? Infinity : packs, storyChampion: champion };
    const duration = survival ?? seconds;
    const result = movement ? circlingRun(build, target, duration, movement) : stationaryRun(build, target, duration);
    if (survival && result?.outcome === "timeout" && result.duration >= survival) result.outcome = "victory";
    return result;
  }

  function storyBossRun(build, targets, approach, movement, { objectiveTime, stoneTime } = {}) {
    const { boss, mission } = targets;
    const elapsed = mission.needsObjectiveTime ? objectiveTime : approach?.duration;
    if (!Number.isFinite(elapsed) || elapsed < 0 || (!mission.needsObjectiveTime && approach?.outcome !== "victory")) return null;
    const remaining = storyDuration - elapsed;
    if (remaining < 1 / 60) return null;
    if (mission.needsStone && (!Number.isFinite(stoneTime) || stoneTime <= 0)) return null;
    const duration = mission.needsStone ? Math.min(remaining, stoneTime) : remaining;
    const fight = makeFight(build, boss);
    if (!fight) return null;
    if (!mission.needsObjectiveTime) {
      fight.hp = approach.fight.hp;
      fight.startMana = approach.mana;
    }
    const result = run(build, boss, duration, fight, movement ? circleMovement(movement) : still);
    result.storyElapsed = elapsed + result.duration;
    return result;
  }

  const shadowWaveTime = 60;

  function storyShadowRun(build, { wellActivated = true, wellDamage, shadowMobDamage } = {}) {
    const damage = wellActivated ? wellDamage : shadowMobDamage;
    const knownDamage = Number.isFinite(damage) && damage >= 0;
    const duel = arenaFight([build, build], {
      record: false, limit: knownDamage ? storyDuration : shadowWaveTime, escalate: false,
      shadowEncounter: { wellActivated, damage: knownDamage ? damage : undefined },
    });
    if (!duel) return null;
    const [hero, shadow] = duel.sides;
    const outcome = !hero.hp ? "defeat" : !shadow.hp ? "victory" : knownDamage ? "timeout" : undefined;
    return { ...duel, outcome, reachedWave: duel.duration >= shadowWaveTime - 1e-8, wellActivated };
  }

  function nightWave(seconds) {
    return clamp(Math.floor(51 * nightRules.waveGrowth ** (seconds / nightRules.waveGrowthSeconds) - 50), 1, 1_000_000);
  }

  function nightTarget(settings) {
    const wave = nightWave(settings.nightStart);
    // The game normalizes the pack against the weighted opening roster.
    const reference = waveTarget(wave);
    const openingHp = .8 * (1 + 1.65 + 1.12 + .92) / 4 + .2 * (.62 + .72) / 2;
    const openingAttack = .8 * (1 + .65 + 1 + 1.45) / 4 + .2 * (.72 + 1.05) / 2;
    const { wave: _, ...stats } = reference;
    return {
      ...settings, ...stats, night: true, nightWave: wave, attackInterval: 1,
      nightPackSize: clamp(Math.trunc(settings.nightPackSize) || nightRules.nightPackSize, 1, maxMobCount),
      health: Math.round(reference.health * openingHp), attackPower: reference.attackPower * openingAttack,
    };
  }

  const clanBuffPercent = 20;

  function clanDamageMultiplier(target) {
    return target.clanBuff ? 1 + clanBuffPercent / 100 : 1;
  }

  function clanTarget(settings) {
    if (settings.clan === "boss") return { ...settings, attackInterval: settings.attackInterval ?? 1, respawnDelay: Infinity };
    const clanFloor = clamp(Math.trunc(settings.clanFloor ?? 1), 1, 1_000_000);
    const towerWave = 50 + 3 * (clanFloor - 1);
    const { wave, ...stats } = waveTarget(towerWave, true);
    const budget = ((Math.min(towerWave, 1_000_000) + 50) / 51) ** 2;
    const floorHp = Math.min(4e18, (97 + 3 * clanFloor) ** 3);
    const baseAttackPower = Math.max(1, 4.2 * budget * 1.5) * 1.45;
    return {
      ...settings, ...stats, clanFloor, towerWave: wave, floorHp,
      health: clamp(settings.guardianHp ?? floorHp, 1, floorHp * 2),
      defense: stats.defense * 1.75, mres: stats.mres * 1.15,
      attackPower: Math.max(1, baseAttackPower / 8),
      magicAttackPower: Math.max(1, baseAttackPower * 5 / 8),
    };
  }

  function targetForMode(character, mode, selectedWave, bossId) {
    if (mode === "nightSlot") return nightTarget(nightRules);
    if (mode === "clanChampionsSlot") return { champions: true, pvp: true };
    if (mode === "frontierSlot") return { frontier: true, boss: false };
    if (mode === "clanTowerSlot") return clanTarget({ clan: "tower", clanFloor: 1 });
    if (mode === "clanBossSlot") return clanTarget({ clan: "boss", boss: true });
    if (mode === "titanSlot") {
      return {
        titan: true, boss: true, health: Infinity, attackInterval: 1, cursePercent: titanRules.baseCursePercent,
        defense: 0, mres: 0, luck: 0, hitRating: 1, dodgeRating: 0, criticalResistance: 0,
      };
    }
    if (mode === "slot") return waveTarget(selectedWave ?? character?.currentWave);
    if (mode === "bossSlot") {
      const currentWave = character?.currentWave ?? character?.maxWave;
      const wave = selectedWave ?? (Number.isFinite(currentWave) ? Math.max(5, Math.ceil(currentWave / 5) * 5) : 5);
      return waveBossTarget(wave, bossId);
    }
    const adventure = adventures[mode];
    if (adventure) return { boss: true, adventure, attackInterval: .5, dodgeRating: 0, luck: 0 };
    return { boss: bossModes.has(mode) };
  }

  function adventureTarget(target) {
    if (!target.adventure) return target;
    const { adventure, rawAttackPower, baseDefense, baseMres } = target;
    if (target.waveBoss) return {
      ...target,
      attackPower: (rawAttackPower ?? target.rawWavePower) * adventure.power * adventure.melee,
      defense: baseDefense ?? target.defense,
      mres: baseMres ?? target.mres,
    };
    return {
      ...target,
      attackPower: Number.isFinite(rawAttackPower) ? rawAttackPower * 1.45 * adventure.melee : undefined,
      defense: Number.isFinite(baseDefense) ? baseDefense * adventure.defense : undefined,
      mres: Number.isFinite(baseMres ?? baseDefense) ? (baseMres ?? baseDefense) * adventure.mres : undefined,
    };
  }

  function pvpHealthScale(firstHp, secondHp) {
    const lowerHp = Math.min(firstHp, secondHp);
    const ramp = lowerHp > 20_000 ? Math.min(1, Math.log(lowerHp / 20_000) / Math.log(50)) : 0;
    return Math.round((1 - .2 * ramp) * 1024) / 1024;
  }

  function arenaTarget(rival, attacker, { distance, attackAuras, defenseAuras } = {}) {
    const { combat, auras, luck } = rival;
    const multiply = key => auras.reduce((value, aura) => value * (1 + (aura[key] ?? 0)), 1);

    return {
      pvp: true, luck,
      defense: combat.defense * multiply("defense"),
      mres: combat.mres * multiply("mres"),
      dodgeRating: combat.dodgeRating,
      criticalResistance: nonnegative(combat.criticalResistance) +
        auras.reduce((value, aura) => value + (aura.critResistance ?? 0), 0),
      absorptionRatio: combat.absorptionRatio,
      incoming: auras.reduce((value, aura) => value * (1 - (aura.reduction ?? 0)), 1),
      outgoing: auraPressure(rival, { auraDistance: distance, auraEffects: defenseAuras })
        .reduce((value, aura) => value * (1 - (aura.enemyReduction ?? 0)), 1),
      auraDistance: distance, auraEffects: attackAuras,
      scale: pvpHealthScale(combat.maxHp, attacker.combat.maxHp),
    };
  }

  function criticalStats(build, target) {
    const { combat } = build;
    const critChance = Number.isFinite(build.luck) && Number.isFinite(target.luck)
      ? .05 + .45 * build.luck / Math.max(1, build.luck + 3 * target.luck) : 0;
    const crushing = nonnegative(combat.crushing);
    const criticalResistance = nonnegative(target.criticalResistance);
    const critMultiplier = clamp(2 + (crushing - criticalResistance) / (crushing + criticalResistance + 75), 1, 3);
    return { critChance, critMultiplier };
  }

  function hitValue(skill, build, target, coefficient) {
    if (!Number.isFinite(coefficient)) return undefined;
    const combat = build.combat;
    const physical = weaponSpells.has(skill.id);
    const rage = combat.rageMultiplier ?? 1;
    const raw = physical ? combat.damage * build.physical
      : combat.magicPower * rage * build.magical + (skill.id === "blink-strike" ? .5 * combat.damage * build.physical : 0);
    if (!Number.isFinite(raw)) return undefined;
    const product = (key, inverse = false) => auraPressure(build, target).reduce((value, aura) =>
      value * (1 + (inverse ? -1 : 1) * (aura[key] ?? 0)), 1);
    const power = physical ? combat.physicalPower ?? combat.damage / rage : combat.magicPower;
    const penetration = physical ? clamp(nonnegative(combat.armorPenetration), 0, 60) / 100 : 0;
    const defense = nonnegative(physical ? target.defense : target.mres) *
      product(physical ? "defenseLoss" : "resistLoss", true) * (1 - penetration);
    const mitigation = .95 * defense / Math.max(1, defense + Math.max(1, power));
    const { critChance, critMultiplier } = criticalStats(build, target);
    const boss = target.boss ? (combat.bossDamageMultiplier ?? 1) * build.boss : 1;
    const versus = target.pvp ? arenaRules.outgoingDamage * (target.champions
      ? (skill.id === "reflection" ? .8 : 1) : (duelCoefficients[skill.id] ?? 1)) : 1;
    const averageCrit = 1 + critChance * (critMultiplier - 1);
    return raw * coefficient * (1 - mitigation) * (1 - nonnegative(target.absorptionRatio)) *
      (target.incoming ?? 1) * (target.outgoing ?? 1) * (target.scale ?? 1) *
      product(target.boss ? "vulnBoss" : target.empowered ? "vulnElite" : "vuln") * boss * versus * averageCrit * (build.outputScale ?? 1);
  }

  function coefficients(skill) {
    const { id, level, ranks: [a, b, , d], evolution: e } = skill;
    const c = damageBases[id] * damageLevel(level);
    const rising = c * (1 + .1 * a);
    switch (id) {
      case "fireball": {
        const hit = rising * (b ? 1.3 : 1) * (e === 1 ? 1.8 : 1);
        return { hit, splash: hit * (b ? .4 : .6), burnHit: skill.ranks[5] ? hit * .1 : undefined,
          dotHit: e === 0 ? hit * .35 : undefined, extraHit: e === 2 ? hit * .35 : undefined };
      }
      case "chain-lightning": {
        const hit = rising * (b ? 1.35 : 1);
        const chainHit = rising * (b ? .9 : 1);
        return { hit, chainHit,
          extraHit: e === 1 ? chainHit * (7 / 11) : e === 2 ? hit * (9 / 22) : undefined };
      }
      case "meteor": {
        const hit = rising * (b ? 1.35 : 1) * expect(e, [2.4, .6, 1]);
        return { hit, dotHit: e === 2 ? hit * .15 : undefined };
      }
      case "blizzard": return { hit: c * (1 + .08 * a) * expect(e, [.8, .8, 1]) };
      case "frozen-orb": {
        const hit = rising * (e === 1 ? .9 : 1);
        return { hit, splash: e === 1 ? hit * .4 : undefined,
          pierceHit: b ? rising * .6 : undefined };
      }
      case "arcane-beam": {
        const tick = c * .25 * (1 + .08 * a) * expect(e, [1.7, .8, .9]);
        return { hit: tick * (b ? 1.35 : 1), chainHit: e !== 0 ? tick * (b ? .85 : 1) : undefined };
      }
      case "implosion": {
        const hit = rising * expect(e, [1, 1.75, 1.15]);
        return { hit, coreHit: b ? hit * 1.3 : undefined, dotHit: e === 0 ? c * .3 : undefined };
      }
      case "doom": {
        const hit = c * (1 + .12 * a);
        return { hit, splash: hit * .7, dotHit: e === 1 ? hit * .2 : undefined,
          extraHit: e === 2 ? hit * .7 : undefined };
      }
      case "blade-storm": return { hit: c * (1 + .08 * a) * expect(e, [.9, 1.1, .75]) };
      case "echo-stomp": {
        const hit = rising * expect(e, [1, 1.25, 1.7]);
        return { hit, extraHit: b ? hit * .3 : undefined, evoExtraHit: e === 0 ? hit * .5 : undefined };
      }
      case "cleave-splash": {
        const base = rising * (e === 0 ? 1.6 : 1);
        return { hit: base * (e === 1 ? .9 : b ? 1.3 : 1), splash: base * (e === 1 ? .9 : d || e === 2 ? .85 : .65) };
      }
      case "magic-missile": return { hit: rising * (e === 1 ? 1.8 : 1),
        extraHit: e === 0 ? rising * .45 : e === 2 ? rising * .7 : undefined };
      case "orbital-magic": return { hit: c * (1 + .1 * skill.ranks[2]) * expect(e, [.6, .8, .87]),
        extraHit: e === 1 ? .5 * damageLevel(level) : undefined };
      case "blink-strike": return { hit: rising * expect(e, [.8, 2, 1]) };
      case "black-hole": {
        const hit = c * (1 + .08 * a) * expect(e, [.7, 1.8, 1]);
        return { hit, coreHit: b ? hit * 1.25 : undefined };
      }
      case "reflection": return { extraHit: c * (1 + .12 * a) * expect(e, [1.5, 1.5, 1]) };
      case "magic-shield": return { extraHit: e === 1 ? 2.5 * damageLevel(level) : undefined };
      case "time-warp": return { dotHit: e === 2 ? .25 * damageLevel(level) : undefined };
      default: return {};
    }
  }

  function healStats(skill, hp) {
    if (!Number.isFinite(hp)) return {};
    const { level, ranks: [strength, emergency, care, regeneration], evolution } = skill;
    const healing = missing => .18 * hp * utilityLevel(level) *
      (.3 + (evolution === 1 ? 2.66 : 1.4) * missing) *
      (1 + .1 * strength) * expect(evolution, [.8, 1.1, .7]) *
      (emergency && missing > .65 ? 1.35 : 1);
    const min = healing(.14);
    const max = healing(1);
    const overTime = .24 * care + (evolution === 2 ? 1.2 : 0);
    const range = (low, high) => number.format(low) + "–" + number.format(high);
    return {
      healActual: range(Math.min(.14 * hp, min), Math.min(hp, max)),
      healPotential: range(min, max),
      hot: overTime ? range(overTime * min, overTime * max) : null,
      hpRegen: regeneration ? 20 : null,
      hpRegenDuration: regeneration ? 4 : null,
      hotDuration: care ? 3 : null,
      evolutionHotDuration: evolution === 2 ? 5 : null,
      lowHeal: emergency ? healing(.651) * (1 + overTime) : null,
    };
  }

  function overflowMultiplier(skill, manaRatio) {
    if (!skill) return 1;
    const { level, ranks: [strength, high, , , floor, capstone], evolution } = skill;
    let rate = .12 + .006 * points(level) + .03 * strength + (high && manaRatio >= .8 ? .08 : 0);
    let factor = Math.max(.1 * floor, capstone ? .35 : 0, manaRatio);
    if (evolution === 0) {
      rate *= 1.5;
      factor = manaRatio >= .7 ? manaRatio : 0;
    } else if (evolution === 1) factor = .75;
    else if (evolution === 2) {
      rate *= 1.2;
      factor = 1 - manaRatio;
    }
    return 1 + rate * factor;
  }

  function utility(skill, combat) {
    const { id, level, ranks: [a, b, c, d, e, f], evolution: evolution } = skill;
    const { maxHp, magicPower } = combat;
    const growth = utilityLevel(level);
    switch (id) {
      case "minor-heal": return healStats(skill, maxHp);
      case "magic-shield": return {
        shield: (.068 * maxHp + 2 * magicPower) * growth * (1 + .1 * a) * (b ? 1.25 : 1) *
          expect(evolution, [1.5, .8, .75]),
        duration: (8 + c) * (1 + .1 * a),
      };
      case "reflection": {
        const boost = evolution === 0 || evolution === 1 ? 1.5 : 1;
        return {
          reflect: 100 * (.4 + .0075 * points(level) + .05 * a) * expect(evolution, [1.6, .85, .6]),
          cap: 4 * magicPower * damageLevel(level) * (b ? 1.3 : 1) * (evolution === 0 ? 1.5 : 1),
          pool: 9 * magicPower * damageLevel(level) * (1 + .12 * a) * boost * (b ? 1.25 : 1) * (1 + .15 * c),
          duration: (6 + c) * (evolution === 0 ? .5 : 1),
          reduction: expect(evolution, [18, 25, 50], 25),
          slow: d ? 20 : 0, slowBoss: d ? 5 : 0, effectDuration: d ? 1 : 0,
        };
      }
      case "berserk": return {
        duration: 9 + c + (evolution === 2 ? 3 : 0),
        breaksReflection: Boolean(b),
        movement: 28 * growth * expect(evolution, [.5, 1, 1.4]),
        attackSpeed: 9 * growth * expect(evolution, [.5, 1.8, 1]),
        magicReduction: Math.min(50, 27 * growth * (evolution === 1 ? .5 : 1)),
        shieldBonus: (28 + 104 * points(level) / 19 + 18 * a) * expect(evolution, [1.25, 1, .6]),
        manaBurn: 1 + 4 * points(level) / 19,
      };
      case "freeze": {
        const factor = (1 + .015 * points(level)) * (1 + .1 * a) * expect(evolution, [1.5, .6, .8]);
        const vulnerability = 100 + 10 * c + (evolution === 2 ? 40 : 0);
        return { freeze: 2.5 * factor, freezeElite: 1.25 * factor, freezeBoss: .5 * factor * (b ? 1.5 : 1),
          vulnDuration: 6 * factor, vuln: vulnerability, vulnBoss: vulnerability / 2,
          lateVuln: d ? 20 : 0, lateVulnBoss: d ? 10 : 0 };
      }
      case "time-warp": {
        const slow = (50 + .5 * points(level) + 8 * a) * expect(evolution, [1.45, 1, .8]);
        const vulnerability = 30 + 8 * c + 12 * d;
        return { slow: Math.min(95, slow), slowElite: Math.min(95, slow * 2 / 3), slowBoss: Math.min(95, slow / 3),
          enemyReduction: slow * .9, enemyReductionBoss: slow * .3, vuln: vulnerability, vulnBoss: vulnerability / 2,
          duration: 9 + 1.5 * c + (evolution === 0 ? -4 : evolution === 1 ? 3 : 0) };
      }
      case "curse": {
        const normal = (35 + .4 * points(level) + 6 * a);
        return { vuln: normal * expect(evolution, [1.5, 1, .8]),
          vulnBoss: normal * (b ? 1.2 : 1) * expect(evolution, [1.5, 1, 1.5]),
          duration: evolution === 2 ? 10 : (8 + 3 * c) * (evolution === 0 ? .85 : 1) };
      }
      case "emergency-barrier": return {
        threshold: 35 + (f ? 5 : 0) + (evolution === 0 ? -10 : evolution === 1 ? 10 : 0),
        icd: (25 - 2 * e) * recoveryLevel(level) * expect(evolution, [1.4, .6, 1]),
        shield: (.1 * maxHp + 3 * magicPower) * growth * (1 + .1 * a) * expect(evolution, [1.8, .65]),
      };
      case "black-hole": {
        const radius = 3.5 * (1 + .15 * c) * expect(evolution, [1.6, .75], 1);
        return {
          radius, pullRadius: radius * 1.25, coreRadius: b ? radius * .3 : 0,
          duration: expect(evolution, [7, 4], 5), interval: evolution === 0 ? .7 : 1,
          areaSlow: evolution === 2 ? 95 : 0, areaSlowElite: evolution === 2 ? 70 : 0, areaSlowBoss: evolution === 2 ? 20 : 0,
          afterSlow: d ? 50 : 0, afterSlowBoss: d ? 10 : 0, afterSlowDuration: d ? 1.5 : 0,
          vuln: d ? 15 : 0, vulnBoss: d ? 6 : 0, vulnDuration: d ? 3 : 0,
        };
      }
      case "arcane-echo": {
        const delay = Math.max(.05, .35 - .1 * e);
        const secondChance = evolution === 1 ? 100 : 10 * f;
        return { chance: (8 + .4 * points(level) + 2 * a) * expect(evolution, [.65, 1, 1.5]),
          echoPower: expect(evolution, [100, 35, 40], 50 + 10 * c + 20 * d),
          icd: expect(evolution, [3, 2.5, 1.5], b ? 1.6 : 2) * recoveryLevel(level),
          delay, echoChance: secondChance || null, echoPower2: secondChance ? 30 : null,
          repeatDelay: secondChance ? delay + .25 : null };
      }
      case "mana-overflow": {
        const endpoints = [0, 1].map(mana => 100 * (overflowMultiplier(skill, mana) - 1));
        return { maxBonus: Math.max(...endpoints), minBonus: Math.min(...endpoints),
          highBonus: 100 * (overflowMultiplier(skill, .8) - 1), constantBonus: null };
      }
      default: return {};
    }
  }

  function calculate(skill, build, target) {
    const result = { ...price(skill, build), ...utility(skill, build.combat) };
    if (accuracySpells.has(skill.id) && Number.isFinite(target.dodgeRating) && Number.isFinite(build.combat.hitRating)) {
      result.hitChance = 100 - 50 * target.dodgeRating / Math.max(1, target.dodgeRating + 1.5 * build.combat.hitRating);
    }
    if (skill.id.startsWith("aura-of-")) {
      for (const [key, value] of Object.entries(auraEffects(skill))) result[key] = value * 100;
    }
    const sheet = coefficients(skill);
    for (const [key, coefficient] of Object.entries(sheet)) {
      result[key] = hitValue(skill, build, target, coefficient);
    }
    if (skill.id === "arcane-beam" && skill.evolution === 0) result.chainHit = null;
    if (skill.id === "chain-lightning") {
      result.targets = 5 + skill.ranks[2] + (skill.evolution === 0 ? 5 : 0);
      result.retention = 85 + 7 * skill.ranks[3] + (skill.evolution === 0 ? 5 : 0);
    }
    if (skill.id === "orbital-magic" && skill.evolution === 1) result.contact = 48 * (skill.ranks[1] ? 1.2 : 1);
    if (skill.id === "blizzard" && skill.evolution >= 0 && skill.evolution < 2) {
      result.duration = skill.evolution === 0 ? 10 : 4;
      result.ticks = skill.evolution === 0 ? 12 : 8;
    }
    if (skill.id === "echo-stomp" && skill.ranks[5]) result.delay = .55;
    if (skill.id === "doom") {
      if (skill.ranks[1]) result.bossBonus = 30;
      if (skill.ranks[3]) {
        result.lowThreshold = 40;
        result.conditionalBonus = 25;
      }
      if (skill.evolution === 0) {
        result.execThreshold = 30;
        result.execBonus = 80;
      }
    }
    if (skill.id === "magic-missile") {
      const stun = (1 + .1 * skill.ranks[2]) * (skill.evolution === 1 ? 2 : 1);
      const criticalStun = skill.ranks[3] ? 1 + .5 * criticalStats(build, target).critChance : 1;
      Object.assign(result, { stun: .5 * stun * criticalStun,
        stunElite: .24 * stun * criticalStun, stunBoss: .1 * stun * criticalStun });
      if (skill.ranks[1]) result.stunnedBonus = 25;
      if (skill.ranks[2]) { result.vuln = 7 * skill.ranks[2]; result.extraVulnTime = 1; }
      if (skill.ranks[3]) result.critStunBonus = 50;
    }
    if (skill.id === "echo-stomp" && skill.evolution !== 2) {
      const stun = 1 + .3 * skill.ranks[2];
      Object.assign(result, { stun: (skill.evolution === 1 ? 1.4 : 1.2) * stun, stunElite: .6 * stun, stunBoss: .25 * stun });
    }
    if (skill.id === "implosion" && skill.evolution === 2) {
      Object.assign(result, { stun: .7, stunElite: .35, stunBoss: .1, repeatDelay: .6,
        vuln: 15, vulnBoss: 6, vulnDuration: 3 });
    }
    if (skill.id === "blizzard" && skill.evolution === 2) {
      Object.assign(result, { freeze: 2, freezeElite: 1, freezeBoss: .4 });
    }
    if (skill.id === "blizzard" && skill.ranks[3]) {
      Object.assign(result, { enemyReduction: 15, enemyReductionBoss: 7.5, effectDuration: 1.2 });
    }
    if (skill.id === "meteor" && skill.ranks[3]) {
      Object.assign(result, { slow: 50, slowBoss: 15, effectDuration: .6 });
    }
    if (skill.id === "implosion" && skill.ranks[3]) {
      Object.assign(result, { slow: 40, slowBoss: 10, effectDuration: 2 });
    }
    if (skill.id === "echo-stomp" && skill.ranks[3]) {
      Object.assign(result, { slow: 50, slowBoss: 15, effectDuration: 2 });
    }
    if (skill.id === "curse" && skill.ranks[3]) {
      Object.assign(result, { lateVuln: 8, effectDuration: 2 });
    }
    if (skill.id === "blink-strike" && (skill.ranks[2] || skill.ranks[3])) {
      Object.assign(result, { reduction: 8 * skill.ranks[2], guardDuration: 1 + (skill.ranks[3] ? 1 : 0) });
    }
    const damageKeys = ["hit", "splash", "chainHit", "burnHit", "dotHit", "extraHit", "evoExtraHit", "pierceHit"];
    for (const key of damageKeys) {
      if (Object.hasOwn(result, key) && !Number.isFinite(result[key])) result[key] = null;
    }
    for (const key of Object.keys(result)) {
      if (typeof result[key] === "number" && !Number.isFinite(result[key])) result[key] = null;
    }
    return result;
  }

  function incomingHit(build, target, magical = false) {
    if (target.titan) {
      const rate = clamp(target.cursePercent, titanRules.baseCursePercent, titanRules.maxCursePercent) / 100;
      return build.auras.reduce((hit, aura) => hit * (1 - (aura.reduction ?? 0)), build.combat.maxHp * rate);
    }
    if (Number.isFinite(target.receivedHit)) return target.receivedHit;
    const combat = build.combat;
    const defenseKey = magical ? "mres" : "defense";
    if (!Number.isFinite(target.attackPower) || !Number.isFinite(combat[defenseKey])) return undefined;
    const factor = key => build.auras.reduce((value, aura) => value * (1 + (aura[key] ?? 0)), 1);
    const reduction = key => build.auras.reduce((value, aura) => value * (1 - (aura[key] ?? 0)), 1);
    const key = target.boss ? "enemyReductionBoss" : "enemyReduction";
    const power = target.attackPower * auraPressure(build, target).reduce((share, aura) => share * (1 - (aura[key] ?? 0)), 1);
    const defense = combat[defenseKey] * factor(defenseKey);
    const crushing = nonnegative(target.criticalResistance);
    const resistance = nonnegative(combat.criticalResistance) +
      build.auras.reduce((sum, aura) => sum + (aura.critResistance ?? 0), 0);
    const critChance = .05 + .45 * target.luck / Math.max(1, target.luck + 3 * nonnegative(build.luck));
    const critDamage = 2 + (crushing - resistance) / (crushing + resistance + 75);
    return 2 * power * (1 - .95 * defense / Math.max(1, defense + power)) *
      (1 - nonnegative(combat.absorptionRatio)) * reduction("reduction") * (1 + critChance * (critDamage - 1));
  }

  function adventureDamage(build, target, baseHit) {
    const { adventure } = target;
    const attackScale = target.attackScale ?? 1;
    const input = { ...target, receivedHit: undefined };
    let raw = target.attackPower;
    if (!Number.isFinite(raw)) {
      // Recover an equivalent attack power from the observed hit using the same mitigation model.
      let low = 0, high = baseHit / Math.max(attackScale, 1e-8);
      for (let index = 0; index < 12 && incomingHit(build, { ...input, attackPower: high }) * attackScale < baseHit; index++) high *= 2;
      for (let index = 0; index < 32; index++) {
        const middle = (low + high) / 2;
        if (incomingHit(build, { ...input, attackPower: middle }) * attackScale < baseHit) low = middle;
        else high = middle;
      }
      raw = high;
    }
    const anchor = incomingHit(build, { ...input, attackPower: raw }) * attackScale;
    const scaleFromInput = Number.isFinite(target.receivedHit) && anchor > 0 ? baseHit / anchor : 1;
    return adventure.attacks.map(attack => {
      const ratio = attack.power / adventure.melee;
      const magical = incomingHit(build, { ...input, attackPower: raw * ratio }, true);
      return { ...attack, next: attack.first, hit: !Number.isFinite(magical) || !(anchor > 0)
        ? baseHit * ratio : magical * attackScale * scaleFromInput };
    });
  }

  function makeFight(build, target) {
    const maxHp = build.combat.maxHp;
    const hit = target.clan === "boss" && !Number.isFinite(target.receivedHit)
      ? 0 : incomingHit(build, target) * (target.attackScale ?? 1);
    const auraSlow = hostileAuraSlow(build, target);
    if (![maxHp, target.attackInterval].every(value => Number.isFinite(value) && value > 0) ||
      !Number.isFinite(hit) || (target.clan === "boss" ? hit < 0 : hit <= 0) ||
      (!target.titan && (!Number.isFinite(target.health) || target.health <= 0))) return null;
    return {
      hp: maxHp, maxHp, bossHp: target.health, enemyMaxHp: target.health, incoming: hit,
      nextEnemy: target.clan === "tower" ? .5 : target.titan ? 1 : Math.min(.3, target.attackInterval), shield: 0, shieldUntil: 0,
      reflectUntil: 0, reflection: null, healUntil: 0, barrierUntil: 0,
      breakReductionUntil: 0, breakReduction: 0, breakHealing: 0, breakBlast: 0, berserkUntil: 0, berserkAttackSpeed: 0,
      slowUntil: 0, slow: 0, areaSlowUntil: 0, areaSlow: 0, auraSlow,
      returnReductionUntil: 0, orbitalReductionUntil: 0, guardReductionUntil: 0, guardReduction: 0,
      enemyDamageReductionUntil: 0, enemyDamageReduction: 0, disabledUntil: 0,
      curseUntil: 0, curseMultiplier: 1, vulnerableUntil: 0, vulnerability: 1,
      time: 0, peakHit: 0, blocked: 0, received: 0, healed: 0, damageDealt: 0,
      strikeCredit: 0, avoidedStrikes: 0, enemyHits: 0, events: [],
      clan: target.clan, clanDamage: clanDamageMultiplier(target), clanRespawnDelay: target.respawnDelay ?? 0,
      clanKills: 0, nextClanBoss: Infinity, nextTowerMagic: 3, deaths: 0, reviveAt: Infinity,
      towerEnemy: target.clan === "tower" ? target : undefined,
      nightKills: 0, darknessHits: 0, totalDarknessHits: 0, nextDarkness: Infinity,
      nightMobs: target.night ? [] : undefined, nextNightPack: target.firstContact, peakNightMobs: 0,
      storyPacks: 0, storyCleared: 0, storyBlasts: [], storySpawns: [], waveSpawns: 0,
      lightningEnds: target.lightningStart + target.lightningDuration,
      adventureAttacks: target.adventure ? adventureDamage(build, target, hit) : [],
      impacts: [], specialHits: 0, heroDisabledUntil: 0, heroSlowedUntil: 0,
      reinforcements: target.waveBoss?.summons ? [] : undefined,
      nextReinforcements: target.waveBoss?.summons?.first, reinforcementsSpawned: 0, bossRecoveryUntil: 0,
      pillars: target.adventure?.pillars, nextPillars: target.adventure?.pillars?.first,
      pillarHealth: 0, pillarWaves: 0, attackPillars: target.attackPillars ?? true,
    };
  }

  function hitPlan(spell, central = true) {
    const { skill, hit, coreHit, dotHit, burnHit, extraHit, evoExtraHit } = spell;
    const { id, evolution, ranks } = skill;
    const plan = [];
    const pulse = (amount, count = 1, interval = 0, delay = 0, every = 0, premium = 0) => {
      if (!(amount > 0)) return;
      for (let index = 0; index < count; index++) {
        const boost = every > 0 && (index + 1) % every === 0 ? 1 + premium : 1;
        plan.push({ delay: delay + index * interval, damage: amount * boost });
      }
    };
    if (id === "meteor") {
      const delay = Math.max(.2, 1.2 - .15 * ranks[2] + (ranks[1] ? .5 : 0));
      pulse(hit, evolution === 1 ? 3 : 1, 1, delay);
      pulse(dotHit, 5, 1, delay + 1);
    } else if (id === "doom") {
      const delay = 4 - .4 * ranks[2];
      pulse(hit, 1, 0, delay);
      pulse(dotHit, 5, 1, delay + 1);
    } else if (id === "arcane-beam") {
      pulse(hit, evolution === 2 ? 20 : 12, .25);
    } else if (id === "frozen-orb") {
      pulse(hit, 8 + ranks[2] + (evolution === 0 ? 4 : 0), .5, .5);
    } else if (id === "blizzard") {
      const interval = expect(evolution, [.8, .5], 1);
      const duration = expect(evolution, [10, 4], 6 + ranks[2]);
      pulse(hit, Math.floor(duration / interval), interval, 0, ranks[1] ? 3 : 0, .25);
    } else if (id === "black-hole") {
      pulse(central ? (coreHit ?? hit) : hit, expect(evolution, [10, 4], 5), evolution === 0 ? .7 : 1);
    } else if (id === "blade-storm") {
      const duration = expect(evolution, [6, 4, 2.5], 4);
      const interval = evolution === 2 ? .25 : .5;
      for (let index = 0; index < Math.floor(duration / interval); index++) {
        const delay = interval * index;
        pulse(hit * (ranks[1] && delay >= 2 ? 1.2 : 1), 1, 0, delay);
      }
    } else if (id === "echo-stomp") {
      const delay = ranks[5] ? .55 : evolution === 1 ? .35 : .8;
      pulse(hit, 1, 0, delay);
      pulse(extraHit, 1, 0, delay + .6);
      pulse(evoExtraHit, 1, 0, delay + .7);
    } else if (id === "fireball") {
      pulse(hit, 1, 0, .35);
      pulse(dotHit, 4, 1, 1.35);
      pulse(burnHit, 3, 1, 1.35);
    } else if (id === "reflection" || id === "magic-shield" || id === "minor-heal") {
      // They react to a hit or to a broken shield.
    } else {
      pulse(central && id === "implosion" ? (coreHit ?? hit) : hit);
      if (id === "chain-lightning" && evolution === 2) pulse(extraHit, 2, .3, .3);
      if (id === "implosion") pulse(dotHit, 3, 1, 1);
      if (id === "time-warp") pulse(dotHit, 6, 1, 1);
      // Orbit contact depends on position. Model one contact per interval.
      if (id === "orbital-magic" && plan.length) {
        plan.length = 0;
        const interval = evolution === 0 ? .5 : .75;
        pulse(hit, Math.floor(12 / interval), interval, interval, ranks[3] ? 4 : 0, .4);
        if (extraHit > 0) { pulse(extraHit, 1, 0, 1.5); pulse(extraHit, 1, 0, 3); }
      }
    }
    return plan;
  }

  const fullArea = new Set(["meteor", "blizzard", "black-hole", "blade-storm", "implosion", "echo-stomp", "orbital-magic"]);

  function practicePlan(spell, targets, target) {
    targets = clamp(Math.trunc(Number(targets)) || 1, 1, maxMobCount);
    const plan = hitPlan(spell, false);
    const { skill: { id, ranks, evolution }, hit, splash, chainHit, extraHit, pierceHit, coreHit } = spell;
    const neighbors = targets - 1;
    const add = (damage, delay) => {
      if (damage > 0) plan.push({ damage, delay });
    };

    if (id === "orbital-magic") {
      // The client gives two extra hits per target for evolution e2.
      // Count the area contacts for every selected target, then add those hits.
      for (const event of plan) event.damage *= targets;
    } else if (fullArea.has(id)) {
      for (const event of plan) event.damage *= targets;
      // The client applies these bonuses only inside the central radius.
      // With count-only targets, reserve the bonus for one central target.
      if (id === "implosion" && coreHit > hit) {
        const impact = plan.find(event => event.delay === 0);
        if (impact) impact.damage += coreHit - hit;
      } else if (id === "black-hole" && coreHit > hit) {
        for (const event of plan) event.damage += coreHit - hit;
      }
    } else if (neighbors && id === "chain-lightning") {
      const chainLength = 5 + ranks[2] + (evolution === 0 ? 5 : 0);
      const retention = .85 + .07 * ranks[3] + (evolution === 0 ? .05 : 0);
      for (let hop = 1; hop < Math.min(targets, chainLength); hop++) {
        add(chainHit * retention ** hop, 0);
      }
      if (evolution === 1) add(extraHit * Math.min(neighbors, 6), 0);
    } else if (neighbors && (id === "fireball" || id === "cleave-splash" || id === "doom")) {
      add(splash * neighbors, plan[0]?.delay ?? 0);
      if (id === "fireball") {
        if (evolution === 0) {
          for (let tick = 1; tick <= 4; tick++) add(spell.dotHit * neighbors, .35 + tick);
        }
        for (let tick = 1; tick <= 3; tick++) add(spell.burnHit * neighbors, .35 + tick);
        if (evolution === 2) add(extraHit * Math.min(neighbors, 3), .35);
      }
      if (id === "doom" && evolution === 2) {
        add(extraHit * Math.min(neighbors, 3), (plan[0]?.delay ?? 0) + 2);
      }
    } else if (neighbors && id === "magic-missile") {
      if (evolution === 0 || evolution === 2) add(extraHit * Math.min(neighbors, evolution === 0 ? 2 : 1), 0);
    } else if (neighbors && id === "arcane-beam" && chainHit > 0) {
      // Prism (e2) creates three beams; it cannot hit more than two secondary targets.
      const beamTargets = evolution === 1 ? Math.min(targets, 3) : targets;
      for (const event of plan) event.damage += chainHit * (beamTargets - 1);
    } else if (neighbors && id === "frozen-orb") {
      for (const [index, event] of plan.entries()) {
        const direct = Math.min(targets, ranks[3] && index === plan.length - 1 ? 8 : 3);
        event.damage *= direct;
        // One line-piercing target is supported by the client formula.
        event.damage += (pierceHit ?? 0) * Math.min(1, Math.max(0, targets - direct));
        // The count-only model cannot resolve overlapping splash circles.
        // Count one conservative splash contribution per neighbouring target.
        event.damage += (splash ?? 0) * neighbors;
      }
    } else if (neighbors && id === "blink-strike" && evolution === 0) {
      for (let jump = 1; jump < Math.min(targets, 3); jump++) add(hit, .18 * jump);
    }
    const hitShare = (spell.hitChance ?? 100) / 100;
    const boss = id === "doom" && target.boss && spell.bossBonus ? 1 + spell.bossBonus / 100 : 1;
    return plan.map(event => ({ ...event, damage: event.damage * hitShare * boss }));
  }

  function dungeonSpell(skill, build, target, targets) {
    const spell = { skill, ...calculate(skill, build, target) };
    return { ...spell, plan: practicePlan(spell, targets, target) };
  }

  function dungeonWeapon(build, target) {
    const skill = normalize({ id: "cleave-splash", level: 1 });
    const dodge = nonnegative(target.dodgeRating);
    const accuracy = 1 - .5 * dodge / Math.max(1, dodge + 1.5 * nonnegative(build.combat.hitRating));
    return (hitValue(skill, build, target, 1) ?? 0) * accuracy *
      (1 + nonnegative(build.combat.doubleStrikeChance));
  }

  function berserkImpact(buff, mana, capacity) {
    const burned = Math.min(mana, capacity * (buff?.manaBurn ?? 0) / 100);
    return { burned, damage: burned * .5, shred: 1 + (buff?.shieldBonus ?? 0) / 100,
      breaksReflection: !!buff?.breaksReflection };
  }

  function echoPackets(echo, state, id, now, roll) {
    if (!echo || echoExcluded.has(id) || now < (state.nextEcho ?? 0)) return [];
    const chance = echo.chance / 100;
    if (!(chance > 0) || (roll && roll() >= chance)) return [];
    // The deterministic tables use expected damage. Dungeon runs use a seeded roll.
    const share = roll ? 1 : chance;
    state.nextEcho = now + echo.icd * share;
    const packets = [{ delay: echo.delay, share: share * echo.echoPower / 100 }];
    if (echo.echoChance && (!roll || roll() < echo.echoChance / 100)) packets.push({ delay: echo.repeatDelay,
      share: share * (roll ? 1 : echo.echoChance / 100) * echo.echoPower2 / 100 });
    return packets;
  }

  function echoStats(build) {
    const skill = build.skills.find(entry => entry.id === "arcane-echo");
    return skill ? utility(skill, build.combat) : undefined;
  }

  function damageTarget(fight, damage, directBoss = false, targetIndex = 0, magical = false, spell) {
    if (fight.nightMobs) {
      const mob = fight.nightMobs[targetIndex];
      if (!mob?.hp) return;
      const applied = Math.min(mob.hp, damage);
      mob.hp -= applied;
      fight.damageDealt += applied;
      if (targetIndex === 0) fight.bossHp = mob.hp;
      if (!mob.hp) {
        if (mob.champion) {
          fight.storyBlasts.push({ time: fight.time + .9, damage: mob.blast });
          if (!mob.reassembled) {
            mob.reassembled = true;
            mob.reviveAt = fight.time + 1.2;
            return;
          }
        }
        fight.nightKills++;
      }
      return;
    }
    if (fight.duelHits) {
      fight.duelHits.push({ damage, canReflect: !directBoss, magical,
        skill: spell?.skill.id, hitShare: spell ? (spell.hitChance ?? 100) / 100 : 1 });
      return;
    }
    if (fight.pillarHealth > 0) {
      if (fight.attackPillars && !directBoss) {
        fight.pillarHealth = Math.max(0, fight.pillarHealth - damage);
        return;
      }
      damage *= 1 - fight.pillars.absorption;
    }
    // Spell events already carry the target debuffs. Other sources (weapon,
    // reflection and shield burst) need the same target vulnerability here.
    if (fight.raidDebuffs && !spell) {
      damage *= fight.time < fight.vulnerableUntil ? fight.vulnerability : 1;
      if (fight.time < fight.blackHoleUntil) damage *= fight.blackHoleVulnerability;
      if (fight.time < fight.curseUntil) {
        const aura = fight.auraVulnerability ?? 1;
        damage *= Math.max(fight.curseMultiplier, aura) / aura;
      }
    }
    const applied = Math.min(fight.bossHp, damage * fight.clanDamage);
    if (fight.clan === "boss" && spell) spell.practiceDamage += applied;
    fight.bossHp -= applied;
    if (fight.clan && applied > 0 && !fight.bossHp) {
      fight.clanKills++;
      if (fight.clan === "tower") fight.nextClanBoss = fight.time + fight.clanRespawnDelay;
    }
    fight.damageDealt += applied;
  }

  function applyHealing(fight, amount) {
    const restored = Math.min(fight.maxHp - fight.hp, amount * (fight.healingScale ?? 1));
    fight.hp += restored;
    fight.healed += restored;
  }

  function healAmount(skill, health, maxHp) {
    const { level, ranks, evolution } = skill;
    const ratio = clamp(health / maxHp, 0, 1);
    return .18 * maxHp * utilityLevel(level) *
      (.3 + (evolution === 1 ? 2.66 : 1.4) * (1 - ratio)) *
      (1 + .1 * ranks[0]) * expect(evolution, [.8, 1.1, .7]) *
      (ranks[1] && ratio < .35 ? 1.35 : 1);
  }

  function castAtTarget(fight, spell, now, step, interval, manaRatio, build, target) {
    const { skill } = spell;
    const id = skill.id;
    const { ranks, evolution } = skill;
    function enqueue(delay, event) {
      const index = step + Math.round(delay / interval);
      (fight.events[index] ??= []).push(event);
    }
    if (id === "magic-shield") {
      fight.shield = Math.max(fight.shield, spell.shield ?? 0);
      fight.shieldUntil = now + spell.duration;
      fight.breakReduction = ranks[3] ? .2 : 0;
      fight.breakHealing = 0;
      fight.breakBlast = spell.extraHit ?? 0;
      if (evolution === 2) for (let tick = 1; tick <= 6; tick++) {
        enqueue(tick, { healing: .02 * fight.maxHp });
      }
    } else if (id === "reflection") {
      fight.reflectUntil = now + spell.duration;
      fight.reflection = { ...spell, budget: spell.pool ?? 0 };
    } else if (id === "minor-heal") {
      const heal = healAmount(skill, fight.hp, fight.maxHp);
      applyHealing(fight, heal);
      if (ranks[3]) fight.healUntil = now + 4;
      if (ranks[2]) for (let tick = 1; tick <= 3; tick++) enqueue(tick, { healing: heal * .08 * ranks[2] });
      if (evolution === 2) for (let tick = 1; tick <= 5; tick++) enqueue(tick, { healing: heal * .24 });
    } else if (id === "freeze") {
      const freeze = target.boss ? spell.freezeBoss : spell.freeze;
      const vulnerability = 1 + (target.boss ? spell.vulnBoss : spell.vuln) / 100;
      if (fight.duel) {
        fight.duel.foe.rootedUntil = now + freeze;
        fight.duel.foe.freezeImmuneUntil = now + freeze + 1;
        fight.vulnerableUntil = now + freeze + spell.vulnDuration;
        fight.vulnerability = vulnerability;
      } else {
        for (const foe of fight.nightMobs ?? [fight]) {
          if (foe.hp <= 0 || now < (foe.freezeImmuneUntil ?? 0)) continue;
          const seconds = foe.champion ? spell.freezeElite : freeze;
          foe.freezeImmuneUntil = now + seconds + 1;
          foe.disabledUntil = Math.max(foe.disabledUntil ?? 0, now + seconds);
          foe.vulnerableUntil = now + seconds + spell.vulnDuration;
          foe.vulnerability = vulnerability;
        }
      }
    } else if (id === "time-warp") {
      fight.slowUntil = now + spell.duration;
      fight.slow = (target.boss || fight.duel ? spell.slowBoss : spell.slow) / 100;
      const vulnerability = 1 + (target.boss || fight.duel ? spell.vulnBoss : spell.vuln) / 100;
      for (const foe of fight.nightMobs ?? [fight]) {
        const previous = now < foe.vulnerableUntil ? foe.vulnerability : 1;
        foe.vulnerability = Math.max(previous, vulnerability);
        foe.vulnerableUntil = Math.max(foe.vulnerableUntil ?? 0, now + spell.duration);
      }
      if (fight.duel) {
        fight.duel.foe.weakenedUntil = now + spell.duration;
        fight.duel.foe.weakenedShare = 1 - fight.slow * .9;
      }
    } else if (id === "blink-strike") {
      // The jump still works while the hero is rooted. The first evolution sends images.
      if (fight.duel && evolution !== 0) fight.duel.spacing.distance = .85;
      if (spell.reduction) {
        fight.guardReduction = spell.reduction / 100;
        fight.guardReductionUntil = Math.max(fight.guardReductionUntil, now + (spell.guardDuration ?? 1));
      }
      if (evolution === 2) fight.returnReductionUntil = Math.max(fight.returnReductionUntil, now + 1.2);
    } else if (id === "blizzard" && spell.freeze) {
      // The third evolution freezes on its first impact; use the boss/elite duration where available.
      const freeze = target.boss ? spell.freezeBoss : spell.freeze;
      for (const foe of fight.nightMobs ?? [fight]) {
        if ((foe.hp ?? foe.bossHp ?? 0) <= 0 || now < (foe.freezeImmuneUntil ?? 0)) continue;
        const seconds = foe.champion ? spell.freezeElite : freeze;
        foe.freezeImmuneUntil = now + seconds + 1;
        foe.disabledUntil = Math.max(foe.disabledUntil ?? 0, now + seconds);
      }
    } else if (id === "berserk") {
      fight.berserkUntil = now + spell.duration;
      fight.berserk = spell;
      fight.berserkAttackSpeed = (spell.attackSpeed ?? 0) / 100;
    } else if (id === "curse") {
      fight.curseUntil = now + spell.duration;
      fight.curseMultiplier = 1 + (target.boss ? spell.vulnBoss : spell.vuln) / 100;
      if (spell.lateVuln) enqueue(spell.duration, { lateVulnerability: {
        amount: spell.lateVuln, duration: spell.effectDuration ?? 2,
      } });
    }
    if (id === "meteor" && spell.slow) {
      fight.slow = Math.max(fight.slow, (target.boss ? spell.slowBoss : spell.slow) / 100);
      fight.slowUntil = Math.max(fight.slowUntil, now + (spell.effectDuration ?? .6));
    }
    if (id === "implosion" && spell.slow) {
      const delay = Math.max(0, ...(spell.plan ?? []).map(event => event.delay));
      enqueue(delay, { targetSlow: { slow: spell.slow, slowBoss: spell.slowBoss, duration: spell.effectDuration ?? 2 } });
    }
    if (id === "echo-stomp" && spell.slow) {
      const delay = spell.plan?.[0]?.delay ?? 0;
      const stun = target.boss ? spell.stunBoss : spell.stun;
      enqueue(delay + (stun ?? 0), { targetSlow: { slow: spell.slow, slowBoss: spell.slowBoss, duration: spell.effectDuration ?? 2 } });
    }
    const boost = weaponSpells.has(id) ? 1 : overflowMultiplier(build.overflow, manaRatio);
    const plan = target.night ? spell.nightPlan : spell.plan;
    const echoes = plan.length ? echoPackets(fight.echo, fight, id, now) : [];
    const impacts = [{ delay: 0, share: 1 }, ...echoes];
    if (target.storyPack && id === "black-hole") {
      const field = startStoryBlackHole(fight, spell, now);
      if (!field) return;
      for (let delay = 0; delay < spell.duration; delay += storyPullInterval) {
        enqueue(delay, { storyField: field, effect: "pull" });
      }
      for (const impact of impacts) {
        const ticks = Math.floor(spell.duration / spell.interval + 1e-8);
        for (let tick = 0; tick < ticks; tick++) {
          enqueue(tick * spell.interval + impact.delay,
            { storyField: field, effect: "damage", spell, boost: boost * impact.share, echo: impact.delay > 0 });
        }
      }
      if (spell.afterSlow || spell.vuln) enqueue(spell.duration, { storyField: field, effect: "end", spell });
      return;
    }
    if (id === "black-hole" && (spell.vuln || spell.afterSlow)) enqueue(spell.duration, { blackHole: spell, group: fight.storyPacks });
    if (id === "black-hole" && spell.areaSlow > 0) {
      const slow = (target.boss ? spell.areaSlowBoss : spell.areaSlow) / 100;
      fight.areaSlow = Math.max(fight.areaSlow, slow);
      fight.areaSlowUntil = Math.max(fight.areaSlowUntil, now + spell.duration);
    }
    if (id === "orbital-magic" && evolution === 2) {
      const duration = Math.max(0, ...(spell.plan ?? []).map(event => event.delay));
      fight.orbitalReductionUntil = Math.max(fight.orbitalReductionUntil, now + (duration || 12));
    }
    if (target.night) {
      const activeMobs = target.storyPack || target.wavePack ? fight.nightMobs.filter(mob => mob.hp > 0) : fight.nightMobs;
      for (const { delay, damage, targetIndex } of spell.nightPlan) {
        const mob = activeMobs[targetIndex];
        if (!mob?.hp) continue;
        for (const impact of impacts) enqueue(delay + impact.delay,
          { damage: damage * boost * (spell.castDamageScale ?? 1) * impact.share * (mob.champion ? spell.championDamageShare : 1), spell, mob, echo: impact.delay > 0 });
      }
      return;
    }
    const hitShare = (spell.hitChance ?? 100) / 100;
    for (const { delay, damage } of spell.plan) for (const impact of impacts) {
      enqueue(delay + impact.delay, { damage: damage * boost * (spell.castDamageScale ?? 1) * hitShare * impact.share, spell, echo: impact.delay > 0 });
    }
  }

  function applyTargetEvents(fight, step, now, target) {
    const events = fight.events[step] ?? [];
    delete fight.events[step];
    for (const event of events) {
      if (event.storyField) {
        applyStoryBlackHole(fight, events, event, now);
        continue;
      }
      if (event.blackHole) {
        if (target.storyPack && event.group !== fight.storyPacks) continue;
        const { vuln, vulnBoss, vulnDuration, afterSlow, afterSlowBoss, afterSlowDuration } = event.blackHole;
        if (vuln && vulnDuration) {
          fight.blackHoleVulnerability = 1 + (target.boss ? vulnBoss : vuln) / 100;
          fight.blackHoleUntil = now + vulnDuration;
        }
        const slow = (target.boss ? afterSlowBoss : afterSlow) / 100;
        if (slow > 0) {
          fight.slow = Math.max(fight.slow, slow);
          fight.slowUntil = Math.max(fight.slowUntil, now + (afterSlowDuration ?? 1.5));
        }
        continue;
      }
      if (event.targetSlow) {
        const { slow, slowBoss, duration } = event.targetSlow;
        const amount = (target.boss ? slowBoss : slow) / 100;
        fight.slow = Math.max(fight.slow, amount);
        fight.slowUntil = Math.max(fight.slowUntil, now + duration);
        continue;
      }
      if (event.lateVulnerability) {
        if (fight.curseUntil > now + 1e-8) continue;
        const { amount, duration } = event.lateVulnerability;
        for (const foe of fight.nightMobs ?? [fight]) {
          const previous = now < (foe.vulnerableUntil ?? 0) ? (foe.vulnerability ?? 1) : 1;
          foe.vulnerability = Math.max(previous, 1 + amount / 100);
          foe.vulnerableUntil = Math.max(foe.vulnerableUntil ?? 0, now + duration);
        }
        continue;
      }
      if (event.healing) {
        applyHealing(fight, event.healing);
        continue;
      }
      const { spell } = event;
      let multiplier = now < fight.vulnerableUntil ? fight.vulnerability : 1;
      if (now < fight.blackHoleUntil) multiplier *= fight.blackHoleVulnerability;
      if (now < fight.curseUntil) {
        const baseAura = spell.auraVulnerability;
        multiplier *= Math.max(fight.curseMultiplier, baseAura) / baseAura;
      }
      const mob = event.mob;
      if (fight.nightMobs && !mob?.hp) continue;
      if (mob && now < mob.vulnerableUntil) multiplier *= mob.vulnerability;
      const ratio = mob ? mob.hp / mob.maxHp : fight.bossHp / fight.enemyMaxHp;
      if (spell.skill.id === "doom") {
        if (target.boss && spell.bossBonus) multiplier *= 1 + spell.bossBonus / 100;
        if (spell.lowThreshold && ratio < spell.lowThreshold / 100) multiplier *= 1 + spell.conditionalBonus / 100;
        if (spell.execThreshold && ratio < spell.execThreshold / 100) multiplier *= 1 + spell.execBonus / 100;
      }
      if (spell.skill.id === "magic-missile" && now < (mob?.disabledUntil ?? fight.disabledUntil) && spell.stunnedBonus) {
        multiplier *= 1 + spell.stunnedBonus / 100;
      }
      damageTarget(fight, event.damage * multiplier, false, mob ? fight.nightMobs.indexOf(mob) : 0,
        !weaponSpells.has(spell.skill.id), spell);
      if (spell.skill.id === "magic-missile" && spell.vuln && !event.echo) {
        const subject = mob ?? fight;
        const previous = now < (subject.vulnerableUntil ?? 0) ? (subject.vulnerability ?? 1) : 1;
        subject.vulnerability = Math.max(previous, 1 + spell.vuln / 100);
        subject.vulnerableUntil = Math.max(subject.vulnerableUntil ?? 0, now + (spell.extraVulnTime ?? 1));
      }
      if (spell.skill.id === "blizzard" && spell.enemyReduction && !event.echo) {
        const reduction = (target.boss ? spell.enemyReductionBoss : spell.enemyReduction) / 100;
        fight.enemyDamageReduction = Math.max(fight.enemyDamageReduction, reduction);
        fight.enemyDamageReductionUntil = Math.max(fight.enemyDamageReductionUntil, now + (spell.effectDuration ?? 1.2));
      }
      if (spell.skill.id === "implosion" && spell.skill.evolution === 2 && !event.echo) {
        const vulnerability = 1 + (target.boss ? spell.vulnBoss : spell.vuln) / 100;
        const until = now + spell.vulnDuration;
        if (mob) {
          mob.vulnerability = vulnerability;
          mob.vulnerableUntil = Math.max(mob.vulnerableUntil ?? 0, until);
        } else {
          fight.vulnerability = vulnerability;
          fight.vulnerableUntil = Math.max(fight.vulnerableUntil, until);
        }
      }
      if (fight.reinforcements?.length) {
        const { id } = spell.skill;
        const splash = fullArea.has(id) ? 1 : (id === "cleave-splash" || id === "fireball") && spell.hit > 0
          ? spell.splash / spell.hit : 0;
        if (splash) {
          for (const enemy of fight.reinforcements) enemy.hp -= event.damage * splash;
          fight.reinforcements = fight.reinforcements.filter(enemy => enemy.hp > 0);
        }
      }
      if (!fight.nightMobs && fight.bossHp <= 0) return;
      const stun = mob?.champion ? spell.stunElite : target.boss ? spell.stunBoss : spell.stun;
      if (stun && !event.echo) {
        if (mob) mob.disabledUntil = Math.max(mob.disabledUntil ?? 0, now + stun);
        else fight.disabledUntil = Math.max(fight.disabledUntil, now + stun);
      }
    }
  }

  function updatePillars(fight, target, now) {
    if (!fight.pillars || fight.pillarHealth > 0 || now < fight.nextPillars) return;
    if (target.waveBoss && now < Math.max(fight.disabledUntil, fight.bossRecoveryUntil)) return;
    if (target.waveBoss) fight.bossRecoveryUntil = now + .5;
    const { period, amount, hpShare } = fight.pillars;
    fight.nextPillars = now + period;
    fight.pillarHealth = fight.enemyMaxHp * amount * hpShare;
    fight.pillarWaves++;
  }

  function demonReinforcements(fight, build, target, now, mana, movement) {
    const { summons } = target.waveBoss;
    const enemies = fight.reinforcements;
    if (now >= fight.nextReinforcements && now >= Math.max(fight.disabledUntil, fight.bossRecoveryUntil) &&
        enemies.length + summons.count <= summons.cap) {
      fight.bossRecoveryUntil = now + .5;
      const basic = waveTarget(target.wave);
      const hp = Math.max(1, Math.round(basic.health * (29.4 / 67.6) * .85));
      const hit = incomingHit(build, { ...basic, attackPower: target.rawWavePower * target.waveBoss.power * 1.1 });
      for (let index = 0; index < summons.count; index++) enemies.push({ hp, hit, next: now + .5 + index * .15 });
      fight.reinforcementsSpawned += summons.count;
      fight.nextReinforcements = now + summons.period;
    }
    for (const enemy of enemies) {
      if (!fight.hp || now < enemy.next) continue;
      enemy.next = now + .5;
      if (!enemyHitLands(fight, movement)) continue;
      mana = resolveEnemyHit(fight, build, target, now, mana, enemy.hit, "Копейщик Демона");
    }
    return mana;
  }

  function adventureStrike(fight, build, target, now, mana, movement, inRange) {
    if (now >= Math.max(fight.disabledUntil, fight.bossRecoveryUntil)) {
      for (const attack of fight.adventureAttacks) {
        if (now < attack.next || attack.near && !inRange || attack.far && inRange) continue;
        attack.next = now + attack.period;
        for (let tick = 0; tick < (attack.ticks ?? 1); tick++) {
          fight.impacts.push({ time: now + (attack.travel ?? 0) + tick * (attack.tickInterval ?? 1), attack });
        }
        if (target.waveBoss) {
          fight.bossRecoveryUntil = now + Math.max(.5, attack.travel ?? 0);
          break;
        }
      }
    }
    const pending = [];
    for (const impact of fight.impacts) {
      if (impact.time > now + 1e-8) {
        pending.push(impact);
        continue;
      }
      const { attack } = impact;
      if (fight.hp <= 0 || fight.bossHp <= 0 ||
          attack.near && !inRange) continue;
      const hitShare = now < fight.heroSlowedUntil ? 1 - (1 - movement.hitShare) * .5 : movement.hitShare;
      attack.credit = (attack.credit ?? 0) + hitShare;
      if (attack.credit < 1 - 1e-8) {
        fight.avoidedStrikes++;
        continue;
      }
      attack.credit -= 1;
      fight.specialHits++;
      mana = resolveEnemyHit(fight, build, target, now, mana, attack.hit, attack.title, undefined, false, { magical: true });
      if (attack.stun) fight.heroDisabledUntil = now + attack.stun;
      if (attack.slow) fight.heroSlowedUntil = now + attack.slow;
    }
    fight.impacts = pending;
    return fight.reinforcements ? demonReinforcements(fight, build, target, now, mana, movement) : mana;
  }

  // Separate cumulative area damage into individual hits so overkill cannot spill into a neighbor.
  function nightSpellPlan(spell, target) {
    let previous = new Map();
    const hits = [];
    for (let count = 1; count <= ((target.storyPack || target.wavePack) ? target.nightPackSize : maxMobCount); count++) {
      const cumulative = new Map();
      for (const { delay, damage } of practicePlan(spell, count, target)) {
        cumulative.set(delay, (cumulative.get(delay) ?? 0) + damage);
      }
      for (const [delay, damage] of cumulative) {
        const individual = damage - (previous.get(delay) ?? 0);
        if (individual > 1e-8) hits.push({ delay, damage: individual, targetIndex: count - 1 });
      }
      previous = cumulative;
    }
    return hits;
  }

  function spawnWaveMobs(fight, build, target, now) {
    const remaining = target.nightPackSize - fight.waveSpawns;
    if (remaining <= 0 || now + 1e-8 < fight.nextNightPack) return;
    const spawnRoom = 30 - fight.nightMobs.length;
    const count = Math.min(remaining, spawnRoom, fight.waveSpawns === 0 ? 3 : 1);
    if (!count) return;

    const hit = incomingHit(build, target);
    for (let index = 0; index < count; index++) {
      fight.nightMobs.push({ hp: target.health, maxHp: target.health, hit, nextHit: now + index * .15 });
    }
    fight.waveSpawns += count;
    // Use the ordinary wave spawn cadence while treating all enemies as standard targets.
    fight.nextNightPack = now + Math.max(.5, .82 - now * .0025);
    fight.peakNightMobs = Math.max(fight.peakNightMobs, fight.nightMobs.length);
  }

  function prepareNightPack(fight, build, target, now) {
    for (const mob of fight.nightMobs) {
      if (mob.reviveAt !== undefined && now + 1e-8 >= mob.reviveAt) {
        mob.hp = Math.round(mob.maxHp * .3);
        mob.nextHit = now + .15;
        mob.disabledUntil = mob.freezeImmuneUntil = mob.vulnerableUntil = now;
        delete mob.reviveAt;
      }
    }
    fight.nightMobs = fight.nightMobs.filter(mob => mob.hp > 0 || mob.reviveAt !== undefined);
    if (target.storyPack && fight.storyPacks > fight.storyCleared && !fight.nightMobs.length) {
      fight.storyCleared++;
      if (fight.storyPacks < target.storyPackLimit) fight.nextNightPack = now + 2;
    }
    if (target.wavePack) {
      spawnWaveMobs(fight, build, target, now);
    } else if (now + 1e-8 >= fight.nextNightPack) {
      const mob = target.storyPack ? target : nightTarget({ ...target, nightStart: target.nightStart + now });
      const maxHp = mob.health;
      const hit = incomingHit(build, mob);
      const count = target.storyPack ? target.nightPackSize :
        Math.min(maxMobCount - fight.nightMobs.length, target.nightPackSize);
      for (let index = 0; index < count; index++) {
        const champion = target.storyPack && fight.storyPacks === 0 && index === count - 1 ? target.storyChampion : undefined;
        fight.nightMobs.push(champion ? {
          hp: champion.health, maxHp: champion.health, hit: incomingHit(build, champion),
          nextHit: now + index * .15, champion, blast: incomingHit(build, champion, true),
        } : { hp: maxHp, maxHp, hit, nextHit: now + index * .15 });
      }
      if (target.storyPack) {
        fight.storyPacks++;
        fight.storySpace = undefined;
        fight.storySpawns.push(now);
        fight.nextNightPack = Infinity;
      } else {
        fight.nextNightPack += target.nightPackInterval;
        if (count && !Number.isFinite(fight.nextDarkness)) fight.nextDarkness = now + target.darknessGrace + 1;
      }
      fight.peakNightMobs = Math.max(fight.peakNightMobs, fight.nightMobs.length);
    }
    const focus = fight.nightMobs[0];
    fight.bossHp = focus?.hp ?? 0;
    fight.enemyMaxHp = focus?.maxHp ?? target.health;
  }

  function activeEnemySlow(fight, now) {
    return Math.max(fight.auraSlow ?? 0, now < fight.slowUntil ? fight.slow : 0,
      now < fight.areaSlowUntil ? fight.areaSlow : 0);
  }

  // Approximate a retreat along one axis. Pull pulses and radii come from the game client.
  const storyPullInterval = .12;
  const storyPullSpeed = 3.6;
  const storyMobSpeed = 2.5;
  const storyMeleeReach = 1.5;

  function startStoryBlackHole(fight, spell, now) {
    const focus = fight.nightMobs.find(mob => mob.hp > 0);
    if (!focus) return undefined;
    if (!fight.storySpace) {
      fight.storySpace = { hero: 0, escapeUntil: 0 };
      fight.nightMobs.forEach((mob, index) => {
        mob.storyPosition = storyMeleeReach + index * .15 * storyMobSpeed;
      });
    }
    fight.storySpace.escapeUntil = Math.max(fight.storySpace.escapeUntil, now + spell.duration);
    return { group: fight.storyPacks, center: focus.storyPosition, radius: spell.radius,
      pullRadius: spell.pullRadius, coreRadius: spell.coreRadius };
  }

  function moveStoryMobs(fight, build, now, interval, inRange, movement) {
    const space = fight.storySpace;
    if (!space) return;
    if (movement !== still && now < space.escapeUntil && now >= fight.heroDisabledUntil) {
      const speed = (nonnegative(build.combat.speed) || 4.4 * (build.combat.moveSpeedMultiplier || 1)) * (build.movement ?? 1);
      const focus = fight.nightMobs.find(mob => mob.hp > 0 && now < (mob.storyPulledUntil ?? 0));
      if (!inRange) space.hero -= speed * interval;
      else if (focus) {
        const toCenter = focus.storyPullCenter - space.hero;
        space.hero += Math.sign(toCenter) * Math.min(Math.abs(toCenter), speed * interval);
      }
    }
    for (const mob of fight.nightMobs) {
      if (!mob.hp || now < Math.max(fight.disabledUntil, mob.disabledUntil ?? 0)) continue;
      const pulling = now < (mob.storyPulledUntil ?? 0);
      const destination = pulling ? mob.storyPullCenter : space.hero;
      const delta = destination - mob.storyPosition;
      const slow = Math.max(activeEnemySlow(fight, now), now < (mob.storySlowUntil ?? 0) ? mob.storySlow : 0);
      const travel = pulling ? storyPullSpeed * interval :
        Math.min(Math.max(0, Math.abs(delta) - storyMeleeReach), storyMobSpeed * (1 - slow) * interval);
      mob.storyPosition += Math.sign(delta) * Math.min(Math.abs(delta), travel);
    }
  }

  function applyStoryBlackHole(fight, events, event, now) {
    const { storyField: field, effect, spell } = event;
    if (field.group !== fight.storyPacks || !fight.storySpace) return;
    for (const mob of fight.nightMobs) {
      if (!mob.hp) continue;
      const distance = Math.abs(mob.storyPosition - field.center);
      if (effect === "pull") {
        if (distance > field.pullRadius) continue;
        mob.storyPullCenter = field.center;
        mob.storyPulledUntil = now + storyPullInterval + .02;
        continue;
      }
      if (distance > field.radius) continue;
      if (effect === "end") {
        mob.storySlow = spell.afterSlow / 100;
        mob.storySlowUntil = now + spell.afterSlowDuration;
        const previous = now < (mob.vulnerableUntil ?? 0) ? mob.vulnerability : 1;
        mob.vulnerability = Math.max(previous, 1 + spell.vuln / 100);
        mob.vulnerableUntil = Math.max(mob.vulnerableUntil ?? 0, now + spell.vulnDuration);
        continue;
      }
      if (spell.areaSlow) {
        mob.storySlow = (mob.champion ? spell.areaSlowElite : spell.areaSlow) / 100;
        mob.storySlowUntil = now + spell.interval + .2;
      }
      const hit = distance <= field.coreRadius ? (spell.coreHit ?? spell.hit) : spell.hit;
      events.push({ spell, mob, damage: hit * event.boost * (mob.champion ? spell.championDamageShare : 1), echo: event.echo });
    }
  }

  function nightMobStrikes(fight, build, target, now, mana, movement) {
    if (target.storyPack) {
      while (fight.storyBlasts.length && fight.storyBlasts[0].time <= now + 1e-8) {
        const blast = fight.storyBlasts.shift();
        if (fight.hp > 0 && enemyHitLands(fight, movement)) {
          mana = resolveEnemyHit(fight, build, target, now, mana, blast.damage, "Взрыв усиленного моба", false, false, { magical: true });
        }
      }
    }
    if (now < fight.disabledUntil) return mana;
    const slow = activeEnemySlow(fight, now);
    const speed = slow > 0 ? Math.max(.05, 1 - slow) : 1;
    for (const mob of fight.nightMobs) {
      if (!mob.hp || !fight.hp ||
          now + 1e-8 < Math.max(mob.nextHit, mob.disabledUntil ?? 0, mob.storyPulledUntil ?? 0)) continue;
      if (fight.storySpace && Math.abs(mob.storyPosition - fight.storySpace.hero) > storyMeleeReach + 1e-8) continue;
      const localSlow = now < (mob.storySlowUntil ?? 0) ? mob.storySlow : 0;
      mob.nextHit = now + target.attackInterval / Math.min(speed, Math.max(.05, 1 - localSlow));
      if (!enemyHitLands(fight, movement)) continue;
      mana = resolveEnemyHit(fight, build, target, now, mana, mob.hit, "Удар моба");
    }
    return mana;
  }

  function nightDarkness(fight, build, target, now, mana, oldKills) {
    if (fight.nightKills > oldKills) {
      fight.darknessHits = 0;
      fight.nextDarkness = now + target.darknessGrace + 1;
    }
    if (!fight.hp || now + 1e-8 < fight.nextDarkness) return mana;
    fight.nextDarkness += 1;
    fight.darknessHits++;
    fight.totalDarknessHits++;
    return resolveEnemyHit(fight, build, target, now, mana,
      fight.maxHp * (target.darknessStep * fight.darknessHits), "Тьма", false, true);
  }

  function enemyHitLands(fight, movement) {
    fight.strikeCredit += movement.hitShare;
    if (fight.strikeCredit + 1e-8 < 1) {
      fight.avoidedStrikes++;
      return false;
    }
    fight.strikeCredit = Math.max(0, fight.strikeCredit - 1);
    return true;
  }

  function clanRespawn(fight, target, now) {
    if (fight.bossHp > 0 || now + 1e-8 < fight.nextClanBoss) return;
    if (target.clan === "tower" && target.clanFloor + fight.clanKills >= 1_000_000) return;
    if (target.clan === "tower") {
      fight.towerEnemy = clanTarget({ ...target, guardianHp: undefined, clanFloor: target.clanFloor + fight.clanKills });
    }
    const enemy = fight.towerEnemy ?? target;
    fight.enemyMaxHp = fight.bossHp = enemy.health;
    fight.nextClanBoss = Infinity;
    fight.disabledUntil = fight.freezeImmuneUntil = fight.slowUntil = fight.curseUntil = fight.vulnerableUntil = now;
  }

  function towerAttacks(fight, build, now, mana) {
    const target = fight.towerEnemy;
    if (now < fight.disabledUntil || fight.bossHp <= 0 || fight.hp <= 0) return mana;
    const readyMagic = now + 1e-8 >= fight.nextTowerMagic;
    const readyPhysical = now + 1e-8 >= fight.nextEnemy;
    const slow = activeEnemySlow(fight, now);
    const attackSpeed = slow > 0 ? Math.max(.05, 1 - slow) : 1;
    if (readyMagic) {
      fight.nextTowerMagic = now + 3 / attackSpeed;
      if (fight.hp > 0) {
        const hit = incomingHit(build, { ...target, attackPower: target.magicAttackPower }, true);
        if (Number.isFinite(hit)) mana = resolveEnemyHit(fight, build, target, now, mana, hit, "Магический удар стража", undefined, false, { magical: true });
      }
    }
    if (readyPhysical && fight.hp > 0 && fight.bossHp > 0) {
      fight.nextEnemy = now + .5 / attackSpeed;
      const dodge = nonnegative(build.combat.dodgeRating);
      const hitShare = 1 - .5 * dodge / Math.max(1, dodge + 1.5 * target.hitRating);
      if (fight.hp > 0 && enemyHitLands(fight, { hitShare })) {
        mana = resolveEnemyHit(fight, build, target, now, mana, incomingHit(build, target), "Удар стража");
      }
    }
    return mana;
  }

  function resetTowerHero(fight, now) {
    fight.hp = fight.maxHp;
    fight.reviveAt = Infinity;
    fight.shield = 0;
    fight.shieldUntil = fight.reflectUntil = fight.healUntil = fight.barrierUntil = now;
    fight.berserkUntil = fight.breakReductionUntil = fight.guardReductionUntil = fight.heroDisabledUntil = fight.heroSlowedUntil = now;
    fight.events.length = 0;
  }

  function enemyStrike(fight, build, target, now, mana, movement = still) {
    // Titan curse follows a wall-clock tick, independent of control and evasion.
    if (now + 1e-8 < fight.nextEnemy || (!target.titan && now < fight.disabledUntil)) return mana;
    const slow = activeEnemySlow(fight, now);
    const attackSpeed = !target.titan && slow > 0 ? Math.max(.05, 1 - slow) : 1;
    fight.nextEnemy = now + target.attackInterval / attackSpeed;
    if (!target.titan && !enemyHitLands(fight, movement)) return mana;
    return resolveEnemyHit(fight, build, target, now, mana, fight.incoming);
  }

  function resolveEnemyHit(fight, build, target, now, mana, damage, source, canReflect = !target.titan, pure = false, attack) {
    fight.enemyHits++;
    if (!pure && now < fight.reflectUntil) damage *= 1 - (fight.reflection.reduction ?? 0) / 100;
    if (!pure && now < fight.breakReductionUntil) damage *= 1 - fight.breakReduction;
    if (!pure && now < fight.guardReductionUntil) damage *= 1 - fight.guardReduction;
    if (!pure && now < fight.returnReductionUntil) damage *= .8;
    if (!pure && now < fight.enemyDamageReductionUntil) damage *= 1 - fight.enemyDamageReduction;
    if (!pure && now < fight.orbitalReductionUntil) damage *= .8;
    if (!pure && attack?.magical && now < fight.berserkUntil) damage *= 1 - fight.berserk.magicReduction / 100;
    const impact = berserkImpact(attack?.berserk, mana, build.usableMana);
    mana -= impact.burned;
    damage += impact.damage * (attack?.escalation ?? 1);
    const hasShield = fight.shield > 0;
    const blockedBefore = fight.blocked;
    const absorbed = Math.min(damage, fight.shield / impact.shred);
    fight.shield = Math.max(0, fight.shield - absorbed * impact.shred);
    fight.blocked += absorbed;
    let toHealth = damage - absorbed;
    if (hasShield && fight.shield <= 0) {
      if (impact.breaksReflection) fight.reflectUntil = now;
      fight.breakReductionUntil = now + .4;
      if (fight.breakHealing) applyHealing(fight, fight.breakHealing);
      if (fight.breakBlast > 0) damageTarget(fight, fight.breakBlast);
    }
    if (canReflect && hasShield && now < fight.reflectUntil) {
      const reflection = fight.reflection;
      const slow = (target.boss ? reflection.slowBoss : reflection.slow) / 100;
      if (slow > 0) {
        fight.slow = Math.max(fight.slow, slow);
        fight.slowUntil = Math.max(fight.slowUntil, now + (reflection.effectDuration ?? 1));
      }
      const returned = Math.min(reflection.budget, Math.min(damage * reflection.reflect / 100, reflection.cap) + (reflection.extraHit ?? 0));
      reflection.budget -= returned;
      // Arena counter hits bypass hitValue, so apply the duel damage scale here.
      const duelScale = fight.duel ? arenaRules.outgoingDamage * target.scale : 1;
      damageTarget(fight, returned * duelScale, true);
    }
    if ((target.night || target.clan === "tower" || target.pvp) && toHealth >= fight.hp) {
      const previousShield = fight.shield;
      mana = raiseBarrier(fight, build, now, mana, true);
      const rescued = Math.min(toHealth, Math.max(0, fight.shield - previousShield) / impact.shred);
      fight.shield = Math.max(0, fight.shield - rescued * impact.shred);
      fight.blocked += rescued;
      toHealth -= rescued;
    }
    fight.peakHit = Math.max(fight.peakHit, toHealth);
    fight.received += toHealth;
    const hpBefore = fight.hp;
    fight.hp = Math.max(0, hpBefore - toHealth);
    if (fight.duel) {
      fight.minDuelHp = Math.min(fight.minDuelHp, fight.hp);
      if (!fight.hp) fight.noShieldAtDeath = !hasShield && fight.blocked === blockedBefore;
    }
    if (!fight.hp) {
      fight.fatal = { time: now, health: hpBefore, hit: toHealth, source };
      return mana;
    }
    return raiseBarrier(fight, build, now, mana);
  }

  function raiseBarrier(fight, build, now, mana, lethal = false) {
    const skill = build.skills.find(entry => entry.id === "emergency-barrier");
    if (!skill || now < fight.barrierUntil) return mana;

    const barrier = utility(skill, build.combat);
    if (!lethal && fight.hp / fight.maxHp > barrier.threshold / 100) return mana;
    const ranks = skill.ranks;
    const manaCost = build.usableMana * .15;
    let strength = barrier.shield;
    if (ranks[1] && fight.hp / fight.maxHp < .2) strength *= 1.25;
    if (skill.evolution === 2 && mana >= manaCost) {
      mana -= manaCost;
      strength *= 1.4;
    }
    fight.shield = Math.max(fight.shield, strength);
    fight.shieldUntil = now + 6;
    fight.barrierUntil = now + barrier.icd;
    fight.breakHealing = ranks[3] ? fight.maxHp * .03 : 0;
    fight.breakReduction = 0;
    fight.breakBlast = 0;
    return mana;
  }

  function run(build, target, duration, fight, movement, practiceTargets) {
    return combatRun(build, target, duration, fight, movement, practiceTargets).next().value;
  }

  function duelSpellReady(duel, skill, now) {
    if (selfCasts.has(skill.id)) return true;
    const distance = duel.spacing.distance;
    if (skill.id === "freeze") return distance <= 36 && now >= (duel.foe.freezeImmuneUntil ?? 0);
    if (skill.id === "time-warp") return distance <= 36;
    if (skill.id === "echo-stomp") return distance <= (skill.evolution === 2 ? 10 : 8);
    if (skill.id === "arcane-beam") return distance <= 8;
    if (skill.id === "cleave-splash") return true;
    return distance <= 10;
  }

  function advanceDuelSpacing(fighters, spacing, now) {
    const delta = fighters.reduce((sum, { build, fight }) => {
      if (now < Math.max(fight.rootedUntil ?? 0, fight.heroDisabledUntil) || fight.duel.windupUntil > now) return sum;
      const speed = (nonnegative(build.combat.speed) || 4.4 * (build.combat.moveSpeedMultiplier || 1)) * (build.movement ?? 1);
      const ward = now < fight.berserkUntil ? fight.berserk.movement / 100 : 0;
      const auraSlow = hostileAuraSlow(fight.duel.foeBuild, { auraDistance: spacing.distance }, true);
      const step = speed * (1 + ward) * (1 - Math.max(fight.duelSlow ?? 0, auraSlow)) / 60;
      const { weaponRange, nextAttackAt, tactic } = fight.duel;
      const kites = tactic === "HIT_AND_RUN";
      if (kites && now < nextAttackAt) {
        return spacing.distance < weaponRange * 1.3 ? sum + step : sum;
      }
      const desiredRange = weaponRange * (tactic === "APPROACH" ? .65 : .98);
      if (tactic === "KEEP_DISTANCE" && spacing.distance < desiredRange) return sum + step * .8;
      if (spacing.distance > desiredRange) return sum - step;
      return sum;
    }, 0);
    spacing.distance = Math.max(.85, spacing.distance + delta);
  }

  function* combatRun(build, target, duration, fight, movement = still, practiceTargets = 0) {
    if (!Number.isFinite(build.usableMana) || !Number.isFinite(build.regen)) return null;
    const interval = 1 / 60;
    const auraVulnerability = auraPressure(build, target).reduce((value, aura) => value * (1 + (aura[target.boss ? "vulnBoss" : "vuln"] ?? 0)), 1);
    const spells = build.skills.filter(skill => Object.hasOwn(active, skill.id)).map(skill => {
      const spell = { skill, ...calculate(skill, build, target), nextAt: skill.id === "magic-shield" ? (fight?.duel?.shieldDelay ?? 0) : 0, casts: 0, delays: 0, waiting: false, auraVulnerability };
      if (fight) {
        if (target.clan === "boss") spell.practiceDamage = 0;
        if (target.night) spell.nightPlan = nightSpellPlan(spell, target);
        else spell.plan = hitPlan(spell);
        if (target.storyChampion) {
          const key = weaponSpells.has(skill.id) ? "defense" : "mres";
          const base = hitValue(skill, build, target, 1);
          const enhanced = hitValue(skill, build, target.storyChampion, 1);
          spell.championDamageShare = target.storyChampion[key] !== target[key] && base > 0 ? enhanced / base : 1;
        }
      }
      if (practiceTargets) {
        spell.plan = practicePlan(spell, practiceTargets, target).map(event =>
          ({ ...event, damage: event.damage * clanDamageMultiplier(target) }));
        spell.practiceDamage = 0;
      }
      return spell;
    });
    if (spells.some(spell => !Number.isFinite(spell.mana) || !Number.isFinite(spell.cd))) return null;
    const weapon = normalize({ id: "cleave-splash", level: 1 });
    let battleTarget = target;
    let duelAurasInRange = true;
    let weaponHit = fight ? hitValue(weapon, build, target, 1) : 0;
    if (fight) {
      fight.echo = echoStats(build);
      if (target.clan || target.titan) {
        fight.raidDebuffs = true;
        fight.auraVulnerability = auraVulnerability;
      }
    }
    const practiceEcho = practiceTargets ? echoStats(build) : undefined;
    const echoState = {};
    const defensePassive = build.skills.find(skill => skill.id === "emergency-barrier");
    const trace = [];
    const towerMinutes = fight && target.clan === "tower" ? [] : undefined;
    function recordTowerMinute(time) {
      const previous = towerMinutes.at(-1);
      const totals = { damage: fight.damageDealt, floors: fight.clanKills, deaths: fight.deaths };
      towerMinutes.push({
        start: previous?.time ?? 0, time, totals,
        damage: totals.damage - (previous?.totals.damage ?? 0),
        floors: totals.floors - (previous?.totals.floors ?? 0),
        deaths: totals.deaths - (previous?.totals.deaths ?? 0),
      });
    }
    let mana = fight?.startMana ?? build.usableMana;
    let minimum = mana;
    let spent = 0;
    let firstDelay;
    let nextWeapon = fight?.duel ? 0 : build.attackDelay;
    const manaRecovery = () => build.regen * (mana >= build.usableMana / 2 && build.overflow?.ranks[3] ? 1.2 : 1) * interval;
    const steps = Math.round(duration / interval);
    let waveCleared = false;
    let storyCleared = false;
    for (let step = 0; step < steps; step++) {
      const now = step * interval;
      if (towerMinutes && step > 0 && step % 3600 === 0) recordTowerMinute(now);
      if (step && (!fight || fight.hp > 0)) mana = Math.min(build.usableMana, mana + manaRecovery());
      if (fight && target.clan === "tower" && step > 0 && (step % 3600 === 0 || now + 1e-8 >= fight.reviveAt)) {
        resetTowerHero(fight, now);
        mana = build.usableMana;
        nextWeapon = now + build.attackDelay;
        for (const spell of spells) {
          spell.nextAt = now;
          spell.waiting = false;
        }
      }
      if (fight && target.clan === "tower") {
        clanRespawn(fight, target, now);
        if (fight.towerEnemy && battleTarget !== fight.towerEnemy) {
          battleTarget = fight.towerEnemy;
          weaponHit = hitValue(weapon, build, battleTarget, 1);
          for (const spell of spells) {
            Object.assign(spell, calculate(spell.skill, build, battleTarget));
            spell.plan = hitPlan(spell);
          }
        }
      }
      // Each second starts with an engagement window. Cooldowns keep ticking outside it.
      const inRange = (step % 60) / 60 < movement.attackShare;
      const canAct = (fight?.hp ?? 1) > 0 && now >= (fight?.heroDisabledUntil ?? 0);
      if (target.night && fight) prepareNightPack(fight, build, target, now);
      if (target.storyPack && fight.storyCleared >= target.storyPackLimit) {
        storyCleared = true;
        fight.time = now;
        break;
      }
      if (target.storyPack && fight) moveStoryMobs(fight, build, now, interval, inRange, movement);
      const oldKills = fight?.nightKills;
      const hasTarget = !fight || (target.night ? fight.nightMobs.some(mob => mob.hp > 0) : fight.bossHp > 0);
      const duel = fight?.duel;
      if (duel?.mirrorActions && !duel.mirrored) {
        duel.mirrorActions.spells.clear();
        duel.mirrorActions.weapon = false;
      }
      if (duel) {
        const inAura = inAuraRange(duel.spacing.distance);
        if (inAura !== duelAurasInRange) {
          duelAurasInRange = inAura;
          Object.assign(battleTarget, arenaTarget(duel.foeBuild, build, { distance: duel.spacing.distance }));
          weaponHit = hitValue(weapon, build, battleTarget, 1);
          for (const spell of spells) {
            Object.assign(spell, calculate(spell.skill, build, battleTarget));
            spell.plan = hitPlan(spell);
          }
        }
        const auraSlow = hostileAuraSlow(duel.foeBuild, { auraDistance: duel.spacing.distance });
        const extension = Math.max(fight.duelSlow ?? 0, auraSlow) * interval;
        if (nextWeapon > now - interval) nextWeapon += extension;
        for (const spell of spells) if (spell.nextAt > now - interval) spell.nextAt += extension;
        duel.nextAttackAt = nextWeapon;
      }
      const inWeaponRange = !duel || duel.spacing.distance <= duel.weaponRange;
      let weaponReady = canAct && hasTarget && inRange && now + 1e-8 >= nextWeapon;
      if (duel?.windupUntil !== undefined) {
        if (!canAct || now + 1e-8 >= duel.windupUntil) {
          weaponReady = canAct && inWeaponRange;
          duel.windupUntil = undefined;
        } else weaponReady = false;
      } else if (weaponReady && inWeaponRange) {
        const speed = fight && now < fight.berserkUntil ? fight.berserkAttackSpeed : 0;
        const cooldown = Math.max(.1, build.attackDelay / (1 + speed));
        nextWeapon = now + cooldown;
        if (duel) {
          duel.windupUntil = now + (build.combat.rangedAttack ? .375 : Math.min(.25, cooldown / 2));
          weaponReady = false;
        }
      } else weaponReady = false;
      if (duel?.mirrored) weaponReady = duel.mirrorActions.weapon;
      else if (duel?.mirrorActions) duel.mirrorActions.weapon = weaponReady && weaponHit > 0;
      if (fight) {
        fight.time = now;
        if (target.adventure) updatePillars(fight, target, now);
        if (now >= fight.shieldUntil) fight.shield = 0;
        const shieldRegen = fight.shield > 0 && defensePassive ? 1 + .25 * defensePassive.ranks[2] : 1;
        if (fight.hp > 0) applyHealing(fight, nonnegative(build.combat.healthPerSecond) * shieldRegen * (now < fight.healUntil ? 1.2 : 1) * interval);
        if (weaponReady && weaponHit > 0) {
          const dodge = nonnegative(battleTarget.dodgeRating);
          const weaponChance = 1 - .5 * dodge / Math.max(1, dodge + 1.5 * nonnegative(build.combat.hitRating));
          const damage = weaponHit * weaponChance * (1 + nonnegative(build.combat.doubleStrikeChance));
          if (fight.duelHits) {
            fight.duelHits.push({ damage, canReflect: true, weapon: true, hitShare: weaponChance,
              effects: "Обычная атака" });
          } else {
            const dealt = fight.damageDealt;
            const focus = fight.nightMobs?.findIndex(mob => mob.hp > 0) ?? 0;
            const toughTarget = fight.nightMobs?.[focus]?.champion;
            damageTarget(fight, toughTarget ? dungeonWeapon(build, toughTarget) : damage, false, focus);
            applyHealing(fight, (target.night ? fight.damageDealt - dealt : damage) * nonnegative(build.combat.lifeStealRatio));
          }
        }
      }
      const freezeTargets = fight?.nightMobs;
      for (const spell of spells) {
        const id = spell.skill.id;
        if (duel?.mirrored ? !duel.mirrorActions.spells.has(id) || fight.hp <= 0 :
          !canAct || (target.clan === "boss" && fight?.bossHp === 0) || (!target.night && !target.clan && fight?.bossHp === 0) || now + 1e-8 < spell.nextAt ||
          (!hasTarget && !selfCasts.has(id)) ||
          (!inRange && !selfCasts.has(id)) ||
          (duel && !duelSpellReady(duel, spell.skill, now)) ||
          (!practiceTargets && id === "minor-heal" && (!fight || fight.hp >= .86 * fight.maxHp)) ||
          (id === "cleave-splash" && !weaponReady) ||
          (!practiceTargets && (id === "freeze" || id === "time-warp") && !target.boss && !target.pvp && !target.night &&
            (!fight || id === "time-warp" || fight.hp >= .35 * fight.maxHp))) continue;
        if (fight && !duel && id === "freeze") {
          if (freezeTargets) {
            const living = freezeTargets.filter(mob => mob.hp > 0);
            if ((living.length < 4 && fight.hp >= .35 * fight.maxHp) ||
                !living.some(mob => now >= (mob.freezeImmuneUntil ?? 0))) continue;
          } else if (now < (fight.freezeImmuneUntil ?? 0)) continue;
        }
        if (!duel?.mirrored && fight && id === "magic-shield" && fight.shield > 0 && fight.shieldUntil - now >= 1) continue;
        if (!duel?.mirrored && mana + 1e-8 < spell.mana) {
          if (!spell.waiting) {
            firstDelay ??= { time: now, skill: spell.skill.id, needed: spell.mana - mana };
            spell.delays++;
            if (duel?.journal && now < 10 && id === "magic-shield") {
              duel.journal.push({ time: now, type: "mana", skill: id });
            }
          }
          spell.waiting = true;
          continue;
        }
        mana = Math.max(0, mana - spell.mana);
        spent += spell.mana;
        spell.casts++;
        if (duel?.mirrorActions && !duel.mirrored) duel.mirrorActions.spells.add(id);
        spell.castDamageScale = id === "cleave-splash" && spell.skill.evolution === 2 && spell.casts % 3 === 0 ? 2 : 1;
        spell.waiting = false;
        if (fight) castAtTarget(fight, spell, now, step, interval, mana / build.usableMana, build, battleTarget);
        if (duel?.journal && now < 10) duel.journal.push({ time: now, type: "cast", skill: id });
        if (practiceTargets && spell.plan.length) {
          const boost = weaponSpells.has(id) ? 1 : overflowMultiplier(build.overflow, mana / build.usableMana);
          const impacts = [{ delay: 0, share: 1 }, ...echoPackets(practiceEcho, echoState, id, now)];
          for (const event of spell.plan) for (const impact of impacts) {
            if (now + event.delay + impact.delay < duration) spell.practiceDamage += event.damage * boost * (spell.castDamageScale ?? 1) * impact.share;
          }
        }
        const uptime = ["magic-shield", "reflection", "berserk"].includes(id)
          ? (spell.duration ?? (id === "berserk" ? 9 + spell.skill.ranks[2] + (spell.skill.evolution === 2 ? 3 : 0) : 0)) : 0;
        spell.nextAt = now + Math.max(spell.cd, fight && id === "magic-shield" ? 0 : uptime - (id === "magic-shield" ? 1 : 0));
      }
      if (fight) {
        const beforeHits = mana;
        if (fight.hp > 0 && (target.night || fight.bossHp > 0)) applyTargetEvents(fight, step, now, battleTarget);
        if (fight.bossHp > 0 && target.adventure) mana = adventureStrike(fight, build, target, now, mana, movement, inRange);
        if (fight.duelHits) {
          mana = yield { now, mana, minimum, spent, firstDelay, spells };
          spent += beforeHits - mana;
        } else if (target.clan === "tower") {
          mana = towerAttacks(fight, build, now, mana);
          if (!fight.hp && !Number.isFinite(fight.reviveAt)) {
            fight.deaths++;
            fight.reviveAt = now + 10;
          }
          spent += beforeHits - mana;
        } else if (!target.night && fight.hp > 0 && fight.bossHp > 0 && fight.incoming > 0 && (!target.adventure || inRange)) {
          mana = enemyStrike(fight, build, target, now, mana, movement);
          spent += beforeHits - mana;
        }
        if (target.night) {
          if (fight.hp > 0) mana = nightMobStrikes(fight, build, target, now, mana, movement);
          if (!target.storyPack && !target.wavePack) mana = nightDarkness(fight, build, target, now, mana, oldKills);
          spent += beforeHits - mana;
        }
      }
      minimum = Math.min(minimum, mana);
      if (step % 60 === 0) trace.push({ time: now, mana });
      waveCleared = Boolean(target.wavePack && fight?.nightKills >= target.nightPackSize);
      if (fight && target.clan !== "tower" && (waveCleared || !fight.hp || (!target.night && !fight.bossHp))) break;
    }
    if (!waveCleared && !storyCleared && (!fight || target.clan === "tower" || (fight.hp > 0 && (target.night || fight.bossHp > 0)))) {
      if (!fight || fight.hp > 0) mana = Math.min(build.usableMana, mana + manaRecovery());
      if (fight) {
        fight.time = duration;
        if (target.titan) {
          if (duration >= fight.shieldUntil) fight.shield = 0;
          const beforeFinalHit = mana;
          mana = enemyStrike(fight, build, target, duration, mana);
          spent += beforeFinalHit - mana;
          minimum = Math.min(minimum, mana);
        }
      }
    }
    const elapsed = fight?.time ?? duration;
    if (trace.at(-1)?.time !== elapsed) trace.push({ time: elapsed, mana });
    const outcome = !fight ? undefined : !fight.hp ? "defeat" : waveCleared || storyCleared ? "victory" :
      target.wavePack || target.storyPack ? "timeout" : (target.titan || target.night) ? "survived" : !fight.bossHp ? "victory" : "timeout";
    if (towerMinutes) recordTowerMinute(elapsed);
    return { spells, mana, minimum, spent, firstDelay, trace, duration: elapsed, outcome, fight, towerMinutes };
  }

  const arenaTactics = {
    KEEP_DISTANCE: "Держать дистанцию", APPROACH: "Сближаться", HIT_AND_RUN: "Бей и убегай",
  };

  function arenaDefaultTactic(build) {
    if (build.combat.isMagician ?? build.combat.magicPower > build.combat.damage) return "HIT_AND_RUN";
    return build.combat.rangedAttack ? "KEEP_DISTANCE" : "APPROACH";
  }

  // Reuse a battle's random rolls when comparing two loadouts.
  function arenaRandom(seed) {
    const counters = new Map();
    return channel => {
      const count = (counters.get(channel) ?? 0) + 1;
      counters.set(channel, count);
      let value = seed ^ Math.imul(count, 0x9e3779b9);
      for (const char of channel) value = Math.imul(value ^ char.charCodeAt(0), 0x01000193);
      value = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
      value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
      return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
    };
  }

  function arenaFight(builds, { tactics, seed, record = true, shieldDelays, limit = arenaRules.duration, escalate = true, shadowEncounter } = {}) {
    if (builds.length !== 2 || builds.some(({ combat, usableMana, regen, attackDelay }) =>
      ![combat.maxHp, usableMana, regen, attackDelay, combat.damage, combat.magicPower].every(Number.isFinite) || combat.maxHp <= 0)) return null;
    const targets = builds.map((build, index) => arenaTarget(builds[1 - index], build));
    const random = seed === undefined ? null : arenaRandom(seed);
    const critical = builds.map((build, index) => criticalStats(build, targets[index]));

    const fighters = builds.map((build, index) => {
      const target = { ...targets[index], health: builds[1 - index].combat.maxHp, receivedHit: 1, attackInterval: 1 };
      const fight = makeFight(build, target);
      fight.duelHits = [];
      fight.minDuelHp = fight.maxHp;
      const simulation = combatRun(build, target, limit, fight);
      return { build, target, fight, simulation, timeline: [] };
    });
    const spacing = { distance: Math.hypot(6, 6) };
    const mirrorActions = shadowEncounter ? { spells: new Set(), weapon: false } : undefined;
    let shadowWave;
    fighters.forEach(({ build, fight }, index) => {
      fight.duel = { spacing, foe: fighters[1 - index].fight, foeBuild: fighters[1 - index].build,
        tactic: tactics?.[index] ?? arenaDefaultTactic(build),
        mirrorActions, mirrored: Boolean(shadowEncounter && index === 1),
        shieldDelay: shieldDelays?.[index] ?? 0,
        journal: record ? [] : null,
        nextAttackAt: 0, weaponRange: 4.2 * (build.combat.attackRangeMultiplier || 1) * (build.combat.rangedAttack ? 1 : 1.1) };
    });
    let frames = fighters.map(({ simulation }) => simulation.next());
    let duration = 0;
    let summary;
    let closeAt;
    const sharedRange = Math.min(...fighters.map(({ fight }) => fight.duel.weaponRange));
    while (frames.every(frame => !frame.done)) {
      const now = frames[0].value.now;
      if (closeAt === undefined && spacing.distance <= sharedRange) closeAt = now;
      const stage = Math.floor(now / arenaRules.step);
      const escalation = escalate ? arenaRules.damage ** stage : 1;
      const packets = fighters.map(({ fight }) => fight.duelHits.splice(0));
      const mana = frames.map(({ value }) => value.mana);

      function landHits(hitsByFighter, counter = false) {
        for (const [index, hits] of hitsByFighter.entries()) {
          const attacker = fighters[index];
          const defender = fighters[1 - index];
          for (const { damage, canReflect, weapon, magical, skill, hitShare, effects } of hits) {
            if (!(defender.fight.hp > 0)) break;
            const before = defender.fight.hp;
            const weaken = now < attacker.fight.weakenedUntil ? attacker.fight.weakenedShare : 1;
            let scaledDamage = damage;
            let crit = false;
            const channel = index + ":" + (skill ?? (weapon ? "weapon" : "counter"));
            if (random && (weapon || skill)) {
              if (hitShare < 1 && random(channel + ":hit") >= hitShare) {
                if (record && now < 10) attacker.fight.duel.journal.push({ time: now, type: "miss", skill, effects });
                continue;
              }
              const { critChance, critMultiplier } = critical[index];
              crit = random(channel + ":crit") < critChance;
              scaledDamage *= (crit ? critMultiplier : 1) / ((hitShare || 1) * (1 + critChance * (critMultiplier - 1)));
              const doubleChance = weapon ? nonnegative(attacker.build.combat.doubleStrikeChance) : 0;
              if (doubleChance) scaledDamage *= (random(channel + ":double") < doubleChance ? 2 : 1) / (1 + doubleChance);
            }
            const hit = scaledDamage * weaken * (counter ? 1 : escalation);
            const blocked = defender.fight.blocked;
            mana[1 - index] = resolveEnemyHit(defender.fight, defender.build, defender.target, now,
              mana[1 - index], hit, undefined, canReflect && !counter, false,
              { magical, escalation, berserk: weapon && now < attacker.fight.berserkUntil ? attacker.fight.berserk : undefined });
            const dealt = before - defender.fight.hp;
            attacker.fight.damageDealt += dealt;
            if (record && (now < 10 || defender.fight.hp === 0)) attacker.fight.duel.journal.push({
              time: now, type: "hit", skill, effects, damage: Math.max(0, dealt),
              blocked: defender.fight.blocked - blocked, crit, fatal: defender.fight.hp === 0,
              noShield: defender.fight.noShieldAtDeath,
            });
            if (weapon && attacker.fight.hp > 0) applyHealing(attacker.fight, dealt * nonnegative(attacker.build.combat.lifeStealRatio));
          }
        }
      }

      landHits(packets);
      landHits(fighters.map(({ fight }) => fight.duelHits.splice(0)), true);
      if (shadowEncounter && !shadowWave && Number.isFinite(shadowEncounter.damage) &&
          now + 1e-8 >= shadowWaveTime && fighters.every(({ fight }) => fight.hp > 0)) {
        const recipient = fighters[shadowEncounter.wellActivated ? 1 : 0].fight;
        recipient.hp = Math.max(0, recipient.hp - recipient.maxHp * shadowEncounter.damage / 100);
        recipient.minDuelHp = Math.min(recipient.minDuelHp, recipient.hp);
        shadowWave = { time: shadowWaveTime, heroHp: fighters[0].fight.hp, shadowHp: fighters[1].fight.hp };
      }
      const next = now + 1 / 60;
      fighters.forEach(({ fight }, index) => {
        const foe = fighters[1 - index].fight;
        fight.duelHits.length = 0;
        fight.bossHp = foe.hp;
        fight.heroDisabledUntil = foe.disabledUntil;
        fight.duelSlow = next < foe.slowUntil ? foe.slow : 0;
        fight.healingScale = escalate ? arenaRules.healing ** Math.floor((next + 1e-8) / arenaRules.step) : 1;
      });
      const ended = fighters.some(({ fight }) => fight.hp === 0);
      duration = ended ? now : Math.min(limit, next);
      if (record && (ended || duration + 1e-8 >= limit || Math.round(now * 60) % 60 === 0)) {
        fighters.forEach(({ fight, timeline }) => timeline.push({ time: duration, hp: fight.hp / fight.maxHp }));
      }
      if (ended || duration + 1e-8 >= limit) {
        summary = frames.map(({ value }, index) => {
          const { fight, build, timeline } = fighters[index];
          return { hp: fight.hp, maxHp: fight.maxHp, mana: mana[index], minMana: Math.min(value.minimum, mana[index]),
            spent: value.spent + value.mana - mana[index], firstDelay: value.firstDelay, damage: fight.damageDealt,
            shield: fight.blocked, healed: fight.healed, timeline, usableMana: build.usableMana,
            lowestHp: fight.minDuelHp / fight.maxHp, noShieldAtDeath: fight.noShieldAtDeath,
            hasShieldSpell: build.skills.some(skill => skill.id === "magic-shield" || skill.id === "emergency-barrier"),
            journal: fight.duel.journal, casts: value.spells.reduce((sum, spell) => sum + spell.casts, 0) };
        });
      }
      if (ended) break;
      advanceDuelSpacing(fighters, spacing, next);
      frames = fighters.map(({ simulation }, index) => simulation.next(mana[index]));
    }
    if (!summary) return null;
    const remaining = summary.map(side => side.hp / side.maxHp);
    const winner = Math.abs(remaining[0] - remaining[1]) < 1e-8 ? null : remaining[0] > remaining[1] ? 0 : 1;
    return { duration, winner, closeAt, timedOut: summary.every(side => side.hp > 0), sides: summary, ...(shadowWave ? { shadowWave } : {}) };
  }

  const arenaSampleSize = 3;
  const arenaSeed = index => Math.imul(index + 1, 0x517cc1b7);

  function arenaSample(builds, tactics, count = arenaSampleSize, { seedOffset = 0, shieldDelays } = {}) {
    const wins = [0, 0];
    const examples = [null, null, null];
    const delays = [0, 0];
    const closeWins = [0, 0];
    const shieldDeaths = [0, 0];
    const lowestHp = [0, 0];
    const worst = [null, null];
    const worstHp = [Infinity, Infinity];
    let margin = 0;
    for (let index = 0; index < count; index++) {
      const seed = arenaSeed(seedOffset + index);
      const run = arenaFight(builds, { tactics, seed, record: false, shieldDelays });
      if (!run) return null;
      if (run.winner !== null) wins[run.winner]++;
      examples[run.winner ?? 2] ??= seed;
      run.sides.forEach((side, position) => {
        if (side.firstDelay) delays[position]++;
        if (side.lowestHp < worstHp[position]) {
          worst[position] = seed;
          worstHp[position] = side.lowestHp;
        }
        if (run.winner === position && side.lowestHp <= .2) closeWins[position]++;
        if (run.winner === 1 - position && side.hasShieldSpell && side.noShieldAtDeath) shieldDeaths[position]++;
        lowestHp[position] += side.lowestHp / count;
      });
      margin += run.sides[0].hp / run.sides[0].maxHp - run.sides[1].hp / run.sides[1].maxHp;
    }
    return { tactics, wins, examples, delays, closeWins, shieldDeaths, lowestHp, worst, margin: margin / count, count, seedOffset, shieldDelays };
  }

  function singleTargetMode(mode) {
    return bossModes.has(mode) || mode === "pvpSlot" || mode === "titanSlot";
  }

  function practiceRun(build, target, targets, duration = 60) {
    if (target.clan === "boss") {
      // Continuous-target estimate: no fabricated HP, no assumed enemy attacks.
      // Use the full event engine so debuffs, echo, weapon hits and mana agree.
      const enemy = { ...target, health: 1, receivedHit: undefined };
      const fight = makeFight(build, enemy);
      if (!fight) return null;
      enemy.health = fight.bossHp = fight.enemyMaxHp = Infinity;
      const result = run(build, enemy, duration, fight);
      if (!result) return null;
      const { fight: simulated, outcome, ...estimate } = result;
      // Do not present an unlimited target as a real opponent or a victory.
      for (const spell of estimate.spells) spell.plan = spell.plan.map(event =>
        ({ ...event, damage: event.damage * clanDamageMultiplier(enemy) }));
      return { ...estimate, totalDamage: simulated.damageDealt };
    }
    const enemy = build.mode === "pvpSlot" ? { ...target, pvp: true } : target;
    const count = singleTargetMode(build.mode) ? 1 : targets;
    return run(build, enemy, duration, undefined, still, count);
  }

  function spellMinute(skill, build, target, targets) {
    // Solo spell benchmark: keep the loadout's mana pool, auras and Mana Overflow, but no other casts.
    const enemy = build.mode === "pvpSlot" ? { ...target, pvp: true } : target;
    const runResult = run({ ...build, skills: [skill] }, enemy, 60, undefined, still, targets);
    return runResult?.spells[0];
  }

  function manaRun(build, target, duration) {
    return run(build, target, duration);
  }

  function stationaryRun(build, target, duration) {
    const fight = makeFight(build, target);
    return fight ? run(build, target, target.titan ? titanRules.duration : duration, fight) : null;
  }

  function circlingRun(build, target, duration, settings = circleDefaults) {
    if (target.titan || target.clan === "tower" || (target.clan === "boss" && !Number.isFinite(target.receivedHit))) return null;
    const fight = makeFight(build, target);
    if (!fight) return null;
    return run(build, target, duration, fight, circleMovement(settings));
  }

  function circleMovement(settings) {
    const avoided = Number.isFinite(settings.avoidedPercent) ? settings.avoidedPercent : circleDefaults.avoidedPercent;
    const inRange = Number.isFinite(settings.inRangePercent) ? settings.inRangePercent : circleDefaults.inRangePercent;
    return { hitShare: 1 - clamp(avoided, 0, 100) / 100, attackShare: clamp(inRange, 0, 100) / 100 };
  }

  function winScenarios(build, target, duration, original, circle) {
    if (!original?.fight || original.outcome === "victory" || target.titan || target.night || target.clan) return [];
    const result = [];
    const simulate = (stats, enemy) => circle ? circlingRun(stats, enemy, duration, circle) : stationaryRun(stats, enemy, duration);
    const scenarios = [
      { skill: "health", values: [1.25, 1.5, 2, 3, 4], override: value => [
        { ...build, combat: { ...build.combat, maxHp: build.combat.maxHp * value } }, target,
      ] },
      { skill: "damage", values: [1.25, 1.5, 2, 3, 4], override: value => [
        { ...build, outputScale: value }, target,
      ] },
      { skill: "incoming", values: [.85, .7, .5, .25, .1], override: value => [
        build, { ...target, attackScale: value },
      ] },
    ];
    for (const { skill, values, override } of scenarios) {
      for (const factor of values) {
        const [adjustedBuild, adjustedTarget] = override(factor);
        const estimate = simulate(adjustedBuild, adjustedTarget);
        if (estimate?.outcome !== "victory") continue;
        result.push({ skill, factor, duration: estimate.duration });
        break;
      }
    }
    if (!result.length) {
      const pairs = [[.7, 1.5], [.5, 1.5], [.5, 2], [.25, 2], [.25, 3], [.1, 2], [.1, 3], [.1, 4]];
      for (const [incomingFactor, outputScale] of pairs) {
        const estimate = simulate({ ...build, outputScale }, { ...target, attackScale: incomingFactor });
        if (estimate?.outcome !== "victory") continue;
        result.push({ skill: "combined", factor: outputScale, incomingFactor, duration: estimate.duration });
        break;
      }
    }
    return result;
  }

  return { normalize, loadout, waveBosses, maxMobCount, waveGroupTarget, inAuraRange, hostileAuraIds, combineAuras, hostileAuraSlow, berserkImpact, echoStats, echoPackets, isPhysicalSpell: id => weaponSpells.has(id), storyChapters, storyTargets, storyDuration, storyApproach, storyBossRun, storyShadowRun, storyIncoming, pvpHealthScale, targetForMode, adventureTarget, arenaTarget, arenaFight, arenaTactics, arenaDefaultTactic, arenaSample, arenaSampleSize, calculate, dungeonSpell, dungeonWeapon, incomingHit, healAmount, overflowMultiplier, singleTargetMode, practiceRun, spellMinute, manaRun, stationaryRun, circlingRun, winScenarios, titanRules, nightRules, nightTarget, clanTarget, clanBuffPercent, clanDamageMultiplier, circleDefaults };
})();
