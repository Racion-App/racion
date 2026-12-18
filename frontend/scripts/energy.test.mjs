// Из frontend: node --test scripts/energy.test.mjs (Node 24).
import test from "node:test";
import assert from "node:assert/strict";
import { estimateEnergy, palBounds, palLevel } from "../src/lib/energy.ts";

// Контрольные значения рассчитаны по отдельным строкам таблицы Health Canada,
// без импорта коэффициентов реализации, по порядку уровней от 0 до 3.
// https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html
const byLevel = input => [0, 1, 2, 3].map(level => estimateEnergy({ ...input, level }));
const adult = { ageMonths: 360, height: 160, weight: 63.4, sex: "female", level: 0 };

test("PAL меняет шкалу с 3, 9, 14 и 19 лет. Левая граница включена, правая исключена", () => {
  for (const months of [-1, 0, 35, NaN, Infinity]) {
    assert.equal(palBounds(months), null);
    assert.equal(palLevel(months, 1.5), null);
  }
  for (const [ages, expected] of [
    [[36, 107], [1, 1.31, 1.44, 1.59, 2.5]],
    [[108, 167], [1, 1.44, 1.59, 1.77, 2.5]],
    [[168, 227], [1, 1.56, 1.73, 1.92, 2.5]],
    [[228, 960], [1, 1.53, 1.68, 1.85, 2.5]],
  ]) {
    for (const age of ages) {
      assert.deepEqual(palBounds(age), expected);
      expected.forEach((value, i) => {
        assert.equal(palLevel(age, value), i === 4 ? null : i);
        assert.equal(palLevel(age, value - 0.0001), i === 0 ? null : i - 1);
      });
      for (const invalid of [0, 2.51, NaN, Infinity, undefined, "1.5"]) {
        assert.equal(palLevel(age, invalid), null);
      }
    }
  }
});

test("До 36 месяцев возраст входит в годах, надбавка на рост меняется по месяцам, PAL не требуется", () => {
  for (const [ageMonths, height, weight, male, female] of [
    [0, 51, 3.8, 450, 452],
    [2, 57, 5, 574, 546],
    [3, 60, 6.1, 494, 500],
    [5, 65, 7, 597, 575],
    [6, 68, 7.8, 632, 593],
    [11, 77, 9, 810, 716],
    [12, 77, 9, 810, 717],
    [35, 96, 13.4, 1213, 1159],
  ]) {
    for (const sex of ["female", "male"]) {
      const expected = sex === "female" ? female : male;
      const input = { ageMonths, sex, height, weight };
      assert.equal(estimateEnergy(input), expected, `${sex}, ${ageMonths} мес.`);
      assert.deepEqual(byLevel(input), Array(4).fill(expected));
    }
  }
});

test("С 3 лет обе половые группы на четырёх уровнях PAL, с переходами 4, 9, 14 и 19 лет", () => {
  for (const [ageMonths, height, weight, male, female] of [
    [36, 96, 13.4, [1009, 1149, 1132, 1147], [1042, 1074, 1131, 1179]],
    [47, 103, 15.2, [1127, 1250, 1261, 1300], [1111, 1170, 1226, 1312]],
    [48, 103, 15.2, [1122, 1245, 1257, 1296], [1109, 1168, 1224, 1310]],
    [107, 135, 31.9, [1776, 1878, 2021, 2194], [1555, 1713, 1797, 2021]],
    [108, 135, 31.9, [1786, 1888, 2032, 2204], [1568, 1726, 1810, 2034]],
    [167, 155, 48.5, [2283, 2415, 2643, 2916], [1910, 2117, 2240, 2526]],
    [168, 155, 48.5, [2278, 2410, 2638, 2911], [1899, 2105, 2228, 2514]],
    [227, 169, 61.1, [2644, 2805, 3091, 3438], [2122, 2360, 2514, 2839]],
    [228, 169, 61.1, [2507, 2691, 2873, 3082], [2134, 2300, 2436, 2679]],
    [363, 171, 66.4, [2473, 2665, 2849, 3093], [2129, 2298, 2436, 2685]],
    [612, 160, 63, [2129, 2298, 2498, 2631], [1880, 2039, 2177, 2397]],
  ]) {
    const input = { ageMonths, height, weight };
    assert.deepEqual(byLevel({ ...input, sex: "male" }), male, `муж., ${ageMonths} мес.`);
    assert.deepEqual(byLevel({ ...input, sex: "female" }), female, `жен., ${ageMonths} мес.`);
    if (ageMonths >= 168) {
      assert.deepEqual(byLevel({ ...input, sex: "female", stage: "pregnant1" }), female);
    }
  }
});

