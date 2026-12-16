// Comprobantes de gastos y pagos: foto del ticket, captura de una transferencia o PDF.
// Se guardan comprimidos en Firestore (colección "receipts", un documento por archivo),
// así no hace falta Firebase Storage ni el plan pago. Cada documento puede pesar hasta 1 MB.
import { store } from "./store.js";
import { esc, toast, openModal } from "./ui.js";

const MAX_CHARS = 900_000; // margen bajo el límite de 1 MB por documento
const MAX_FILES = 3;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("imagen"));
    img.src = URL.createObjectURL(file);
  });
}

// Achica la imagen hasta que entre en un documento. Las capturas largas mantienen el texto legible.
export async function compressImage(file) {
  const img = await loadImage(file);
  let maxSide = 1600;
  let quality = 0.78;
  for (let i = 0; i < 8; i++) {
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; // fondo blanco para PNG con transparencia
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", quality);
    if (data.length <= MAX_CHARS) {
      URL.revokeObjectURL(img.src);
      return data;
    }
    if (quality > 0.55) quality -= 0.1;
    else maxSide = Math.round(maxSide * 0.8);
  }
  throw new Error("grande");
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

async function prepare(file) {
  if (file.type === "application/pdf") {
    const data = await readAsDataURL(file);
    if (data.length > MAX_CHARS) throw new Error("pdf");
    return { data, type: "pdf", name: file.name };
  }
  if (!file.type.startsWith("image/")) throw new Error("tipo");
  return { data: await compressImage(file), type: "image", name: file.name };
}

// Abre un comprobante en grande (o el PDF en otra pestaña).
export async function showReceipt(id) {
  const r = await store.load("receipts", id);
  if (!r) return toast("No se encontró el comprobante");
  if (r.type === "pdf") {
    const blob = await (await fetch(r.data)).blob();
    window.open(URL.createObjectURL(blob), "_blank");
    return;
  }
  // Un segundo <dialog> encima del formulario, para no perder lo que se estaba editando.
  const v = document.createElement("dialog");
  v.className = "viewer";
  v.innerHTML = `<img src="${r.data}" alt="Comprobante"><button class="btn" type="button">Cerrar</button>`;
  document.body.appendChild(v);
  v.querySelector("button").onclick = () => v.close();
  v.addEventListener("click", (e) => e.target === v && v.close());
  v.addEventListener("close", () => v.remove());
  v.showModal();
}

// Sección "Comprobantes" dentro de un formulario. Devuelve un controlador para guardar al final.
export function receiptField(container, existingIds = []) {
  const state = { existing: [...existingIds], removed: [], pending: [] };

  const render = () => {
    const total = state.existing.length + state.pending.length;
    container.innerHTML = `
      <div class="receipts">
        ${state.existing.map((id) => `<span class="receipt" data-open="${esc(id)}">📎 Comprobante<button type="button" data-rm-old="${esc(id)}" aria-label="Quitar">✕</button></span>`).join("")}
        ${state.pending
          .map((p, i) =>
            p.type === "image"
              ? `<span class="receipt thumb"><img src="${p.data}" alt=""><button type="button" data-rm-new="${i}" aria-label="Quitar">✕</button></span>`
              : `<span class="receipt">📄 ${esc(p.name)}<button type="button" data-rm-new="${i}" aria-label="Quitar">✕</button></span>`
          )
          .join("")}
        ${total < MAX_FILES ? `<label class="receipt add">📷 Adjuntar foto, captura o PDF<input type="file" accept="image/*,application/pdf" hidden></label>` : ""}
      </div>`;
    container.querySelector("input[type=file]")?.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      toast("Preparando el archivo…");
      try {
        state.pending.push(await prepare(file));
        render();
      } catch (err) {
        console.error(err);
        toast(
          err.message === "pdf"
            ? "El PDF es muy pesado. Sacale una captura de pantalla y adjuntá la imagen."
            : err.message === "tipo"
            ? "Solo se pueden adjuntar imágenes o PDF."
            : "No se pudo preparar el archivo."
        );
      }
    });
    container.querySelectorAll("[data-rm-new]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        state.pending.splice(Number(b.dataset.rmNew), 1);
        render();
      })
    );
    container.querySelectorAll("[data-rm-old]").forEach((b) =>
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        state.removed.push(b.dataset.rmOld);
        state.existing = state.existing.filter((x) => x !== b.dataset.rmOld);
        render();
      })
    );
    container.querySelectorAll("[data-open]").forEach((el) => el.addEventListener("click", () => showReceipt(el.dataset.open)));
  };
  render();

  return {
    // Guarda los nuevos, borra los quitados y devuelve la lista final de ids.
    async commit(expenseId) {
      const ids = [...state.existing];
      for (const p of state.pending) ids.push(await store.save("receipts", { ...p, expenseId }));
      for (const id of state.removed) await store.remove("receipts", id).catch(() => {});
      return ids;
    },
    get changed() {
      return state.pending.length > 0 || state.removed.length > 0;
    },
  };
}

export async function removeReceipts(ids = []) {
  for (const id of ids) await store.remove("receipts", id).catch(() => {});
}
