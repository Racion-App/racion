// Длительности в секундах. Состояние таймера в миллисекундах, без счётчика тиков.
export const moves = ["march", "heels", "shoulders", "knees", "side", "walk", "sit", "mini", "calf", "leg", "wall", "curl", "squat", "bridge", "bird", "plank", "twist", "seated", "ankle", "rest", "easy", "neck", "chest", "sideBend", "legBack", "balance", "press", "crossPress", "reach"] as const;
export type Move = typeof moves[number];
// Большие занятия хранят последовательность блоков целиком, в том числе в плане и черновиках.
// У коротких занятий и старых записей остаётся прежняя схема одного круга.
export type Intervals = { moves: Move[]; rounds: number; work: number; rest: number };
export const focuses = ["stride", "rhythm", "tempo", "cruise", "hill", "distance", "release", "legs", "balance", "support", "upper", "weights", "lift", "glutes", "core", "mat", "recovery", "finale"] as const;
export type Focus = typeof focuses[number];
export type Block = Intervals & { focus: Focus };
type Base = {
  batch?: string; id: string; name?: string; warm: boolean; activity: "walk" | "gym" | "other";
};
export type SimpleRoutine = Base & Intervals & { blocks?: never };
export type SeriesRoutine = Base & { blocks: Block[] };
export type Routine = SimpleRoutine | SeriesRoutine;
export const shortSessions: SimpleRoutine[] = [
  { id: "starter", moves: ["march", "heels", "shoulders", "side", "knees"], rounds: 1, work: 40, rest: 20, warm: false, activity: "walk" },
  { id: "chair", moves: ["shoulders", "seated", "twist", "ankle"], rounds: 2, work: 30, rest: 15, warm: false, activity: "other" },
  { id: "steps", moves: ["walk", "side", "march", "knees", "heels"], rounds: 2, work: 45, rest: 15, warm: true, activity: "walk" },
  { id: "basic", moves: ["sit", "wall", "calf", "mini", "leg"], rounds: 2, work: 30, rest: 30, warm: true, activity: "gym" },
  { id: "legs", moves: ["sit", "mini", "leg", "calf"], rounds: 3, work: 35, rest: 25, warm: true, activity: "gym" },
  { id: "mat", moves: ["bridge", "bird", "plank"], rounds: 2, work: 30, rest: 30, warm: true, activity: "gym" },
  { id: "weights", moves: ["squat", "curl", "wall"], rounds: 3, work: 35, rest: 25, warm: true, activity: "gym" },
  { id: "outdoor", moves: ["walk", "easy"], rounds: 4, work: 90, rest: 0, warm: true, activity: "walk" },
  { id: "loosen", moves: ["neck", "chest", "twist", "shoulders"], rounds: 1, work: 45, rest: 15, warm: false, activity: "other" },
  { id: "wake", moves: ["march", "shoulders", "heels", "sideBend", "side", "knees"], rounds: 2, work: 30, rest: 10, warm: false, activity: "walk" },
  { id: "evening", moves: ["shoulders", "sideBend", "neck", "chest", "twist", "ankle"], rounds: 2, work: 35, rest: 15, warm: false, activity: "other" },
  { id: "stable", moves: ["balance", "calf", "leg", "legBack"], rounds: 2, work: 30, rest: 30, warm: true, activity: "gym" },
  { id: "seatFlow", moves: ["seated", "ankle", "neck", "chest", "twist", "seated"], rounds: 2, work: 30, rest: 10, warm: false, activity: "other" },
  { id: "kitchen", moves: ["shoulders", "heels", "sideBend", "march"], rounds: 1, work: 30, rest: 15, warm: false, activity: "other" },
  { id: "floor", moves: ["bridge", "press", "bird", "crossPress", "plank"], rounds: 2, work: 30, rest: 30, warm: true, activity: "gym" },
  { id: "glutes", moves: ["legBack", "mini", "calf", "leg", "sit"], rounds: 3, work: 30, rest: 30, warm: true, activity: "gym" },
  { id: "arms", moves: ["wall", "curl", "shoulders", "wall"], rounds: 2, work: 30, rest: 30, warm: true, activity: "gym" },
  { id: "stride", moves: ["march", "heels", "knees", "side", "walk"], rounds: 3, work: 35, rest: 25, warm: true, activity: "walk" },
  { id: "strideLong", moves: ["walk", "walk", "easy"], rounds: 4, work: 120, rest: 0, warm: true, activity: "walk" },
  { id: "steady", moves: ["march", "side", "walk", "easy"], rounds: 2, work: 60, rest: 0, warm: true, activity: "walk" },
  { id: "weighted", moves: ["squat", "curl", "squat", "wall", "curl"], rounds: 3, work: 30, rest: 30, warm: true, activity: "gym" },
  { id: "support", moves: ["sit", "calf", "legBack", "mini"], rounds: 2, work: 25, rest: 35, warm: true, activity: "gym" },
  { id: "control", moves: ["bird", "bridge", "reach", "press", "crossPress"], rounds: 3, work: 30, rest: 30, warm: true, activity: "gym" },
  { id: "floorShort", moves: ["bird", "bridge", "press"], rounds: 1, work: 30, rest: 30, warm: true, activity: "gym" },
];

