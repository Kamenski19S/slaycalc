const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "battle-formulas.js"), "utf8");
const context = {};
vm.createContext(context);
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

test("Chain Lightning e1 retention overrides the mastery retention branch", () => {
  const spell = cast("chain-lightning", [0, 0, 0, 1, 0, 0], "e1", 3);
  assert.ok(Math.abs(spell.plan[1].damage / spell.chainHit - 0.9) < 1e-10);
  assert.ok(Math.abs(spell.plan[2].damage / spell.chainHit - 0.9 ** 2) < 1e-10);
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
