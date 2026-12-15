// Integrantes del hogar. Se guardan en Firebase (documento settings/members), no en el código,
// para que los mails no queden públicos. Los arreglos se actualizan en el lugar.
export const members = [];
export const emails = [];

export function setMembers(list) {
  members.splice(0, members.length, ...list.map((m) => ({ email: m.email.toLowerCase(), name: m.name })));
  emails.splice(0, emails.length, ...members.map((m) => m.email));
}

export function memberName(email) {
  return members.find((m) => m.email === email)?.name || email || "";
}
