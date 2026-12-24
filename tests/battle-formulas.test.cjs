const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "battle-formulas.js"), "utf8");
const context = {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "spell-data.js"), "utf8"), context);
vm.runInContext(source + "\nthis.battleFormulas = battleFormulas;", context);
const formulas = context.battleFormulas;

const combat = {
  magicPower: 1000,
  damage: 1000,
  physicalPower: 1000,
  maxHp: 10000,
  maxMp: 10000,
  manaPerSecond: 100,
  cooldownReduction: 0,
  attackDelayMs: 1000,
  speed: 4,
  defense: 0,
  mres: 0,
  criticalResistance: 0,
  absorptionRatio: 0,
  hitRating: 100,
  dodgeRating: 0,
  crushing: 0,
  luck: 1,
  rageMultiplier: 1,
  bossDamageMultiplier: 1,
};
const build = formulas.loadout({ combat, magic: [] }, "slot");
const target = {
  boss: false,
  defense: 0,
  mres: 0,
  dodgeRating: 0,
  criticalResistance: 0,
  absorptionRatio: 0,
  luck: 1,
};

test("December 24 shield nerf applies exactly once at every level and evolution", () => {
  for (const id of ["magic-shield", "emergency-barrier"]) {
    for (const level of [1, 8, 20]) {
      for (const mastery of [[], [2, 1, 2, 1, 2, 1]]) {
        for (const evolution of [undefined, "e1", "e2", "e3"]) {
          if (evolution && level !== 20) continue;
          const skill = formulas.normalize({ id, level, mastery, evolution });
          const growth = 1 + .03 * (level - 1);
          const strength = 1 + .1 * skill.ranks[0];
          const oldShield = id === "magic-shield"
            ? (.068 * combat.maxHp + 2 * combat.magicPower) * growth * strength *
              (skill.ranks[1] ? 1.25 : 1) * ([1.5, .8, .75][skill.evolution] ?? 1)
            : (.1 * combat.maxHp + 3 * combat.magicPower) * growth * strength *
              ([1.8, .65][skill.evolution] ?? 1);
          for (const enemy of [target, { ...target, pvp: true }]) {
            const result = formulas.calculate(skill, build, enemy);
            assert.ok(Math.abs(result.shield / oldShield - .9) < 1e-12,
              `${id} level ${level} evolution ${evolution} must retain 90%`);
          }
        }
      }
    }
  }
});

test("Offline reference previews apply the shield nerf to base, next and level 20", () => {
  const catalog = vm.runInContext("spellCatalog", context);
  const before = {
    "magic-shield": [2156442.986, 2206207.055, 2604319.606],
    "emergency-barrier": [3158231.005, 3232834.887, 3904269.825],
  };
  for (const [id, values] of Object.entries(before)) {
    const spell = catalog.find(entry => entry.id === id);
    for (const [index, preview] of [spell.base, spell.next, spell.at20].entries()) {
      assert.ok(Math.abs(preview.shield / values[index] - .9) < 1e-12);
    }
  }
});

test("Profile-backed spell cards replace the reference shield without a second nerf", () => {
  const calculatorSource = fs.readFileSync(path.join(__dirname, "..", "spell-calculator.js"), "utf8");
  // Load only the calculator's pure preview section, before DOM initialization.
  const previewSource = calculatorSource.slice(0, calculatorSource.indexOf("  const select =")) +
    "let calculation; return { evaluate, setCalculation(value) { calculation = value; } }; })();" +
    "this.previewCalculator = spellCalculator;";
  vm.runInContext(previewSource, context);
  const preview = context.previewCalculator;
  const catalog = vm.runInContext("spellCatalog", context);
  for (const id of ["magic-shield", "emergency-barrier"]) {
    const spell = catalog.find(entry => entry.id === id);
    const ranks = [2, 1, 0, 0, 0, 0];
    preview.setCalculation(undefined);
    const reference = preview.evaluate(spell, spell.level, ranks, -1);
    const masteryMultiplier = id === "magic-shield" ? 1.5 : 1.2;
    assert.ok(Math.abs(reference.shield / spell.base.shield - masteryMultiplier) < 1e-12);
    preview.setCalculation({ build, target });
    const card = preview.evaluate(spell, 20, ranks, 0);
    const live = formulas.calculate({ id, level: 20, ranks, evolution: 0 }, build, target);
    assert.equal(card.shield, live.shield);
  }
});

