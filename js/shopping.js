// Lista de compras compartida. Los dos agregan y tildan; al terminar, el total se carga como gasto.
import { store } from "./store.js";
import { expenseCategories } from "./config.js";
import { members, emails, memberName } from "./members.js";
import { todayStr } from "./dates.js";
import { computeShares, percentages, money } from "./money.js";
import { data as expenseData } from "./expenses.js";
import { esc, toast, openModal, catOption } from "./ui.js";

export const shopping = { items: [] };
let refocus = false; // volver a poner el cursor en el campo después de agregar

const byAdded = (a, b) => (a.createdAt || 0) - (b.createdAt || 0);

export function viewCompras($view) {
  const pending = shopping.items.filter((i) => !i.checked).sort(byAdded);
  const done = shopping.items.filter((i) => i.checked).sort((a, b) => (a.checkedAt || 0) - (b.checkedAt || 0));
  const row = (i) => `
    <li class="card shop-item ${i.checked ? "got" : ""}" data-item="${esc(i.id)}">
      <button class="check ${i.checked ? "checked" : ""}" data-toggle="${esc(i.id)}" aria-label="${i.checked ? "Destildar" : "Tildar"} ${esc(i.name)}"></button>
      <div class="task-main" data-toggle="${esc(i.id)}">
        <div class="task-title">${esc(i.name)}</div>
        <div class="task-meta">${i.checked ? `lo tiene ${esc(memberName(i.checkedBy))}` : `agregó ${esc(memberName(i.createdBy))}`}</div>
      </div>
      <button class="icon-btn" data-del="${esc(i.id)}" aria-label="Borrar ${esc(i.name)}">✕</button>
    </li>`;

  $view.innerHTML = `
    <h2 class="page-title">Lista de compras 🛒</h2>
    <form class="add-item" id="add-item">
      <input name="name" placeholder="Agregar algo… (ej.: leche, pañales)" maxlength="60" autocomplete="off" aria-label="Agregar a la lista">
      <button class="btn" type="submit" aria-label="Agregar">+</button>
    </form>
    ${
      pending.length
        ? `<ul class="list">${pending.map(row).join("")}</ul>`
        : `<p class="empty" data-emoji="🧺">${done.length ? "¡Tenés todo! Ya podés cerrar la compra." : "La lista está vacía."}</p>`
    }
    ${
      done.length
        ? `<h2>En el carrito <span class="count">${done.length}</span></h2>
           <ul class="list">${done.map(row).join("")}</ul>
           <button class="btn wide-btn" id="finish">Terminé la compra: cargar gasto</button>
           <button class="btn secondary wide-btn" id="clear">Borrar tildados sin cargar gasto</button>`
        : ""
    }
    <div class="spacer"></div>`;

  const form = $view.querySelector("#add-item");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = form.name.value.trim();
    if (!name) return;
    form.name.value = "";
    refocus = true;
    await store.save("shopping", { name, checked: false });
  });
  $view.querySelectorAll("[data-toggle]").forEach((el) =>
    el.addEventListener("click", () => {
      const i = shopping.items.find((x) => x.id === el.dataset.toggle);
      if (!i) return;
      store.save("shopping", i.checked
        ? { id: i.id, checked: false, checkedBy: null, checkedAt: null }
        : { id: i.id, checked: true, checkedBy: store.user.email, checkedAt: Date.now() });
    })
  );
  $view.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => store.remove("shopping", b.dataset.del)));
  $view.querySelector("#clear")?.addEventListener("click", async (e) => {
    const b = e.currentTarget;
    if (!b.dataset.sure) {
      b.dataset.sure = "1";
      b.textContent = "¿Seguro? Tocá de nuevo";
      return;
    }
    await Promise.all(done.map((i) => store.remove("shopping", i.id)));
    toast("Lista limpia");
  });
  $view.querySelector("#finish")?.addEventListener("click", () => finishShopping(done));
  if (refocus) {
    refocus = false;
    form.name.focus();
  }
}

function finishShopping(items) {
  const p = percentages(expenseData.settings, emails);
  const pctLabel = emails.map((e) => Math.round(p[e])).join("/");
  openModal(
    `<form class="sheet" id="shop-exp">
      <h2>Cargar la compra</h2>
      <p class="small">${items.length} producto${items.length === 1 ? "" : "s"}: ${esc(items.map((i) => i.name).join(", "))}</p>
      <div class="two">
        <label>Total ($)<input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" required autofocus></label>
        <label>Pagó<select name="paidBy">${members.map((m) => `<option value="${esc(m.email)}" ${m.email === store.user.email ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select></label>
      </div>
      <div class="two">
        <label>Categoría<select name="category">${expenseCategories.map((c) => catOption(c, "Supermercado")).join("")}</select></label>
        <label>División<select name="mode">
          <option value="proportional">Proporcional (${pctLabel})</option>
          <option value="equal">Mitad y mitad</option>
        </select></label>
      </div>
      <label>Descripción<input name="desc" maxlength="80" value="Compra ${esc(todayStr().slice(8))}/${esc(todayStr().slice(5, 7))}"></label>
      <div class="row">
        <button class="btn" type="submit">Cargar gasto y limpiar lista</button>
        <button class="btn secondary" type="button" data-close>Cancelar</button>
      </div>
    </form>`,
    (m) => {
      const form = m.querySelector("#shop-exp");
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const amount = Number(form.amount.value);
        const split = { mode: form.mode.value };
        const date = todayStr();
        try {
          await store.save("expenses", {
            desc: form.desc.value.trim() || "Compra",
            amount,
            date,
            month: date.slice(0, 7),
            category: form.category.value,
            paidBy: form.paidBy.value,
            split,
            shares: computeShares(amount, split, emails, expenseData.settings),
            items: items.map((i) => i.name),
          });
          await Promise.all(items.map((i) => store.remove("shopping", i.id)));
          m.close();
          toast(`Compra de ${money(amount)} cargada en Gastos`);
        } catch (err) {
          console.error(err);
          toast("No se pudo guardar. Probá de nuevo.");
        }
      });
    }
  );
}