// Круг из пяти минут. В ходьбе восстановление входит в последовательность движений.
const circuit = (focus: Focus, rounds: number, work: number, ...moves: Move[]): Block =>
  ({ focus, rounds, moves, work, rest: 60 - work });
const stride = (n = 1) => circuit("stride", n, 45, "march", "side", "heels", "knees", "walk");
const rhythm = (n = 1) => circuit("rhythm", n, 50, "side", "march", "knees", "heels", "side");
const tempo = (n = 1) => circuit("tempo", n, 60, "walk", "march", "easy", "walk", "easy");
const release = () => circuit("release", 1, 45, "easy", "shoulders", "heels", "sideBend", "march");
const recovery = () => circuit("recovery", 1, 40, "shoulders", "sideBend", "side", "heels", "easy");
const finale = () => circuit("finale", 1, 45, "march", "knees", "side", "march", "walk");
const cruise = (n = 1): Block => ({ focus: "cruise", rounds: n, work: 100, rest: 0, moves: ["walk", "walk", "easy"] });
const distance = (n = 1): Block => ({ focus: "distance", rounds: n, work: 120, rest: 0, moves: ["walk", "easy", "walk", "walk", "easy"] });
const hill = (n = 1): Block => ({ focus: "hill", rounds: n, work: 75, rest: 0, moves: ["march", "knees", "walk", "easy"] });
const legs = (n = 1) => circuit("legs", n, 30, "sit", "leg", "calf", "legBack", "mini");
const balance = (n = 1) => circuit("balance", n, 30, "heels", "balance", "march", "wall", "side");
const support = (n = 1) => circuit("support", n, 35, "mini", "legBack", "calf", "leg", "sit");
const upper = (n = 1) => circuit("upper", n, 30, "wall", "shoulders", "curl", "wall", "march");
const weights = (n = 1) => circuit("weights", n, 30, "squat", "curl", "march", "squat", "shoulders");
const lift = (n = 1) => circuit("lift", n, 35, "curl", "squat", "side", "curl", "heels");
const glutes = (n = 1) => circuit("glutes", n, 30, "bridge", "press", "crossPress", "bridge", "press");
const core = (n = 1) => circuit("core", n, 30, "bird", "reach", "plank", "bird", "reach");
const mat = (n = 1) => circuit("mat", n, 30, "press", "bridge", "crossPress", "bird", "plank");
const series = (id: string, activity: Base["activity"], ...blocks: Block[]): SeriesRoutine =>
  ({ id, activity, warm: true, blocks });

// Блоки на полу стоят рядом. Перед переходом на коврик есть пауза, после — время встать.
export const longSessions = [
  series("power45", "gym", stride(), weights(2), upper(), release(), mat(2)),
  series("step30", "walk", stride(), tempo(), rhythm(), finale()),
  series("home40", "gym", balance(), legs(2), recovery(), glutes(), core()),
  series("trek60", "walk", cruise(2), distance(), tempo(2), distance(), cruise(2)),
  series("form30", "gym", stride(), weights(), upper(), mat()),
  series("support30", "gym", stride(), legs(), balance(), recovery()),
  series("beat35", "walk", rhythm(), hill(), release(), stride(), tempo()),
  series("lift35", "gym", stride(), lift(), upper(), recovery(), glutes()),
  series("lower35", "gym", legs(), balance(), support(), recovery(), glutes()),
  series("pace40", "walk", tempo(), rhythm(2), release(), hill(), finale()),
  series("mix40", "gym", weights(), upper(), stride(), lift(), glutes(), core()),
  series("hike45", "walk", tempo(), distance(), cruise(), distance(), tempo()),
  series("mat45", "gym", balance(), support(), rhythm(), recovery(), glutes(), mat(), core()),
  series("distance50", "walk", cruise(), distance(), tempo(), cruise(2), distance()),
  series("round50", "gym", legs(), balance(), support(), stride(), recovery(), glutes(2), core()),
  series("strong50", "gym", stride(), weights(), upper(), tempo(), lift(), recovery(), mat(), core()),
  series("endurance55", "gym", tempo(), legs(), lift(), balance(), upper(), stride(), release(), glutes(), core()),
  series("all60", "gym", stride(), weights(), balance(), legs(), upper(), rhythm(), lift(), release(), glutes(), core()),
];
export const programs: Routine[] = [...shortSessions, ...longSessions];
export const blockTemplates = [...new Map(longSessions.flatMap(r => r.blocks).map(b =>
  [b.focus, { ...b, rounds: 1 }] as const
)).values()];

