import test from "node:test";
import assert from "node:assert/strict";
// calendar.js usa localStorage solo al llamar funciones de red; para armar eventos alcanza.
const { buildEvent, wantsEvent } = await import("../js/calendar.js");

test("solo tareas asignadas, con fecha y sin terminar van al calendario", () => {
  assert.equal(wantsEvent({ assignee: "a@x.com", dueDate: "2026-12-20" }), true);
  assert.equal(wantsEvent({ assignee: null, dueDate: "2026-12-20" }), false);
  assert.equal(wantsEvent({ assignee: "a@x.com", dueDate: "2026-12-20", archived: true }), false);
});

test("evento de día completo", () => {
  const e = buildEvent({ title: "Antipulgas", dueDate: "2026-12-31" }, "Priscila");
  assert.equal(e.summary, "[Priscila] Antipulgas");
  assert.deepEqual(e.start, { date: "2026-12-31" });
  assert.deepEqual(e.end, { date: "2027-01-01" });
});

test("evento con hora dura 30 minutos y no pasa de medianoche", () => {
  const e = buildEvent({ title: "Pediatra", dueDate: "2026-12-20", time: "10:45" }, "Eze", "America/Argentina/Buenos_Aires");
  assert.equal(e.start.dateTime, "2026-12-20T10:45:00");
  assert.equal(e.end.dateTime, "2026-12-20T11:15:00");
  const late = buildEvent({ title: "x", dueDate: "2026-12-20", time: "23:50" }, "Eze");
  assert.equal(late.end.dateTime, "2026-12-20T23:59:00");
});
