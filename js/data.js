const day = (offset, hour) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
export function seed() {
  const date = new Date();
  date.setDate(date.getDate() + 365);
  const expiry = date.toISOString().slice(0, 10);
  const users = [
    {
      id: "u1",
      name: "João Silva",
      email: "motorista@flowdock.demo",
      role: "driver",
      password: "FlowDock123!",
      carrierId: "c1",
    },
    {
      id: "u2",
      name: "Equipe Atlântico",
      email: "transportadora@flowdock.demo",
      role: "carrier",
      password: "FlowDock123!",
      carrierId: "c1",
    },
    {
      id: "u3",
      name: "Operação Suape",
      email: "terminal@flowdock.demo",
      role: "terminal",
      password: "FlowDock123!",
    },
  ];
  const vehicles = [
    {
      id: "v1",
      plate: "PES-4A20",
      model: "Volvo FH",
      brand: "Volvo",
      size: "Pesado",
      type: "Carreta",
      rntrc: "DEMO-001",
      driverId: "u1",
      carrierId: "c1",
    },
    {
      id: "v2",
      plate: "REC-8B11",
      model: "Actros",
      brand: "Mercedes",
      size: "Pesado",
      type: "Cavalo mecânico",
      rntrc: "DEMO-002",
      driverId: "u1",
      carrierId: "c1",
    },
  ];
  const windows = [9, 10, 11, 13, 14, 15, 16].flatMap((h) =>
    [0, 30].map((m) => ({
      id: `w-${h}-${m}`,
      start: (() => {
        const d = new Date(day(1, h));
        d.setMinutes(m);
        return d.toISOString();
      })(),
      capacity: 2,
    })),
  );
  const documents = vehicles.flatMap((v) =>
    ["MOPP", "CIV", "CIPP", "RNTRC"].map((type) => ({
      id: `${v.id}-${type}`,
      vehicleId: v.id,
      type,
      expiry,
      status: "Aprovado",
      name: `${type} demonstrativo`,
    })),
  );
  return {
    users,
    vehicles,
    windows,
    documents,
    bookings: [
      {
        id: "FD-1001",
        vehicleId: "v1",
        driverId: "u1",
        carrierId: "c1",
        terminalId: "suape",
        windowId: windows[1].id,
        start: windows[1].start,
        eta: day(1, 10),
        operation: "Descarregamento",
        cargo: "Contêiner",
        dangerous: false,
        status: "Agendado",
        created: new Date().toISOString(),
        history: [],
      },
    ],
    docks: [
      { id: "Doca 01", status: "Disponível" },
      { id: "Doca 02", status: "Disponível" },
    ],
    settings: { duration: 30, tolerance: 15 },
    notifications: [],
    events: [],
    feedback: [],
    pending: [],
  };
}