test("Magic Shield combat absorption uses the reduced durability", () => {
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 0, damage: 0 },
    magic: [{ id: "magic-shield", level: 1, clanBossSlot: 1 }] }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 8000 };
  const result = formulas.stationaryRun(b, enemy, .5);
  assert.ok(Math.abs(result.fight.blocked - (.068 * combat.maxHp + 2 * combat.magicPower) * .9) < 1e-8);
});

test("Emergency Barrier combat activation uses the reduced durability", () => {
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 0, damage: 0 },
    magic: [{ id: "emergency-barrier", level: 1, clanBossSlot: 1 }] }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 8000 };
  const result = formulas.stationaryRun(b, enemy, 1.5);
  assert.ok(Math.abs(result.fight.blocked - (.1 * combat.maxHp + 3 * combat.magicPower) * .9) < 1e-8);
});

function cast(id, mastery = [], evolution, targets = 1) {
  const skill = formulas.normalize({
    id,
    level: 20,
    mastery,
    ...(evolution ? { evolution } : {}),
  });
  return formulas.dungeonSpell(skill, build, target, targets);
}

test("Fireball includes all three mastery burn ticks on a single target", () => {
  const spell = cast("fireball", [0, 0, 0, 0, 0, 1]);
  assert.equal(spell.plan.filter(event => event.delay >= 1.35).length, 3);
  assert.ok(spell.burnHit > 0);
});

test("Chain Lightning e1 retention stacks with the mastery retention branch", () => {
  const spell = cast("chain-lightning", [0, 0, 0, 1, 0, 0], "e1", 3);
  assert.equal(spell.retention, 97);
  assert.ok(Math.abs(spell.plan[1].damage / spell.chainHit - 0.97) < 1e-10);
  assert.ok(Math.abs(spell.plan[2].damage / spell.chainHit - 0.97 ** 2) < 1e-10);
});

test("Implosion central bonus is applied to one central impact, not every target", () => {
  const spell = cast("implosion", [0, 1, 0, 0, 0, 0], undefined, 3);
  const impact = spell.plan.find(event => event.delay === 0);
  assert.ok(spell.coreHit > spell.hit);
  assert.ok(Math.abs(impact.damage - (spell.hit * 3 + spell.coreHit - spell.hit)) < 1e-8);
});

test("Black Hole central bonus is applied once per tick, not to every target", () => {
  const spell = cast("black-hole", [0, 1, 0, 0, 0, 0], undefined, 3);
  assert.ok(spell.coreHit > spell.hit);
  for (const event of spell.plan) {
    assert.ok(Math.abs(event.damage - (spell.hit * 3 + spell.coreHit - spell.hit)) < 1e-8);
  }
});

test("Frozen Orb includes the piercing target and a conservative splash estimate", () => {
  const spell = cast("frozen-orb", [0, 1, 0, 0, 0, 0], "e2", 5);
  const expected = spell.hit * 3 + spell.pierceHit + spell.splash * 4;
  assert.ok(Math.abs(spell.plan[0].damage - expected) < 1e-8);
});

test("Orbital Magic counts area damage and both evolution extra hits", () => {
  const one = cast("orbital-magic", [0, 0, 0, 0, 0, 0], "e2", 1);
  const three = cast("orbital-magic", [0, 0, 0, 0, 0, 0], "e2", 3);
  assert.equal(one.plan.length, 18);
  assert.equal(three.plan.length, 18);
  const total = plan => plan.reduce((sum, event) => sum + event.damage, 0);
  assert.ok(Math.abs(total(three.plan) / total(one.plan) - 3) < 1e-10);
});

