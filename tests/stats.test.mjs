import test from "node:test";
import assert from "node:assert/strict";
import { weekStart, splitByMember, streak } from "../js/stats.js";

test("la semana empieza el lunes", () => {
  assert.equal(weekStart("2026-12-16"), "2026-12-14"); // miércoles → lunes
  assert.equal(weekStart("2026-12-14"), "2026-12-14");
  assert.equal(weekStart("2026-12-20"), "2026-12-14"); // domingo
  assert.equal(weekStart("2027-01-01"), "2026-12-28");
});

const act = [
  { doneBy: "a", doneDate: "2026-12-14" },
  { doneBy: "a", doneDate: "2026-12-15" },
  { doneBy: "a", doneDate: "2026-12-15" },
  { doneBy: "b", doneDate: "2026-12-16" },
  { doneBy: "b", doneDate: "2026-12-10" },
];

test("reparto de la semana", () => {
  assert.deepEqual(splitByMember(act, ["a", "b"], "2026-12-14", "2026-12-20"), { counts: { a: 3, b: 1 }, total: 4 });
});

test("rachas", () => {
  assert.equal(streak(act, "a", "2026-12-16"), 2); // hoy no hizo nada, pero ayer y anteayer sí
  assert.equal(streak(act, "b", "2026-12-16"), 1);
  assert.equal(streak(act, "a", "2026-12-18"), 0);
});
