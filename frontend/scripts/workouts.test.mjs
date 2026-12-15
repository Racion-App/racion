// node --test scripts/workouts.test.mjs (Node 24)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { advance, begin, calendarFor, clock, courses, cover, duration, exercises, gear, moves, programs, seconds, steps, validResult, validRoutine } from "../src/lib/workouts.ts";

test("Длительности и переводы всех готовых тренировок", () => {
  for (const lang of ["ru", "en"]) {
    const labels = JSON.parse(readFileSync(new URL("../../backend/locales/" + lang + ".json", import.meta.url), "utf8"));
    for (const move of moves) {
      assert.ok(labels["move." + move] && labels["cue." + move], move);
    }
    for (const r of programs) {
      assert.ok(validRoutine(r) && labels["work." + r.id], r.id);
      const list = steps(r);
      assert.equal(list.filter(s => s.phase === "work").length, r.rounds * r.moves.length);
      assert.equal(duration(r), r.rounds * r.moves.length * (r.work + r.rest) + (r.warm ? 600 : 0));
      const finished = advance(begin(r), list, duration(r) * 1000 + 1);
      assert.equal(finished.index, list.length);
      assert.equal(seconds(finished), duration(r));
    }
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
    assert.ok([6,9,12].includes(plan.length));
    for (const [i, {date, routine}] of plan.entries()) {
      assert.deepEqual(date, new Date(2026, 11, 26 + Math.floor(i / 3) * 7 + (i % 3) * 2, 12));
      assert.ok(validRoutine({ ...routine, batch: course.id + ":2026-12-26" }));
    }
  }
});

test("Показ и техника доступны для каждого упражнения", () => {
  assert.equal(new Set(programs.map(r => r.id)).size, programs.length);
  for (const m of exercises) {
    assert.ok(programs.some(p => p.moves.includes(m)), m);
    for (const ext of ["jpg","mp4"]) {
      assert.ok(readFileSync(new URL("../public/fit/" + m + "." + ext, import.meta.url)).length > 1000);
    }
  }
  for (const p of programs) assert.ok(p.moves.includes(cover(p)));
  for (const m of ["chest","neck","legBack"]) assert.equal(gear(m), "chairGear");
});