test("Arcane Beam uses the live secondary-target ratio and e3 channel length", () => {
  const spell = cast("arcane-beam", [2, 1, 0, 0, 0, 0], "e3", 2);
  assert.equal(spell.plan.length, 20);
  assert.ok(Math.abs(spell.chainHit / spell.hit - 0.85 / 1.35) < 1e-10);
});

test("Magic Missile e2 damage and mana multipliers match the client", () => {
  const base = cast("magic-missile", [0, 0, 0, 0, 0, 0]);
  const e2 = cast("magic-missile", [0, 0, 0, 0, 0, 0], "e2");
  assert.ok(Math.abs(e2.hit / base.hit - 1.8) < 1e-10);
  assert.ok(Math.abs(e2.mana / base.mana - 1.25) < 1e-10);
});

test("Magic Missile e1 and e3 add the client-defined secondary targets", () => {
  const e1 = cast("magic-missile", [0, 0, 0, 0, 0, 0], "e1", 3);
  const e3 = cast("magic-missile", [0, 0, 0, 0, 0, 0], "e3", 3);
  const total = plan => plan.reduce((sum, event) => sum + event.damage, 0);
  assert.ok(Math.abs(total(e1.plan) / e1.hit - 1.9) < 1e-10);
  assert.ok(Math.abs(total(e3.plan) / e3.hit - 1.7) < 1e-10);
});

test("Frozen Orb piercing width matches the current client", () => {
  const data = fs.readFileSync(path.join(__dirname, "..", "spell-data.js"), "utf8");
  assert.match(data, /set\("pierceWidth", 1\.4\)/);
});


