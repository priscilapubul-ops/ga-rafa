// Utilidades de interfaz compartidas por todas las pantallas.
const $modal = document.getElementById("modal");

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 2600);
}

export function openModal(html, onReady) {
  $modal.innerHTML = html;
  if (!$modal.open) $modal.showModal();
  $modal.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => $modal.close()));
  onReady?.($modal);
}

$modal.addEventListener("click", (e) => {
  if (e.target === $modal) $modal.close(); // tocar afuera cierra
});

import { categoryIcons } from "./config.js";

export const catIcon = (c) => categoryIcons[c] || "📌";
// Categoría con su ícono, ya escapada para HTML.
export const catLabel = (c) => `${catIcon(c)} ${esc(c)}`;
// Opción de un <select> con ícono (el valor guardado sigue siendo el nombre).
export const catOption = (c, selected) => `<option value="${esc(c)}" ${c === selected ? "selected" : ""}>${catLabel(c)}</option>`;