export function routineMoves(r: Routine): Move[] {
  return r.blocks ? [...new Set(r.blocks.flatMap(b => b.moves))] : r.moves;
}

export function equipment(r: Routine) {
  return [...new Set(routineMoves(r).map(gear).filter(Boolean))];
}

export function blockTime(b: Intervals) {
  return b.rounds * b.moves.length * (b.work + b.rest);
}

export type Course = { id: string; cover: Move; sessions: string[] };
export const courses: Course[] = [
  { id: "sixWeeks", cover: "squat", sessions: [
    "form30", "step30", "support30",
    "lift35", "beat35", "lower35",
    "mix40", "pace40", "home40",
    "power45", "hike45", "mat45",
    "strong50", "distance50", "round50",
    "endurance55", "trek60", "all60",
  ] },
  { id: "strideClub", cover: "walk", sessions: [
    "step30", "steady", "beat35", "pace40", "step30", "hike45",
    "beat35", "strideLong", "distance50", "pace40", "step30", "trek60",
  ] },
  { id: "bodyControl", cover: "bridge", sessions: [
    "support30", "steady", "lower35", "home40", "step30", "support30",
    "lower35", "beat35", "mat45", "home40", "step30", "round50",
  ] },
  { id: "restart", cover: "knees", sessions: ["starter", "kitchen", "wake", "steady", "wake", "outdoor"] },
  { id: "desk", cover: "chest", sessions: ["loosen", "chair", "kitchen", "chair", "loosen", "seatFlow", "seatFlow", "chair", "evening"] },
  { id: "home", cover: "leg", sessions: ["support", "chair", "floorShort", "basic", "evening", "mat", "legs", "loosen", "floor", "glutes", "seatFlow", "control"] },
  { id: "walking", cover: "side", sessions: ["starter", "wake", "steady", "steps", "evening", "outdoor", "stride", "wake", "steps", "outdoor", "steady", "strideLong"] },
  { id: "strength", cover: "curl", sessions: ["arms", "seatFlow", "floorShort", "weights", "evening", "mat", "weighted", "chair", "floor", "weights", "loosen", "control"] },
];

// Между тренировками всегда остаётся хотя бы один свободный день, в том числе на стыке недель.
export const patterns = [[0,2,4], [0,2,5], [0,3,5]] as const;
export function calendarFor(course: Course, first: Date, pattern: typeof patterns[number] = patterns[0]) {
  return course.sessions.map((id, i) => {
    const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() + Math.floor(i / 3) * 7 + pattern[i % 3], 12);
    const routine = programs.find(p => p.id === id);
    if (!routine) throw new Error("Missing routine " + id);
    return { date, routine };
  });
}

// Диапазон сканирования охватывает и последний день самой длинной программы при старте через 4 недели.
export const longestCourseDays = Math.max(...courses.map(c => c.sessions.length / 3)) * 7;
export const planHorizon = 28 + longestCourseDays;

export const exercises = moves.filter(m => m !== "rest");
export function cover(r: Routine) {
  const available = routineMoves(r);
  const preferred = r.blocks && r.activity === "gym"
    ? ["squat", "curl", "bridge", "mini", "balance", "bird"]
    : ["knees", "curl", "bridge", "mini", "sideBend", "chest", "leg", "balance", "reach", "seated"];
  return available.find(m => preferred.includes(m)) ?? available[0];
}

function validIntervals(r: Intervals) {
  return Array.isArray(r.moves) && r.moves.length > 0 && r.moves.length <= 12 &&
    r.moves.every(m => moves.includes(m) && m !== "rest") &&
    Number.isInteger(r.rounds) && r.rounds >= 1 && r.rounds <= 5 &&
    Number.isInteger(r.work) && r.work >= 10 && r.work <= 120 &&
    Number.isInteger(r.rest) && r.rest >= 0 && r.rest <= 90;
}

