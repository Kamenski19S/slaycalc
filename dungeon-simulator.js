"use strict";

const dungeonSimulator = (() => {
  const quantize = value => Math.round(value * 4096) / 4096;
  const bound = (value, min, max) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
  const balance = ((200 + 50) / 51) ** 2;
  const base = Math.floor(Math.sqrt(Math.round(balance * 4096 ** 2))) / 4096;
  const duration = 600;
  const crowdRules = {
    mine: { min: 1, max: battleFormulas.maxMobCount, defaultSize: 10 },
    tomb: { min: 15, max: battleFormulas.maxMobCount, defaultSize: 20 },
  };
  const bosses = [
    { time: 360, id: "necromancer", hp: 29.4, power: 1.275, defense: 1.4 },
    { time: 420, id: "stone_giant", hp: 58.8, power: 1.45, defense: 1.15, mres: 1.75 },
    { time: 480, id: "golem", hp: 58.8, power: 1.45, defense: 1.75, mres: 1.15 },
  ];
  const demon = { id: "demon", hp: 67.6, power: .972, defense: 1.3 };
  const bossMechanics = new Map(battleFormulas.waveBosses.map(boss => [boss.id, boss]));
  const recover = new Set(["minor-heal", "magic-shield", "reflection"]);
  const levelOnly = new Set(["mana-overflow", "arcane-echo", "emergency-barrier"]);
  const support = new Set(["freeze", "time-warp", "curse", "berserk"]);
  const tactics = {
    mobile: { miss: .53, contact: .72 },
    direct: { miss: .12, contact: .96 },
  };
  const cardStats = [
    ["damage", 1.35], ["magicPower", 1.35], ["maxHp", 1.35], ["maxMp", 1.25],
    ["defense", 1.3], ["mres", 1.3], ["healthPerSecond", 1.35], ["manaPerSecond", 1.3],
    ["attackDelayMs", 1 / 1.15, 250], ["hitRating", 1.3], ["dodgeRating", 1.3],
    ["luck", 1.3], ["crushing", 1.3], ["criticalResistance", 1.3], ["speed", 1.08, 7],
    ["pickupMultiplier", 1.2, 4], ["doubleStrikeChance", 1, .5, .08], ["stunChance", 1, .25, .03],
    ["lifeStealRatio", 1, .15, .03], ["armorPenetration", 1, 50, 5],
    ["bossDamageMultiplier", 1.2, 3], ["cooldownReduction", 1, .6, .05],
    ["absorptionRatio", 1, .6, .03], ["rageMultiplier", 1, 2, .1],
  ];

  function multiplier(wave) {
    return quantize(Math.max(1, (Math.max(1, Math.trunc(wave)) + 50) / 250));
  }

  function startingCombat(combat, wave, mode) {
    const factor = multiplier(wave);
    const physical = combat.physicalPower ?? combat.damage / (combat.rageMultiplier ?? 1);
    const speed = combat.speed ?? 4.4 * (combat.moveSpeedMultiplier ?? 1);
    const attackSplit = bound(physical / Math.max(1, physical + combat.magicPower), .25, .75);
    const defenseSplit = bound(combat.defense / Math.max(1, combat.defense + combat.mres), .25, .75);
    const maxHp = 550 * base * factor;
    const maxMp = 180 * base * (1.75 - attackSplit);
    const healthBonus = (combat.healthPerSecond - .001 * combat.maxHp) * .25;
    return {
      cp: Math.round(base * factor ** 2), maxHp, maxMp,
      damage: 85 * base * factor * (.5 + attackSplit),
      physicalPower: 24 * base * factor * (.5 + attackSplit),
      magicPower: 65 * base * factor * (1.5 - attackSplit),
      manaPriceMagicPower: maxMp * 1.1 / 6,
      defense: 12 * base * (.5 + defenseSplit), mres: 12 * base * (1.5 - defenseSplit),
      attackDelayMs: bound(combat.attackDelayMs, 650, 1200),
      speed: mode === "mine" ? bound(speed, 4.4, 5.2) + Math.max(0, speed - 5.2) * .75
        : bound(speed, 4.4, 5.2),
      healthPerSecond: bound(.001 * maxHp + healthBonus, .004 * maxHp, .01 * maxHp),
      manaPerSecond: maxMp * bound(.5 * combat.manaPerSecond / Math.max(1, combat.maxMp), .025, .06),
      hitRating: 15 * base * bound(combat.hitRating / Math.max(1, combat.dodgeRating), .75, 1.25),
      dodgeRating: 7 * base * bound(combat.dodgeRating / Math.max(1, combat.hitRating), .75, 1.25),
      luck: 4 * base, crushing: 2 * base, criticalResistance: 2 * base,
      armorPenetration: bound(combat.armorPenetration, 5, 15),
      absorptionRatio: bound(combat.absorptionRatio, 0, .1),
      lifeStealRatio: bound(combat.lifeStealRatio, .005, .025),
      doubleStrikeChance: bound(combat.doubleStrikeChance, .02, .1),
      stunChance: bound(combat.stunChance, .01, .05),
      pickupMultiplier: bound(combat.pickupMultiplier, 1, 1.3),
      cooldownReduction: bound(combat.cooldownReduction, 0, .1),
      bossDamageMultiplier: bound(combat.bossDamageMultiplier, 1, 1.2),
      rageMultiplier: 1,
    };
  }

  function enemyStats(mode, depth, time, boss) {
    const strength = mode === "tomb" ? base * (7 ** (time / duration)) : balance;
    const ordinary = mode === "mine" && !boss ? .7 : 1;
    const demonFactor = mode === "mine" && boss ? .7 : 1;
    const defense = mode === "tomb" ? 4 * strength ** .7 : 4 * balance ** .9 * (boss ? 1.4 : 1);
    const health = 200 * strength * 1.15 ** (depth - 1) * ordinary * demonFactor * (boss?.hp ?? 1);
    return {
      health, boss: Boolean(boss),
      attackPower: 4.2 * strength * 1.08 ** (depth - 1) * ordinary * demonFactor * (boss?.power ?? 1) *
        (mode === "mine" && boss ? 1.5 : 1),
      defense: defense * (boss?.defense ?? 1), mres: defense * (boss?.mres ?? boss?.defense ?? 1),
      hitRating: mode === "tomb" ? 8 * strength ** .4 : 8,
      dodgeRating: bossMechanics.get(boss?.id)?.noDodge ? 0 : mode === "tomb" ? 4 * strength ** .4 : 4,
      luck: mode === "tomb" ? 2 * strength ** .4 : boss ? 0 : 2,
    };
  }

  function randomFrom(seed) {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function compareCards(card, state) {
    if (card.skill) {
      const current = state.skills.find(skill => skill.id === card.skill);
      const role = recover.has(card.skill) ? "defense" : support.has(card.skill) || levelOnly.has(card.skill) ||
        card.skill.startsWith("aura-of-") ? "support" : "attack";
      const hasDefense = state.skills.some(skill => recover.has(skill.id) || skill.id === "emergency-barrier");
      const manaLow = state.mana < state.build.usableMana * .32;
      if (role === "defense") return !hasDefense ? 63 : current ? 34 : 24;
      if (card.skill === "emergency-barrier" && !hasDefense) return 58;
      if (card.skill === "mana-overflow") return manaLow ? 34 : 46;
      if (role === "support") return current ? 31 : 29;
      const estimate = battleFormulas.dungeonSpell(battleFormulas.normalize({ id: card.skill, level: card.level }),
        state.build, state.enemies.find(enemy => enemy.boss)?.target ?? state.reference, state.enemies.some(enemy => enemy.boss) ? 1 : 3);
      if (!(estimate.cd > 0)) return 0;
      const output = estimate.plan.reduce((sum, event) => sum + event.damage, 0) / estimate.cd;
      const cost = estimate.mana / estimate.cd;
      const share = output / Math.max(1, state.combat.damage);
      return 31 + Math.min(42, 27 * share) - (manaLow ? Math.min(24, cost / state.build.regen * 18) : 0) +
        (current ? 10 : 0);
    }
    const hpLow = state.hp < state.combat.maxHp * .55;
    const manaLow = state.mana < state.build.usableMana * .32;
    if (card.stat === "manaPerSecond") return manaLow ? 80 : 49;
    if (card.stat === "maxMp") return manaLow ? 57 : 38;
    if (card.stat === "maxHp" || card.stat === "healthPerSecond") return hpLow ? 82 : 50;
    if (card.stat === "magicPower" || card.stat === "damage" || card.stat === "attackDelayMs") return 51;
    if (card.stat === "absorptionRatio" || card.stat === "defense" || card.stat === "mres") return hpLow ? 52 : 32;
    return 17;
  }

  function rebuild(state) {
    const oldPool = state.build?.usableMana;
    state.build = battleFormulas.loadout({ combat: state.combat, magic: state.skills }, "slot");
    if (oldPool !== undefined) state.mana = bound(state.mana + state.build.usableMana - oldPool, 0, state.build.usableMana);
    state.spellCache = new WeakMap();
  }

  function offerCard(state, config, random) {
    const deck = cardStats.filter(([stat,, limit]) => (config.mode !== "mine" || stat !== "pickupMultiplier") &&
      (limit === undefined || (stat === "attackDelayMs" ? state.combat[stat] > limit : state.combat[stat] < limit)))
      .map(([stat, factor, limit, add = 0]) => ({ stat, factor, limit, add }));
    for (const id of config.owned) {
      const current = state.skills.find(skill => skill.id === id);
      if (current ? current.level >= 12 : state.skills.length >= 6) continue;
      deck.push({ skill: id, level: current ? Math.min(12, current.level + 2) : 1 });
    }
    const choices = [];
    while (choices.length < 3 && deck.length) choices.push(deck.splice(Math.floor(random() * deck.length), 1)[0]);
    const card = choices.sort((a, b) => compareCards(b, state) - compareCards(a, state))[0];
    if (!card) return;
    if (card.skill) {
      const current = state.skills.find(skill => skill.id === card.skill);
      if (current) current.level = card.level;
      else {
        state.skills.push({ id: card.skill, level: 1, slot: state.skills.length + 1 });
        state.picked.add(card.skill);
      }
    } else {
      const old = state.combat[card.stat];
      const next = old * card.factor + card.add;
      state.combat[card.stat] = card.limit === undefined ? next :
        card.stat === "attackDelayMs" ? Math.max(card.limit, next) : Math.min(card.limit, next);
      if (card.stat === "maxHp") state.hp += state.combat.maxHp - old;
      if (card.stat === "damage") state.combat.physicalPower *= card.factor;
      if (card.stat === "rageMultiplier") state.combat.damage *= state.combat.rageMultiplier / old;
    }
    rebuild(state);
    return Boolean(card.skill);
  }

  function trial(config, start, seed) {
    const random = randomFrom(seed);
    const chestRandom = randomFrom(seed ^ 0x78a31);
    const tactic = tactics[config.tactic];
    const combat = startingCombat(config.combat, config.wave, config.mode);
    const state = {
      combat, hp: combat.maxHp, skills: [{ id: start, level: 1, slot: 1 }], enemies: [],
      reference: enemyStats(config.mode, config.depth, 0), picked: new Set(),
    };
    rebuild(state);
    state.mana = state.build.usableMana;
    const initialMana = state.mana;
    let minMana = initialMana, spent = 0, firstDelay, shield = 0, shieldUntil = 0, barrierAt = 0;
    let reflect, reflectUntil = 0, berserkUntil = 0, berserkAttackSpeed = 0;
    const echoState = {};
    let nextWeapon = 0, nextPack = 0, experience = 0, upgrades = 0, revives = 2, resumeAt = 0;
    let heroDisabledUntil = 0, heroSlowedUntil = 0;
    let openedChests = 0, chestCrystals = 0, magicCards = 0, firstChoice;
    const plannedChests = config.mode === "mine" ? config.chests ?? 0 : 0;
    const chestInterval = config.bossTime / (plannedChests + 1);
    const crystalShare = config.crystalShare ?? .72;
    let bossIndex = 0, bossKills = 0, progress = 0, time = 0;
    const ready = new Map(), events = new Map(), delays = new Set(), spellSpend = new Map();
    const timings = config.mode === "tomb" ? bosses : [{ ...demon, time: config.bossTime }];
    const stepSeconds = .25;
    const spawn = (stats, boss, summoner) => {
      const hp = stats.health * (boss ? 1 : .85 + random() * .3);
      const enemy = { target: stats, hp, maxHp: hp, boss, summoner, attackAt: time + 1 + random(), blockedUntil: 0 };
      if (boss) {
        const mechanics = bossMechanics.get(boss.id);
        enemy.attacks = mechanics.attacks.map(attack => ({ ...attack, next: time + attack.first }));
        enemy.impacts = [];
        enemy.recovery = 0;
        enemy.pillars = mechanics.pillars;
        enemy.pillarAt = time + (mechanics.pillars?.first ?? Infinity);
        enemy.summons = mechanics.summons;
        enemy.summonAt = time + (mechanics.summons?.first ?? Infinity);
        enemy.melee = boss.id === "demon" ? 1 : mechanics.melee;
      }
      state.enemies.push(enemy);
    };
    const inflict = (enemy, damage) => {
      if (!(enemy.hp > 0) || !(damage > 0)) return;
      const vulnerability = time < (enemy.vulnerableUntil ?? 0) ? enemy.vulnerability : 1;
      if (enemy.pillarHp > 0) {
        enemy.pillarHp = Math.max(0, enemy.pillarHp - damage);
        return;
      }
      const actual = Math.min(enemy.hp, damage * vulnerability);
      enemy.hp -= actual;
      if (!enemy.hp) {
        if (enemy.boss) bossKills++;
        experience += .2;
        if (config.mode === "tomb" && random() < crystalShare) experience += enemy.boss ? 24 : 1;
      }
    };

    function receiveHit(enemy, target, avoid, spell) {
      if (random() < avoid) return;
      let hit = battleFormulas.incomingHit(state.build, target, Boolean(spell)) * (.8 + .4 * random());
      if (time < (enemy.weakenedUntil ?? 0)) hit *= enemy.boss ? .85 : .55;
      if (time < berserkUntil && enemy.boss) hit *= .85;
      if (time < reflectUntil) {
        hit *= 1 - reflect.reduction / 100;
        if (reflect.pool > 0) {
          const bounced = Math.min(reflect.pool, reflect.cap, hit * reflect.reflect / 100 + (reflect.extraHit ?? 0));
          reflect.pool -= bounced;
          inflict(enemy, bounced);
        }
      }
      const block = Math.min(shield, hit);
      shield -= block;
      state.hp -= hit - block;
      if (spell?.stun) heroDisabledUntil = Math.max(heroDisabledUntil, time + spell.stun);
      if (spell?.slow) heroSlowedUntil = Math.max(heroSlowedUntil, time + spell.slow);
      const barrier = state.build.skills.find(entry => entry.id === "emergency-barrier");
      if (barrier && state.hp > 0 && time >= barrierAt) {
        const shieldSpell = battleFormulas.calculate(barrier, state.build, enemy.target);
        if (state.hp < combat.maxHp * shieldSpell.threshold / 100) {
          shield = Math.max(shield, shieldSpell.shield);
          shieldUntil = time + 6;
          barrierAt = time + shieldSpell.icd;
        }
      }
    }

    function stepBoss(enemy, inRange, avoid) {
      if (time >= enemy.blockedUntil && time >= enemy.recovery) {
        if (time >= enemy.pillarAt && !(enemy.pillarHp > 0)) {
          const { amount, hpShare, period } = enemy.pillars;
          enemy.pillarHp = enemy.maxHp * amount * hpShare;
          enemy.pillarAt = time + period;
          enemy.recovery = time + .5;
        } else {
          const spell = enemy.attacks.find(attack => time >= attack.next && (!attack.near || inRange) && (!attack.far || !inRange));
          if (spell) {
            spell.next = time + spell.period;
            enemy.recovery = time + Math.max(.5, spell.travel ?? 0);
            for (let tick = 0; tick < (spell.ticks ?? 1); tick++) {
              enemy.impacts.push({ spell, at: time + (spell.travel ?? 0) + tick * (spell.tickInterval ?? 1) });
            }
          } else if (time >= enemy.summonAt) {
            const living = state.enemies.filter(other => other.summoner === enemy && other.hp > 0).length;
            const { count, cap, period } = enemy.summons;
            if (living + count <= cap) {
              const stats = enemyStats(config.mode, config.depth, time);
              const spearman = { ...stats, health: stats.health * .85, attackPower: stats.attackPower * 1.1 };
              for (let index = 0; index < count; index++) spawn(spearman, undefined, enemy);
              enemy.summonAt = time + period;
              enemy.recovery = time + .5;
            }
          }
        }
      }
      enemy.impacts = enemy.impacts.filter(({ spell, at }) => {
        if (at > time) return true;
        if (state.hp > 0 && enemy.hp > 0 && (!spell.near || inRange)) {
          const hit = { ...enemy.target, attackPower: enemy.target.attackPower * spell.power };
          receiveHit(enemy, hit, avoid, spell);
        }
        return false;
      });
    }

    for (let step = 0; step < duration / stepSeconds; step++) {
      time = step * stepSeconds;
      const boss = timings[bossIndex];
      if (boss && time >= boss.time) {
        spawn(enemyStats(config.mode, config.depth, time, boss), boss);
        bossIndex++;
      }
      if (time >= nextPack) {
        const ordinaryCount = state.enemies.filter(enemy => !enemy.boss && enemy.hp > 0).length;
        const openSlots = Math.max(0, crowdRules[config.mode].max - ordinaryCount);
        const stats = enemyStats(config.mode, config.depth, time);
        for (let index = 0; index < Math.min(openSlots, config.pack); index++) spawn(stats);
        nextPack = time + config.interval * (.8 + .4 * random());
      }
      if (time < resumeAt) continue;

      while (openedChests < plannedChests && time < config.bossTime &&
          time >= chestInterval * (openedChests + 1)) {
        const crystals = 1 + Math.floor(chestRandom() * 10);
        chestCrystals += crystals;
        experience += crystals;
        openedChests++;
      }
      const xpCost = (config.mode === "mine" ? 18 + .3 * upgrades : 24 + .4 * upgrades);
      if (experience >= xpCost) {
        experience -= xpCost;
        upgrades++;
        firstChoice ??= time;
        if (offerCard(state, config, random)) magicCards++;
      }
      const build = state.build;
      state.mana = Math.min(build.usableMana, state.mana + (step ? build.regen * stepSeconds : 0));
      state.hp = Math.min(combat.maxHp, state.hp + combat.healthPerSecond * stepSeconds);
      if (time >= shieldUntil) shield = 0;
      for (const event of events.get(step) ?? []) inflict(event.enemy, event.damage);
      events.delete(step);
      state.enemies = state.enemies.filter(enemy => enemy.hp > 0);
      if (bossKills === timings.length) return finish(true);
      const target = state.enemies.find(enemy => enemy.boss) ?? state.enemies[0];
      if (!target) continue;
      const inRange = random() < tactic.contact;
      const canAct = time >= heroDisabledUntil;
      if (canAct && inRange && time >= nextWeapon) {
        const amount = battleFormulas.dungeonWeapon(build, target.target) * (.8 + .4 * random());
        inflict(target, amount);
        state.hp = Math.min(combat.maxHp, state.hp + amount * combat.lifeStealRatio);
        nextWeapon = time + build.attackDelay / (time < berserkUntil ? 1 + berserkAttackSpeed : 1);
      }
      const neighbors = state.enemies.filter(enemy => enemy !== target && enemy.hp > 0).slice(0, config.pack - 1);
      const count = neighbors.length + 1;
      let cache = state.spellCache.get(target.target);
      if (!cache) state.spellCache.set(target.target, cache = new Map());
      for (const skill of build.skills) {
        const { id } = skill;
        if (!canAct || !(target.hp > 0) || time < (ready.get(id) ?? 0) || (!recover.has(id) && !inRange)) continue;
        if (id === "minor-heal" && state.hp >= .86 * combat.maxHp) continue;
        if (id === "magic-shield" && shield > 0 && shieldUntil - time >= 1) continue;
        const key = id + "/" + count;
        let spells = cache.get(key);
        if (!spells) {
          spells = [battleFormulas.dungeonSpell(skill, build, target.target, 1),
            count > 1 ? battleFormulas.dungeonSpell(skill, build, target.target, count) : null];
          cache.set(key, spells);
        }
        const [spell, area] = spells;
        if (!Number.isFinite(spell.mana) || !(spell.cd > 0)) continue;
        if (state.mana < spell.mana) {
          firstDelay ??= { id, time };
          delays.add(id);
          continue;
        }
        state.mana -= spell.mana;
        spent += spell.mana;
        spellSpend.set(id, (spellSpend.get(id) ?? 0) + spell.mana);
        minMana = Math.min(minMana, state.mana);
        ready.set(id, time + Math.max(spell.cd, id === "reflection" ? spell.duration : 0));
        if (id === "minor-heal") state.hp = Math.min(combat.maxHp, state.hp + battleFormulas.healAmount(skill, state.hp, combat.maxHp));
        if (id === "magic-shield") { shield = Math.max(shield, spell.shield); shieldUntil = time + spell.duration; }
        if (id === "reflection") { reflect = { ...spell }; reflectUntil = time + spell.duration; }
        if (id === "berserk") {
          berserkUntil = time + spell.duration;
          berserkAttackSpeed = spell.attackSpeed / 100;
        }
        if (id === "freeze") target.blockedUntil = time + (target.boss ? spell.freezeBoss : spell.freeze);
        if (id === "curse" || id === "freeze" || id === "time-warp") {
          target.vulnerability = 1 + (target.boss ? spell.vulnBoss : spell.vuln) / 100;
          target.vulnerableUntil = time + (spell.vulnDuration ?? spell.duration);
        }
        if (id === "time-warp") target.weakenedUntil = time + spell.duration;
        const boost = battleFormulas.overflowMultiplier(build.overflow, state.mana / build.usableMana) * (.8 + .4 * random());
        const echoes = spell.plan.length
          ? battleFormulas.echoPackets(battleFormulas.echoStats(build), echoState, id, time, random) : [];
        const impacts = [{ delay: 0, share: 1 }, ...echoes];
        const send = (enemy, hit, delay) => {
          for (const impact of impacts) {
            const at = delay + impact.delay;
            const damage = hit * boost * impact.share;
            if (!at) inflict(enemy, damage);
            else {
              const tick = step + Math.max(1, Math.round(at / stepSeconds));
              if (!events.has(tick)) events.set(tick, []);
              events.get(tick).push({ enemy, damage });
            }
          }
        };
        for (const event of spell.plan) send(target, event.damage, event.delay);
        if (area) {
          const splash = new Map();
          for (const event of area.plan) splash.set(event.delay, (splash.get(event.delay) ?? 0) + event.damage);
          for (const event of spell.plan) splash.set(event.delay, (splash.get(event.delay) ?? 0) - event.damage);
          for (const [delay, amount] of splash) {
            if (amount > 0) for (const enemy of neighbors) send(enemy, amount / neighbors.length, delay);
          }
        }
      }
      const speed = combat.speed * build.movement;
      const baseAvoid = tactic.miss + (config.tactic === "mobile" ? Math.min(.12, (speed - 4.4) * .06) : 0);
      for (const enemy of state.enemies.slice()) {
        if (!(enemy.hp > 0)) continue;
        const avoid = time < heroSlowedUntil ? baseAvoid * .8 : baseAvoid;
        if (enemy.boss) stepBoss(enemy, inRange, avoid);
        if (state.hp <= 0) break;
        if (!(enemy.hp > 0) || time < enemy.attackAt || time < Math.max(enemy.blockedUntil, enemy.recovery ?? 0)) continue;
        // The pack model treats attacking enemies as in contact with the hero.
        const actionShare = 1 - battleFormulas.hostileAuraSlow(build, enemy.target);
        enemy.attackAt = time + (enemy.boss ? 2.8 : 2.1) * (.85 + .3 * random()) / Math.max(.05, actionShare);
        const melee = enemy.boss ? { ...enemy.target, attackPower: enemy.target.attackPower * enemy.melee } : enemy.target;
        receiveHit(enemy, melee, avoid);
        if (state.hp <= 0) break;
      }
      const livingBosses = state.enemies.filter(enemy => enemy.boss && enemy.hp > 0);
      progress = Math.max(progress, bossKills + livingBosses.reduce((sum, enemy) => sum + 1 - enemy.hp / enemy.maxHp, 0));
      if (bossKills === timings.length) return finish(true);
      if (state.hp <= 0) {
        if (revives-- <= 0) return finish(false);
        state.hp = combat.maxHp;
        state.mana = build.usableMana;
        shield = 0;
        heroDisabledUntil = heroSlowedUntil = 0;
        resumeAt = time + 10;
      }
    }
    return finish(false);

    function finish(win) {
      return { win, time, spent, initialMana, minMana, endingMana: state.mana, firstDelay,
        delays, picked: state.picked, spellSpend, bossKills, progress, upgrades, magicCards, openedChests, chestCrystals, firstChoice };
    }
  }

  function evaluate(config, start, samples) {
    const runs = Array.from({ length: samples }, (_, index) => trial(config, start, 826003 + 179424673 * index));
    const mean = values => values.reduce((sum, entry) => sum + entry, 0) / samples;
    const frequency = key => {
      const counts = new Map();
      for (const run of runs) for (const id of run[key]) counts.set(id, (counts.get(id) ?? 0) + 1);
      return [...counts].sort((a, b) => b[1] - a[1]);
    };
    const victorious = runs.filter(run => run.win);
    const wins = victorious.length;
    const firstChoices = runs.flatMap(run => run.firstChoice === undefined ? [] : [run.firstChoice]);
    const progress = mean(runs.map(run => run.win ? (config.mode === "tomb" ? 3 : 1) : run.progress));
    const first = runs.filter(run => run.firstDelay).sort((a, b) => a.firstDelay.time - b.firstDelay.time)[0]?.firstDelay;
    const spending = new Map();
    for (const run of runs) for (const [id, cost] of run.spellSpend) {
      spending.set(id, (spending.get(id) ?? 0) + cost / samples);
    }
    return { start, samples, wins, progress, time: mean(runs.map(run => run.time)),
      winTime: wins ? victorious.reduce((total, run) => total + run.time, 0) / wins : Infinity,
      initialMana: runs[0].initialMana, spent: mean(runs.map(run => run.spent)),
      minMana: mean(runs.map(run => run.minMana)), endingMana: mean(runs.map(run => run.endingMana)),
      waits: runs.filter(run => run.firstDelay).length, first, delays: frequency("delays"),
      cards: mean(runs.map(run => run.upgrades)), magicCards: mean(runs.map(run => run.magicCards)),
      openedChests: mean(runs.map(run => run.openedChests)),
      chestCrystals: mean(runs.map(run => run.chestCrystals)),
      firstChoice: firstChoices.length ? firstChoices.reduce((total, time) => total + time, 0) / firstChoices.length : undefined,
      picks: frequency("picked"), spending: [...spending].sort((a, b) => b[1] - a[1]), bosses: mean(runs.map(run => run.bossKills)) };
  }

  return { multiplier, startingCombat, enemyStats, evaluate, crowdRules };
})();
