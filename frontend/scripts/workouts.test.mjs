// node --test scripts/workouts.test.mjs (Node 24)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  advance, begin, blockTemplates, blockTime, calendarFor, clock, courses, cover, duration,
  equipment, exercises, focuses, gear, longSessions, moves, patterns, planHorizon, programs,
  remainingTime, routineMoves, seconds, shortSessions, steps, validResult, validRoutine, validRun,
} from "../src/lib/workouts.ts";

test("Длительности и переводы всех готовых тренировок", () => {
  for (const lang of ["ru", "en"]) {
    const labels = JSON.parse(readFileSync(new URL("../../backend/locales/" + lang + ".json", import.meta.url), "utf8"));
    for (const move of moves) {
      assert.ok(labels["move." + move] && labels["cue." + move], move);
    }
    for (const c of courses) assert.ok(labels["course." + c.id] && labels["intro." + c.id], c.id);
    for (const focus of focuses) assert.ok(labels["block." + focus], focus);
    for (const r of programs) {
      assert.ok(validRoutine(r) && labels["work." + r.id], r.id);
      const list = steps(r);
      const blocks = r.blocks ?? [r];
      assert.equal(list.filter(s => s.phase === "work").length, blocks.reduce((n,b) => n + b.rounds * b.moves.length, 0));
      assert.equal(duration(r), blocks.reduce((n,b) => n + b.rounds * b.moves.length * (b.work + b.rest), 0) + (r.warm ? 600 : 0));
      assert.equal(duration(r), list.reduce((n,s) => n + s.seconds, 0));
      assert.ok(validRun(JSON.parse(JSON.stringify(begin(r)))));
      const finished = advance(begin(r), list, duration(r) * 1000 + 1);
      assert.equal(finished.index, list.length);
      assert.equal(seconds(finished), duration(r));
    }
  }
});

test("Шесть недель с ростом длительности и разным составом занятий", () => {
  assert.equal(shortSessions.length, 24);
  const all = courses.find(c => c.id === "sixWeeks");
  assert.deepEqual(new Set(all.sessions), new Set(longSessions.map(r => r.id)));
  assert.equal(new Set(longSessions.map(r => JSON.stringify(r.blocks))).size, 18);
  const plan = calendarFor(all, new Date());
  assert.deepEqual(plan.map(p => duration(p.routine) / 60), [
    30,30,30, 35,35,35, 40,40,40, 45,45,45, 50,50,50, 55,60,60,
  ]);
  for (const r of longSessions) {
    const list = steps(r);
    for (const phase of ["warm", "cool"]) {
      assert.equal(list.filter(s => s.phase === phase).reduce((n,s) => n+s.seconds,0), 300);
    }
    for (const [i,b] of r.blocks.entries()) {
      const part = list.filter(s => s.block === i);
      assert.equal(part.reduce((n,s) => n+s.seconds,0),blockTime(b));
      assert.deepEqual(part.filter(s => s.phase === "work").map(s => s.move), Array(b.rounds).fill(b.moves).flat());
      assert.ok(part.every(s => s.rounds === b.rounds && s.seconds === (s.phase === "work" ? b.work : b.rest)));
    }
  }
  for (const id of ["strideClub", "bodyControl"]) {
    const kit = calendarFor(courses.find(c => c.id === id), new Date()).flatMap(s => equipment(s.routine));
    if (id === "strideClub") assert.deepEqual(kit, []);
    assert.ok(!kit.includes("weightsGear"));
  }
});

test("Пропуск, смена блока и восстановление часового занятия", () => {
  const r = longSessions.find(r => r.id === "all60"), list = steps(r);
  const afterWarmup = advance(begin(r), list, 300000);
  assert.equal(list[afterWarmup.index].block, 0);
  const skipped = { ...afterWarmup, index: afterWarmup.index + 2 };
  assert.equal(remainingTime(skipped, list), 54 * 60);
  const restored = JSON.parse(JSON.stringify(advance(skipped, list, 240500)));
  assert.ok(validRun(restored));
  assert.equal(list[restored.index].block, 1);
  assert.equal(remainingTime(restored, list), 50 * 60);
  const finished = advance(restored, list, 50 * 60000);
  assert.equal(seconds(finished), 59 * 60);
  assert.equal(remainingTime(finished, list), 0);
});