export function validRoutine(r: Routine | undefined): r is Routine {
  if (!r || (r.batch !== undefined && typeof r.batch !== "string") || typeof r.id !== "string" ||
    (r.name !== undefined && (typeof r.name !== "string" || !r.name.trim() || r.name.length > 56)) ||
    (!r.name && !programs.some(p => p.id === r.id)) || typeof r.warm !== "boolean" ||
    !["walk", "gym", "other"].includes(r.activity)) return false;
  if (r.blocks === undefined) return validIntervals(r);
  return Array.isArray(r.blocks) && r.blocks.length > 0 && r.blocks.length <= 12 &&
    r.blocks.every(b => b && focuses.includes(b.focus) && validIntervals(b)) &&
    r.blocks.reduce((sum, b) => sum + blockTime(b), 0) <= 7200;
}

export function gear(m: Move) {
  if (["sit", "mini", "calf", "leg", "seated", "ankle", "twist", "neck", "chest", "legBack"].includes(m)) return "chairGear";
  if (["bird", "bridge", "plank", "press", "crossPress", "reach"].includes(m)) return "matGear";
  if (m === "wall" || m === "balance") return "wallGear";
  if (m === "curl" || m === "squat") return "weightsGear";
  return "";
}

export type Step = {
  move: Move; seconds: number; phase: "warm" | "work" | "rest" | "cool";
  round: number; rounds: number; block: number;
};
export function steps(r: Routine) {
  const list: Step[] = [];
  if (r.warm) {
    const walk = r.blocks
      ? r.blocks.every(b => b.focus === "cruise" || b.focus === "distance" || b.focus === "tempo")
      : r.id === "outdoor" || r.id === "strideLong";
    for (const move of walk ? ["easy"] as const : ["march", "shoulders", "heels", "march", "side"] as const) {
      list.push({ move, phase: "warm", seconds: walk ? 300 : 60, round: 0, rounds: 0, block: -1 });
    }
  }
  const blocks: Intervals[] = r.blocks ?? [r];
  blocks.forEach(({ moves, rounds, work, rest }, block) => {
    for (let round = 1; round <= rounds; round++) {
      for (const move of moves) {
        list.push({ move, seconds: work, phase: "work", round, rounds, block });
        if (rest) list.push({ move: "rest", seconds: rest, phase: "rest", round, rounds, block });
      }
    }
  });
  if (r.warm) list.push({ move: "easy", phase: "cool", seconds: 300, round: 0, rounds: 0, block: blocks.length });
  return list;
}
export function duration(r: Routine) {
  const main = r.blocks ? r.blocks.reduce((sum,b) => sum + blockTime(b), 0) : blockTime(r);
  return main + (r.warm ? 600 : 0);
}

// Время до финиша не включает пропущенные части. В spent остаются только реальные миллисекунды.
export function remainingTime(run: Run, list: Step[]) {
  let total = 0;
  for (let i = run.index; i < list.length; i++) total += list[i].seconds * 1000 - run.spent[i];
  return Math.ceil(total / 1000);
}
export type Run = { routine: Routine; id: string; index: number; spent: number[] };
export type SetLog = { index: number; reps: number; kg: number };
export type Result = Run & { sets: SetLog[] };

export function begin(routine: Routine): Run {
  return { routine, id: crypto.randomUUID?.() ?? Date.now() + "-" + Math.random(), index: 0, spent: steps(routine).map(() => 0) };
}
export function validRun(run: Run | null): run is Run {
  if (!run || !validRoutine(run.routine) || typeof run.id !== "string") return false;
  const list = steps(run.routine);
  return Number.isInteger(run.index) && run.index >= 0 && run.index <= list.length &&
    Array.isArray(run.spent) && run.spent.length === list.length &&
    run.spent.every((ms, i) => Number.isFinite(ms) && ms >= 0 && ms <= list[i].seconds * 1000);
}
export function validResult(result: Result | undefined): result is Result {
  return !!result && validRun(result) && Array.isArray(result.sets) &&
    result.sets.every(x => x && Number.isInteger(x.index) && x.index >= 0 && x.index < result.spent.length &&
      Number.isInteger(x.reps) && x.reps >= 0 && x.reps <= 999 && Number.isFinite(x.kg) && x.kg >= 0 && x.kg <= 999);
}

// Пауза не меняет spent. При пропуске шага учитывается только прошедшее время.
export function advance(run: Run, list: Step[], elapsed: number): Run {
  const spent = run.spent.slice();
  let i = run.index;
  while (elapsed > 0 && i < list.length) {
    const limit = list[i].seconds * 1000;
    const take = Math.min(elapsed, limit - spent[i]);
    spent[i] += take;
    elapsed -= take;
    if (spent[i] >= limit) i++;
  }
  return { ...run, spent, index: i };
}
export function seconds(run: Run) {
  return Math.floor(run.spent.reduce((sum, ms) => sum + ms, 0) / 1000);
}
export function clock(n: number) {
  return [Math.floor(n / 60), n % 60].map(v => String(v).padStart(2, "0")).join(":");
}
