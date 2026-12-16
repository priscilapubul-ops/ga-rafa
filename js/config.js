// Configuración de Ga-Rafa.
// 1) Pegá acá el bloque firebaseConfig que te da Firebase (Configuración del proyecto → Tus apps).
// Los integrantes del hogar NO van acá (este archivo es público): la app los pide la primera vez
// y los guarda en Firebase. Si apiKey queda vacío, la app arranca en "modo demo" en este navegador.

export const firebaseConfig = {
  apiKey: "AIzaSyDB1uTeq_ADZ_gLZVQ60xbBlWxiuNGVbKg",
  authDomain: "ga-rafa.firebaseapp.com",
  projectId: "ga-rafa",
  storageBucket: "ga-rafa.firebasestorage.app",
  messagingSenderId: "383401834251",
  appId: "1:383401834251:web:cc5cd8da96f553ddcfd40e",
};

// Integrantes de ejemplo, solo para el modo demo.
export const demoMembers = [
  { email: "priscila@example.com", name: "Priscila" },
  { email: "pareja@example.com", name: "Pareja" },
];

export const defaultCategories = ["Hogar", "Auto", "Tareas básicas", "Perros", "Bebé"];

export const expenseCategories = ["Casa y servicios", "Supermercado", "Auto", "Perros", "Bebé", "Salud", "Salidas", "Otros"];

// Google Calendar: calendario compartido "Hogar" y el ID de cliente OAuth (Google Cloud → Credenciales).
// Ninguno de los dos es secreto: el calendario solo lo pueden ver las cuentas con las que está compartido.
export const calendarConfig = {
  calendarId: "d02fd1300e2793946514828788e7fc05839f84f4f2978068629d288cfb6b25e2@group.calendar.google.com",
  clientId: "383401834251-tu3l5rekh4a83pep1co04amiedi93lp7.apps.googleusercontent.com",
  timeZone: "America/Argentina/Buenos_Aires",
};

// Avisos: clave pública de "Certificados push web" (Firebase → Configuración → Cloud Messaging).
export const pushConfig = {
  vapidKey: "BDdvb4cw1Fl4-eMop6Aie-aP7oDi8BmZwIwOPsa0ozsMb15CqUvpQdhr8_ABn9KppcryHgtrRzXmMZHzkbfFbS8",
};

// Ícono de cada categoría (tareas y gastos). Se puede cambiar por cualquier emoji.
export const categoryIcons = {
  Hogar: "🏠",
  Auto: "🚗",
  "Tareas básicas": "🧹",
  Perros: "🐶",
  Bebé: "👶",
  "Casa y servicios": "💡",
  Supermercado: "🛒",
  Salud: "🩺",
  Salidas: "🍽️",
  Otros: "📦",
};
