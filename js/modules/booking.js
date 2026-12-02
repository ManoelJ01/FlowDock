import {
  validateBooking,
  computeQueue,
  queueChanges,
  advanceStatus,
} from "./queue-engine.js";
import { event } from "../storage.js";
export function notify(state, userId, message) {
  state.notifications.unshift({
    id: crypto.randomUUID(),
    userId,
    message,
    at: new Date().toISOString(),
    read: false,
  });
}
export function recalculate(state) {
  const previous = state.queue || [];
  state.queue = computeQueue(state.bookings, {
    duration: state.settings.duration,
    tolerance: state.settings.tolerance,
    docks: state.docks,
    documents: state.documents,
  });
  for (const change of queueChanges(previous, state.queue)) {
    const booking = state.bookings.find((b) => b.id === change.id);
    booking.history.push({
      at: new Date().toISOString(),
      message: change.reason,
    });
    notify(
      state,
      booking.driverId,
      `Fila: ${change.from}ª → ${change.to}ª posição. ${change.reason}`,
    );
    event(state, "posição alterada", change);
  }
  return state.queue;
}
export function createBooking(state, fields) {
  const window = state.windows.find((w) => w.id === fields.windowId);
  const booking = {
    id: `FD-${Date.now().toString(36).toUpperCase()}`,
    ...fields,
    start: window?.start,
    eta: window?.start,
    status: "Agendado",
    created: new Date().toISOString(),
    history: [],
  };
  validateBooking(booking, state);
  state.bookings.push(booking);
  event(state, "agendamento concluído", { id: booking.id });
  notify(
    state,
    booking.driverId,
    `Agendamento ${booking.id} confirmado para ${new Date(booking.start).toLocaleString("pt-BR")}.`,
  );
  recalculate(state);
  return booking;
}
export function transition(state, id) {
  const b = state.bookings.find((x) => x.id === id);
  if (!b) throw Error("Operação não encontrada.");
  const next = advanceStatus(b.status);
  if (next === "Autorizado" && b.dangerous) {
    validateDocumentsForExisting(state, b);
  }
  if (
    next === "No terminal" &&
    !state.docks.some((d) => d.status === "Disponível")
  )
    throw Error("Nenhuma doca disponível.");
  if (next === "No terminal") {
    const dock = state.docks.find((d) => d.status === "Disponível");
    dock.status = "Ocupada";
    dock.bookingId = id;
    dock.since = new Date().toISOString();
    dock.until = new Date(
      Date.now() + state.settings.duration * 60000,
    ).toISOString();
    b.dockId = dock.id;
    event(state, "atendimento iniciado", { id });
  }
  if (next === "Atendimento concluído") {
    const dock = state.docks.find((d) => d.bookingId === id);
    if (dock)
      Object.assign(dock, {
        status: "Disponível",
        bookingId: null,
        since: null,
        until: null,
      });
    event(state, "atendimento concluído", { id });
  }
  b.status = next;
  b.history.push({ at: new Date().toISOString(), message: `Status: ${next}` });
  notify(state, b.driverId, `Operação ${id}: ${next}.`);
  recalculate(state);
  return b;
}
function validateDocumentsForExisting(state, b) {
  const docs = state.documents.filter((d) => d.vehicleId === b.vehicleId);
  for (const type of ["MOPP", "CIV", "CIPP", "RNTRC"]) {
    const d = docs.find((x) => x.type === type);
    if (
      !d ||
      d.status !== "Aprovado" ||
      new Date(d.expiry + "T23:59:59") < new Date()
    )
      throw Error(`Certificado ${type} irregular.`);
  }
}
