import test from "node:test";
import assert from "node:assert/strict";
import { computeShares, balances, whoOwes, monthSummary, pendingRecurring } from "../js/money.js";

const A = "a@x.com";
const B = "b@x.com";
const E = [A, B];
const settings = { shares: { [A]: 60, [B]: 40 } };

test("proporcional 60/40", () => {
  assert.deepEqual(computeShares(10000, { mode: "proportional" }, E, settings), { [A]: 6000, [B]: 4000 });
});

test("sin configuración, proporcional es 50/50", () => {
  assert.deepEqual(computeShares(100, { mode: "proportional" }, E, null), { [A]: 50, [B]: 50 });
});

test("el redondeo no pierde centavos", () => {
  const s = computeShares(100, { mode: "proportional" }, E, { shares: { [A]: 33.33, [B]: 66.67 } });
  assert.equal(s[A] + s[B], 100);
});

test("montos exactos y todo para uno", () => {
  assert.deepEqual(computeShares(500, { mode: "exact", exact: { [A]: 200, [B]: 300 } }, E), { [A]: 200, [B]: 300 });
  assert.deepEqual(computeShares(500, { mode: "full", fullTo: B }, E), { [A]: 0, [B]: 500 });
});

test("saldo: A pagó 10000 al 60/40, B le debe 4000; después B paga 1000", () => {
  const ex = [{ amount: 10000, paidBy: A, shares: { [A]: 6000, [B]: 4000 } }];
  assert.deepEqual(whoOwes(balances(ex, E)), { from: B, to: A, amount: 4000 });
  ex.push({ kind: "payment", amount: 1000, paidBy: B, paidTo: A });
  assert.deepEqual(whoOwes(balances(ex, E)), { from: B, to: A, amount: 3000 });
  ex.push({ kind: "payment", amount: 3000, paidBy: B, paidTo: A });
  assert.equal(whoOwes(balances(ex, E)), null);
});

test("resumen del mes ignora pagos y otros meses", () => {
  const ex = [
    { date: "2026-12-01", amount: 100, paidBy: A, category: "Perros", shares: { [A]: 60, [B]: 40 } },
    { date: "2026-12-05", amount: 50, paidBy: B, category: "Perros", shares: { [A]: 25, [B]: 25 } },
    { date: "2026-11-30", amount: 999, paidBy: B, category: "Auto", shares: { [A]: 0, [B]: 999 } },
    { kind: "payment", date: "2026-12-06", amount: 10, paidBy: B, paidTo: A },
  ];
  const s = monthSummary(ex, "2026-12", E);
  assert.equal(s.total, 150);
  assert.deepEqual(s.byCategory, { Perros: 150 });
  assert.deepEqual(s.paid, { [A]: 100, [B]: 50 });
  assert.deepEqual(s.share, { [A]: 85, [B]: 65 });
});

test("gastos fijos pendientes del mes", () => {
  const rec = [{ id: "luz" }, { id: "gas" }, { id: "viejo", active: false }, { id: "futuro", startMonth: "2027-01" }];
  const ex = [{ recurringId: "luz", month: "2026-12" }, { recurringId: "gas", month: "2026-11" }];
  assert.deepEqual(pendingRecurring(rec, ex, "2026-12").map((r) => r.id), ["gas"]);
});

import { compareMonths } from "../js/money.js";
test("comparación con el mes anterior", () => {
  const cur = { total: 150, byCategory: { Perros: 100, Auto: 50 } };
  const prev = { total: 100, byCategory: { Perros: 80, Salud: 20 } };
  const r = compareMonths(cur, prev);
  assert.equal(r.totalChange, 50);
  assert.deepEqual(r.rows.map((x) => [x.category, x.change]), [["Perros", 25], ["Auto", null], ["Salud", -100]]);
});
