// Envío automático del resumen diario. Lo corre GitHub Actions cada hora (.github/workflows/avisos.yml).
// Necesita el secreto FIREBASE_SERVICE_ACCOUNT con la clave de la cuenta de servicio de Firebase.
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { buildDigests, localNow, shouldSend } from "../../js/digest.js";

const APP_URL = "https://priscilapubul-ops.github.io/ga-rafa/#/hoy";
const force = process.argv.includes("--force"); // para probar a mano desde GitHub

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error("Falta el secreto FIREBASE_SERVICE_ACCOUNT.");
  process.exit(1);
}
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();

const now = localNow();
const settingsRef = db.doc("settings/main");
const settings = (await settingsRef.get()).data() || {};
const digestHour = settings.digestHour ?? 8;

if (!force && !shouldSend(now, digestHour, settings.lastDigestDate)) {
  console.log(`Nada que hacer: son las ${now.hour} h, el resumen sale a las ${digestHour} h (último: ${settings.lastDigestDate}).`);
  process.exit(0);
}

const members = (await db.doc("settings/members").get()).data()?.list || [];
const tasks = (await db.collection("tasks").get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const tokens = (await db.collection("pushTokens").get()).docs.map((d) => ({ ref: d.ref, ...d.data() }));
const digests = buildDigests(tasks, members, now.today);

let sent = 0;
for (const t of tokens) {
  const d = digests[t.email];
  if (!d) continue;
  try {
    await getMessaging().send({
      token: t.token,
      data: { title: d.title, body: d.body, url: APP_URL, taskIds: d.taskIds.join(",") },
      webpush: { headers: { Urgency: "high", TTL: "43200" } },
    });
    sent++;
  } catch (err) {
    console.warn(`No se pudo enviar a ${t.email}: ${err.code}`);
    if (["messaging/registration-token-not-registered", "messaging/invalid-argument"].includes(err.code)) {
      await t.ref.delete(); // dispositivo que ya no existe o desinstaló la app
    }
  }
}

await settingsRef.set({ lastDigestDate: now.today }, { merge: true });
console.log(`Resumen del ${now.today}: ${sent} aviso(s) enviado(s) a ${Object.keys(digests).length} persona(s).`);
