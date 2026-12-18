// Health Canada, Dietary reference intakes tables: Equations to estimate energy requirement.
// https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html
export type EnergyStage = "" | "pregnant1" | "pregnant2" | "pregnant3" | "nursing1" | "nursing2";
export type EnergyInput = {
  ageMonths: number;
  sex: "female" | "male";
  height: number; // см
  weight: number; // текущий вес, кг
  level?: number; // индекс категории PAL, от 0 до 3
  stage?: EnergyStage;
  gestationWeeks?: number;
  preWeight?: number; // кг до беременности
};

/** Нижние границы четырёх категорий и исключённый верхний предел. */
export function palBounds(ageMonths: number): readonly number[] | null {
  if (!Number.isFinite(ageMonths) || ageMonths < 36) return null;
  if (ageMonths < 9 * 12) return [1, 1.31, 1.44, 1.59, 2.5];
  if (ageMonths < 14 * 12) return [1, 1.44, 1.59, 1.77, 2.5];
  if (ageMonths < 19 * 12) return [1, 1.56, 1.73, 1.92, 2.5];
  return [1, 1.53, 1.68, 1.85, 2.5];
}

export function palLevel(ageMonths: number, pal: number): number | null {
  const bounds = palBounds(ageMonths);
  if (!bounds || !Number.isFinite(pal) || pal < bounds[0] || pal >= bounds[4]) return null;
  return bounds.findIndex(limit => limit > pal) - 1;
}

// В каждой строке константа и коэффициенты для возраста в годах, роста в см и веса в кг.
// После трёх лет строки идут в порядке категорий активности таблицы.
type Formula = readonly [base: number, years: number, cm: number, kg: number];
const infants = {
  male: [-716.45, -1.00, 17.82, 15.06],
  female: [-69.15, 80.00, 2.65, 54.15],
} as const;
const children = {
  male: [
    [-447.51, 3.68, 13.01, 13.15],
    [19.12, 3.68, 8.62, 20.28],
    [-388.19, 3.68, 12.66, 20.46],
    [-671.75, 3.68, 15.38, 23.25],
  ],
  female: [
    [55.59, -22.25, 8.43, 17.07],
    [-297.54, -22.25, 12.77, 14.73],
    [-189.55, -22.25, 11.74, 18.34],
    [-709.59, -22.25, 18.22, 14.25],
  ],
} as const;
const adults = {
  male: [
    [753.07, -10.83, 6.50, 14.10],
    [581.47, -10.83, 8.30, 14.94],
    [1004.82, -10.83, 6.52, 15.91],
    [-517.88, -10.83, 15.61, 19.11],
  ],
  female: [
    [584.90, -7.01, 5.72, 11.71],
    [575.77, -7.01, 6.60, 12.14],
    [710.25, -7.01, 6.54, 12.34],
    [511.83, -7.01, 9.07, 12.56],
  ],
} as const;
const pregnancy = [
  [1131.20, -2.04, 0.34, 12.15],
  [693.35, -2.04, 5.73, 10.20],
  [-223.84, -2.04, 13.23, 8.15],
  [-779.72, -2.04, 18.45, 8.73],
] as const;

function growth(months: number, sex: EnergyInput["sex"]): number {
  const male = sex === "male";
  if (months < 3) return male ? 200 : 180;
  if (months < 6) return male ? 50 : 60;
  if (months < 12) return 20;
  if (months < 4 * 12) return male ? 20 : 15;
  if (months < 9 * 12) return 15;
  if (months < 14 * 12) return male ? 25 : 30;
  if (months < 19 * 12) return 20;
  return 0;
}

const validWeight = (kg: number) => Number.isFinite(kg) && kg >= 1 && kg <= 450;

// Несколько единиц последнего разряда компенсируют двоичную погрешность на границах.
// Например, 73,96 кг при росте 172 см дают ровно 25, а в JS получается 24,999999999999996.
const atBoundary = (value: number) => value + Math.abs(value) * 4 * Number.EPSILON;

/** Оценка потребности в ккал/сутки. Пустой результат означает, что исходных данных нет или они некорректны. */
export function estimateEnergy(input: EnergyInput): number | null {
  const { ageMonths, sex, height, weight, level, stage = "", gestationWeeks, preWeight } = input;
  // Границы полей взяты из калькулятора Health Canada. Уравнения для кормления и
  // беременности не задают верхнего возрастного порога.
  if (!Number.isFinite(ageMonths) || ageMonths < 0 || (sex !== "male" && sex !== "female")) return null;
  if (!Number.isFinite(height) || height < 20 || height > 250 || !validWeight(weight)) return null;
  if (stage !== "" && (sex !== "female" || ageMonths < 14 * 12)) return null;

  const years = ageMonths / 12;
  const calculate = ([base, y, cm, kg]: Formula, extra: number) => {
    const value = base + y * years + cm * height + kg * weight + extra;
    const result = Math.round(atBoundary(value));
    return Number.isSafeInteger(result) && result > 0 ? result : null;
  };
  if (ageMonths < 36) return calculate(infants[sex], growth(ageMonths, sex));
  if (level === undefined || !Number.isInteger(level) || level < 0 || level > 3) return null;

  const usual = (years < 19 ? children : adults)[sex][level];
  switch (stage) {
    case "":
    case "pregnant1":
      return calculate(usual, growth(ageMonths, sex));
    case "pregnant2":
    case "pregnant3": {
      if (gestationWeeks === undefined || !Number.isFinite(gestationWeeks) || gestationWeeks < 13 || gestationWeeks > 44 ||
        preWeight === undefined || !validWeight(preWeight)) return null;
      const bmi = atBoundary(preWeight * 10_000 / (height * height));
      const deposition = bmi < 18.5 ? 300 : bmi < 25 ? 200 : bmi < 30 ? 150 : -50;
      return calculate(pregnancy[level], 9.16 * gestationWeeks + deposition);
    }
    // Формулы ГВ для подростков не содержат обычной поправки на рост.
    case "nursing1":
      return calculate(usual, 540 - 140);
    case "nursing2":
      return calculate(usual, 380);
    default:
      return null;
  }
}