test("Конструктор проверяет каждый блок и общую длительность", () => {
  assert.deepEqual(new Set(blockTemplates.map(b => b.focus)), new Set(focuses));
  const b = blockTemplates[0];
  const own = { ...longSessions[0], id: "custom-1", name: "Дома", blocks: [b] };
  assert.ok(validRoutine(own));
  for (const blocks of [null, [], [null], [b, {}], [{ ...b, focus: "?" }], [{ ...b, moves: ["rest"] }],
    [{ ...b, work: 0 }], Array(13).fill(b), Array(6).fill({ ...b, rounds: 5 })]) {
    assert.equal(validRoutine({ ...own, blocks }), false);
  }
});

test("Скачок таймера между этапами и сохранение при паузе", () => {
  const r = programs[0], list = steps(r), fresh = begin(r);
  const mid = advance(fresh, list, 64500);
  assert.deepEqual(mid.spent.slice(0, 3), [40000, 20000, 4500]);
  assert.equal(mid.index, 2);
  assert.equal(seconds(fresh), 0);
  assert.equal(clock(seconds(mid)), "01:04");
  const restored = JSON.parse(JSON.stringify({ ...mid, sets: [] }));
  assert.ok(validResult(restored));
  assert.equal(seconds(advance(restored, list, 500)), 65);
});

test("Пропуск остатка упражнения и перерыва не добавляет времени", () => {
  const r = programs[0], list = steps(r);
  const mid = advance(begin(r), list, 3451);
  const next = advance({ ...mid, index: 2 }, list, 5549);
  assert.equal(seconds(next), 9);
  assert.deepEqual(next.spent.slice(0, 3), [3451, 0, 5549]);
});

test("Повреждённые записи не запускают таймер", () => {
  const r = programs[0];
  const saved = { ...begin(r), sets: [] };
  for (const malformed of [null, {}, { ...saved, index: -1 }, { ...saved, spent: [] }, { ...saved, sets: [null] }]) {
    assert.equal(validResult(malformed), false);
  }
  for (const field of [{ rounds: 999 }, { work: 0 }, { moves: ["bad"] }, { moves: [] }, { rest: -3 }]) {
    assert.equal(validRoutine({ ...r, ...field }), false);
  }
});

test("Три занятия в неделю на свободные даты, в том числе на границе года", () => {
  const first = new Date(2026, 11, 26, 22);
  for (const course of courses) {
    const plan = calendarFor(course, first);
    assert.ok([6,9,12,18].includes(plan.length));
    for (const [i, {date, routine}] of plan.entries()) {
      assert.deepEqual(date, new Date(2026, 11, 26 + Math.floor(i / 3) * 7 + (i % 3) * 2, 12));
      assert.ok(validRoutine({ ...routine, batch: course.id + ":2026-12-26" }));
    }
  }
});

test("Каждый вариант расписания оставляет день отдыха и укладывается в календарь", () => {
  const first = new Date(2027, 2, 20, 12);
  for (const pattern of patterns) {
    const plan = calendarFor(courses.find(c => c.id === "sixWeeks"), first, pattern);
    let prev = -2;
    for (const [i, {date}] of plan.entries()) {
      const offset = Math.floor(i / 3) * 7 + pattern[i % 3];
      assert.deepEqual(date, new Date(2027, 2, 20 + offset, 12));
      assert.ok(offset - prev >= 2 && offset + 28 <= planHorizon);
      prev = offset;
    }
  }
});

test("Показ и техника доступны для каждого упражнения", () => {
  assert.equal(new Set(programs.map(r => r.id)).size, programs.length);
  for (const m of exercises) {
    assert.ok(programs.some(p => routineMoves(p).includes(m)), m);
    for (const ext of ["jpg","mp4"]) {
      assert.ok(readFileSync(new URL("../public/fit/" + m + "." + ext, import.meta.url)).length > 1000);
    }
  }
  for (const p of programs) assert.ok(routineMoves(p).includes(cover(p)));
  for (const m of ["chest","neck","legBack"]) assert.equal(gear(m), "chairGear");
});
