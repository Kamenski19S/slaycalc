"use strict";

const gearProjection = (() => {
  const value = (object, key) => object?.[key] ?? 0;
  const multiplier = percent => 1 + Math.max(0, Math.min(30, percent)) / 100;
  const percentageStats = {
    attack: "attackPercent", magicPower: "magicPercent", maxHp: "maxHpPercent", maxMp: "maxMpPercent",
    defense: "defensePercent", mres: "mresPercent", crushing: "crushingPercent", criticalResistance: "criticalResistancePercent",
    accuracy: "accuracyPercent", evasion: "evasionPercent", attackSpeed: "attackSpeedPercent",
    healthRegeneration: "healthRegenerationPercent", manaRegeneration: "manaRegenerationPercent",
  };

  function totals(items) {
    const result = Object.create(null);
    for (const item of items.values()) {
      for (const stat of [...item.stats, ...item.percentStats, ...item.superiorModifiers]) {
        const key = stat.type === "magicPowerPercent" ? "magicPercent" : stat.type;
        result[key] = value(result, key) + stat.value;
      }
    }
    return result;
  }

  const weaponStyle = item => item?.itemType === "bow" ? { attack: .8, range: 3, ranged: true } :
    { attack: 1, range: item?.itemType === "spear" ? 1.5 : 1, ranged: false };

  function apply(character, before, after) {
    const same = before.size === after.size && [...before].every(([slot, item]) => after.get(slot) === item);
    if (same) return character;

    const old = totals(before);
    const next = totals(after);
    const delta = key => value(next, key) - value(old, key);
    const mods = key => [old, next].map(items => multiplier(value(items, percentageStats[key])));
    const scaling = (whole, key, extra = 0) => {
      const [from, to] = mods(key);
      return Math.max(0, (whole / from + delta(key) + extra) * to);
    };
    const base = { ...character.baseStats };
    for (const key of ["strength", "agility", "vitality", "intelligence", "luck"]) {
      if (Number.isFinite(base[key])) base[key] = Math.max(key === "intelligence" ? 1 : 0, base[key] + delta(key));
    }

    const combat = { ...character.combat };
    const set = (key, nextValue) => {
      if (Number.isFinite(combat[key]) && Number.isFinite(nextValue)) combat[key] = nextValue;
    };
    for (const key of ["defense", "mres", "crushing", "criticalResistance"]) set(key, scaling(combat[key], key));
    set("magicPower", scaling(combat.magicPower, "magicPower", 6 * delta("intelligence")));
    set("maxHp", Math.max(1, scaling(combat.maxHp, "maxHp", 9 * delta("vitality"))));
    set("maxMp", Math.max(1, scaling(combat.maxMp, "maxMp", 24 * delta("intelligence"))));
    set("hitRating", scaling(combat.hitRating, "accuracy", 2 * delta("agility")));
    set("dodgeRating", scaling(combat.dodgeRating, "evasion", 2 * delta("agility")));
    set("luck", Math.max(0, combat.luck + 3 * delta("luck")));

    const original = character.combat;
    const oldStyle = weaponStyle(before.get("weapon"));
    const newStyle = weaponStyle(after.get("weapon"));
    set("attack", scaling(original.attack / oldStyle.attack, "attack") * newStyle.attack);
    const [attackFrom, attackTo] = mods("attack");
    const originalPhysical = original.physicalPower ?? original.damage / (original.rageMultiplier ?? 1);
    const oldStrengthDamage = originalPhysical - original.attack;
    const strengthDamage = Math.max(0, (oldStrengthDamage / attackFrom + 10 * delta("strength")) * attackTo);
    if (Number.isFinite(strengthDamage) && Number.isFinite(combat.attack)) {
      combat.physicalPower = Math.max(1, combat.attack + strengthDamage);
    }

    const rate = (key, item, cap = Infinity, offset = 0) => {
      const measured = original[key] - offset;
      const uncapped = measured >= cap ? Math.max(measured, value(old, item) / 100) : measured;
      set(key, Math.max(0, Math.min(cap, uncapped + delta(item) / 100)) + offset);
    };
    rate("rageMultiplier", "rage", Infinity, 1);
    rate("bossDamageMultiplier", "bossDamage", Infinity, 1);
    rate("cooldownReduction", "focus", .6);
    rate("absorptionRatio", "absorption", .5);
    rate("doubleStrikeChance", "doubleStrike", .3);
    rate("stunChance", "stun", .15);
    rate("lifeStealRatio", "lifeSteal", .25);
    rate("pickupMultiplier", "pickupRadius", 4, 1);
    rate("experienceMultiplier", "wisdom", 2, 1);
    rate("moneyMultiplier", "observation", 2, 1);
    set("armorPenetration", Math.max(0, original.armorPenetration + delta("armorPenetration")));

    const originalAps = original.aps ?? 1000 / original.attackDelayMs;
    const oldSpeed = Math.max(0, (2 ** ((originalAps / 1.2 - 1) / .12) - 1) * 50);
    const speed = 1.2 * (1 + .12 * Math.log2(1 + scaling(oldSpeed, "attackSpeed", .1 * delta("agility")) / 50));
    set("aps", speed);
    set("attackDelayMs", 1000 / (combat.aps || speed));
    set("damage", combat.physicalPower * combat.rageMultiplier);
    set("attackRangeMultiplier", newStyle.range * Math.max(1, Math.min(2.5,
      original.attackRangeMultiplier / oldStyle.range + delta("attackRange") / 100)));
    if (before.get("weapon") !== after.get("weapon")) combat.rangedAttack = newStyle.ranged;

    set("healthPerSecond", scaling(original.healthPerSecond - .001 * original.maxHp, "healthRegeneration") + .001 * combat.maxHp);
    const manaFlat = value(old, "manaRegeneration") * mods("manaRegeneration")[0];
    const manaShare = Math.max(0, original.manaPerSecond - manaFlat) / original.maxMp;
    set("manaPerSecond", scaling(manaFlat, "manaRegeneration") + manaShare * combat.maxMp);
    delete combat.cp;
    return { ...character, combat, baseStats: base };
  }

  return { apply };
})();
