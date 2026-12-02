import { seed } from "./data.js";
const KEY = "flowdock-demo-v1";
export class StorageError extends Error {
  constructor(message, cause) {
    super(message, { cause });
    this.name = "StorageError";
  }
}
export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return seed();
    const data = JSON.parse(raw);
    if (
      !data ||
      !Array.isArray(data.users) ||
      !Array.isArray(data.bookings) ||
      !Array.isArray(data.vehicles)
    )
      throw new Error("Formato de dados inválido.");
    return data;
  } catch (error) {
    throw new StorageError(
      "Não foi possível ler os dados salvos neste navegador. Eles podem estar corrompidos ou o armazenamento pode estar bloqueado.",
      error,
    );
  }
}
export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    dispatchEvent(new Event("flowdock-change"));
  } catch (error) {
    const quota = error?.name === "QuotaExceededError";
    throw new StorageError(
      quota
        ? "O armazenamento deste navegador está cheio. Libere espaço ou exporte seus dados antes de tentar novamente."
        : "O navegador bloqueou o armazenamento. Verifique as permissões e tente novamente.",
      error,
    );
  }
}
export function reset() {
  const data = seed();
  save(data);
  return data;
}
export function getSession() {
  try {
    return JSON.parse(
      sessionStorage.getItem("flowdock-session") ||
        localStorage.getItem("flowdock-session") ||
        "null",
    );
  } catch {
    return null;
  }
}
export function setSession(user, remember) {
  sessionStorage.removeItem("flowdock-session");
  localStorage.removeItem("flowdock-session");
  if (user)
    (remember ? localStorage : sessionStorage).setItem(
      "flowdock-session",
      JSON.stringify({ id: user.id, role: user.role }),
    );
}
export function event(state, type, detail = {}) {
  state.events.push({ type, detail, at: new Date().toISOString() });
}
