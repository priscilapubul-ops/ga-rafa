import test from "node:test";
import assert from "node:assert/strict";
import { buildDigests, localNow, shouldSend } from "../js/digest.js";

const members = [{ email: "a@x.com" }, { email: "b@x.com" }];

test("cada uno recibe sus tareas y las sin asignar", () => {
  const tasks = [
    { id: "t1", title: "ABL", dueDate: "2026-12-15" },
    { title: "Antipulgas", dueDate: "2026-12-10", assignee: "a@x.com" },
    { title: "Service", dueDate: "2026-12-15", assignee: "b@x.com" },
    { title: "Futuro", dueDate: "2026-12-20", assignee: "a@x.com" },
    { title: "Hecha", dueDate: "2026-12-01", archived: true },
  ];
  const d = buildDigests(tasks, members, "2026-12-15");
  assert.equal(d["a@x.com"].title, "Hoy tenés 1 tarea y 1 vencida");
  assert.equal(d["a@x.com"].body, "Hoy: ABL. Vencidas: Antipulgas.");
  assert.equal(d["b@x.com"].title, "Hoy tenés 2 tareas");
  assert.deepEqual(d["a@x.com"].taskIds, ["t1"]);
});

test("sin nada pendiente no se manda nada", () => {
  assert.deepEqual(buildDigests([{ title: "x", dueDate: "2026-12-20" }], members, "2026-12-15"), {});
});

test("solo vencidas", () => {
  const d = buildDigests([{ title: "x", dueDate: "2026-12-01", assignee: "b@x.com" }], members, "2026-12-15");
  assert.equal(d["b@x.com"].title, "Tenés 1 tarea vencida");
});

test("hora de Buenos Aires", () => {
  assert.deepEqual(localNow(new Date("2026-12-15T02:30:00Z")), { today: "2026-12-14", hour: 23 });
  assert.deepEqual(localNow(new Date("2026-12-15T11:07:00Z")), { today: "2026-12-15", hour: 8 });
});

test("se manda una vez por día a partir de la hora elegida", () => {
  assert.equal(shouldSend({ hour: 7, today: "2026-12-15" }, 8, "2026-12-14"), false);
  assert.equal(shouldSend({ hour: 8, today: "2026-12-15" }, 8, "2026-12-14"), true);
  assert.equal(shouldSend({ hour: 10, today: "2026-12-15" }, 8, "2026-12-14"), true);
  assert.equal(shouldSend({ hour: 10, today: "2026-12-15" }, 8, "2026-12-15"), false);
});
