// Pruebas de las fechas de repetición. Correr con: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { nextDueAfterDone, describe } from "../js/recurrence.js";
import { addUnits, friendly } from "../js/dates.js";

test("una sola vez no tiene próxima fecha", () => {
  assert.equal(nextDueAfterDone({ dueDate: "2026-12-10", recurrence: { type: "once" } }, "2026-12-14"), null);
});

test("cada 30 días desde que se hizo cuenta desde el día en que se hizo", () => {
  const t = { dueDate: "2026-12-01", recurrence: { type: "interval", every: 30, unit: "day" } };
  assert.equal(nextDueAfterDone(t, "2026-12-14"), "2027-01-13");
});

test("cada 2 semanas desde que se hizo", () => {
  const t = { dueDate: "2026-12-01", recurrence: { type: "interval", every: 2, unit: "week" } };
  assert.equal(nextDueAfterDone(t, "2026-12-14"), "2026-12-28");
});

test("fecha fija el 10 de cada mes, hecha antes", () => {
  const t = { dueDate: "2026-12-10", recurrence: { type: "fixed", every: 1, unit: "month", anchorDay: 10 } };
  assert.equal(nextDueAfterDone(t, "2026-12-08"), "2027-01-10");
});

test("fecha fija atrasada salta a la próxima fecha futura", () => {
  const t = { dueDate: "2026-10-10", recurrence: { type: "fixed", every: 1, unit: "month", anchorDay: 10 } };
  assert.equal(nextDueAfterDone(t, "2026-12-14"), "2027-01-10");
});

test("el 31 de cada mes cae en el último día de meses cortos y vuelve al 31", () => {
  const t = { dueDate: "2027-01-31", recurrence: { type: "fixed", every: 1, unit: "month", anchorDay: 31 } };
  const feb = nextDueAfterDone(t, "2027-01-31");
  assert.equal(feb, "2027-02-28");
  assert.equal(nextDueAfterDone({ ...t, dueDate: feb }, feb), "2027-03-31");
});

test("anual con fecha fija", () => {
  const t = { dueDate: "2026-03-15", recurrence: { type: "fixed", every: 12, unit: "month", anchorDay: 15 } };
  assert.equal(nextDueAfterDone(t, "2026-03-15"), "2027-03-15");
});

test("addUnits cruza el año", () => {
  assert.equal(addUnits("2026-12-28", 5, "day"), "2027-01-02");
});

test("textos amigables", () => {
  assert.equal(friendly("2026-12-14", "2026-12-14"), "Hoy");
  assert.equal(friendly("2026-12-15", "2026-12-14"), "Mañana");
  assert.equal(friendly("2026-12-11", "2026-12-14"), "Hace 3 días");
  assert.equal(friendly("2027-01-10", "2026-12-14"), "10 ene 2027");
  assert.equal(
    describe({ dueDate: "2026-12-10", recurrence: { type: "fixed", every: 1, unit: "month", anchorDay: 10 } }),
    "Cada mes, el día 10"
  );
  assert.equal(describe({ recurrence: { type: "interval", every: 30, unit: "day" } }), "Cada 30 días desde que se hizo");
});
