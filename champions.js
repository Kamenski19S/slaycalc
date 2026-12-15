const clanChampions = (() => {
  const mode = "clanChampionsSlot";
  const duration = 120;
  const step = .1;
  const selfCasts = new Set(["magic-shield", "minor-heal", "reflection", "berserk"]);
  const radii = {
    meteor: 3, fireball: 1.5, "chain-lightning": 4, "frozen-orb": 7, blizzard: 5.5,
    "black-hole": 3.5, "blade-storm": 4, implosion: 4, "echo-stomp": 4, "cleave-splash": 3,
    "arcane-beam": 1.6, doom: 3.2, "magic-missile": 3, "blink-strike": 3,
  };
  const positional = new Set(["meteor", "blizzard", "black-hole", "echo-stomp"]);
  const finite = value => Number.isFinite(value) ? value : 0;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const medianHp = team => team.map(hero => hero.character.combat.maxHp).sort((a, b) => a - b)[2];
  const statKeys = ["maxHp", "maxMp", "damage", "magicPower", "manaPerSecond", "attackDelayMs", "defense", "mres"];

  function validCharacter(character) {
    return statKeys.every(key => Number.isFinite(character?.combat?.[key]) && character.combat[key] >= 0) &&
      ["maxHp", "maxMp", "attackDelayMs"].every(key => character.combat[key] > 0) &&
      character.combat.maxHp < 1e18 && character.combat.maxMp < 1e18;
  }

  function roster(match) {
    const teams = ["A", "B"].map(side => {
      const entries = match?.sides?.[side];
      if (!Array.isArray(entries) || entries.length !== 5) throw Error("Для расчёта нужны снимки пяти бойцов с каждой стороны.");
      const cells = new Set();
      return entries.map(entry => {
        const { publicId, cell, build } = entry ?? {};
        const { row, line } = cell ?? {};
        if (!Number.isInteger(row) || row < 0 || row > 2 || !Number.isInteger(line) || line < 0 ||
            line > 4 || cells.has(row * 5 + line) || !validCharacter({ combat: build?.player }) ||
            !Array.isArray(build?.magic?.skills) || build.magic.skills.length > 100) {
          throw Error("В реплее отсутствуют позиции или боевые параметры бойцов.");
        }
        cells.add(row * 5 + line);
        const magic = build.magic.skills.filter(entry => typeof entry?.id === "string" &&
          Number.isInteger(entry.slot) && entry.slot >= 1 && entry.slot <= 10)
          .map(entry => ({ ...entry, [mode]: entry.slot }));
        if (new Set(magic.map(entry => entry[mode])).size !== magic.length) throw Error("В реплее повторяются слоты одного бойца.");
        return { id: String(publicId ?? ""), row, line, character: { combat: build.player, magic } };
      });
    });
    const ids = teams.flat().map(entry => entry.id);
    if (ids.some(id => !id) || new Set(ids).size !== 10 || !Number.isInteger(match.seed)) {
      throw Error("Для реплея нужны ID всех бойцов и номер расчёта матча.");
    }
    return { teams, seed: match.seed, practice: false };
  }

  function profilePreset(character) {
    const entries = Array.isArray(character?.magic) ? character.magic : [];
    return entries.some(spell => spell[mode] > 0) ? entries : entries.map(spell => ({ ...spell, [mode]: spell.pvpSlot }));
  }

  function sparring(character, id) {
    const combat = character.combat;
    const ranged = Boolean(combat.rangedAttack || combat.isMagician);
    const baseline = { ...character, magic: profilePreset(character) };
    const teams = [0, 1].map(side => Array.from({ length: 5 }, (_, line) => {
      if (!side && line === 2) return { id, row: ranged ? 1 : 0, line, character: baseline };
      const rangedFighter = line % 2 === 0;
      const stats = { ...combat, rangedAttack: rangedFighter, isMagician: rangedFighter, maxHp: combat.maxHp * (rangedFighter ? .85 : 1.25) };
      const trainingSpells = rangedFighter ? ["arcane-beam", "chain-lightning"] : ["cleave-splash", "magic-shield"];
      const magic = trainingSpells.map((id, index) => ({ id, level: 8, [mode]: index + 1 }));
      return { id: side + "-" + line, row: rangedFighter ? 1 : 0, line, character: { combat: stats, magic } };
    }));
    return { teams, seed: 136, practice: true };
  }

  function round(teams, seed, limit) {
    const scale = battleFormulas.pvpHealthScale(...teams.map(medianHp));
    const fighters = teams.flatMap((entries, side) => entries.map((hero, index) => {
      const own = battleFormulas.loadout(hero.character, mode);
      const maxHp = own.combat.maxHp;
      return {
        ...hero, side, index: side * 5 + index, echo: battleFormulas.echoStats(own), own, build: own, maxHp, hp: maxHp, 
        x: (side ? 1 : -1) * (3 + hero.row * 3), y: (hero.line - 2) * 3,
        mana: own.usableMana, minMana: own.usableMana, next: new Map(), waiting: new Set(), delays: new Map(),
        spent: 0, damage: 0, blocked: 0, healed: 0, support: 0,
        nextWeapon: own.attackDelay, shield: 0, shieldUntil: 0, barrierUntil: 0,
        stopUntil: 0, slowUntil: 0, vulnerabilityUntil: 0, reflectUntil: 0,
        berserkUntil: 0, pending: [], plans: new Map(),
      };
    }));
    const bySide = [fighters.slice(0, 5), fighters.slice(5)];
    let time = 0;
    let elapsed = 0;
    let healScale = 1;
    let damageScale = 1;
    const heal = (hero, amount) => {
      if (!hero.hp) return;
      const restored = Math.min(hero.maxHp - hero.hp, amount * healScale);
      hero.hp += restored;
      hero.healed += restored;
    };
    function hit(hero, foe, amount, counter = false, weapon = false, magical = false) {
      if (!foe.hp || !(amount > 0)) return;
      let reflect = time < foe.reflectUntil ? foe.reflection : undefined;
      const rageWard = magical && time < foe.berserkUntil ? foe.berserk.magicReduction / 100 : 0;
      const reduced = amount * damageScale * (1 - finite(reflect?.reduction) / 100) * (1 - rageWard);
      const impact = battleFormulas.berserkImpact(weapon && time < hero.berserkUntil ? hero.berserk : undefined,
        foe.mana, foe.build.usableMana);
      foe.mana -= impact.burned;
      foe.minMana = Math.min(foe.minMana, foe.mana);
      const damage = reduced + impact.damage * damageScale;
      const absorbed = Math.min(damage, foe.shield / impact.shred);
      foe.shield = Math.max(0, foe.shield - absorbed * impact.shred);
      if (absorbed > 0 && !foe.shield && impact.breaksReflection) {
        foe.reflectUntil = time;
        reflect = undefined;
      }
      foe.blocked += absorbed + amount * damageScale - reduced;
      const dealt = Math.min(foe.hp, damage - absorbed);
      foe.hp = Math.max(0, foe.hp - dealt);
      hero.damage += dealt;
      if (weapon) heal(hero, dealt * finite(hero.build.combat.lifeStealRatio));
      if (!counter && reflect && absorbed > 0 && foe.reflectBudget > 0 && hero.hp) {
        const returned = Math.min(foe.reflectBudget, reflect.cap, reduced * reflect.reflect / 100);
        foe.reflectBudget -= returned;
        hit(foe, hero, .8 * returned / damageScale, true);
      }
    }

    function nearbySkills(hero, side, accepts) {
      return bySide[side].flatMap(owner => owner.hp && battleFormulas.inAuraRange(distance(hero, owner))
        ? owner.own.skills.filter(accepts) : []);
    }

    function refreshAuras(hero) {
      const signature = nearbySkills(hero, hero.side, skill => skill.id.startsWith("aura-of-"));
      if (hero.auraSkills?.length !== signature.length || signature.some((skill, i) => skill !== hero.auraSkills[i])) {
        hero.auraSkills = signature;
        hero.build = battleFormulas.loadout(hero.character, mode, signature);
      }
      const hostile = nearbySkills(hero, 1 - hero.side, skill => battleFormulas.hostileAuraIds.has(skill.id));
      if (hero.hostileSkills?.length !== hostile.length || hostile.some((skill, i) => skill !== hero.hostileSkills[i])) {
        hero.hostileSkills = hostile;
        hero.pressure = battleFormulas.combineAuras(hostile);
      }
    }

    function plan(hero, foe) {
      const cached = hero.plans.get(foe.index);
      if (cached?.attack === hero.build && cached.defense === foe.build &&
          cached.attackAuras === foe.pressure && cached.defenseAuras === hero.pressure) return cached;
      const target = { ...battleFormulas.arenaTarget(foe.build, hero.build, {
        attackAuras: foe.pressure, defenseAuras: hero.pressure,
      }), champions: true, scale };
      const spells = hero.build.skills.map(skill => {
        const spell = battleFormulas.dungeonSpell(skill, hero.build, target, 1);
        if (!Number.isFinite(spell.mana) || !Number.isFinite(spell.cd)) return spell;
        if (radii[skill.id] && spell.plan.length) {
          const totals = new Map();
          spell.splashPlans = Array.from({ length: 5 }, (_, index) => {
            const next = new Map();
            for (const packet of battleFormulas.dungeonSpell(skill, hero.build, target, index + 1).plan) {
              next.set(packet.delay, (next.get(packet.delay) ?? 0) + packet.damage);
            }
            const events = [...next].flatMap(([delay, total]) => {
              const damage = total - (totals.get(delay) ?? 0);
              return damage > 0 ? [{ delay, damage }] : [];
            });
            totals.clear();
            for (const [delay, amount] of next) totals.set(delay, amount);
            return events;
          });
        }
        return spell;
      });
      const result = { attack: hero.build, defense: foe.build, attackAuras: foe.pressure, defenseAuras: hero.pressure,
        spells, weapon: battleFormulas.dungeonWeapon(hero.build, target) };
      hero.plans.set(foe.index, result);
      return result;
    }

    const order = fighters.slice();
    if (seed & 1) order.reverse();
    const packets = [];
    for (let tick = 0; tick < Math.round(limit / step); tick++) {
      time = tick * step;
      damageScale = 1.35 ** Math.floor(time / 10);
      healScale = .7 ** Math.floor(time / 10);
      const alive = order.filter(hero => hero.hp > 0);
      if (!alive.some(hero => hero.side === 0) || !alive.some(hero => hero.side === 1)) break;
      for (const hero of alive) refreshAuras(hero);
      for (const hero of alive) {
        const foes = alive.filter(foe => foe.side !== hero.side).sort((a, b) => distance(hero, a) - distance(hero, b));
        const foe = foes[0];
        const stats = hero.build.combat;
        const ranged = stats.rangedAttack || stats.isMagician;
        const reach = (ranged ? 7 : 1.6) * (finite(stats.attackRangeMultiplier) || 1);
        const gap = distance(hero, foe);
        const slowed = time < hero.slowUntil ? 1 - hero.slow : 1;
        const pressure = { auraEffects: hero.pressure };
        const movementShare = 1 - battleFormulas.hostileAuraSlow(hero.build, pressure, true);
        const actionSlow = battleFormulas.hostileAuraSlow(hero.build, pressure);
        if (actionSlow) {
          if (hero.nextWeapon > time - step) hero.nextWeapon += actionSlow * step;
          for (const [id, readyAt] of hero.next) {
            if (readyAt > time - step) hero.next.set(id, readyAt + actionSlow * step);
          }
        }
        const movable = time >= hero.stopUntil;
        if (movable && gap > 0 && (gap > reach || (ranged && gap < .75 * reach))) {
          const direction = gap > reach ? 1 : -1;
          const gravity = time < hero.gravityUntil ? 1 - hero.gravitySlow : 1;
          const movement = Math.min(Math.abs(gap - (direction > 0 ? reach : .75 * reach)),
            (finite(stats.speed) || 4) * hero.build.movement * slowed * movementShare * gravity * step);
          hero.x += direction * (foe.x - hero.x) / gap * movement;
          hero.y += direction * (foe.y - hero.y) / gap * movement;
        }
        if (time >= hero.shieldUntil) hero.shield = 0;
        heal(hero, finite(stats.healthPerSecond) * step);
        const regen = hero.build.regen * (hero.build.overflow?.ranks[3] && hero.mana >= hero.build.usableMana / 2 ? 1.2 : 1);
        hero.mana = Math.min(hero.build.usableMana, hero.mana + regen * step);
        const { spells, weapon } = plan(hero, foe);
        const weaponReady = movable && time >= hero.nextWeapon && distance(hero, foe) <= reach + .01;
        if (weaponReady) {
          const speed = time < hero.berserkUntil ? 1 + hero.berserk.attackSpeed / 100 : 1;
          hero.nextWeapon = time + hero.build.attackDelay / Math.max(.05, slowed * speed);
          packets.push({ hero, foe, damage: weapon, weapon: true });
        }
        for (const spell of spells) {
          const { skill } = spell;
          const id = skill.id;
          if (id === "emergency-barrier") {
            if (hero.hp < hero.maxHp * spell.threshold / 100 && time >= hero.barrierUntil) {
              hero.shield = Math.max(hero.shield, spell.shield);
              hero.shieldUntil = time + 6;
              hero.barrierUntil = time + spell.icd;
            }
            continue;
          }
          if (!movable || !Number.isFinite(spell.mana) || time + 1e-8 < (hero.next.get(id) ?? 0) ||
            (!selfCasts.has(id) && distance(hero, foe) > (id === "arcane-beam" ? 8 : 10)) ||
            (id === "cleave-splash" && !weaponReady) || (id === "minor-heal" && hero.hp > .86 * hero.maxHp) ||
            (id === "magic-shield" && hero.shield > 0 && hero.shieldUntil - time > 1)) continue;
          if (hero.mana + 1e-8 < spell.mana) {
            if (!hero.waiting.has(id)) {
              hero.delays.set(id, (hero.delays.get(id) ?? 0) + 1);
              hero.waiting.add(id);
            }
            continue;
          }
          hero.mana = Math.max(0, hero.mana - spell.mana);
          hero.spent += spell.mana;
          hero.minMana = Math.min(hero.minMana, hero.mana);
          hero.waiting.delete(id);
          hero.next.set(id, time + spell.cd);
          const boost = battleFormulas.overflowMultiplier(hero.build.overflow, hero.mana / hero.build.usableMana);
          if (id === "magic-shield") {
            hero.shield = Math.max(hero.shield, spell.shield);
            hero.shieldUntil = time + spell.duration;
          } else if (id === "minor-heal") heal(hero, battleFormulas.healAmount(skill, hero.hp, hero.maxHp));
          else if (id === "reflection") {
            hero.reflection = spell;
            hero.reflectBudget = spell.pool;
            hero.reflectUntil = time + spell.duration;
            hero.next.set(id, time + Math.max(spell.cd, spell.duration));
          } else if (id === "berserk") {
            hero.berserk = spell;
            hero.berserkUntil = time + spell.duration;
            hero.next.set(id, time + Math.max(spell.cd, spell.duration));
          } else if (id === "freeze" || id === "time-warp" || id === "curse") {
            if (id === "freeze") foe.stopUntil = Math.max(foe.stopUntil, time + spell.freeze);
            if (id === "time-warp") { foe.slow = spell.slow / 100; foe.slowUntil = time + spell.duration; }
            foe.vulnerability = Math.max(time < foe.vulnerabilityUntil ? foe.vulnerability : 0, spell.vuln / 100);
            foe.vulnerabilityUntil = time + (spell.vulnDuration ?? spell.duration);
          }
          if (!spell.plan.length) continue;
          const variants = [{ delay: 0, share: 1 }, ...battleFormulas.echoPackets(hero.echo, hero, id, time)];
          const radius = (radii[id] ?? 0) * (id === "black-hole"
            ? (1 + .15 * skill.ranks[2]) * ([1.6, .75][skill.evolution] ?? 1) : 1);
          const area = radius > 0 ? foes.filter(enemy => distance(foe, enemy) <= radius) : [foe];
          area.forEach((enemy, index) => {
            const shot = enemy === foe ? spell : plan(hero, enemy).spells.find(entry => entry.skill.id === id);
            const hits = shot.splashPlans?.[index] ?? (index === 0 ? shot.plan : []);
            const location = positional.has(id) ? { x: foe.x, y: foe.y, radius } : undefined;
            for (const { delay, damage } of hits) for (const variant of variants) {
              hero.pending.push({ hero, foe: enemy, damage: damage * boost * variant.share, at: time + delay + variant.delay,
                area: location, magical: !battleFormulas.isPhysicalSpell(id), stun: variant.delay ? 0 : finite(spell.stun),
                gravity: variant.delay || id !== "black-hole" ? 0 : spell.areaSlow / 100,
                gravityDuration: spell.interval + .2 });
            }
            if (id === "black-hole" && spell.afterSlow) hero.pending.push({
              hero, foe: enemy, damage: 0, at: time + spell.duration, area: location,
              gravity: spell.afterSlow / 100, gravityDuration: spell.afterSlowDuration,
              gravityVuln: spell.vuln / 100, gravityVulnDuration: spell.vulnDuration,
            });
          });
        }
      }
      // A spell already launched can land after its caster falls.
      for (const hero of order) {
        hero.pending = hero.pending.filter(packet => {
          if (packet.at > time + 1e-8) return true;
          if (!packet.area || distance(packet.foe, packet.area) <= packet.area.radius) packets.push(packet);
          return false;
        });
      }
      for (const packet of packets) {
        const { hero, foe } = packet;
        let multiplier = time < foe.vulnerabilityUntil ? 1 + foe.vulnerability : 1;
        if (time < foe.gravityVulnUntil) multiplier *= 1 + foe.gravityVuln;
        hit(hero, foe, packet.damage * multiplier, false, packet.weapon, packet.magical);
        if (packet.gravity && foe.hp) {
          foe.gravitySlow = packet.gravity;
          foe.gravityUntil = time + packet.gravityDuration;
        }
        if (packet.gravityVuln && foe.hp) {
          foe.gravityVuln = packet.gravityVuln;
          foe.gravityVulnUntil = time + packet.gravityVulnDuration;
        }
        if (packet.stun && foe.hp) foe.stopUntil = Math.max(foe.stopUntil, time + packet.stun);
      }
      packets.length = 0;
      elapsed = Math.min(limit, time + step);
      for (const hero of alive) hero.support += step * hero.hp / hero.maxHp;
    }
    const hp = bySide.map(team => team.reduce((sum, hero) => sum + hero.hp / hero.maxHp, 0));
    const winner = Math.abs(hp[0] - hp[1]) < 1e-9 ? seed % 2 : Number(hp[1] > hp[0]);
    return { hp, duration: elapsed, winner, fighters };
  }

  function simulate(scenario, id, alternative, { limit = duration, maxWins = 2 } = {}) {
    const teams = scenario.teams.map(team => team.map(hero => hero.id === id && alternative ?
      { ...hero, character: { ...hero.character, magic: alternative } } : hero));
    const rounds = [];
    const wins = [0, 0];
    const delayedSpells = new Map();
    const totals = { damage: 0, support: 0, remaining: 0, teamHp: 0, delays: 0, spent: 0, blocked: 0, healed: 0, minMana: Infinity };
    for (let index = 0; index < 3 && Math.max(...wins) < maxWins; index++) {
      const result = round(teams, (scenario.seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0, limit);
      const hero = result.fighters.find(entry => entry.id === id);
      wins[result.winner]++;
      rounds.push({ hp: result.hp, duration: result.duration, winner: result.winner });
      for (const key of ["damage", "spent", "blocked", "healed"]) totals[key] += hero[key];
      for (const [skill, count] of hero.delays) {
        totals.delays += count;
        delayedSpells.set(skill, (delayedSpells.get(skill) ?? 0) + count);
      }
      totals.support += hero.support / Math.max(step, result.duration);
      totals.remaining += hero.hp / hero.maxHp;
      totals.teamHp += result.hp[hero.side];
      totals.minMana = Math.min(totals.minMana, hero.minMana);
    }
    for (const key of ["damage", "support", "remaining", "teamHp", "spent", "blocked", "healed"]) totals[key] /= rounds.length;
    return { ...totals, delayedSpells, rounds, wins };
  }

  return { mode, validCharacter, profilePreset, roster, sparring, simulate };
})();
