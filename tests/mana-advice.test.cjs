const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const ctx = vm.createContext({ setTimeout, spellTitle: spell => spell.id });
vm.runInContext(read("spell-data.js") + "\n" + read("battle-formulas.js") + "\n" +
  read("build-advice.js") + "\nconst spellCalculator = { find: id => spellCatalog.find(spell => spell.id === id) };\nthis.f = battleFormulas; this.advice = buildAdvice;", ctx);
const { f, advice } = ctx;
const character = {
  combat: {magicPower:100000,damage:10000,physicalPower:10000,maxHp:100000,maxMp:100000,
    manaPerSecond:30000,cooldownReduction:.6,attackDelayMs:1000,speed:4,defense:0,mres:0,
    criticalResistance:0,absorptionRatio:0,hitRating:100,dodgeRating:0,crushing:0,luck:1,
    rageMultiplier:1,bossDamageMultiplier:1},
  magic: ["meteor","black-hole","fireball","magic-shield","minor-heal"].map((id,i)=>({id,level:20,slot:i+1}))
};
test("A 30-second pass does not imply a full minute without mana delays", () => {
  const build = f.loadout(character, "slot");
  const target = f.targetForMode(character, "slot", 100);
  const short = f.practiceRun(build, target, 5, 30);
  const minute = f.practiceRun(build, target, 5, 60);
  assert.equal(short.firstDelay, undefined);
  assert.ok(minute.firstDelay.time > 30);
  assert.ok(minute.mana > 0);
  const recommendation = advice.manaAdvice({
    character, calculation: { build, target, practiceTargets: 5 }, result: minute, seconds: 60
  });
  assert.match(recommendation.replace(/\s/g," "), /33 000/);
  const improved = {...character, combat: {...character.combat, manaPerSecond:33000}};
  assert.equal(f.practiceRun(f.loadout(improved, "slot"), target, 5, 60).firstDelay, undefined);
});

test("Mana compensation keeps current stats and defensive skills, and finds a verified no-delay option", async () => {
  const snapshot = JSON.stringify(character);
  const build = f.loadout(character, "slot");
  const target = f.targetForMode(character, "slot", 100);
  const result = f.practiceRun(build, target, 5, 60);
  const notes = await advice.manaCompensation({ character, calculation: { build, target, practiceTargets: 5 }, result, seconds: 60 });
  assert.ok(notes.some(line => line.includes("Задержек маны нет")));
  const changes = notes.filter(line => line.startsWith("Слот "));
  assert.ok(changes.length);
  assert.ok(changes.every(line => !line.includes("magic-shield") && !line.includes("minor-heal")));
  assert.ok(notes.some(line => line.includes("Ожиданий маны:") && line.includes("→ 0")));
  assert.equal(JSON.stringify(character), snapshot);
  assert.deepEqual(Array.from(await advice.manaCompensation({ character, calculation: { build, target, practiceTargets: 5 }, result, seconds: 60 }, () => false)), []);
});
