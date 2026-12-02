import test from "node:test";
import assert from "node:assert/strict";
import {
  computeQueue,
  documentIssues,
  validateBooking,
  advanceStatus,
} from "../js/modules/queue-engine.js";
const at = (h, m = 0) => new Date(Date.UTC(2026, 5, 1, h, m)).toISOString();
const booking = (id, slot, arrival) => ({
  id,
  start: at(...slot),
  eta: at(...arrival),
  status: "Agendado",
  vehicleId: id,
});
test("PoC: atraso de 1h30 produz B, C, A e término 12h00", () => {
  const result = computeQueue(
    [
      booking("A", [10, 0], [11, 30]),
      booking("B", [10, 30], [9, 50]),
      booking("C", [11, 0], [10, 20]),
    ],
    { now: new Date(at(10)), duration: 30, tolerance: 15 },
  );
  assert.deepEqual(
    result.map((x) => x.id),
    ["B", "C", "A"],
  );
  assert.deepEqual(
    result.map((x) =>
      new Date(x.predicted).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC",
      }),
    ),
    ["10:00", "10:30", "11:30"],
  );
  assert.equal(
    new Date(+new Date(result[2].predicted) + 30 * 60000).toISOString(),
    at(12),
  );
});
test("PoC: X atrasado não ultrapassa Y e W no prazo", () => {
  const list = [
    booking("X", [10, 0], [10, 40]),
    booking("Y", [10, 30], [10, 0]),
    booking("W", [11, 0], [10, 10]),
  ];
  assert.deepEqual(
    computeQueue(list, {
      now: new Date(at(10)),
      duration: 30,
      tolerance: 15,
    }).map((x) => x.id),
    ["Y", "W", "X"],
  );
});
test("PoC: CIPP vencido impede G, F e H continuam aptos", () => {
  const docs = ["MOPP", "CIV", "CIPP", "RNTRC"].map((type) => ({
    type,
    expiry: type === "CIPP" ? "2026-05-31" : "2027-01-01",
    status: "Aprovado",
  }));
  assert.deepEqual(documentIssues(docs, at(10)), ["CIPP"]);
  const state = {
    windows: [{ id: "w", start: at(10), capacity: 2 }],
    bookings: [],
    documents: docs.map((d) => ({ ...d, vehicleId: "G" })),
  };
  assert.throws(
    () =>
      validateBooking(
        { windowId: "w", vehicleId: "G", dangerous: true },
        state,
      ),
    /janela futura|CIPP/,
  );
  assert.deepEqual(
    computeQueue(
      [
        booking("G", [10, 0], [10, 0]),
        booking("F", [10, 30], [10, 0]),
        booking("H", [11, 0], [10, 10]),
      ].map((b) => ({ ...b, dangerous: b.id === "G" })),
      { now: new Date(at(10)), documents: state.documents },
    ).map((x) => x.id),
    ["F", "H"],
  );
});
test("capacidade é respeitada e estados seguem sequência", () => {
  const future = new Date(Date.now() + 86400000).toISOString();
  const state = {
    windows: [{ id: "w", start: future, capacity: 1 }],
    bookings: [{ windowId: "w", status: "Agendado" }],
    documents: [],
  };
  assert.throws(() => validateBooking({ windowId: "w" }, state), /lotada/);
  assert.equal(advanceStatus("Agendado"), "Em rota");
  assert.throws(() => advanceStatus("Atendimento concluído"));
});
