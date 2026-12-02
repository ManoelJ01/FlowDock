export const STATES = [
  "Agendado",
  "Em rota",
  "Em aproximação",
  "Aguardando virtualmente",
  "Autorizado",
  "No terminal",
  "Atendimento concluído",
];
export const requiredCertificates = ["MOPP", "CIV", "CIPP", "RNTRC"];
export const minutes = (value) => {
  const d = new Date(value);
  return d.getTime() / 60000;
};
export function documentIssues(documents, operationDate) {
  return requiredCertificates.filter((type) => {
    const doc = documents?.find((d) => d.type === type);
    return (
      !doc ||
      doc.status === "Reprovado" ||
      doc.status === "Vencido" ||
      !doc.expiry ||
      new Date(doc.expiry + "T23:59:59") < new Date(operationDate)
    );
  });
}
export function validateBooking(booking, state) {
  const window = state.windows.find((w) => w.id === booking.windowId);
  if (!window) throw Error("Selecione uma janela válida.");
  if (new Date(window.start) <= new Date())
    throw Error("Escolha uma janela futura.");
  if (
    state.bookings.filter(
      (b) =>
        b.windowId === window.id &&
        !["Cancelado", "Vencido"].includes(b.status),
    ).length >= window.capacity
  )
    throw Error("Janela lotada. Escolha outro horário.");
  if (booking.dangerous) {
    const issues = documentIssues(
      state.documents.filter((d) => d.vehicleId === booking.vehicleId),
      window.start,
    );
    if (issues.length)
      throw Error(`Documentação obrigatória irregular: ${issues.join(", ")}.`);
  }
  return true;
}
const active = (b) =>
  !["Cancelado", "Vencido", "Atendimento concluído"].includes(b.status);
export function computeQueue(
  bookings,
  {
    now = new Date(),
    duration = 30,
    tolerance = 15,
    docks = [{ status: "Disponível" }],
    documents = [],
  } = {},
) {
  const current = minutes(now),
    count = Math.max(
      1,
      docks.filter((d) => d.status !== "Em manutenção").length,
    );
  const eligible = bookings.filter(active).filter(
    (b) =>
      !b.dangerous ||
      !documentIssues(
        documents.filter((d) => d.vehicleId === b.vehicleId),
        b.start,
      ).length,
  );
  const pending = eligible.map((b) => ({
    ...b,
    slot: minutes(b.start),
    arrival: minutes(b.eta || b.start),
    late: minutes(b.eta || b.start) > minutes(b.start) + tolerance,
  }));
  const availability = Array.from({ length: count }, (_, i) => {
    const dock = docks.filter((d) => d.status !== "Em manutenção")[i];
    return dock?.status === "Ocupada" && dock.until
      ? Math.max(current, minutes(dock.until))
      : current;
  });
  const result = [];
  while (pending.length) {
    let dock = availability.indexOf(Math.min(...availability));
    let time = availability[dock];
    let arrived = pending.filter((b) => b.arrival <= time);
    if (!arrived.length) {
      time = Math.min(...pending.map((b) => b.arrival));
      arrived = pending.filter((b) => b.arrival <= time);
    }
    arrived.sort(
      (a, b) =>
        Number(a.late) - Number(b.late) ||
        (a.late ? a.arrival - b.arrival : a.slot - b.slot) ||
        a.arrival - b.arrival,
    );
    const pick = arrived[0];
    pending.splice(pending.indexOf(pick), 1);
    const start = Math.max(time, pick.arrival);
    availability[dock] = start + duration;
    result.push({
      ...pick,
      position: result.length + 1,
      predicted: new Date(start * 60000).toISOString(),
      dockIndex: dock,
      reason: pick.late
        ? "ETA após a tolerância: prioridade reavaliada."
        : "Dentro da janela: prioridade pelo horário reservado.",
    });
  }
  return result;
}
export function queueChanges(previous, next) {
  return next.flatMap((item) => {
    const old = previous.find((p) => p.id === item.id);
    if (!old || old.position === item.position) return [];
    return [
      {
        id: item.id,
        from: old.position,
        to: item.position,
        reason:
          item.position < old.position
            ? "Avançou porque outros veículos ainda não chegaram ou perderam a janela."
            : "Posição reavaliada conforme ETA e prioridade da janela.",
      },
    ];
  });
}
export function advanceStatus(status) {
  const i = STATES.indexOf(status);
  if (i < 0 || i === STATES.length - 1)
    throw Error("Não é possível avançar este atendimento.");
  return STATES[i + 1];
}