test("II и III триместры. ИМТ до беременности по обе стороны 18,5, 25 и 30 при 160 см", () => {
  for (const [ageMonths, gestationWeeks, preWeight, expected] of [
    [227, 13, 47.359, [2568, 2832, 2946, 3273]],
    [227, 13, 47.36, [2468, 2732, 2846, 3173]],
    [228, 27, 63.999, [2597, 2860, 2974, 3301]],
    [228, 27, 64, [2547, 2810, 2924, 3251]],
    [360, 28, 76.799, [2533, 2797, 2911, 3238]],
    [360, 28, 76.8, [2333, 2597, 2711, 3038]],
    [612, 44, 55, [2687, 2951, 3064, 3392]],
  ]) {
    const stage = gestationWeeks < 28 ? "pregnant2" : "pregnant3";
    const input = { ...adult, ageMonths, stage, gestationWeeks, preWeight, weight: 82.5 };
    assert.deepEqual(byLevel(input), expected, `вес до беременности ${preWeight}`);
  }
  // Меняются рост, текущий вес и срок при той же категории ИМТ.
  assert.deepEqual(byLevel({ ...adult, stage: "pregnant2", gestationWeeks: 20, preWeight: 60 }), [2278, 2579, 2732, 3048]);
  assert.deepEqual(byLevel({ ...adult, stage: "pregnant3", ageMonths: 365, height: 172, weight: 72.6, gestationWeeks: 35, preWeight: 60 }), [2530, 2878, 3102, 3486]);
});

test("ГВ от 0 до 6 и от 7 до 12 месяцев, без повторного учёта роста у подростков", () => {
  for (const [ageMonths, height, weight, first, second] of [
    [168, 153, 49.6, [2281, 2475, 2605, 2873], [2261, 2455, 2585, 2853]],
    [227, 169, 61.1, [2502, 2740, 2894, 3219], [2482, 2720, 2874, 3199]],
    [228, 169, 61.1, [2534, 2700, 2836, 3079], [2514, 2680, 2816, 3059]],
    [612, 164, 72.8, [2418, 2584, 2724, 2956], [2398, 2564, 2704, 2936]],
  ]) {
    const input = { ageMonths, sex: "female", height, weight };
    assert.deepEqual(byLevel({ ...input, stage: "nursing1" }), first);
    assert.deepEqual(byLevel({ ...input, stage: "nursing2" }), second);
  }
});

test("Точный порог ИМТ сохраняется при двоичной погрешности деления", () => {
  for (const [height, preWeight, expected] of [
    [164, 49.7576, [2573, 2863, 3011, 3358]], // 18,5
    [172, 73.96, [2525, 2859, 3067, 3456]], // 25
    [163, 79.707, [2322, 2607, 2748, 3090]], // 30
  ]) {
    assert.deepEqual(byLevel({ ...adult, stage: "pregnant3", gestationWeeks: 30, weight: 80, height, preWeight }), expected);
  }
});

test("Округляется только результат, включая точную половину 2010,5", () => {
  assert.equal(estimateEnergy({ ...adult, ageMonths: 288, height: 164, weight: 56 }), 2011);
  assert.equal(estimateEnergy({ ...adult, ageMonths: 288, height: 164, weight: 55.999 }), 2010);
  assert.deepEqual(byLevel(adult), [2032, 2191, 2329, 2549]);
});

test("Пропуски и противоречивые данные не заменяются значениями по умолчанию", () => {
  assert.equal(estimateEnergy({ ageMonths: 0, sex: "female", height: 20, weight: 1 }), 218);
  assert.equal(estimateEnergy({ ...adult, sex: "male", height: 250, weight: 450 }), 8398);
  for (const patch of [
    { sex: "unknown" }, { stage: "unknown" }, { ageMonths: -1 }, { ageMonths: NaN }, { ageMonths: Infinity },
    { height: undefined }, { height: 19.9 }, { height: 251 }, { height: NaN }, { height: Infinity },
    { weight: 0.9 }, { weight: 451 }, { weight: NaN }, { weight: Infinity }, { weight: "63" },
    { level: undefined }, { level: null }, { level: 1.3 }, { level: -1 }, { level: 4 }, { level: NaN },
  ]) assert.equal(estimateEnergy({ ...adult, ...patch }), null, JSON.stringify(patch));
  for (const stage of ["pregnant1", "pregnant2", "pregnant3", "nursing1", "nursing2"]) {
    const input = { ...adult, stage, gestationWeeks: 25, preWeight: 53 };
    assert.equal(estimateEnergy({ ...input, sex: "male" }), null);
    assert.equal(estimateEnergy({ ...input, ageMonths: 167 }), null);
  }
  for (const stage of ["pregnant2", "pregnant3"]) {
    const input = { ...adult, stage, gestationWeeks: stage === "pregnant2" ? 25 : 35, preWeight: 53 };
    for (const gestationWeeks of [undefined, NaN, Infinity, 12.99, 44.01]) {
      assert.equal(estimateEnergy({ ...input, gestationWeeks }), null);
    }
    for (const preWeight of [undefined, NaN, Infinity, 0, 0.9, 451]) {
      assert.equal(estimateEnergy({ ...input, preWeight }), null);
    }
  }
});
