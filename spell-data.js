"use strict";

// Balance reported on 24 December 2026: both shields retain 90% durability.
// Apply once to reference previews and once in the independent live formula.
const spellShieldBalance = Object.freeze({ "magic-shield": .9, "emergency-barrier": .9 });

// Reference values come from the supplied in-game previews for wave 16107.
// Values are stored before mastery unless a card explicitly notes otherwise.
const spellCatalog = (() => {
  const scale = (key, ...factors) => ({ key, method: "scale", values: factors });
  const add = (key, ...amounts) => ({ key, method: "add", values: amounts });
  const set = (key, ...values) => ({ key, method: "set", values });
  const derive = (key, from, ...values) => ({ key, from, method: "derive", values });
  const node = (name, description, ...effects) => ({ name, description, effects });
  const spell = (id, name, kind, tier, level, base, at20, mastery, evolutions, details = {}) => {
    const result = { id, name, kind, tier, level, base, at20, mastery, evolutions, ...details };
    const factor = spellShieldBalance[id];
    if (factor) for (const preview of [result.base, result.at20, result.next]) {
      if (Number.isFinite(preview?.shield)) preview.shield *= factor;
    }
    return result;
  };
  const saveMana = name => node(name, "−8% стоимости за ранг", scale("mana", .92, .84));
  const saveReserve = name => node(name, "−2 п.п. резерва за ранг", add("reserve", -2, -4));
  const reserve = (name, saving) => node(name, "Резерв маны −" + saving + " п.п.", add("reserve", -saving));
  const faster = (name, factor) => node(name, "Сокращает перезарядку", scale("cd", factor));
  const damage = (name, first, second, ...keys) =>
    node(name, "Повышает урон за ранг", ...keys.map(key => scale(key, first, second)));
  const aura = { radius: 36, reserve: 20 };
  const mp = (fixed, rate) => ({ fixed, rate, stat: "maxMp" });
  const power = (fixed, rate) => ({ fixed, rate, stat: "magicPower" });

  return [
    spell("fireball", "Огненный шар", "active", 1, 4,
      { hit: 2743071.260, splash: 1645842.756, range: 10, radius: 1.5, mana: 96702.085, cd: 1.164 },
      { hit: 4133225.021, splash: 2479935.013, cd: .972 }, [
        [damage("Раскалённое ядро", 1.1, 1.2, "hit", "splash"),
          node("Сжатое ядро", "Усиливает основное попадание и ослабляет соседнее", scale("hit", 1.3), scale("splash", 13/15))],
        [saveMana("Экономный запуск"), faster("Быстрое воспламенение", 53/60)],
        [node("Широкий взрыв", "Расширяет область взрыва", scale("radius", 1.25, 1.5)),
          node("Поджог", "Поджигает соседние цели", derive("burnHit", "hit", .1), set("burnTicks", 3))],
      ], [
        node("Инферно", "Оставляет горящую область. Интервал тиков в карточке не указан.", scale("mana", 1.25), derive("dotHit", "hit", .35), set("dotDuration", 4)),
        node("Большой огненный шар", "Увеличивает урон и радиус взрыва", scale("hit", 1.8), scale("splash", 1.8), scale("radius", 1.25), scale("mana", 1.25), scale("cd", 17/15)),
        node("Рассеивание", "Добавляет снаряды по разным целям", scale("mana", 1.25), derive("extraHit", "hit", .35), set("extraTargets", 3)),
      ], { example: [0,0,0,0,1,0], manaFormula: power(45, .12) }),

    spell("cleave-splash", "Рассекающий удар", "active", 1, 8,
      { hit: 118292.910, splash: 76890.391, weaponRange: 7.56, angle: 120, mana: 18359.25, cd: .8184 },
      { hit: 158198.951, splash: 102829.318, cd: .7128 }, [
        [damage("Магическая кромка", 1.1, 1.2, "hit", "splash"),
          node("Глубокий разрез", "Усиливает попадание по основной цели", scale("hit", 1.3))],
        [node("Широкая дуга", "Увеличивает дальность от точки попадания оружием и угол сектора", scale("weaponRange", 1.2, 1.4), scale("angle", 1.2, 1.4)),
          node("Полное рассечение", "Доля урона по соседней цели растёт с 65% до 85% в обычной версии", scale("splash", 85/65))],
        [saveMana("Лёгкий взмах"), faster("Быстрая кромка", 19/22)],
      ], [
        node("Великий удар", "Усиливает урон и увеличивает дальность", scale("hit", 1.6), scale("splash", 1.6), scale("weaponRange", 1.2), scale("mana", 1.25), scale("cd", 25/22)),
        node("Лунная волна", "Вместо сектора поражает цели по линии", scale("weaponRange", 21/7.56), set("width", 4.4), set("angle", null), scale("hit", .9), scale("splash", .9/.65), scale("mana", 1.25), scale("cd", 25/22)),
        node("Жатва", "Каждый третий удар наносит двойной урон. Счётчик по нескольким целям требует проверки.", scale("splash", 85/65), scale("mana", 1.1), set("nth", 3), set("nthBonus", 100)),
      ], { example: [0,0,2,0,0,0], manaFormula: mp(30, .01), damageType: "physical" }),

    spell("magic-missile", "Магическая стрела", "active", 1, 4,
      { hit: 2997785.020, range: 10, stun: .5, stunElite: .24, stunBoss: .1, mana: 72517.814, cd: .6984 },
      { hit: 4968726.937/1.1, cd: .5832 }, [
        [damage("Плотный снаряд", 1.1, 1.2, "hit"),
          node("Магический удар", "Бонус урона по оглушённой основной цели", set("stunnedBonus", 25))],
        [node("Сотрясение", "Продлевает оглушение и повышает получаемый целью урон", scale("stun", 1.1, 1.2), scale("stunElite", 1.1, 1.2), scale("stunBoss", 1.1, 1.2), set("vuln", 7, 14), set("extraVulnTime", 1, 1)),
          node("Критическое ошеломление", "Критический удар продлевает оглушение на 50%", set("critStunBonus", 50))],
        [saveMana("Дешёвая стрела"), faster("Быстрая стрела", 8/9)],
      ], [
        node("Залп", "Две дополнительные стрелы по ближайшим к основной цели врагам", scale("mana", 1.25), scale("cd", 7/6), set("extraTargets", 2), set("extraRange", 10), derive("extraHit", "hit", .45)),
        node("Тяжёлая стрела", "Усиливает урон и удваивает оглушение", scale("hit", 1.8), scale("stun", 2), scale("stunElite", 2), scale("stunBoss", 2), scale("mana", 1.25), scale("cd", 7/6)),
        node("Рикошет", "Поражает ещё одну цель", scale("mana", 1.2), scale("cd", 10/9), set("extraTargets", 1), set("extraRange", 4), derive("extraHit", "hit", .7)),
      ], { example: [1,0,0,0,0,0], manaFormula: power(25, .09) }),

    spell("aura-of-power", "Аура силы", "aura", 5, 4,
      { ...aura, reserve: 25, physicalBonus: 9.5, magicBonus: 9.5 },
      { physicalBonus: 17.5, magicBonus: 17.5 }, [
        [node("Великая сила", "Усиливает физический и магический урон за ранг", add("physicalBonus", 1.5, 3), add("magicBonus", 1.5, 3)),
          node("Превосходство", "Дополнительно усиливает общий бонус", scale("physicalBonus", 1.15), scale("magicBonus", 1.15))],
        [saveReserve("Экономная сила"), reserve("Управляемая мощь", 3)],
        [node("Личная мощь", "Личный бонус владельца к обоим типам урона", add("personalBonus", 2, 4)),
          node("Источник силы", "Дополнительный личный бонус владельца", add("personalBonus", 4))],
      ], [
        node("Хор магов", "Усиливает магический урон ценой физического", scale("physicalBonus", .5), scale("magicBonus", 1.6)),
        node("Боевой хор", "Усиливает физический урон ценой магического", scale("physicalBonus", 1.6), scale("magicBonus", .5)),
        node("Охотники на боссов", "Бонус против босса показан отдельно. Его сочетание с общим бонусом требует проверки.", derive("bossBonus", "physicalBonus", 1.8), scale("physicalBonus", .7), scale("magicBonus", .7), add("reserve", 5)),
      ], { example: [1,0,0,0,0,0], next: { physicalBonus: 10, magicBonus: 10 } }),

    spell("minor-heal", "Малое исцеление", "active", 1, 12,
      { healMin: 83557.774, healMax: 286387.531, mana: 45878.125, cd: 2.136 },
      { healMin: 98635.868, healMax: 338066.484, cd: 1.944 }, [
        [node("Сильное исцеление", "Усиливает потенциал мгновенного и постепенного лечения", scale("healMin", 1.1, 1.2), scale("healMax", 1.1, 1.2)),
          node("Экстренное исцеление", "Усиливает лечение на 35% при низком здоровье. Порог 35% HP.", scale("healMax", 1.35), set("lowHp", 35))],
        [node("Последующий уход", "Добавляет лечение на 3 с с потенциалом 24% / 48% от потенциала мгновенного лечения", derive("hotMin", "healMin", .24, .48), derive("hotMax", "healMax", .24, .48), set("hotDuration", 3, 3)),
          node("Чистое восстановление", "После исцеления усиливает регенерацию HP", set("hpRegen", 20), set("hpRegenDuration", 4))],
        [saveMana("Экономное исцеление"), faster("Быстрое исцеление", 53/60)],
      ], [
        node("Быстрая помощь", "Потенциал лечения −20%", scale("healMin", .8), scale("healMax", .8), scale("hotMin", .8), scale("hotMax", .8), scale("mana", .75), scale("cd", 17/30)),
        node("Большое исцеление", "Усиливает лечение, особенно при низком HP", scale("healMin", 147086.761/98635.868), scale("healMax", 647496.748/338066.484), scale("hotMin", 70601.645/47345.217), scale("hotMax", 310798.439/162271.912), scale("mana", 1.3), scale("cd", 7/6)),
        node("Регенерация тканей", "Часть лечения переносится в периодический эффект на 5 с. Обновление тиков при повторном применении требует проверки.",
          {key:"hotMin",from:"healMin",method:"addDerived",values:[68650.564/98635.868]}, {key:"hotMax",from:"healMax",method:"addDerived",values:[.696]}, set("evolutionHotDuration", 5), scale("healMin", .7), scale("healMax", .7), scale("mana", 1.15), scale("cd", 31/30)),
      ], { example: [0,0,2,1,0,0], next: { healMin: 85442.535, healMax: 292847.400, cd: 2.112 },
        manaFormula: mp(55, .025), healCap: 98516.522, notes: ["Фактическое мгновенное лечение ограничено недостающим HP. Потенциал тиков зависит от запаса здоровья во время действия."] }),

    spell("aura-of-protection", "Аура защиты", "aura", 5, 6,
      { ...aura, reserve: 25, reduction: 10 }, { reduction: 15.6 }, [
        [node("Великая защита", "+1 п.п. прямого снижения входящего урона за ранг", add("reduction", 1, 2)),
          node("Оплот", "Усиливает прямое снижение урона", scale("reduction", 1.15))],
        [saveReserve("Экономная защита"), reserve("Управляемый барьер", 3)],
        [node("Укреплённые союзники", "+5% защиты и сопротивления магии за ранг", add("defense", 5, 10), add("mres", 5, 10)),
          node("Непоколебимость", "Повышает критическую стойкость", set("critResistance", 10))],
      ], [
        node("Хор брони", "Часть прямого снижения урона заменяет усилением защиты и MRES", scale("reduction", .75), scale("defense", 1.25), scale("mres", 1.25), add("defense", 25), add("mres", 25)),
        node("Святилище", "Часть прямого снижения урона заменяет восстановлением маны", scale("reduction", .8), set("manaRegen", 30)),
        node("Последний рубеж", "Усиление при низком HP. Порог и величина усиления в предпросмотре отсутствуют.", add("reserve", 5)),
      ], { example: [0,0,0,0,1,0], next: { reduction: 10.4 } }),

    spell("chain-lightning", "Цепная молния", "active", 2, 4,
      { hit: 2939004.922, chainHit: 2939004.922, range: 10, targets: 5, retention: 85, jumpRange: 4, mana: 145040.627, cd: 1.552 },
      { hit: 4871300.918/1.1, chainHit: 4871300.918/1.1, cd: 1.296 }, [
        [damage("Высокое напряжение", 1.1, 1.2, "hit", "chainHit"),
          node("Перегрузка", "Усиливает первую цель на 35%. Урон последующих целей до затухания снижается на 10%.", scale("hit", 1.35), scale("chainHit", .9))],
        [node("Длинная цепь", "Добавляет одну цель за ранг", add("targets", 1, 2)),
          node("Сверхпроводимость", "Скачок сохраняет больше урона", add("retention", 7))],
        [saveMana("Экономный разряд"), faster("Быстрый разряд", .9)],
      ], [
        node("Гроза", "Удлиняет цепь и повышает сохранение урона", add("targets", 5), add("retention", 5), scale("mana", 1.25), scale("cd", 1.15)),
        node("Разветвление", "Дополнительно поражает до шести целей около первой", set("extraTargets", 6), set("extraRange", 8), derive("extraHit", "chainHit", 3099918.766/4871300.918), scale("mana", 1.25), scale("cd", 1.125)),
        node("Проводник босса", "Два дополнительных попадания по одиночной цели", set("repeats", 2), set("repeatDelay", .3), derive("extraHit", "hit", 1992804.921/4871300.918), scale("mana", 1.25), scale("cd", 1.15)),
      ], { example: [1,0,0,0,0,0], next: { hit: 3335305.133/1.1, chainHit: 3335305.133/1.1, cd: 1.536 }, manaFormula: power(55, .18) }),

    spell("blink-strike", "Пространственный удар", "active", 2, 7,
      { hit: 6629279.826, range: 10, radius: 2, targets: 1, mana: 145030.627, cd: 1.88 },
      { hit: 10034319.010/1.1, cd: 1.62 }, [
        [damage("Магическая засада", 1.1, 1.2, "hit"),
          node("Дальний прыжок", "Урон выше на 30% при прыжке дальше 3 ед.", set("longBonus", 30), set("longRange", 3))],
        [node("Фазовая защита", "Снижает входящий урон после прыжка", set("reduction", 8, 16), set("guardDuration", 1, 1)),
          node("Безопасное прибытие", "Продлевает защиту до 2 с", add("guardDuration", 1))],
        [saveMana("Экономный перенос"), faster("Быстрый перенос", .88)],
      ], [
        node("Цепной переход", "Последовательно переносит героя к трём целям", scale("hit", .8), set("targets", 3), set("repeatDelay", .18), scale("mana", 1.25), scale("cd", 1.15)),
        node("Убийственный прыжок", "Двойной урон одной цели. Урон по области убран.", scale("hit", 2), set("radius", null), scale("mana", 1.25), scale("cd", 1.15)),
        node("Возврат", "Возвращает героя в исходную точку и защищает до возвращения", set("returnDelay", 1.2), set("returnReduction", 20), scale("mana", 1.25), scale("cd", 1.15)),
      ], { example: [1,0,0,0,0,0], next: { hit: 7503139.440/1.1, cd: 1.86 }, manaFormula: power(45, .18) }),

    spell("frozen-orb", "Ледяная сфера", "active", 2, 4,
      { hit: 607394.351, range: 10, volleys: 8, interval: .5, targets: 3, lastTargets: 3, searchRadius: 7, mana: 145055.627, cd: 2.716 },
      { hit: 1006735.523/1.1, cd: 2.268 }, [
        [damage("Острый лёд", 1.1, 1.2, "hit"),
          node("Пробивающие осколки", "Пробивает ещё одну цель на 60% урона осколка", derive("pierceHit", "hit", .6), set("pierceTargets", 1), set("pierceRange", 5), set("pierceWidth", 1.4))],
        [node("Долгое ядро", "Добавляет по одному выпуску осколков за ранг", add("volleys", 1, 2)),
          node("Последний раскол", "Последний выпуск поражает до восьми целей", set("lastTargets", 8))],
        [saveMana("Устойчивая орбита"), faster("Быстрый повтор", 31/35)],
      ], [
        node("Ледяное ядро", "Замедляет сферу и добавляет четыре выпуска. Скорость сферы в таблице не указана.", add("volleys", 4), scale("mana", 1.25)),
        node("Взрывная сфера", "Осколки взрываются в радиусе 2,4 ед.", derive("splash", "hit", .4), scale("hit", .9), set("splashRadius", 2.4), scale("mana", 1.25)),
        node("Самонаведение", "Поиск вокруг живой исходной цели. После её гибели используется радиус поиска сферы.", set("trackingRadius", 36), scale("mana", 1.25)),
      ], { example: [1,0,0,0,0,0], next: { hit: 689296.394/1.1, cd: 2.688 }, manaFormula: power(70, .18) }),

    spell("aura-of-haste", "Аура ускорения", "aura", 4, 6,
      { ...aura, attackSpeed: 10.5, activeCdr: 5.5 },
      { attackSpeed: 17.5, activeCdr: 9.7 }, [
        [node("Быстрый ритм", "Усиливает обычные атаки и сокращение КД активных заклинаний", add("attackSpeed", 1.5, 3), add("activeCdr", .5, 1)),
          node("Идеальный ритм", "Умножает оба бонуса на 1,15", scale("attackSpeed", 1.15), scale("activeCdr", 1.15))],
        [saveReserve("Экономное ускорение"), reserve("Лёгкое присутствие", 2)],
        [node("Быстрые союзники", "Повышает скорость движения", add("movement", 3, 6)),
          node("Инерция", "Дополнительно повышает скорость движения", add("movement", 5))],
      ], [
        node("Аура неистовства", "Специализация на обычных атаках", scale("attackSpeed", 1.7), scale("activeCdr", .5), add("reserve", 5)),
        node("Магический темп", "Специализация на сокращении КД активной магии", scale("attackSpeed", .5), scale("activeCdr", 1.7), add("reserve", 5)),
        node("Аура стремительности", "Добавляет скорость передвижения", scale("attackSpeed", .75), scale("activeCdr", .75), add("movement", 20)),
      ], { example: [1,0,0,0,0,0], next: { attackSpeed: 11, activeCdr: 5.8 },
        notes: ["Складывается с фокусированием в пределах общего лимита 60%. Внутренние перезарядки пассивных навыков не сокращает."] }),
    spell("magic-shield","Магический щит","active",2,11,
      {shield:2156442.986,duration:8,mana:45903.125,cd:5.4},{shield:2604319.606,cd:4.86},[
        [node("Укреплённый щит","Усиливает и продлевает щит",scale("shield",1.1,1.2),add("duration",1,2)),node("Магическая крепость","Усиливает щит, ограничивает движение",scale("shield",1.25))],
        [node("Стабильный барьер","Продлевает щит",add("duration",1,2)),node("Последний слой","Снижает урон после разрушения щита",set("reduction",20),set("guardDuration",.4))],
        [saveMana("Экономный барьер"),faster("Быстрый барьер",.9)],
      ],[
        node("Крепость","Больше поглощения",scale("shield",1.5),scale("mana",1.2),scale("cd",31/30)),
        node("Возмездие","Взрыв щита",scale("shield",.8),scale("mana",1.15),set("extraHit",7380758.967),set("splashRadius",2.5)),
        node("Регенерирующий щит","Восстанавливает здоровье",scale("shield",.75),scale("mana",1.2),set("healPercent",12),set("healDuration",6)),
      ],{example:[0,0,2,0,0,0],next:{shield:2206207.055,cd:5.34},manaFormula:mp(80,.025)}),

    spell("blade-storm","Вихрь клинков","active",2,3,
      {hit:6099.924,duration:4,interval:.5,ticks:8,radius:8,mana:55082.75,cd:4.704},{hit:9491.937,cd:3.888},[
        [damage("Острая кромка",1.08,1.16,"hit"),node("Нарастающий вихрь","После 2 с урон увеличивается на 20%",set("lateBonus",20),set("delay",2))],
        [node("Широкое вращение","Увеличивает радиус",scale("radius",1.15,1.3)),node("Неумолимый вихрь","Убирает штраф передвижения и замедляет врагов",set("slow",40),set("slowBoss",15))],
        [saveMana("Экономное вращение"),faster("Быстрое восстановление",2/3)],
      ],[
        node("Джаггернаут","Дольше вращается",set("duration",6),set("ticks",12),scale("hit",.9),scale("mana",1.25)),
        node("Режущий вихрь","Больше радиус и урон",scale("radius",1.5),scale("hit",1.1),scale("cd",11/12),scale("mana",1.25)),
        node("Стремительный вихрь","Чаще наносит урон",set("duration",2.5),set("interval",.25),set("ticks",10),scale("hit",.75),scale("cd",2/3),scale("mana",1.25)),
      ],{next:{hit:6299.454,cd:4.656},manaFormula:mp(95,.03),damageType:"physical"}),

    spell("orbital-magic","Орбитальные сферы","active",2,2,
      {hit:660677.668,duration:12,interval:.75,orbitX:276,orbitY:115.92,contact:48,orbs:3,mana:241742.712,cd:7.128},{hit:1062829.291,cd:5.832},[
        [node("Дополнительная сфера","Добавляет сферу за ранг",add("orbs",1,2)),node("Плотное построение","Увеличивает орбиту и радиус контакта",scale("orbitX",1.25),scale("orbitY",1.25),scale("contact",1.2))],
        [damage("Заряженная сфера",1.1,1.2,"hit"),node("Четвёртый удар","Каждое четвёртое попадание усиливается",set("nth",4),set("nthBonus",40))],
        [saveMana("Устойчивая орбита"),faster("Быстрый призыв",8/9)],
      ],[
        node("Рой","Шесть более слабых сфер",add("orbs",3),set("interval",.5),scale("orbitX",.85),scale("orbitY",.85),scale("hit",.6),scale("mana",1.25),scale("cd",37/36)),
        node("Спутники","Выпускает снаряды, до двух по цели за залп",scale("contact",.8),set("extraHit",1476151.793),set("searchRadius",12),set("extraInterval",1.5),set("extraTargets",2),scale("mana",1.25),scale("cd",37/36)),
        node("Защитная орбита","Снижает входящий урон, пока активна",scale("hit",.87),set("reduction",20),scale("mana",1.25),scale("cd",37/36)),
      ],{next:{hit:683019.424,cd:7.056},manaFormula:power(100,.30)}),

    spell("arcane-beam","Магический луч","active",3,8,
      {hit:772652.425,chainHit:772652.425,duration:3,interval:.25,ticks:12,range:8,width:1.6,beams:1,mana:217508.441,cd:1.674},
      {hit:1115970.756/1.08,chainHit:1115970.756/1.08,cd:1.458},[
        [damage("Сфокусированная энергия",1.08,1.16,"hit","chainHit"),node("Фокусирующая линза","Усиливает первую цель и ослабляет следующие",scale("hit",1.35),scale("chainHit",.85))],
        [node("Широкий луч","Увеличивает ширину",scale("width",1.35,1.7)),node("Прерыватель","Первое попадание оглушает",set("stun",.4),set("stunElite",.2),set("stunBoss",.08))],
        [saveMana("Стабильный поток"),faster("Твёрдая рука",8/9)],
      ],[
        node("Режущий луч","Усиленный луч по одной цели",scale("hit",1.7),set("chainHit",null),set("targets",1),scale("mana",1.2),scale("cd",52/45)),
        node("Призма","Разделяет луч на три",scale("hit",.8),scale("chainHit",.8),set("beams",3),scale("mana",1.25),scale("cd",52/45)),
        node("Непрерывный поток","Луч действует дольше",scale("hit",.9),scale("chainHit",.9),add("duration",2),add("ticks",8),scale("mana",1.5),scale("cd",52/45)),
      ],{example:[1,0,1,0,0,0],next:{hit:857923.464/1.08,chainHit:857923.464/1.08,cd:1.656},manaFormula:power(30,.27)}),

    spell("blizzard","Метель","active",3,2,
      {hit:422099.621,range:10,radius:5.5,duration:6,interval:1,slow:20,ticks:6,mana:217563.441,cd:3.564},{hit:679029.825,cd:2.916},[
        [damage("Кусачий мороз",1.08,1.16,"hit"),node("Глубокий холод","Каждый третий тик сильнее",set("nth",3),set("nthBonus",25))],
        [node("Долгая зима","Увеличивает длительность и число тиков",add("duration",1,2),add("ticks",1,2)),node("Белая мгла","Снижает урон врагов",set("enemyReduction",15),set("enemyReductionBoss",7.5),set("effectDuration",1.2))],
        [saveMana("Спокойное сотворение"),faster("Короткий цикл холода",.9)],
      ],[
        node("Ледниковая буря","Дольше держится, сильнее замедляет",add("duration",4),set("interval",.8),add("ticks",6),scale("hit",.8),set("slow",35),scale("cd",103/90),scale("mana",1.25)),
        node("Град","Меньшая длительность, более частые тики",add("duration",-2),set("interval",.5),add("ticks",2),scale("hit",.8),scale("cd",8/9),scale("mana",1.25)),
        node("Ледяная тюрьма","Первое попадание замораживает",set("freeze",2),set("freezeElite",1),set("freezeBoss",.4),scale("cd",103/90),scale("mana",1.25)),
      ],{next:{hit:436373.521,cd:3.528},manaFormula:power(85,.27)}),

    spell("berserk","Берсерк","active",3,2,
      {duration:9,shieldBonus:33.474,manaBurn:1.211,movement:28.84,attackSpeed:9.27,magicReduction:27.81,mana:45883.125,cd:6.336},
      {shieldBonus:132,manaBurn:5,movement:43.96,attackSpeed:14.13,magicReduction:42.39,cd:5.184},[
        [node("Сокрушение чар","Повышает урон обычных атак по щиту",add("shieldBonus",18,36)),node("Разрыв чар","Обычная атака снимает Отражение, если разрушает щит")],
        [node("Долгий раж","Продлевает эффект",add("duration",1,2)),node("Неудержимость","Игнорирует замедление передвижения")],
        [saveMana("Экономный раж"),faster("Быстрый раж",.875)],
      ],[
        node("Сокрушитель чар","Сильнее против щитов, слабее ускорение",scale("shieldBonus",1.25),scale("attackSpeed",.5),scale("movement",.5),scale("mana",1.2),scale("cd",17/16)),
        node("Кровавый раж","Больше скорость атак, меньше магическая защита",scale("attackSpeed",1.8),scale("magicReduction",.5),scale("mana",1.2),scale("cd",17/16)),
        node("Неутомимый преследователь","Дольше действует и ускоряет движение",add("duration",3),scale("movement",1.4),scale("shieldBonus",.6),scale("mana",1.2),scale("cd",9/8)),
      ],{next:{shieldBonus:38.947,manaBurn:1.421,movement:29.68,attackSpeed:9.54,magicReduction:28.62,cd:6.272},manaFormula:mp(60,.025),
        notes:["Сжигание указано в процентах от максимальной маны цели. Половина сожжённой маны превращается в урон."]}),

    spell("emergency-barrier","Аварийный барьер","passive",3,10,
      {threshold:35,shield:3158231.005,duration:6,icd:22.75},{shield:3904269.825,icd:20.25},[
        [node("Прочный барьер","Усиливает щит за ранг",scale("shield",1.1,1.2)),node("Последний шанс","Усиливает щит, если после удара осталось менее 20% HP",set("lowThreshold",20),set("conditionalBonus",25))],
        [node("Аварийная регенерация","Повышает регенерацию под щитом",set("regen",25,50)),node("Спасение","Разрушение щита уроном восстанавливает 3% максимального HP",set("healPercent",3))],
        [node("Быстрая автоматика","Сокращает внутреннюю перезарядку",scale("icd",.92,.84)),node("Раннее предупреждение","Повышает порог срабатывания",add("threshold",5))],
      ],[
        node("Последний рубеж","Поздний, более прочный щит",add("threshold",-10),scale("shield",1.8),scale("icd",1.4)),
        node("Быстрая тревога","Ранний, более частый щит",add("threshold",10),scale("shield",.65),scale("icd",.6)),
        node("Мана-сигнал","Тратит ману на усиление щита. База расхода в карточке не указана.",set("manaSpend",15),set("conditionalBonus",40)),
      ],{example:[0,0,2,0,0,0],next:{shield:3232834.887,icd:22.5}}),

    spell("doom","Рок","active",3,7,
      {hit:9011175.272,splash:6307822.690,range:10,splashRadius:3.2,delay:4,mana:145035.627,cd:3.008},{hit:12399675.064,splash:8679772.545,cd:2.592},[
        [damage("Тёмный приговор",1.12,1.24,"hit","splash"),node("Осуждение","Бонус против элит и боссов",set("bossBonus",30))],
        [node("Быстрый рок","Уменьшает задержку",add("delay",-.4,-.8)),node("Точный момент","Больше урона при здоровье цели ниже 40%",set("lowThreshold",40),set("conditionalBonus",25))],
        [saveMana("Дешёвая метка"),faster("Тёмный цикл",.9)],
      ],[
        node("Казнь","Усиливает урон по цели с низким HP",set("execThreshold",30),set("execBonus",80),scale("mana",1.25),scale("cd",17/16)),
        node("Неизбежность","Добавляет периодический урон на 5 с",derive("dotHit","hit",.2),set("dotDuration",5),scale("mana",1.25),scale("cd",17/16)),
        node("Заразный рок","Передаёт эффект соседним целям",set("extraTargets",3),set("searchRadius",3),derive("extraHit","hit",.7),set("repeatDelay",2),scale("mana",1.25),scale("cd",17/16)),
      ],{example:[0,0,1,0,0,0],next:{hit:9271829.102,splash:6490280.372,cd:2.976},manaFormula:power(50,.18)}),

    spell("reflection","Отражение","active",3,12,
      {reflect:48.25,cap:4462335.419,extraHit:5893968.242,pool:10040254.693,duration:6,reduction:25,mana:45878.125,cd:3.916},
      {reflect:54.25,cap:5364468.211,extraHit:7085528.608,pool:15691069.518/1.3,cd:3.564},[
        [node("Острое зеркало","Повышает долю отражения, дополнительный урон и запас",add("reflect",5,10),scale("extraHit",1.12,1.24),scale("pool",1.12,1.24)),
          node("Идеальная поверхность","Повышает лимит и запас отражения",scale("cap",1.3),scale("pool",1.25))],
        [node("Долгое отражение","Продлевает эффект и увеличивает запас",add("duration",1,2),scale("pool",1.15,1.3)),node("Ответная волна","Замедляет атакующего",set("slow",20),set("slowBoss",5),set("effectDuration",1))],
        [saveMana("Экономное зеркало"),faster("Быстрое зеркало",.9)],
      ],[
        node("Идеальное отражение","Сильнее отражает, действует меньше",scale("reflect",1.6),scale("cap",1.5),scale("extraHit",1.5),scale("pool",1.5),scale("duration",.5),set("reduction",18),scale("mana",1.2),scale("cd",12/11)),
        node("Расколотое зеркало","Сильнее дополнительный урон и запас",scale("reflect",.85),scale("extraHit",1.5),scale("pool",1.5),scale("mana",1.2),scale("cd",23/22)),
        node("Защитное зеркало","Сильнее снижает входящий урон",scale("reflect",.6),set("reduction",50),scale("mana",1.2),scale("cd",12/11)),
      ],{example:[0,0,2,1,0,0],next:{reflect:49,cap:4575102.018,extraHit:6042913.287,pool:13382173.403/1.3,cd:3.872},manaFormula:mp(55,.025),
        notes:["Срабатывает при уклонении или попадании по щиту. Для дополнительного урона использовано значение таблицы предпросмотра."]}),

    spell("aura-of-weakness","Аура слабости","aura",3,3,
      {...aura,enemyReduction:8.8,enemyReductionBoss:4.4},{enemyReduction:15.6,enemyReductionBoss:7.8},[
        [node("Глубокая слабость","Усиливает снижение урона врагов",add("enemyReduction",1,2),add("enemyReductionBoss",.5,1)),node("Подавляющее присутствие","Усиливает эффект на 15%",scale("enemyReduction",1.15),scale("enemyReductionBoss",1.15))],
        [saveReserve("Экономная слабость"),reserve("Тонкая пелена",2)],
        [node("Сдерживание босса","Добавляет боссам долю обычной слабости",{key:"enemyReductionBoss",from:"enemyReduction",method:"addDerived",values:[.1,.2]}),
          node("Слом тирана","Добавляет ещё 15% от обычной слабости",{key:"enemyReductionBoss",from:"enemyReduction",method:"addDerived",values:[.15]})],
      ],[
        node("Малодушие","Сильнее снижает урон",scale("enemyReduction",1.4),scale("enemyReductionBoss",1.4),add("reserve",10)),
        node("Подавление босса","Усиливает эффект против боссов",scale("enemyReduction",.7),scale("enemyReductionBoss",2),add("reserve",5)),
        node("Сокрушительная слабость","Ослабляет критические удары врагов. Величина в карточке не указана.",add("reserve",5)),
      ],{next:{enemyReduction:9.2,enemyReductionBoss:4.6}}),

    spell("mana-overflow","Переполнение маны","passive",3,12,
      {maxBonus:18.6,highBonus:14.88},{maxBonus:23.4,highBonus:18.72},[
        [node("Высокая волна","Усиливает бонус урона",add("maxBonus",3,6),add("highBonus",2.4,4.8)),node("Полный резерв","Усиливает бонус при высоком запасе маны",add("maxBonus",8),add("highBonus",6.4),set("manaThreshold",80))],
        [node("Глубокий источник","Увеличивает запас маны",set("manaPoolBonus",5,10)),node("Ровный поток","Повышает регенерацию маны при запасе от 50%",set("manaRegen",20),set("regenThreshold",50))],
        [node("Остаточная сила","Сохраняет долю максимального бонуса",set("floorPercent",10,20)),node("Неугасающий поток","Поднимает нижний предел бонуса",set("floorPercent",35))],
      ],[
        node("Высокая волна","Сильнее при высоком запасе маны",scale("maxBonus",1.5),scale("highBonus",1.5),set("manaThreshold",70)),
        node("Ровное течение","Фиксированный бонус урона",derive("constantBonus","maxBonus",.75),set("maxBonus",null),set("highBonus",null)),
        node("Мана-печь","Бонус растёт по мере расхода маны",scale("maxBonus",1.2),scale("highBonus",.3)),
      ],{example:[0,0,2,1,0,0],next:{maxBonus:19.2,highBonus:15.36},notes:["В карточках указаны контрольные значения. Форма кривой между ними не задана."]}),
    spell("implosion","Схлопывание","active",4,7,
      {hit:5149243.013,range:10,radius:4,mana:193404.17,cd:3.76},{hit:7794081.469/1.1,cd:3.24},[
        [damage("Сжатие",1.1,1.2,"hit"),node("Плотный центр","Усиливает урон в центре области",set("centerRadius",2),set("centerBonus",30))],
        [node("Широкое поле","Расширяет область",scale("radius",1.2,1.4)),node("Гравитационная слабость","Замедляет перемещённых врагов",set("slow",40),set("slowBoss",10),set("effectDuration",2))],
        [saveMana("Экономное схлопывание"),faster("Короткий цикл",.88)],
      ],[
        node("Сингулярность","Дополнительные тики в течение 3 с",derive("dotHit","hit",.3),set("dotDuration",3),scale("mana",1.25),scale("cd",1.05)),
        node("Жестокое схлопывание","Больше урон, меньше радиус",scale("hit",1.75),scale("radius",.8),scale("mana",1.25),scale("cd",1.05)),
        node("Отскок","Повторный эффект и уязвимость. Урон повторного попадания не указан.",scale("hit",1.15),set("stun",.7),set("stunElite",.35),set("stunBoss",.1),set("repeatDelay",.6),set("vuln",15),set("vulnBoss",6),set("vulnDuration",3),scale("mana",1.25),scale("cd",1.05)),
      ],{example:[1,0,0,0,0,0],next:{hit:5828006.864/1.1,cd:3.72},manaFormula:power(90,.24)}),

    spell("aura-of-slowness","Аура замедления","aura",3,6,
      {...aura,slow:12.5,actionSlow:10,slowBoss:5,actionSlowBoss:4},{slow:19.5,actionSlow:15.6,slowBoss:7.8,actionSlowBoss:6.24},[
        [node("Тяжёлый воздух","Сильнее замедляет движение и действия",add("slow",1.5,3),add("actionSlow",1,2),add("slowBoss",.6,1.2),add("actionSlowBoss",.4,.8)),
          node("Подавление","Усиливает замедление на 15%",...["slow","actionSlow","slowBoss","actionSlowBoss"].map(key=>scale(key,1.15)))],
        [saveReserve("Экономное замедление"),reserve("Лёгкое бремя",2)],
        [node("Тяжесть для босса","Добавляет боссам долю обычного замедления",{key:"slowBoss",from:"slow",method:"addDerived",values:[.1,.2]},
          {key:"actionSlowBoss",from:"actionSlow",method:"addDerived",values:[.1,.2]}),
          node("Древний груз","Усиливает замедление боссов",scale("slowBoss",1.25),scale("actionSlowBoss",1.25))],
      ],[
        node("Вязкое пространство","Сильнее замедляет движение",scale("slow",1.8),scale("slowBoss",1.8),scale("actionSlow",.6),scale("actionSlowBoss",.6),add("reserve",5)),
        node("Тусклое время","Сильнее замедляет действия",scale("slow",.6),scale("slowBoss",.6),scale("actionSlow",1.6),scale("actionSlowBoss",1.6),add("reserve",5)),
        node("Гнетущая аура","Замедляет снаряды. Величина для снарядов не указана.",...["slow","actionSlow","slowBoss","actionSlowBoss"].map(key=>scale(key,.85)),add("reserve",5)),
      ],{example:[0,0,0,0,1,0],next:{slow:13,actionSlow:10.4,slowBoss:5.2,actionSlowBoss:4.16}}),

    spell("echo-stomp","Эхо топота","active",4,8,
      {hit:2869851.865,delay:.8,radius:8,stun:1.2,stunElite:.6,stunBoss:.25,mana:193389.17,cd:2.976},{hit:3837994.663,cd:2.592},[
        [damage("Тяжёлый удар",1.1,1.2,"hit"),node("Повторная волна","Вторая волна наносит 30% урона",derive("extraHit","hit",.3),set("repeatDelay",.6))],
        [node("Долгое эхо","Продлевает оглушение",...["stun","stunElite","stunBoss"].map(key=>scale(key,1.3,1.6))),node("Глубокая дрожь","Замедляет после оглушения",set("slow",50),set("slowBoss",15),set("effectDuration",2))],
        [saveMana("Экономный удар"),node("Быстрый ритм","Сокращает задержку удара",add("delay",-.25))],
      ],[
        node("Эхо","Добавляет вторую оглушающую волну",derive("evoExtraHit","hit",.5),set("evoRepeatDelay",.7),scale("cd",1.15),scale("mana",1.25)),
        node("Боевой ритм","Ускоряет и усиливает первый удар",add("delay",-.45),scale("hit",1.25),scale("stun",7/6),scale("mana",1.25)),
        node("Сейсмический удар","Увеличивает урон и радиус, убирает оглушение",scale("radius",1.25),scale("hit",1.7),set("stun",null),set("stunElite",null),set("stunBoss",null),scale("cd",1.125),scale("mana",1.25)),
      ],{example:[0,0,2,0,0,0],next:{hit:2950530.431,cd:2.944},manaFormula:power(75,.24)}),

    spell("meteor","Метеор","active",4,12,
      {hit:7858624.322,delay:1.2,range:10,radius:3,impacts:1,mana:241752.712,cd:3.56},{hit:9447371.478,cd:3.24},[
        [damage("Плотное ядро",1.1,1.2,"hit"),node("Катаклизм","Больше урона, дольше ожидание",scale("hit",1.35),add("delay",.5))],
        [node("Быстрое падение","Сокращает задержку",add("delay",-.15,-.3)),node("Гравитационное предупреждение","Замедляет до удара",set("slow",50),set("slowBoss",15),set("effectDuration",.6))],
        [saveMana("Экономный спуск"),faster("Повторное использование жара",.88)],
      ],[
        node("Комета","Сильный удар в меньшей области",scale("hit",2.4),scale("radius",.65),scale("mana",1.25),scale("cd",1.15)),
        node("Метеоритный дождь","Три удара с интервалом 1 с",scale("hit",.6),set("impacts",3),set("interval",1),scale("mana",1.25),scale("cd",1.15)),
        node("Кратер","Добавляет периодический урон",derive("dotHit","hit",.15),set("dotDuration",5),scale("mana",1.25),scale("cd",1.15)),
      ],{example:[0,0,2,1,0,0],next:{hit:8057217.717,cd:3.52},manaFormula:power(110,.30)}),

    spell("curse","Проклятие","active",4,7,
      {vuln:37.4,duration:8,range:10,radius:6,transferRange:6,initialShare:70,transferShare:70,extraTargets:2,mana:40,cd:3.008},{vuln:42.6,cd:2.592},[
        [node("Жестокая метка","Усиливает уязвимость",add("vuln",6,12)),node("Осуждение сильных","Эффект на элитах и боссах сильнее на 20%",set("bossBonus",20))],
        [node("Долгое проклятие","Увеличивает длительность и начальный радиус",add("duration",3,6),scale("radius",1.15,1.3)),node("Незаживающий след","Оставляет уязвимость после окончания",set("lateVuln",8),set("effectDuration",2))],
        [saveMana("Дешёвое проклятие"),faster("Быстрая метка",.875)],
      ],[
        node("Проклятие разрушения","Сильнее эффект, меньше длительность",scale("vuln",1.5),scale("duration",.85),scale("mana",1.25)),
        node("Заразное проклятие","Передаётся четырём целям в полную силу",set("extraTargets",4),set("transferShare",100),scale("mana",1.25),scale("cd",1.15)),
        node("Метка босса","Обычный эффект слабее, на боссе сильнее",derive("vulnBoss","vuln",1.5),scale("vuln",.8),scale("duration",1.25),scale("mana",1.2),scale("cd",1.15)),
      ],{example:[1,0,0,0,0,0],next:{vuln:37.8,cd:2.976},notes:["Действует сильнейшее проклятие. Слабое его не обновляет. С Аурой уязвимости не складывается."]}),

    spell("aura-of-frailty","Аура уязвимости","aura",5,4,
      {radius:36,reserve:25,vuln:9.5,vulnElite:9.5,vulnBoss:9.5},{vuln:17.5,vulnElite:17.5,vulnBoss:17.5},[
        [node("Глубокая уязвимость","Повышает входящий урон по врагам",...["vuln","vulnElite","vulnBoss"].map(key=>add(key,1.5,3))),
          node("Открытая рана","Усиливает эффект на 15%",...["vuln","vulnElite","vulnBoss"].map(key=>scale(key,1.15)))],
        [saveReserve("Экономная уязвимость"),reserve("Тонкое проклятие",3)],
        [node("Уязвимость сильных","Усиливает эффект против элит и боссов",scale("vulnElite",1.1,1.2),scale("vulnBoss",1.1,1.2)),
          node("Открытый босс","Усиливает эффект по боссам",scale("vulnBoss",1.15))],
      ],[
        node("Полная уязвимость","Более сильная аура",...["vuln","vulnElite","vulnBoss"].map(key=>scale(key,1.5)),add("reserve",10)),
        node("Уязвимость босса","Специализация против боссов",scale("vuln",.6),scale("vulnElite",.6),scale("vulnBoss",1.8),add("reserve",5)),
        node("Разрушение защиты","Снижает защиту и магическое сопротивление",...["vuln","vulnElite","vulnBoss"].map(key=>scale(key,.8)),add("reserve",5),set("defenseLoss",20),set("resistLoss",20)),
      ],{example:[0,0,0,0,1,0],next:{vuln:10,vulnElite:10,vulnBoss:10},notes:["С Проклятием не складывается."]}),

    spell("time-warp","Искажение времени","active",5,8,
      {duration:9,radius:36,slow:53.5,slowElite:53.5*2/3,slowBoss:53.5/3,enemyReduction:48.15,enemyReductionBoss:16.05,vuln:30,vulnBoss:15,mana:32136.188,cd:5.208},
      {slow:59.5,slowElite:59.5*2/3,slowBoss:59.5/3,enemyReduction:53.55,enemyReductionBoss:17.85,cd:4.536},[
        [node("Тяжёлое время","Усиливает замедление и ослабление врагов",add("slow",8,16),add("slowElite",16/3,32/3),add("slowBoss",8/3,16/3),add("enemyReduction",7.2,14.4),add("enemyReductionBoss",2.4,4.8)),
          node("Временное сопротивление","Замедляет снаряды в радиусе вокруг героя",set("projectileSlow",30))],
        [node("Долгое мгновение","Продлевает эффект и усиливает уязвимость",add("duration",1.5,3),add("vuln",8,16),add("vulnBoss",4,8)),
          node("Остаточное искажение","Дополнительно усиливает уязвимость",add("vuln",12),add("vulnBoss",6))],
        [saveMana("Экономия времени"),faster("Короткий цикл",6/7)],
      ],[
        node("Глубокое искажение","Короче и сильнее замедляет и ослабляет врагов",add("duration",-4),...["slow","slowElite","slowBoss","enemyReduction","enemyReductionBoss"].map(key=>scale(key,1.45)),scale("mana",1.2)),
        node("Долгое искажение","Продлевает действие",add("duration",3),scale("mana",1.2),scale("cd",15/14)),
        node("Наказание временем","Добавляет тики урона",...["slow","slowElite","slowBoss","enemyReduction","enemyReductionBoss"].map(key=>scale(key,.8)),set("dotHit",738075.897),set("dotDuration",6),set("interval",1),scale("mana",1.25),scale("cd",8/7)),
      ],{example:[0,0,2,0,0,0],next:{slow:54,slowElite:36,slowBoss:18,enemyReduction:48.6,enemyReductionBoss:16.2,cd:5.152},manaFormula:mp(60,.0175)}),

    spell("freeze","Заморозка","active",5,8,
      {freeze:2.7625,freezeElite:1.38125,freezeBoss:.5525,vulnDuration:6.63,immunity:1,vuln:100,vulnBoss:50,radius:36,mana:36733.5,cd:4.836},
      {freeze:3.2125,freezeElite:1.60625,freezeBoss:.6425,vulnDuration:7.71,cd:4.212},[
        [node("Глубокий холод","Продлевает заморозку и уязвимость",...["freeze","freezeElite","freezeBoss","vulnDuration"].map(key=>scale(key,1.1,1.2))),
          node("Абсолютная хватка","Продлевает заморозку босса",scale("freezeBoss",1.5))],
        [node("Хрупкий лёд","Усиливает уязвимость",add("vuln",10,20),add("vulnBoss",5,10)),
          node("Осколочное окно","Уязвимость растёт со временем. Точная кривая не указана.",set("lateVuln",20),set("lateVulnBoss",10))],
        [saveMana("Экономный холод"),faster("Резкий мороз",23/26)],
      ],[
        node("Абсолютный ноль","Дольше замораживает",...["freeze","freezeElite","freezeBoss","vulnDuration"].map(key=>scale(key,1.5)),scale("mana",1.25),scale("cd",14/13)),
        node("Мгновенный холод","Более частая короткая заморозка",...["freeze","freezeElite","freezeBoss","vulnDuration"].map(key=>scale(key,.6)),scale("mana",.75),scale("cd",7/13)),
        node("Хрупкая вечность","Усиливает уязвимость",...["freeze","freezeElite","freezeBoss","vulnDuration"].map(key=>scale(key,.8)),add("vuln",40),add("vulnBoss",20),scale("mana",1.15),scale("cd",23/26)),
      ],{example:[2,0,0,0,0,0],next:{freeze:2.8,freezeElite:1.4,freezeBoss:.56,vulnDuration:6.72,cd:4.784},manaFormula:mp(75,.02),
        notes:["В PvP цель обездвижена, но может действовать."]}),

    spell("arcane-echo","Магическое эхо","passive",5,6,
      {chance:10,echoPower:50,delay:.35,icd:1.9},{chance:15.6,icd:1.62},[
        [node("Чистое эхо","Повышает шанс повтора",add("chance",2,4)),node("Быстрый отклик","Сокращает внутреннюю перезарядку",scale("icd",.8))],
        [node("Сильное эхо","Усиливает повтор",add("echoPower",10,20)),node("Полный отклик","Дополнительно усиливает повтор",add("echoPower",20))],
        [node("Близкий отзвук","Сокращает задержку повтора",add("delay",-.1,-.2)),node("Второй отзвук","Добавляет возможность второго повтора",set("echoChance",10),set("echoPower2",30),set("repeatDelay",.4))],
      ],[
        node("Идеальное эхо","Редкий повтор в полную силу",scale("chance",.65),set("echoPower",100),scale("icd",1.5)),
        node("Двойное эхо","Два повтора при срабатывании",set("echoPower",35),set("echoChance",100),set("echoPower2",30),set("repeatDelay",.6),scale("icd",1.25)),
        node("Стабильное эхо","Чаще срабатывает, слабее повтор",scale("chance",1.5),set("echoPower",40),scale("icd",.75)),
      ],{example:[1,0,0,0,0,0],next:{chance:10.4,icd:1.88},notes:["Полный список совместимых заклинаний в карточке не перечислен."]}),

    spell("black-hole","Чёрная дыра","active",5,12,
      {hit:2455820.101,range:10,radius:3.5,pullRadius:4.375,duration:5,interval:1,ticks:5,mana:338414.797,cd:6.408},{hit:2952303.587,cd:5.832},[
        [damage("Тёмное давление",1.08,1.16,"hit"),node("Горизонт событий","Усиливает урон в центральных 30% радиуса",derive("centerRadius","radius",.3),set("centerBonus",25))],
        [node("Широкая гравитация","Увеличивает радиусы области и притяжения",scale("radius",1.15,1.3),scale("pullRadius",1.15,1.3)),
          node("Сокрушительное притяжение","После притяжения замедляет и повышает входящий урон",set("slow",50),set("slowBoss",10),set("effectDuration",1.5),set("vuln",15),set("vulnBoss",6),set("vulnDuration",3))],
        [saveMana("Экономная пустота"),faster("Короткая сингулярность",8/9)],
      ],[
        node("Сверхмассивная","Больше область, дольше действует",scale("radius",1.6),scale("pullRadius",1.6),set("duration",7),set("interval",.7),scale("hit",.7),set("ticks",10),scale("mana",1.25),scale("cd",19/18)),
        node("Пожирающая","Более сильные тики в меньшей области",scale("radius",.75),scale("pullRadius",.75),set("duration",4),scale("hit",1.8),set("ticks",4),scale("mana",1.25),scale("cd",19/18)),
        node("Тюрьма","Сильное замедление внутри области",set("areaSlow",95),set("areaSlowElite",70),set("areaSlowBoss",20),scale("mana",1.25),scale("cd",19/18)),
      ],{example:[0,0,2,1,0,0],next:{hit:2517880.536,cd:6.336},manaFormula:power(115,.42)}),
  ];
})();

