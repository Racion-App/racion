// Длительности в секундах. Состояние таймера в миллисекундах, без счётчика тиков.
export const moves = ["march", "heels", "shoulders", "knees", "side", "walk", "sit", "mini", "calf", "leg", "wall", "curl", "squat", "bridge", "bird", "plank", "twist", "seated", "ankle", "rest", "easy", "neck", "chest", "sideBend", "legBack", "balance", "press", "crossPress", "reach"] as const;
export type Move = typeof moves[number];
export type Routine = {
  batch?: string; id: string; name?: string; moves: Move[]; rounds: number; work: number; rest: number;
  warm: boolean; activity: "walk" | "gym" | "other";
};
export const programs: Routine[] = [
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

export type Course = { id: string; cover: Move; sessions: string[] };
export const courses: Course[] = [
  { id: "restart", cover: "knees", sessions: ["starter", "kitchen", "wake", "steady", "wake", "outdoor"] },
  { id: "desk", cover: "chest", sessions: ["loosen", "chair", "kitchen", "chair", "loosen", "seatFlow", "seatFlow", "chair", "evening"] },
  { id: "home", cover: "leg", sessions: ["support", "chair", "floorShort", "basic", "evening", "mat", "legs", "loosen", "floor", "glutes", "seatFlow", "control"] },
  { id: "walking", cover: "side", sessions: ["starter", "wake", "steady", "steps", "evening", "outdoor", "stride", "wake", "steps", "outdoor", "steady", "strideLong"] },
  { id: "strength", cover: "curl", sessions: ["arms", "seatFlow", "floorShort", "weights", "evening", "mat", "weighted", "chair", "floor", "weights", "loosen", "control"] },
];

// Даты отсчитываются от выбранного первого занятия в местном времени.
export function calendarFor(course: Course, first: Date) {
  return course.sessions.map((id, i) => {
    const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() + Math.floor(i / 3) * 7 + [0,2,4][i % 3], 12);
    const routine = programs.find(p => p.id === id);
    if (!routine) throw new Error("Missing routine " + id);
    return { date, routine };
  });
}

export const exercises = moves.filter(m => m !== "rest");
export function cover(r: Routine) {
  return r.moves.find(m => ["knees", "curl", "bridge", "mini", "sideBend", "chest", "leg", "balance", "reach", "seated"].includes(m)) ?? r.moves[0];
}

export function validRoutine(r: Routine | undefined): r is Routine {
  return !!r && (r.batch === undefined || typeof r.batch === "string") && typeof r.id === "string" && (programs.some(p => p.id === r.id) ||
    (typeof r.name === "string" && !!r.name.trim() && r.name.length <= 56)) &&
    Array.isArray(r.moves) && r.moves.length > 0 && r.moves.length <= 12 &&
    r.moves.every(m => moves.includes(m) && m !== "rest") && typeof r.warm === "boolean" &&
    Number.isInteger(r.rounds) && r.rounds >= 1 && r.rounds <= 5 &&
    Number.isInteger(r.work) && r.work >= 10 && r.work <= 120 &&
    Number.isInteger(r.rest) && r.rest >= 0 && r.rest <= 90 &&
    ["walk", "gym", "other"].includes(r.activity);
}

export function gear(m: Move) {
  if (["sit", "mini", "calf", "leg", "seated", "ankle", "twist", "neck", "chest", "legBack"].includes(m)) return "chairGear";
  if (["bird", "bridge", "plank", "press", "crossPress", "reach"].includes(m)) return "matGear";
  if (m === "wall" || m === "balance") return "wallGear";
  if (m === "curl" || m === "squat") return "weightsGear";
  return "";
}

export type Step = { move: Move; seconds: number; phase: "warm" | "work" | "rest" | "cool"; round: number };
export function steps(r: Routine) {
  const list: Step[] = [];
  if (r.warm) {
    if (r.id === "outdoor" || r.id === "strideLong") list.push({ move: "easy", phase: "warm", seconds: 300, round: 0 });
    else for (const move of ["march", "shoulders", "heels", "march", "side"] as const) {
      list.push({ move, phase: "warm", seconds: 60, round: 0 });
    }
  }
  for (let round = 1; round <= r.rounds; round++) {
    for (const move of r.moves) {
      list.push({ move, seconds: r.work, phase: "work", round });
      if (r.rest) list.push({ move: "rest", seconds: r.rest, phase: "rest", round });
    }
  }
  if (r.warm) list.push({ move: "easy", phase: "cool", seconds: 300, round: 0 });
  return list;
}
export function duration(r: Routine) {
  return steps(r).reduce((sum, step) => sum + step.seconds, 0);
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