// Compare the continuous single-target event engine with the one-target preview.
function continuous(id, mastery = [], evolution, overflow = false) {
  const magic = [{ id, level: 20, mastery, evolution, clanBossSlot: 1 }];
  if (overflow) magic.push({ id: "mana-overflow", level: 20, clanBossSlot: 2 });
  const b = formulas.loadout({ combat: { ...combat, maxMp: 100000, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", attackInterval: 1 };
  const estimate = formulas.practiceRun(b, enemy, 15, 15);
  return { spell: estimate.spells[0], b, enemy };
}

for (const [id, mastery, evolution] of [
  ["implosion", [0, 1, 0, 0, 0, 0], "e1"],
  ["black-hole", [0, 1, 0, 0, 0, 0], "e1"],
  ["orbital-magic", [0, 0, 0, 0, 0, 0], "e2"],
]) {
  test(id + " single-target engine matches preview damage and timing", () => {
    const { spell, b, enemy } = continuous(id, mastery, evolution);
    const preview = formulas.dungeonSpell(spell.skill, b, enemy, 1);
    assert.equal(spell.plan.length, preview.plan.length);
    for (let i = 0; i < spell.plan.length; i++) {
      assert.ok(Math.abs(spell.plan[i].damage - preview.plan[i].damage) < 1e-8);
      assert.equal(spell.plan[i].delay, preview.plan[i].delay);
    }
    assert.ok(spell.practiceDamage > 0);
  });
}

test("Mana Overflow boosts magical but not physical spell damage in continuous combat", () => {
  for (const id of ["blade-storm", "fireball"]) {
    const base = continuous(id).spell.practiceDamage;
    const boosted = continuous(id, [], undefined, true).spell.practiceDamage;
    assert.ok(base > 0);
    if (id === "blade-storm") assert.equal(boosted, base);
    else assert.ok(boosted > base);
  }
});

test("Mana Overflow boosts magical but not physical spells in count-only practice", () => {
  for (const id of ["blade-storm", "fireball"]) {
    const calc = overflow => {
      const magic = [{ id, level: 20, slot: 1 }];
      if (overflow) magic.push({ id: "mana-overflow", level: 20, slot: 2 });
      const b = formulas.loadout({ combat: { ...combat, maxMp: 100000, manaPerSecond: 10000 }, magic }, "slot");
      return formulas.practiceRun(b, target, 3, 15).spells[0].practiceDamage;
    };
    const base = calc(false), boosted = calc(true);
    assert.ok(base > 0);
    if (id === "blade-storm") assert.equal(boosted, base);
    else assert.ok(boosted > base);
  }
});


test("Tower guardian does not replay missed attacks in a burst after freeze", () => {
  const magic = [{ id: "freeze", level: 20, mastery: [2,1,0,0,0,0], evolution: "e1", clanTowerSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, maxHp: 1e9, damage: 0 }, magic }, "clanTowerSlot");
  const enemy = formulas.clanTarget({ clan: "tower", clanFloor: 1 });
  const result = formulas.stationaryRun(b, enemy, 1.8);
  assert.equal(result.spells[0].casts, 1);
  assert.equal(result.fight.enemyHits, 1);
});

test("Clan boss mana spend includes emergency barrier activation", () => {
  const magic = [{ id: "emergency-barrier", level: 20, evolution: "e3", clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 0, damage: 0 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 8000 };
  const result = formulas.stationaryRun(b, enemy, .5);
  assert.equal(result.fight.enemyHits, 1);
  assert.equal(result.spent, b.usableMana * .15);
  assert.equal(result.mana, b.usableMana - result.spent);
});


test("Blizzard e3 freezes a boss on first impact", () => {
  const magic = [{ id: "blizzard", level: 20, evolution: "e3", clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 1000 };
  const result = formulas.stationaryRun(b, enemy, 1.1);
  assert.equal(result.fight.enemyHits, 1);
  assert.ok(result.fight.disabledUntil >= .4);
});

test("Black Hole e3 slows boss attacks for its active duration", () => {
  const magic = [{ id: "black-hole", level: 20, evolution: "e3", clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 1000 };
  const result = formulas.stationaryRun(b, enemy, 5);
  assert.equal(result.fight.enemyHits, 4);
  assert.equal(result.fight.areaSlow, .2);
});

test("Implosion e3 applies its boss vulnerability after the first impact", () => {
  const magic = [
    { id: "implosion", level: 20, evolution: "e3", clanBossSlot: 1 },
    { id: "magic-missile", level: 20, clanBossSlot: 2 },
  ];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 0 };
  const result = formulas.stationaryRun(b, enemy, 1);
  assert.equal(result.fight.vulnerability, 1.06);
  assert.ok(result.spells[1].practiceDamage > 0);
});

test("Blink Strike e3 reduces incoming damage during its 1.2s return", () => {
  const magic = [{ id: "blink-strike", level: 20, evolution: "e3", clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 1000 };
  const result = formulas.stationaryRun(b, enemy, .5);
  assert.equal(result.fight.received, 800);
});

test("Orbital Magic e3 reduces incoming damage while its 12s orbit is active", () => {
  const magic = [{ id: "orbital-magic", level: 20, evolution: "e3", clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 1000 };
  const result = formulas.stationaryRun(b, enemy, .5);
  assert.equal(result.fight.received, 800);
});

test("Cleave Splash e3 doubles every third skill strike", () => {
  const make = evolution => {
    const magic = [{ id: "cleave-splash", level: 20, evolution, clanBossSlot: 1 }];
    const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
    const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 0 };
    return formulas.stationaryRun(b, enemy, 10).spells[0];
  };
  const base = make(undefined), harvest = make("e3");
  assert.ok(harvest.casts >= 3);
  const bonusCasts = Math.floor(harvest.casts / 3);
  assert.equal(harvest.practiceDamage / base.practiceDamage,
    (harvest.casts + bonusCasts) / harvest.casts);
});


test("Arcane Beam prism e2 is capped at three total targets", () => {
  const two = cast("arcane-beam", [0, 0, 0, 0, 0, 0], "e2", 2);
  const three = cast("arcane-beam", [0, 0, 0, 0, 0, 0], "e2", 3);
  const ten = cast("arcane-beam", [0, 0, 0, 0, 0, 0], "e2", 10);
  const first = plan => plan[0].damage;
  assert.ok(Math.abs(first(three.plan) - (three.hit + 2 * three.chainHit)) < 1e-8);
  assert.ok(Math.abs(first(ten.plan) - first(three.plan)) < 1e-8);
  assert.ok(Math.abs(first(two.plan) - (two.hit + two.chainHit)) < 1e-8);
});


test("Chain Lightning e2 and e3 extra hits derive from their mastery-adjusted hits", () => {
  const e2 = cast("chain-lightning", [2, 1, 0, 0, 0, 0], "e2");
  const e3 = cast("chain-lightning", [2, 1, 0, 0, 0, 0], "e3");
  assert.ok(Math.abs(e2.extraHit / e2.chainHit - 7 / 11) < 1e-10);
  assert.ok(Math.abs(e3.extraHit / e3.hit - 9 / 22) < 1e-10);
});

test("Frozen Orb e2 splash is 40 percent of its reduced main hit", () => {
  const spell = cast("frozen-orb", [2, 0, 0, 0, 0, 0], "e2");
  assert.ok(Math.abs(spell.splash / spell.hit - .4) < 1e-10);
});

test("Power Aura e3 boss bonus scales the shared bonus", () => {
  const skill = formulas.normalize({ id: "aura-of-power", level: 20,
    mastery: [1, 0, 0, 0, 1, 0], evolution: "e3" });
  const result = formulas.calculate(skill, build, target);
  assert.equal(result.bossBonus, 34.2);
});

test("Weakness Aura e2 adds mastery to the boss coefficient", () => {
  const skill = formulas.normalize({ id: "aura-of-weakness", level: 20,
    mastery: [0, 0, 0, 0, 1, 1], evolution: "e2" });
  const result = formulas.calculate(skill, build, target);
  assert.ok(Math.abs(result.enemyReduction - 10.92) < 1e-8);
  assert.ok(Math.abs(result.enemyReductionBoss - 19.5) < 1e-8);
});

test("Slowness Aura boss capstone scales boss slow by 25 percent", () => {
  const skill = formulas.normalize({ id: "aura-of-slowness", level: 20,
    mastery: [0, 0, 0, 0, 0, 1], evolution: "e3" });
  const result = formulas.calculate(skill, build, target);
  assert.ok(Math.abs(result.slowBoss / result.slow - .5) < 1e-10);
  assert.ok(Math.abs(result.actionSlowBoss / result.actionSlow - .5) < 1e-10);
});

test("Haste Aura e3 adds the movement bonus and loadout exposes it", () => {
  const magic = [{ id: "aura-of-haste", level: 20, evolution: "e3", clanBossSlot: 1 }];
  const b = formulas.loadout({ combat, magic }, "clanBossSlot");
  assert.ok(Math.abs(b.movement - 1.2) < 1e-10);
});

test("Time Warp evolutions preserve the duration mastery branch", () => {
  const e1 = cast("time-warp", [], "e1");
  const e1Ranked = cast("time-warp", [0, 0, 2, 0, 0, 0], "e1");
  const e2 = cast("time-warp", [], "e2");
  const e2Ranked = cast("time-warp", [0, 0, 2, 0, 0, 0], "e2");
  assert.equal(e1.duration, 5);
  assert.equal(e1Ranked.duration, 8);
  assert.equal(e2.duration, 12);
  assert.equal(e2Ranked.duration, 15);
});

test("Reflection e1 duration scales the mastered duration", () => {
  const base = cast("reflection");
  const e1 = cast("reflection", [], "e1");
  const e1Ranked = cast("reflection", [0, 0, 2, 0, 0, 0], "e1");
  assert.equal(base.duration, 6);
  assert.equal(e1.duration, 3);
  assert.equal(e1Ranked.duration, 4);
});

test("Emergency Barrier evolution thresholds and cooldown retain mastery", () => {
  const e1 = cast("emergency-barrier", [], "e1");
  const e1Ranked = cast("emergency-barrier", [0, 0, 0, 0, 2, 1], "e1");
  const e2Ranked = cast("emergency-barrier", [0, 0, 0, 0, 2, 1], "e2");
  assert.equal(e1.threshold, 25);
  assert.equal(e1Ranked.threshold, 30);
  assert.equal(e2Ranked.threshold, 50);
  assert.ok(Math.abs(e1Ranked.icd - 23.814) < 1e-8);
});

test("Freeze mastery node is a late vulnerability, not an immediate bonus", () => {
  const spell = cast("freeze", [0, 0, 0, 1, 0, 0]);
  assert.equal(spell.vuln, 100);
  assert.equal(spell.vulnBoss, 50);
  assert.equal(spell.lateVuln, 20);
  assert.equal(spell.lateVulnBoss, 10);
});

test("Magic Missile mastery applies vulnerability after its hit and extends stun on crits", () => {
  const skill = formulas.normalize({ id: "magic-missile", level: 20,
    mastery: [0, 0, 2, 1, 0, 0] });
  const calc = formulas.calculate(skill, build, target);
  const expectedCrit = .05 + .45 * build.luck / Math.max(1, build.luck + 3 * target.luck);
  assert.equal(calc.vuln, 14);
  assert.equal(calc.extraVulnTime, 1);
  assert.equal(calc.critStunBonus, 50);
  assert.ok(Math.abs(calc.stunBoss - (.1 * 1.2 * (1 + .5 * expectedCrit))) < 1e-10);

  const magic = [{ id: "magic-missile", level: 20, mastery: [0, 0, 2, 0, 0, 0], clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 0 };
  const beforeImpact = formulas.stationaryRun(b, enemy, .4);
  assert.equal(beforeImpact.fight.vulnerableUntil, 0);
  const result = formulas.stationaryRun(b, enemy, .6);
  assert.ok(Math.abs(result.fight.vulnerability - 1.14) < 1e-10);
  assert.ok(result.fight.vulnerableUntil >= 1);
});

test("PvP normal attacks do not inherit Cleave's spell multiplier", () => {
  const ordinary = formulas.dungeonWeapon(build, target);
  const pvp = formulas.dungeonWeapon(build, { ...target, pvp: true });
  assert.ok(Math.abs(pvp / ordinary - .025) < 1e-10);
});

const arenaFixture = (magic = []) => formulas.loadout({
  combat: { ...combat, maxHp: 1e9, maxMp: 1e9, manaPerSecond: 1e9,
    cooldownReduction: .6, magicPower: 100, attackRangeMultiplier: 10 },
  magic,
}, "pvpSlot");

test("PvP Magic Missile has flight time and cannot refresh a running stun", () => {
  const attacker = arenaFixture([{ id: "magic-missile", level: 20,
    evolution: "e2", pvpSlot: 1 }]);
  const result = formulas.arenaFight([attacker, arenaFixture()], {
    tactics: ["APPROACH", "APPROACH"], limit: 2, escalate: false,
  });
  const hits = result.sides[0].journal.filter(event =>
    event.type === "hit" && event.skill === "magic-missile");
  assert.equal(hits.length, 3);
  assert.ok(hits[0].time >= .48 && hits[0].time < .5);
  assert.equal(hits[0].stun, 1);
  assert.ok(hits[1].time < hits[0].time + hits[0].stun);
  assert.equal(hits[1].stun, 0);
  assert.equal(hits[2].stun, 1);
});

test("PvP Curse increases actual normal attack damage", () => {
  const run = magic => formulas.arenaFight([arenaFixture(magic), arenaFixture()], {
    tactics: ["APPROACH", "APPROACH"], limit: .5, escalate: false,
  }).sides[0].journal.find(event => event.type === "hit" && !event.skill).damage;
  const skill = { id: "curse", level: 20, pvpSlot: 1 };
  const b = arenaFixture([skill]);
  const curse = formulas.calculate(formulas.normalize(skill), b,
    formulas.arenaTarget(arenaFixture(), b));
  assert.ok(Math.abs(run([skill]) / run([]) - (1 + curse.vuln / 100)) < 1e-7);
});

test("Slowness Aura reduces attack cadence against a clan tower guardian", () => {
  const make = withAura => {
    const magic = withAura ? [{ id: "aura-of-slowness", level: 20, clanTowerSlot: 1 }] : [];
    const b = formulas.loadout({ combat: { ...combat, maxHp: 1e9 }, magic }, "clanTowerSlot");
    return formulas.stationaryRun(b, formulas.clanTarget({ clan: "tower", clanFloor: 1 }), 2.1);
  };
  assert.equal(make(false).fight.enemyHits, 4);
  assert.equal(make(true).fight.enemyHits, 3);
});


test("Black Hole branch applies its post-pull boss slow and vulnerability", () => {
  const magic = [{ id: "black-hole", level: 20, mastery: [0, 0, 0, 1, 0, 0], clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 0 };
  const result = formulas.stationaryRun(b, enemy, 5.1);
  assert.ok(Math.abs(result.fight.slow - .1) < 1e-10);
  assert.ok(result.fight.slowUntil >= 6.5);
  assert.ok(Math.abs(result.fight.blackHoleVulnerability - 1.06) < 1e-10);
});

test("Meteor mastery slows a boss before its delayed impact", () => {
  const magic = [{ id: "meteor", level: 20, mastery: [0, 0, 0, 1, 0, 0], clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 0 };
  const result = formulas.stationaryRun(b, enemy, .2);
  assert.ok(Math.abs(result.fight.slow - .15) < 1e-10);
  assert.ok(result.fight.slowUntil >= .6);
});

test("Implosion mastery slows after its final collapse impact", () => {
  const magic = [{ id: "implosion", level: 20, mastery: [0, 0, 0, 1, 0, 0], clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 0 };
  const result = formulas.stationaryRun(b, enemy, .1);
  assert.ok(Math.abs(result.fight.slow - .1) < 1e-10);
  assert.ok(result.fight.slowUntil >= 2);
});

test("Echo Stomp mastery applies its slow after the stun expires", () => {
  const magic = [{ id: "echo-stomp", level: 20, mastery: [0, 0, 0, 1, 0, 0], clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 0 };
  const result = formulas.stationaryRun(b, enemy, 1.1);
  assert.ok(Math.abs(result.fight.slow - .15) < 1e-10);
  assert.ok(result.fight.slowUntil >= 3);
});

test("Reflection mastery slows the attacker when its shield reflection triggers", () => {
  const magic = [
    { id: "magic-shield", level: 20, clanBossSlot: 1 },
    { id: "reflection", level: 20, mastery: [0, 0, 0, 1, 0, 0], clanBossSlot: 2 },
  ];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 1000 };
  const result = formulas.stationaryRun(b, enemy, .4);
  assert.ok(Math.abs(result.fight.slow - .05) < 1e-10);
  assert.ok(result.fight.slowUntil > .3);
});

test("Blizzard mastery reduces the enemy's outgoing damage for its effect window", () => {
  const magic = [{ id: "blizzard", level: 20, mastery: [0, 0, 0, 1, 0, 0], clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 1000 };
  const result = formulas.stationaryRun(b, enemy, .4);
  assert.ok(Math.abs(result.fight.enemyDamageReduction - .075) < 1e-10);
  assert.ok(result.fight.enemyDamageReductionUntil >= 1.2);
  assert.ok(Math.abs(result.fight.received - 925) < 1e-8);
});

test("Curse mastery leaves vulnerability after the final curse expires", () => {
  const magic = [{ id: "curse", level: 20, mastery: [0, 0, 0, 1, 0, 0], clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, maxMp: 50, manaPerSecond: 0 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 0 };
  const result = formulas.stationaryRun(b, enemy, 8.1);
  assert.equal(result.spells[0].casts, 1);
  assert.ok(result.fight.curseUntil <= 8.01);
  assert.ok(Math.abs(result.fight.vulnerability - 1.08) < 1e-10);
  assert.ok(result.fight.vulnerableUntil >= 10);
});

test("Blink Strike mastery adds its guard reduction and extended duration", () => {
  const magic = [{ id: "blink-strike", level: 20, mastery: [0, 0, 2, 1, 0, 0], clanBossSlot: 1 }];
  const b = formulas.loadout({ combat: { ...combat, manaPerSecond: 10000 }, magic }, "clanBossSlot");
  const enemy = { ...target, boss: true, clan: "boss", health: 1e9, attackInterval: 1, receivedHit: 1000 };
  const result = formulas.stationaryRun(b, enemy, .4);
  assert.ok(Math.abs(result.fight.guardReduction - .16) < 1e-10);
  assert.ok(result.fight.guardReductionUntil >= 2);
  assert.ok(Math.abs(result.fight.received - 840) < 1e-8);
});


test("Titan and Tower basic attacks use Curse while the debuff is active", () => {
  const hero = { combat: { ...combat, maxHp: 1_000_000, healthPerSecond: 25_000 } };
  for (const mode of ["titanSlot", "clanTowerSlot"]) {
    const target = formulas.targetForMode(hero, mode);
    if (target.clan) target.health = target.floorHp = 100_000_000;
    const plain = formulas.loadout(hero, mode);
    const cursed = formulas.loadout({ ...hero, magic: [{ id: "curse", level: 1, [mode]: 1 }] }, mode);
    assert.ok(formulas.stationaryRun(cursed, target, 12).fight.damageDealt >
      formulas.stationaryRun(plain, target, 12).fight.damageDealt, mode);
  }
});

test("raid aura coverage changes allied effects and leaves personal mana reservation intact", () => {
  const hero = { combat, magic: [{ id: "aura-of-power", level: 5, titanSlot: 1 }] };
  const ally = [{ id: "aura-of-power", level: 20 }, { id: "aura-of-protection", level: 20 }];
  const solo = formulas.loadout(hero, "titanSlot");
  const zero = formulas.loadout(hero, "titanSlot", undefined, ally, 0);
  const half = formulas.loadout(hero, "titanSlot", undefined, ally, .5);
  const full = formulas.loadout(hero, "titanSlot", undefined, ally, 1);
  const target = formulas.targetForMode(hero, "titanSlot");
  assert.equal(zero.magical, solo.magical);
  assert.ok(solo.magical < half.magical && half.magical < full.magical);
  assert.equal(full.usableMana, solo.usableMana);
  assert.ok(formulas.incomingHit(full, target) < formulas.incomingHit(half, target));
});

test("the minute benchmark includes overlapping casts but stops at 60 seconds", () => {
  const hero = { combat: { ...combat, manaPerSecond: 1e10, cooldownReduction: .6 }, magic: [], currentWave: 1000 };
  const loadout = formulas.loadout(hero, "slot");
  const enemy = formulas.targetForMode(hero, "slot");
  const hole = formulas.normalize({ id: "black-hole", level: 20, evolution: "e1", mastery: [2, 1, 2, 1, 2, 1] });
  const result = formulas.spellMinute(hole, loadout, enemy, 1);
  assert.ok(result.plan.at(-1).delay > result.cd);
  assert.equal(result.delays, 0);
  let ready = 0, expectedDamage = 0;
  for (let step = 0; step < 3600; step++) {
    const time = step * (1 / 60);
    if (time + 1e-8 < ready) continue;
    ready = time + result.cd;
    for (const tick of result.plan) {
      if (time + tick.delay < 60) expectedDamage += tick.damage;
    }
  }
  assert.equal(result.practiceDamage, expectedDamage);
  assert.ok(formulas.spellMinute(hole, loadout, enemy, 10).practiceDamage > result.practiceDamage);
});

