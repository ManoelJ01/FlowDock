import { load, save, reset, getSession, setSession, event } from "./storage.js";
import { seed } from "./data.js";
import {
  STATES,
  computeQueue,
  documentIssues,
} from "./modules/queue-engine.js";
import {
  createBooking,
  transition,
  recalculate,
  notify,
} from "./modules/booking.js";
import { estimateArrival, SUAPE } from "./modules/eta-engine.js";
let storageFailure = null,
  state;
try {
  state = load();
} catch (error) {
  storageFailure = error;
  state = seed();
}
let session = getSession(),
  filter = "",
  statusFilter = "",
  watchId = null;
const cloneState = (value) => JSON.parse(JSON.stringify(value));
let lastSavedState = cloneState(state);
function writeState() {
  save(state);
  lastSavedState = cloneState(state);
}
const app = document.querySelector("#app");
const icons = {
  truck:
    '<path d="M10 17h4V5H2v12h3m9-9h4l4 4v5h-3m-9 0h9"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  route:
    '<circle cx="6" cy="19" r="2"/><path d="M9 19h7a5 5 0 0 0 0-10h-8a4 4 0 0 1 0-8"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  dock: '<path d="M3 21V8l9-5 9 5v13M3 10h18M8 21v-7h8v7"/>',
  chart: '<path d="M3 3v18h18M7 16l4-5 3 2 5-7"/>',
  logout:
    '<path d="M10 17l5-5-5-5M15 12H3M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  shield:
    '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
};
const icon = (k) =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k] || icons.grid}</svg>`;
const escape = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fmt = (s) =>
  s
    ? new Date(s).toLocaleString("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";
const time = (s) =>
  s
    ? new Date(s).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
const user = () => state.users.find((u) => u.id === session?.id);
const vehicle = (id) => state.vehicles.find((v) => v.id === id) || {};
const queue = () => recalculate(state);
const mine = () =>
  state.bookings.filter((b) =>
    session?.role === "driver"
      ? b.driverId === session.id
      : session?.role === "carrier"
        ? b.carrierId === user()?.carrierId
        : true,
  );
const route = () => location.hash.slice(1) || "dashboard";
const navs = {
  driver: [
    ["dashboard", "Início", "grid"],
    ["booking", "Agendar", "calendar"],
    ["trip", "Viagem", "route"],
    ["queue", "Fila", "list"],
    ["documents", "Documentos", "file"],
    ["history", "Histórico", "clock"],
    ["notifications", "Avisos", "bell"],
    ["profile", "Perfil", "user"],
  ],
  carrier: [
    ["dashboard", "Visão geral", "grid"],
    ["fleet", "Frota", "truck"],
    ["booking", "Agendar", "calendar"],
    ["tracking", "Acompanhar", "pin"],
    ["history", "Operações", "list"],
    ["notifications", "Avisos", "bell"],
  ],
  terminal: [
    ["dashboard", "Operação", "grid"],
    ["queue", "Fila", "list"],
    ["docks", "Docas", "dock"],
    ["history", "Agendamentos", "calendar"],
    ["reports", "Relatórios", "chart"],
    ["notifications", "Avisos", "bell"],
  ],
};
const labels = Object.fromEntries(
  Object.values(navs)
    .flat()
    .map(([id, title]) => [id, title]),
);
function unreadNoticeCount() {
  return state.notifications.filter(
    (n) => (session.role === "terminal" || n.userId === session.id) && !n.read,
  ).length;
}
function navList(target) {
  const count = unreadNoticeCount();
  return `<ul class="nav-list">${navs[session.role]
    .map(([id, label, symbol]) => {
      const active = target === id;
      const current = active ? 'aria-current="page"' : "";
      const accessible =
        id === "notifications" && count
          ? `aria-label="${label}: ${count} avisos não lidos"`
          : "";
      const badge =
        id === "notifications" && count
          ? `<span class="notification-count" aria-hidden="true">${count > 99 ? "99+" : count}</span>`
          : "";
      return `<li><a href="#${id}" class="${active ? "active" : ""}" ${current} ${accessible}>${icon(symbol)}<span>${label}</span>${badge}</a></li>`;
    })
    .join("")}</ul>`;
}
function updateTopbarShadow() {
  document
    .querySelector(".topbar")
    ?.classList.toggle("is-scrolled", window.scrollY > 2);
}
function toast(message) {
  const el = document.querySelector("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 4500);
}
function showFormError(form, message) {
  let alert = form.querySelector(".form-error");
  if (!alert) {
    alert = document.createElement("div");
    alert.className = "error-alert form-error";
    alert.setAttribute("role", "alert");
    alert.setAttribute("aria-live", "assertive");
    form.prepend(alert);
  }
  alert.textContent = message;
  alert.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function showActionError(button, message) {
  const target =
    button?.closest("dialog .modal-body, .panel") ||
    app.querySelector(".content") ||
    app;
  let alert = target.querySelector(":scope > .action-error");
  if (!alert) {
    alert = document.createElement("div");
    alert.className = "error-alert action-error";
    alert.setAttribute("role", "alert");
    alert.setAttribute("aria-live", "assertive");
    target.prepend(alert);
  }
  alert.textContent = message;
  alert.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function renderNotFound() {
  app.innerHTML = `<main class="system-error-page"><section class="system-error-card"><span class="error-code">404</span><h1>Página não encontrada</h1><p>Esse endereço não corresponde a uma página do FlowDock.</p><a class="btn btn-primary" href="#dashboard">Voltar ao início</a></section></main>`;
}
function renderAccessDenied() {
  app.innerHTML = `<main class="system-error-page"><section class="system-error-card"><span class="error-symbol">!</span><h1>Acesso não disponível</h1><p>Seu perfil não tem acesso a esta página. Volte ao início para continuar.</p><a class="btn btn-primary" href="#dashboard">Voltar ao início</a></section></main>`;
}
function renderFatalError(error) {
  console.error("Falha ao renderizar o FlowDock:", error);
  app.innerHTML = `<main class="system-error-page"><section class="system-error-card"><span class="error-symbol">!</span><h1>Não foi possível abrir esta tela</h1><p>Ocorreu um erro inesperado. Tente novamente ou volte ao início. Seus dados locais não foram apagados.</p><div class="actions"><button class="btn btn-primary" data-action="reload-app">Tentar novamente</button><a class="btn" href="#dashboard">Voltar ao início</a></div></section></main>`;
}
function renderStorageRecovery() {
  app.innerHTML = `<main class="system-error-page"><section class="system-error-card"><span class="error-symbol">!</span><h1>Não foi possível carregar seus dados</h1><p>${escape(storageFailure?.message || "O armazenamento local está indisponível.")}</p><p class="hint">Se os dados estiverem corrompidos, você pode restaurar a demonstração. Essa ação substitui os dados locais atuais.</p><div class="actions"><button class="btn" data-action="reload-app">Tentar novamente</button><button class="btn btn-danger" data-action="restore-storage">Restaurar dados de demonstração</button></div></section></main>`;
}
function persist() {
  writeState();
  render();
}
function metric(
  label,
  value,
  symbol = "chart",
  subtitle = "Dados locais de demonstração",
) {
  return `<div class="card">${icon(symbol)}<div class="metric">${escape(value)}</div><div class="card-label">${escape(label)}</div><small class="muted">${escape(subtitle)}</small></div>`;
}
const badge = (s) =>
  `<span class="badge ${["Disponível", "Aprovado", "Atendimento concluído", "Autorizado"].includes(s) ? "good" : ["Cancelado", "Reprovado", "Vencido", "Em manutenção"].includes(s) ? "bad" : ["Aguardando virtualmente", "Ocupada"].includes(s) ? "warn" : ""}">${escape(s)}</span>`;
function field(label, name, type = "text", value = "", attrs = "") {
  return `<div class="field"><label for="${name}">${label}</label><input id="${name}" name="${name}" type="${type}" value="${escape(value)}" ${attrs}></div>`;
}
function select(label, name, options, attrs = "") {
  return `<div class="field"><label for="${name}">${label}</label><select id="${name}" name="${name}" ${attrs}>${options.map(([v, l]) => `<option value="${escape(v)}">${escape(l)}</option>`).join("")}</select></div>`;
}
function heading(sub, title, desc, action = "") {
  return `<div class="page-heading"><div><p class="eyebrow">${escape(sub)}</p><h1>${escape(title)}</h1><p>${escape(desc)}</p></div>${action}</div>`;
}
function empty(text) {
  return `<div class="empty">${icon("truck")}<div>${escape(text)}</div></div>`;
}
function table(head, rows) {
  return `<div class="table-wrap"><table class="data-table"><thead><tr>${head.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.map((row) => `<tr>${row.map((cell, i) => `<td data-label="${escape(head[i])}">${cell}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${head.length}">${empty("Nenhum registro encontrado.")}</td></tr>`}</tbody></table></div>`;
}
function opRows(bookings) {
  return bookings.map((b) => [
    escape(b.id),
    escape(vehicle(b.vehicleId).plate),
    fmt(b.start),
    fmt(b.eta),
    badge(b.status),
    `<button class="btn btn-small" data-action="detail" data-id="${b.id}">Detalhes</button>`,
  ]);
}
function filters() {
  return `<div class="filters"><input id="search" aria-label="Buscar por placa ou identificação" placeholder="Buscar placa ou código" value="${escape(filter)}"><select id="status-filter" aria-label="Filtrar por status"><option value="">Todos os status</option>${[...STATES, "Cancelado"].map((s) => `<option ${statusFilter === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>`;
}
function filtered(bookings) {
  return bookings.filter(
    (b) =>
      (!filter ||
        `${b.id} ${vehicle(b.vehicleId).plate} ${state.users.find((u) => u.id === b.driverId)?.name}`
          .toLowerCase()
          .includes(filter.toLowerCase())) &&
      (!statusFilter || b.status === statusFilter),
  );
}
function login(register = false) {
  app.innerHTML = `<main class="cover-page"><header class="cover-header"><div class="cover-actions"><button class="btn cover-register" data-action="open-register">Criar conta</button><button class="btn cover-login" data-action="open-login">Entrar</button></div></header><footer class="cover-footer"><span>Equipe FlowDock</span></footer></main><dialog class="auth-dialog" id="auth-dialog"><button class="auth-close" data-action="close-login" aria-label="Fechar">×</button><div class="login-box"><p class="eyebrow">FLOWDOCK MVP</p><h2>${register ? "Criar conta" : "Bem-vindo de volta"}</h2><p class="muted">${register ? "Cadastre um motorista para explorar a plataforma." : "Acesse sua operação ou experimente um dos perfis."}</p><form id="${register ? "register-form" : "login-form"}">${
    register
      ? `<div class="form-grid">${field("Nome completo", "name", "text", "", 'required minlength="3"')}${field("CPF demonstrativo", "cpf", "text", "", 'required inputmode="numeric" maxlength="14" placeholder="000.000.000-00"')}${field("CNH demonstrativa", "cnh", "text", "", "required")}${select(
          "Categoria CNH",
          "category",
          ["C", "D", "E"].map((x) => [x, x]),
        )}${field("Telefone", "phone", "tel", "", "required")}${field("E-mail", "email", "email", "", "required")}${field("Senha", "password", "password", "", 'required minlength="8"')}${field("Confirmar senha", "confirm", "password", "", "required")}</div><p class="hint">Use apenas dados fictícios. A conta fica armazenada neste navegador.</p>`
      : `${field("E-mail", "email", "email", "", 'required autocomplete="username"')}${field("Senha", "password", "password", "", 'required autocomplete="current-password"')}<label class="checkline"><input type="checkbox" id="show-password"> Mostrar senha</label><label class="checkline"><input type="checkbox" name="remember"> Manter sessão neste navegador</label><button type="button" class="btn" data-action="recover">Esqueci minha senha</button>`
  }<button class="btn btn-primary" type="submit">${register ? "Criar conta" : "Entrar na plataforma"}</button></form><p class="hint">${register ? "Já tem conta?" : "Novo motorista?"} <button class="auth-switch" type="button" data-action="switch-auth" data-mode="${register ? "login" : "register"}">${register ? "Fazer login" : "Criar conta"}</button></p>${
    register
      ? ""
      : `<hr style="border:0;border-top:1px solid #e5eaf2;margin:25px 0"><p class="hint">Acesso rápido · senha FlowDock123!</p><div class="demo-buttons">${[
          ["driver", "Motorista"],
          ["carrier", "Transportadora"],
          ["terminal", "Terminal"],
        ]
          .map(
            ([r, l]) =>
              `<button class="btn" data-action="demo" data-role="${r}">${l}</button>`,
          )
          .join("")}</div>`
  }</div></dialog>`;
  if (register) document.querySelector("#auth-dialog").showModal();
}
function dashboard() {
  const bookings = mine(),
    active = bookings.filter(
      (b) => !["Cancelado", "Atendimento concluído"].includes(b.status),
    ),
    next = active.sort((a, b) => new Date(a.start) - new Date(b.start))[0],
    q = queue();
  if (session.role === "driver")
    return `${heading("Área do motorista", `Olá, ${user().name.split(" ")[0]}!`, "Sua próxima operação e a fila em um só lugar.", `<a class="btn btn-primary btn-gradient" href="#booking">${icon("plus")} Novo agendamento</a>`)}${next ? `<div class="hero"><div><small>PRÓXIMA OPERAÇÃO · ${escape(next.id)}</small><h2>${escape(vehicle(next.vehicleId).plate)} → Terminal Suape</h2><p>${escape(next.operation)} · ${escape(next.cargo)} · ${fmt(next.start)}</p>${badge(next.status)} <span style="margin-left:12px">ETA ${fmt(next.eta)}</span></div><a class="btn" href="#trip">Acompanhar viagem</a></div>` : empty("Você ainda não tem agendamentos ativos. Crie sua primeira operação.")}<div class="cards" style="margin-top:20px">${metric("Operações ativas", active.length, "calendar")}${metric("Posição na fila", q.find((x) => x.id === next?.id)?.position || "—", "list")}${metric("Veículos vinculados", state.vehicles.filter((v) => v.driverId === session.id).length, "truck")}${metric("Avisos não lidos", state.notifications.filter((n) => n.userId === session.id && !n.read).length, "bell")}</div><div class="two-col"><div class="panel"><h2>Seus agendamentos</h2>${table(["Código", "Placa", "Janela", "ETA", "Status", "Ação"], opRows(bookings.slice(0, 5)))}</div><div class="panel"><h2>Atualizações recentes</h2>${notices(true)}</div></div>`;
  const fleet = state.vehicles.filter((v) => v.carrierId === user()?.carrierId);
  const relevant = session.role === "carrier" ? bookings : state.bookings;
  return `${heading(session.role === "carrier" ? "Transportadora" : "Terminal Suape", session.role === "carrier" ? "Visão da frota" : "Painel operacional", "Informações calculadas dos registros locais de demonstração.", `<a class="btn btn-primary" href="#${session.role === "carrier" ? "booking" : "queue"}">${icon("list")} ${session.role === "carrier" ? "Agendar operação" : "Ver fila"}</a>`)}<div class="cards">${metric(session.role === "carrier" ? "Caminhões da frota" : "Agendamentos", session.role === "carrier" ? fleet.length : relevant.length, "truck")}${metric("Em rota", relevant.filter((b) => b.status === "Em rota").length, "route")}${metric("Aguardando", relevant.filter((b) => b.status === "Aguardando virtualmente").length, "clock")}${metric("Concluídos", relevant.filter((b) => b.status === "Atendimento concluído").length, "shield")}</div><div class="two-col"><div class="panel"><h2>${session.role === "carrier" ? "Operações da frota" : "Próximas chamadas"}</h2>${table(["Código", "Placa", "Janela", "ETA", "Status", "Ação"], opRows(session.role === "carrier" ? relevant : q.slice(0, 6)))}</div><div class="panel"><h2>${session.role === "carrier" ? "Distribuição dos estados" : "Situação das docas"}</h2>${session.role === "carrier" ? STATES.map((s) => `<div class="row"><span>${s}</span><strong>${relevant.filter((b) => b.status === s).length}</strong></div>`).join("") : state.docks.map((d) => `<div class="row"><strong>${escape(d.id)}</strong>${badge(d.status)}</div>`).join("")}<div class="actions"><a class="btn" href="#${session.role === "carrier" ? "fleet" : "docks"}">Ver detalhes</a></div></div></div>`;
}
function bookingPage() {
  const vehicles = state.vehicles.filter((v) =>
    session.role === "driver"
      ? v.driverId === session.id
      : v.carrierId === user()?.carrierId,
  );
  return `${heading("Operações", "Novo agendamento", "Selecione veículo, carga e horário. A disponibilidade é verificada ao confirmar.")}<div class="panel"><form id="booking-form" class="form-grid">${
    session.role === "carrier"
      ? select(
          "Motorista",
          "driverId",
          state.users
            .filter(
              (u) => u.role === "driver" && u.carrierId === user().carrierId,
            )
            .map((u) => [u.id, u.name]),
          "required",
        )
      : ""
  }${select("Terminal", "terminalId", [["suape", "Terminal demonstrativo · Suape"]])}${select(
    "Caminhão",
    "vehicleId",
    vehicles.map((v) => [v.id, `${v.plate} · ${v.model}`]),
    "required",
  )}${select("Operação", "operation", [
    ["Carregamento", "Carregamento"],
    ["Descarregamento", "Descarregamento"],
  ])}${select("Tipo de carga", "cargo", [
    ["Contêiner", "Contêiner"],
    ["Granel", "Granel"],
    ["Carga geral", "Carga geral"],
    ["Química", "Química"],
  ])}${select("Carga perigosa", "dangerous", [
    ["no", "Não"],
    ["yes", "Sim · exige MOPP, CIV, CIPP e RNTRC"],
  ])}<div class="field"><label for="date-window">Data e horário · vagas disponíveis</label><select name="windowId" id="date-window" required><option value="">Selecione uma janela</option>${state.windows
    .filter((w) => new Date(w.start) > new Date())
    .map((w) => {
      const occupied = state.bookings.filter(
        (b) =>
          b.windowId === w.id && !["Cancelado", "Vencido"].includes(b.status),
      ).length;
      return `<option value="${w.id}" ${occupied >= w.capacity ? "disabled" : ""}>${fmt(w.start)} · ${w.capacity - occupied}/${w.capacity} vagas</option>`;
    })
    .join(
      "",
    )}</select></div><div class="field wide"><label for="description">Descrição da operação</label><textarea name="description" id="description" maxlength="500" placeholder="Informações úteis para o terminal"></textarea></div><p class="hint wide">Certificados são verificados pelos metadados cadastrados neste navegador. Nenhum documento real é enviado.</p><div class="actions wide"><button class="btn btn-primary" type="submit">${icon("calendar")} Revisar agendamento</button></div></form></div>`;
}
function trip() {
  const b = mine()
    .filter((x) => !["Cancelado", "Atendimento concluído"].includes(x.status))
    .sort((a, c) => new Date(a.start) - new Date(c.start))[0];
  if (!b)
    return (
      heading("Motorista", "Acompanhar viagem", "") +
      empty("Nenhuma viagem ativa. Agende uma operação para começar.")
    );
  const q = queue().find((x) => x.id === b.id);
  return `${heading("Motorista", "Acompanhar viagem", `Operação ${b.id} · Terminal Suape`)}<div class="cards">${metric("Caminhão", vehicle(b.vehicleId).plate, "truck", "Veículo vinculado")}${metric("ETA", time(b.eta), "clock", fmt(b.eta))}${metric("Posição", q?.position || "—", "list", "Fila virtual")}${metric("Chamada prevista", time(q?.predicted), "bell", "Estimativa demonstrativa")}</div><div class="two-col"><div class="panel"><h2>Etapas da viagem</h2><div class="timeline">${STATES.map((s, i) => `<div class="step ${i < STATES.indexOf(b.status) ? "done" : i === STATES.indexOf(b.status) ? "current" : ""}"><strong>${s}</strong></div>`).join("")}</div><div class="actions">${STATES.indexOf(b.status) < 3 ? `<button class="btn btn-primary" data-action="advance" data-id="${b.id}">Avançar etapa</button>` : ""}<button class="btn" data-action="location" data-id="${b.id}">Usar minha localização</button><button class="btn" data-action="simulate" data-id="${b.id}">Simular chegada</button></div><p class="hint">Localização real somente enquanto esta página estiver ativa, mediante sua permissão. A simulação não representa GPS real.</p></div><div class="panel"><h2>Detalhes da operação</h2>${[
    ["Origem", "Não informada"],
    ["Destino", "Terminal demonstrativo · Suape"],
    ["Horário reservado", fmt(b.start)],
    ["Tipo de carga", b.cargo],
    ["Situação", b.status],
    ["Previsão de chamada", fmt(q?.predicted)],
  ]
    .map(
      ([k, v]) =>
        `<div class="row"><span>${k}</span><strong>${escape(v)}</strong></div>`,
    )
    .join(
      "",
    )}<button class="btn" data-action="detail" data-id="${b.id}">Ver histórico completo</button></div></div>`;
}
function queuePage() {
  const q = queue();
  const visible =
    session.role === "driver"
      ? q.filter((b) => b.driverId === session.id)
      : session.role === "carrier"
        ? q.filter((b) => b.carrierId === user()?.carrierId)
        : q;
  const first = q[0];
  return `${heading("Fila dinâmica", session.role === "driver" ? "Sua posição na fila" : "Fila operacional", "Ordem calculada por ETA, janela reservada, tolerância, documentos e disponibilidade das docas.", `<button class="btn" data-action="refresh">${icon("refresh")} Recalcular</button>`)}${session.role === "terminal" && first ? `<div class="hero"><div><small>PRÓXIMA RECOMENDAÇÃO</small><h2>${escape(vehicle(first.vehicleId).plate)} · posição ${first.position}</h2><p>${escape(first.reason)} Previsão ${fmt(first.predicted)}.</p></div><button class="btn" data-action="detail" data-id="${first.id}">Ver caminhão</button></div>` : ""}${session.role === "driver" && visible[0] ? `<div class="cards" style="margin-top:20px">${metric("Sua posição", visible[0].position, "list")}${metric("À frente", visible[0].position - 1, "truck")}${metric("Chamada prevista", time(visible[0].predicted), "bell")}${metric("ETA", time(visible[0].eta), "clock")}</div><div class="panel"><strong>Por que esta posição?</strong><p>${escape(visible[0].reason)}</p></div>` : ""}<div class="panel">${session.role === "terminal" ? filters() : ""}${table(
    ["Posição", "Placa", "Janela", "ETA", "Status", "Previsão", "Ação"],
    filtered(visible).map((b) => [
      String(b.position),
      escape(vehicle(b.vehicleId).plate),
      fmt(b.start),
      fmt(b.eta),
      badge(b.status),
      fmt(b.predicted),
      `<button class="btn btn-small" data-action="detail" data-id="${b.id}">Detalhes</button>`,
    ]),
  )}</div>`;
}
function documents() {
  const vehicles = state.vehicles.filter((v) => v.driverId === session.id);
  return `${heading("Motorista", "Documentos e certificados", "Metadados demonstrativos neste navegador. Não envie dados pessoais ou documentos reais.")}<div class="panel"><h2>Registrar documento</h2><form id="document-form" class="form-grid">${select(
    "Caminhão",
    "vehicleId",
    vehicles.map((v) => [v.id, v.plate]),
  )}${select(
    "Tipo",
    "type",
    ["DANFE", "CT-e", "MDF-e", "MOPP", "CIV", "CIPP", "RNTRC"].map((x) => [
      x,
      x,
    ]),
  )}${field("Validade do certificado", "expiry", "date")}${select(
    "Situação demonstrativa",
    "status",
    ["Enviado", "Em análise", "Aprovado", "Reprovado"].map((x) => [x, x]),
  )}${field("Arquivo (nome e metadados locais)", "file", "file", "", 'accept=".pdf,.png,.jpg,.jpeg"')}<div class="actions wide"><button class="btn btn-primary">Salvar metadados</button></div></form></div><div class="panel"><h2>Documentos cadastrados</h2>${table(
    ["Veículo", "Tipo", "Arquivo", "Validade", "Situação"],
    state.documents
      .filter((d) => vehicles.some((v) => v.id === d.vehicleId))
      .map((d) => [
        escape(vehicle(d.vehicleId).plate),
        escape(d.type),
        escape(d.name),
        escape(d.expiry || "—"),
        badge(
          d.expiry && new Date(d.expiry + "T23:59:59") < new Date()
            ? "Vencido"
            : d.status,
        ),
      ]),
  )}</div>`;
}
function fleet() {
  const vehicles = state.vehicles.filter(
    (v) => v.carrierId === user()?.carrierId,
  );
  return `${heading("Transportadora", "Gestão da frota", "Consulte veículos, motoristas e operações desta transportadora.", `<button class="btn btn-primary" data-action="vehicle">${icon("plus")} Cadastrar veículo</button>`)}<div class="panel">${filters()}${table(
    ["Placa", "Modelo", "Motorista", "Status", "Posição", "Ação"],
    vehicles
      .filter(
        (v) => !filter || v.plate.toLowerCase().includes(filter.toLowerCase()),
      )
      .map((v) => {
        const b = mine().find(
          (b) =>
            b.vehicleId === v.id &&
            !["Cancelado", "Atendimento concluído"].includes(b.status),
        );
        return [
          escape(v.plate),
          escape(v.model),
          escape(state.users.find((u) => u.id === v.driverId)?.name || "—"),
          badge(b?.status || "Sem viagem"),
          String(queue().find((q) => q.id === b?.id)?.position || "—"),
          b
            ? `<button class="btn btn-small" data-action="detail" data-id="${b.id}">Detalhes</button>`
            : "—",
        ];
      }),
  )}</div>`;
}
function tracking() {
  return `${heading("Transportadora", "Acompanhamento da frota", "ETA e localização demonstrativa. O GPS real depende do motorista nesta sessão.")}<div class="panel">${table(
    ["Caminhão", "Motorista", "ETA", "Distância", "Status", "Ação"],
    mine()
      .filter((b) => !["Cancelado", "Atendimento concluído"].includes(b.status))
      .map((b) => [
        escape(vehicle(b.vehicleId).plate),
        escape(state.users.find((u) => u.id === b.driverId)?.name || "—"),
        fmt(b.eta),
        b.distance
          ? `${b.distance.toFixed(1)} km · ${escape(b.locationSource || "simulação")}`
          : "Não disponível",
        badge(b.status),
        `<button class="btn btn-small" data-action="detail" data-id="${b.id}">Detalhes</button>`,
      ]),
  )}</div>`;
}
function docks() {
  return `${heading("Terminal", "Gestão de docas", "Capacidade, duração e tolerância para a fila dinâmica.", `<button class="btn btn-primary" data-action="add-dock">${icon("plus")} Adicionar doca</button>`)}<div class="dock-grid">${state.docks.map((d) => `<div class="dock"><h2>${escape(d.id)}</h2>${badge(d.status)}<p class="muted">${d.bookingId ? `Atendendo ${escape(d.bookingId)} · até ${fmt(d.until)}` : "Sem caminhão associado"}</p><div class="actions">${d.status === "Disponível" ? `<button class="btn btn-small" data-action="maintain" data-id="${d.id}">Manutenção</button>` : d.status === "Em manutenção" ? `<button class="btn btn-small" data-action="release" data-id="${d.id}">Reabrir</button>` : `<button class="btn btn-small" data-action="finish-dock" data-id="${d.id}">Concluir atendimento</button>`}</div></div>`).join("")}</div><div class="panel"><h2>Parâmetros operacionais</h2><form id="settings-form" class="form-grid">${field("Duração do atendimento (min)", "duration", "number", state.settings.duration, 'min="5" max="240" required')}${field("Tolerância de atraso (min)", "tolerance", "number", state.settings.tolerance, 'min="0" max="180" required')}${field("Capacidade por janela", "capacity", "number", state.windows[0]?.capacity || 2, 'min="1" max="100" required')}<div class="actions wide"><button class="btn btn-primary">Salvar parâmetros</button></div></form></div><div class="panel"><h2>Chamada e atendimento</h2>${table(
    ["Posição", "Caminhão", "Status", "Doca", "Ação"],
    queue().map((b) => [
      String(b.position),
      escape(vehicle(b.vehicleId).plate),
      badge(b.status),
      escape(b.dockId || "—"),
      `<button class="btn btn-small" data-action="advance" data-id="${b.id}">Próxima etapa</button>`,
    ]),
  )}</div>`;
}
function history() {
  return `${heading("Operações", session.role === "terminal" ? "Agendamentos do terminal" : "Histórico de operações", "Pesquise, consulte detalhes e acompanhe os estados.")}<div class="panel">${filters()}${table(
    ["Código", "Placa", "Janela", "ETA", "Status", "Ação"],
    opRows(
      filtered(
        mine()
          .slice()
          .sort((a, b) => new Date(b.created) - new Date(a.created)),
      ),
    ),
  )}</div>`;
}
function notices(compact = false) {
  const list = state.notifications
    .filter((n) => session.role === "terminal" || n.userId === session.id)
    .slice(0, compact ? 5 : 100);
  return list.length
    ? list
        .map(
          (n) =>
            `<div class="row"><div><strong>${escape(n.message)}</strong><div class="hint">${fmt(n.at)} ${n.read ? "" : "· Não lida"}</div></div>${!compact && !n.read ? `<button class="btn btn-small" data-action="read" data-id="${n.id}">Lida</button>` : ""}</div>`,
        )
        .join("")
    : empty("Nenhum aviso por enquanto.");
}
function notificationPage() {
  return `${heading("Avisos", "Central de notificações", "Atualizações locais da operação.", `<button class="btn" data-action="browser-notify">Ativar avisos do navegador</button>`)}<div class="panel">${notices()}</div>`;
}
function profile() {
  return `${heading("Conta", "Meu perfil", "Dados fictícios armazenados neste dispositivo.")}<div class="panel"><h2>Dados da conta</h2>${[
    ["Nome", user().name],
    ["E-mail", user().email],
    ["Telefone", user().phone || "Não informado"],
    ["CNH", user().cnh || "Não informada"],
  ]
    .map(
      ([k, v]) =>
        `<div class="row"><span>${k}</span><strong>${escape(v)}</strong></div>`,
    )
    .join(
      "",
    )}<div class="actions"><button class="btn" data-action="vehicle">${icon("plus")} Vincular caminhão</button><button class="btn btn-danger" data-action="reset">Restaurar dados iniciais</button></div></div><div class="panel"><h2>Veículos vinculados</h2>${
    state.vehicles
      .filter((v) => v.driverId === session.id)
      .map(
        (v) =>
          `<div class="row"><strong>${escape(v.plate)}</strong><span>${escape(v.brand)} · ${escape(v.model)}</span></div>`,
      )
      .join("") || empty("Nenhum veículo cadastrado.")
  }</div>`;
}
function reports() {
  const completed = state.bookings.filter(
    (b) => b.status === "Atendimento concluído",
  );
  const waits = completed
    .filter((b) => b.history.some((h) => h.message === "Status: No terminal"))
    .map((b) => {
      const arrived = b.history.find(
        (h) => h.message === "Status: Aguardando virtualmente",
      );
      const started = b.history.find(
        (h) => h.message === "Status: No terminal",
      );
      return arrived
        ? Math.max(0, (new Date(started.at) - new Date(arrived.at)) / 60000)
        : 0;
    });
  const average = waits.length
    ? (waits.reduce((a, b) => a + b, 0) / waits.length).toFixed(1)
    : "—";
  const delays = state.bookings.filter(
    (b) =>
      new Date(b.eta) > new Date(b.start) + state.settings.tolerance * 60000,
  ).length;
  return `${heading("Terminal", "Relatórios", "Métricas derivadas dos registros locais; não representam desempenho real.", `<button class="btn btn-primary" data-action="csv">${icon("file")} Exportar CSV</button>`)}<div class="cards">${metric("Atendidos", completed.length, "truck")}${metric("Espera média", average === "—" ? "—" : `${average} min`, "clock")}${metric("ETAs atrasados", delays, "route")}${metric("Eventos registrados", state.events.length, "chart")}</div><div class="panel"><h2>Operações registradas</h2>${table(["Código", "Placa", "Janela", "ETA", "Status", "Ação"], opRows(state.bookings))}</div><div class="panel"><h2>Eventos do MVP</h2>${table(
    ["Evento", "Horário", "Detalhe"],
    state.events
      .slice()
      .reverse()
      .slice(0, 30)
      .map((e) => [escape(e.type), fmt(e.at), escape(e.detail.id || "—")]),
  )}</div>`;
}
function modal(title, body) {
  document.querySelector("dialog")?.remove();
  const dialog = document.createElement("dialog");
  dialog.innerHTML = `<div class="modal-body"><div class="modal-head"><h2>${escape(title)}</h2><button class="btn btn-small" data-action="close" aria-label="Fechar">Fechar</button></div>${body}</div>`;
  document.body.append(dialog);
  dialog.showModal();
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove());
  return dialog;
}
function detail(id) {
  const b = mine().find((x) => x.id === id);
  if (!b) throw Error("Você não tem acesso a esta operação.");
  const v = vehicle(b.vehicleId),
    q = queue().find((x) => x.id === id),
    issues = b.dangerous
      ? documentIssues(
          state.documents.filter((d) => d.vehicleId === b.vehicleId),
          b.start,
        )
      : [];
  modal(
    `Operação ${id}`,
    `<div class="stack" style="margin-top:20px">${[
      ["Caminhão", v.plate],
      ["Motorista", state.users.find((u) => u.id === b.driverId)?.name],
      ["Transportadora", b.carrierId || "—"],
      ["Carga", `${b.cargo}${b.dangerous ? " · perigosa" : ""}`],
      ["Horário", fmt(b.start)],
      ["ETA", fmt(b.eta)],
      ["Status", b.status],
      ["Posição", q?.position || "—"],
      ["Doca", b.dockId || "—"],
      [
        "Documentação",
        issues.length
          ? `Irregular: ${issues.join(", ")}`
          : "Sem pendência identificada",
      ],
    ]
      .map(
        ([k, v]) =>
          `<div class="row"><span>${escape(k)}</span><strong>${escape(v)}</strong></div>`,
      )
      .join(
        "",
      )}</div><h3>Registro de mudanças</h3>${b.history.map((h) => `<div class="row"><span>${escape(h.message)}</span><small>${fmt(h.at)}</small></div>`).join("") || '<p class="muted">Sem alterações anteriores.</p>'}<div class="actions">${session.role === "terminal" && !["Cancelado", "Atendimento concluído"].includes(b.status) ? `<button class="btn btn-primary" data-action="advance" data-id="${id}">Avançar etapa</button><button class="btn" data-action="reschedule" data-id="${id}">Reagendar</button><button class="btn btn-danger" data-action="cancel" data-id="${id}">Cancelar</button>` : ""}${session.role === "driver" && b.status === "Atendimento concluído" && !state.feedback.some((f) => f.bookingId === id) ? `<button class="btn btn-primary" data-action="feedback" data-id="${id}">Avaliar atendimento</button>` : ""}</div>`,
  );
}
function renderPage() {
  if (storageFailure) {
    renderStorageRecovery();
    return;
  }
  state = load();
  session = getSession();
  const currentRoute = route();
  if (!session || !user()) {
    if (!["login", "register", "dashboard"].includes(currentRoute)) {
      renderNotFound();
      return;
    }
    session = null;
    login(currentRoute === "register");
    return;
  }
  const pages = {
    dashboard,
    booking: bookingPage,
    trip,
    queue: queuePage,
    documents,
    fleet,
    tracking,
    docks,
    history,
    reports,
    notifications: notificationPage,
    profile,
  };
  const permitted = navs[session.role]?.map((x) => x[0]) || [];
  if (!pages[currentRoute]) {
    renderNotFound();
    return;
  }
  if (!permitted.includes(currentRoute)) {
    renderAccessDenied();
    return;
  }
  const target = currentRoute;
  const title = labels[target];
  const content = pages[target]();
  app.innerHTML = `<div class="app-shell"><aside class="sidebar"><a class="brand" href="#dashboard"><img class="brand-logo" src="./assets/images/flowdock%20logo.png" alt="FlowDock"></a><nav class="nav" aria-label="Navegação principal">${navList(target)}</nav><div class="sidebar-foot">MVP demonstrativo<br>Dados neste navegador · Suape</div></aside><div class="main"><header class="topbar"><details class="mobile-menu"><summary aria-label="Abrir menu principal" title="Menu">${icon("menu")}</summary><nav class="mobile-menu-panel" aria-label="Navegação principal">${navList(target)}</nav></details><strong>${escape(title)}</strong><div class="topbar-actions"><span class="user-name muted">${escape(user().name)}</span><span class="avatar">${escape(user().name[0])}</span><button class="btn btn-small" data-action="logout">${icon("logout")} Sair</button></div></header>${!navigator.onLine ? '<div class="offline">Sem conexão. Exibindo o último estado local; alterações ficam pendentes neste navegador.</div>' : ""}<main class="content">${content}</main><footer class="site-footer"><span>Equipe FlowDock</span><span>Demonstração local · Suape, Pernambuco</span></footer></div></div>`;
  updateTopbarShadow();
  if (target !== "trip" && watchId !== null) {
    navigator.geolocation?.clearWatch(watchId);
    watchId = null;
  }
}
function render() {
  try {
    renderPage();
  } catch (error) {
    if (error?.name === "StorageError") {
      storageFailure = error;
      renderStorageRecovery();
    } else renderFatalError(error);
  }
}
function handleLocation(b, location, source) {
  const estimate = estimateArrival({
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
  });
  b.eta = estimate.eta;
  b.distance = estimate.distance;
  b.locationSource = source;
  if (estimate.near && STATES.indexOf(b.status) < 3)
    b.status = "Em aproximação";
  if (estimate.near && STATES.indexOf(b.status) === 3) {
    b.history.push({
      at: new Date().toISOString(),
      message: "Check-in pela área de aproximação (primeiro plano).",
    });
    event(state, "check-in realizado", { id: b.id });
  }
  b.history.push({
    at: new Date().toISOString(),
    message: `ETA atualizado por ${source}.`,
  });
  event(state, "ETA atualizado", { id: b.id });
  recalculate(state);
  persist();
  toast(`ETA ${fmt(b.eta)} · ${estimate.distance.toFixed(1)} km (${source}).`);
}
function csv() {
  const header = [
    "codigo",
    "placa",
    "motorista",
    "janela",
    "eta",
    "status",
    "carga",
  ];
  const rows = state.bookings.map((b) => [
    b.id,
    vehicle(b.vehicleId).plate,
    state.users.find((u) => u.id === b.driverId)?.name,
    b.start,
    b.eta,
    b.status,
    b.cargo,
  ]);
  const content = [header, ...rows]
    .map((row) =>
      row.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(";"),
    )
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + content], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "flowdock-operacoes.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  toast("CSV exportado.");
}
function vehicleForm() {
  modal(
    "Cadastrar veículo",
    `<form id="vehicle-form" class="form-grid" style="margin-top:22px">${field("Placa", "plate", "text", "", 'required pattern="[A-Za-z]{3}-?[0-9][A-Za-z0-9][0-9]{2}" placeholder="ABC-1D23"')}${field("Modelo", "model", "text", "", "required")}${field("Marca", "brand", "text", "", "required")}${select(
      "Porte",
      "size",
      ["Leve", "Médio", "Pesado"].map((x) => [x, x]),
    )}${field("Tipo", "type", "text", "", "required")}${field("RNTRC demonstrativo", "rntrc", "text", "", "required")}${
      session.role === "carrier"
        ? select(
            "Motorista",
            "driverId",
            state.users
              .filter(
                (u) => u.role === "driver" && u.carrierId === user().carrierId,
              )
              .map((u) => [u.id, u.name]),
          )
        : ""
    }<div class="actions wide"><button class="btn btn-primary">Cadastrar veículo</button></div></form>`,
  );
}
app.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target;
  const data = Object.fromEntries(new FormData(form));
  try {
    if (form.id === "login-form") {
      const account = state.users.find(
        (u) =>
          u.email.toLowerCase() === data.email.toLowerCase() &&
          u.password === data.password,
      );
      if (!account) throw Error("E-mail ou senha incorretos.");
      setSession(account, !!data.remember);
      location.hash = "dashboard";
      toast("Acesso realizado.");
    } else if (form.id === "register-form") {
      if (data.password !== data.confirm)
        throw Error("As senhas não conferem.");
      if (!/^\d{11}$/.test(data.cpf.replace(/\D/g, "")))
        throw Error("Informe 11 dígitos para o CPF fictício.");
      if (
        state.users.some(
          (u) => u.email.toLowerCase() === data.email.toLowerCase(),
        )
      )
        throw Error("E-mail já cadastrado.");
      const account = {
        id: crypto.randomUUID(),
        role: "driver",
        name: data.name.trim(),
        email: data.email.trim().toLowerCase(),
        password: data.password,
        cpf: data.cpf,
        cnh: data.cnh,
        category: data.category,
        phone: data.phone,
      };
      state.users.push(account);
      event(state, "cadastro concluído", { id: account.id });
      writeState();
      setSession(account, true);
      location.hash = "dashboard";
      toast("Conta de demonstração criada. Cadastre um caminhão no perfil.");
    } else if (form.id === "vehicle-form") {
      const plate = data.plate.toUpperCase().replace(/^([A-Z]{3})-?/, "$1-");
      if (state.vehicles.some((v) => v.plate === plate))
        throw Error("Placa já cadastrada.");
      const v = {
        id: crypto.randomUUID(),
        plate,
        model: data.model,
        brand: data.brand,
        size: data.size,
        type: data.type,
        rntrc: data.rntrc,
        driverId: data.driverId || session.id,
        carrierId: user().carrierId || null,
      };
      state.vehicles.push(v);
      persist();
      document.querySelector("dialog")?.close();
      toast("Veículo cadastrado.");
    } else if (form.id === "booking-form") {
      const driverId = session.role === "driver" ? session.id : data.driverId;
      const selected = state.vehicles.find((v) => v.id === data.vehicleId);
      if (!selected || selected.driverId !== driverId)
        throw Error("Selecione um veículo vinculado ao motorista.");
      const window = state.windows.find((w) => w.id === data.windowId);
      if (!window) throw Error("Selecione uma janela disponível.");
      const dangerous = data.dangerous === "yes";
      const issues = dangerous
        ? documentIssues(
            state.documents.filter((d) => d.vehicleId === selected.id),
            window.start,
          )
        : [];
      if (issues.length)
        throw Error(`Certificados irregulares: ${issues.join(", ")}.`);
      modal(
        "Confirmar agendamento",
        `<p>Revise os dados antes de reservar a vaga.</p><div class="stack"><div class="row"><span>Veículo</span><strong>${escape(selected.plate)}</strong></div><div class="row"><span>Janela</span><strong>${fmt(window.start)}</strong></div><div class="row"><span>Operação</span><strong>${escape(data.operation)} · ${escape(data.cargo)}</strong></div><div class="row"><span>Perigosa</span><strong>${dangerous ? "Sim" : "Não"}</strong></div></div><div class="actions"><button class="btn btn-primary" data-action="confirm-booking">Confirmar reserva</button></div>`,
      ).dataset.booking = JSON.stringify({
        vehicleId: selected.id,
        driverId,
        carrierId: selected.carrierId,
        terminalId: "suape",
        windowId: window.id,
        operation: data.operation,
        cargo: data.cargo,
        dangerous,
        description: data.description,
      });
    } else if (form.id === "document-form") {
      const file = form.querySelector("#file").files[0];
      if (file && file.size > 5e6)
        throw Error("O arquivo deve ter no máximo 5 MB.");
      if (["MOPP", "CIV", "CIPP", "RNTRC"].includes(data.type) && !data.expiry)
        throw Error("Informe a validade do certificado.");
      const doc = {
        id: crypto.randomUUID(),
        vehicleId: data.vehicleId,
        type: data.type,
        expiry: data.expiry,
        status: data.status,
        name: file?.name || "Sem arquivo",
        sentAt: new Date().toISOString(),
      };
      state.documents = state.documents.filter(
        (d) => !(d.vehicleId === doc.vehicleId && d.type === doc.type),
      );
      state.documents.push(doc);
      persist();
      toast("Metadados do documento salvos.");
    } else if (form.id === "settings-form") {
      state.settings.duration = Number(data.duration);
      state.settings.tolerance = Number(data.tolerance);
      state.windows.forEach((w) => (w.capacity = Number(data.capacity)));
      recalculate(state);
      persist();
      toast("Parâmetros atualizados.");
    } else if (form.id === "feedback-form") {
      state.feedback.push({
        bookingId: form.dataset.id,
        score: Number(data.score),
        comment: data.comment,
        at: new Date().toISOString(),
      });
      event(state, "feedback enviado", { id: form.dataset.id });
      persist();
      document.querySelector("dialog")?.close();
      toast("Obrigado pela avaliação.");
    }
  } catch (error) {
    if (error?.name === "StorageError") state = cloneState(lastSavedState);
    showFormError(
      form,
      error.message ||
        "Não foi possível concluir esta ação. Revise os dados e tente novamente.",
    );
  }
});
document.addEventListener("click", (e) => {
  const button = e.target.closest("[data-action]");
  if (!button) return;
  const { action, id, role } = button.dataset;
  try {
    if (action === "restore-storage") {
      state = reset();
      lastSavedState = cloneState(state);
      storageFailure = null;
      session = null;
      try {
        setSession(null);
      } catch {}
      location.hash = "login";
      render();
      return;
    } else if (action === "reload-app") {
      location.reload();
      return;
    } else if (
      action === "open-login" ||
      action === "open-register" ||
      action === "switch-auth"
    ) {
      const register =
        action === "open-register" ||
        (action === "switch-auth" && button.dataset.mode === "register");
      login(register);
      document.querySelector("#auth-dialog")?.showModal();
      return;
    } else if (action === "close-login") {
      document.querySelector("#auth-dialog")?.close();
      return;
    } else if (action === "demo") {
      const account = state.users.find(
        (u) => u.role === role && u.email.endsWith("@flowdock.demo"),
      );
      setSession(account, true);
      location.hash = "dashboard";
      render();
      toast(`Acesso de demonstração: ${account.name}.`);
    } else if (action === "logout") {
      setSession(null);
      location.hash = "login";
      render();
    } else if (action === "recover")
      toast("Demonstração: use FlowDock123! para as três contas iniciais.");
    else if (action === "close") document.querySelector("dialog")?.close();
    else if (action === "vehicle") vehicleForm();
    else if (action === "detail") detail(id);
    else if (action === "refresh") {
      recalculate(state);
      persist();
      toast("Fila recalculada.");
    } else if (action === "advance") {
      const b = state.bookings.find((x) => x.id === id);
      if (session.role === "driver" && STATES.indexOf(b.status) >= 3)
        throw Error("A próxima etapa depende do operador do terminal.");
      if (session.role === "carrier")
        throw Error("O operador do terminal controla o atendimento.");
      transition(state, id);
      persist();
      document.querySelector("dialog")?.close();
      toast("Status atualizado e fila recalculada.");
    } else if (action === "simulate") {
      const b = mine().find((x) => x.id === id);
      if (!b || session.role !== "driver")
        throw Error("Operação indisponível.");
      b.eta = new Date().toISOString();
      b.locationSource = "simulação";
      b.distance = 0;
      if (STATES.indexOf(b.status) < 3) b.status = "Em aproximação";
      if (b.status === "Em aproximação") {
        b.status = "Aguardando virtualmente";
        event(state, "check-in realizado", { id });
        b.history.push({
          at: new Date().toISOString(),
          message: "Check-in demonstrativo por chegada simulada.",
        });
      }
      recalculate(state);
      persist();
      toast("Chegada simulada registrada.");
    } else if (action === "location") {
      const b = mine().find((x) => x.id === id);
      if (!b || session.role !== "driver")
        throw Error("Operação indisponível.");
      if (!navigator.geolocation) throw Error("Geolocalização não disponível.");
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      watchId = navigator.geolocation.watchPosition(
        (position) => handleLocation(b, position, "GPS autorizado"),
        () =>
          toast(
            "Localização indisponível. Use a simulação de chegada se desejar.",
          ),
        { enableHighAccuracy: false, maximumAge: 60000, timeout: 15000 },
      );
      toast("Solicitando localização enquanto esta página estiver aberta.");
    } else if (action === "read") {
      const n = state.notifications.find((x) => x.id === id);
      if (n && (session.role === "terminal" || n.userId === session.id)) {
        n.read = true;
        persist();
      }
    } else if (action === "browser-notify") {
      if (!("Notification" in window))
        throw Error("Notificações do navegador indisponíveis.");
      Notification.requestPermission().then((p) =>
        toast(
          p === "granted"
            ? "Avisos do navegador autorizados."
            : "Os avisos internos continuam disponíveis.",
        ),
      );
    } else if (action === "add-dock") {
      if (session.role !== "terminal") throw Error("Acesso restrito.");
      state.docks.push({
        id: `Doca ${String(state.docks.length + 1).padStart(2, "0")}`,
        status: "Disponível",
      });
      persist();
      toast("Doca adicionada.");
    } else if (action === "maintain" || action === "release") {
      const dock = state.docks.find((d) => d.id === id);
      if (!dock || session.role !== "terminal" || dock.status === "Ocupada")
        throw Error("Doca indisponível.");
      dock.status = action === "maintain" ? "Em manutenção" : "Disponível";
      recalculate(state);
      persist();
      toast("Doca atualizada.");
    } else if (action === "finish-dock") {
      const dock = state.docks.find((d) => d.id === id);
      if (!dock?.bookingId) throw Error("Doca sem atendimento.");
      transition(state, dock.bookingId);
      persist();
      toast("Atendimento concluído.");
    } else if (action === "cancel") {
      if (session.role !== "terminal" || !confirm("Cancelar este agendamento?"))
        return;
      const b = state.bookings.find((x) => x.id === id);
      if (b.status === "No terminal")
        throw Error("Finalize o atendimento na doca antes.");
      b.status = "Cancelado";
      b.history.push({
        at: new Date().toISOString(),
        message: "Agendamento cancelado pelo terminal.",
      });
      notify(state, b.driverId, `Agendamento ${id} cancelado.`);
      recalculate(state);
      persist();
      document.querySelector("dialog")?.close();
      toast("Agendamento cancelado.");
    } else if (action === "reschedule") {
      const b = state.bookings.find((x) => x.id === id);
      if (b.status === "No terminal") throw Error("Atendimento em andamento.");
      modal(
        "Reagendar operação",
        `<p>Escolha uma janela com vaga.</p>${select(
          "Nova janela",
          "new-window",
          state.windows
            .filter(
              (w) =>
                new Date(w.start) > new Date() &&
                state.bookings.filter(
                  (x) =>
                    x.windowId === w.id &&
                    !["Cancelado", "Vencido"].includes(x.status),
                ).length < w.capacity,
            )
            .map((w) => [w.id, fmt(w.start)]),
        )}<div class="actions"><button class="btn btn-primary" data-action="save-reschedule" data-id="${id}">Salvar novo horário</button></div>`,
      );
    } else if (action === "save-reschedule") {
      const b = state.bookings.find((x) => x.id === id),
        w = state.windows.find(
          (w) => w.id === document.querySelector("#new-window")?.value,
        );
      if (!w) throw Error("Selecione uma janela.");
      if (
        b.dangerous &&
        documentIssues(
          state.documents.filter((d) => d.vehicleId === b.vehicleId),
          w.start,
        ).length
      )
        throw Error("Documentos obrigatórios irregulares para a nova data.");
      b.windowId = w.id;
      b.start = w.start;
      b.eta = w.start;
      b.status = "Agendado";
      b.history.push({
        at: new Date().toISOString(),
        message: `Reagendado para ${fmt(w.start)}.`,
      });
      notify(
        state,
        b.driverId,
        `Operação ${id} reagendada para ${fmt(w.start)}.`,
      );
      recalculate(state);
      persist();
      document.querySelector("dialog")?.close();
      toast("Reagendado.");
    } else if (action === "feedback") {
      modal(
        "Como foi sua experiência?",
        `<form id="feedback-form" data-id="${id}" class="stack" style="margin-top:20px">${select(
          "Avaliação de 1 a 5",
          "score",
          [1, 2, 3, 4, 5].map((x) => [x, String(x)]),
        )}<div class="field"><label for="comment">Comentário opcional</label><textarea name="comment" id="comment" maxlength="500"></textarea></div><button class="btn btn-primary">Enviar avaliação</button></form>`,
      );
    } else if (action === "csv") csv();
    else if (action === "reset") {
      if (
        !confirm(
          "Restaurar todos os dados demonstrativos deste navegador? Suas alterações locais serão apagadas.",
        )
      )
        return;
      state = reset();
      session = null;
      setSession(null);
      location.hash = "login";
      render();
      toast("Dados demonstrativos restaurados.");
    } else if (action === "confirm-booking") {
      const fields = JSON.parse(button.closest("dialog").dataset.booking);
      const booking = createBooking(state, fields);
      persist();
      document.querySelector("dialog")?.close();
      modal(
        "Agendamento confirmado",
        `<p>Seu comprovante demonstrativo foi gerado.</p><div class="illustration" style="height:110px">${icon("shield")}</div><div class="row"><span>Código</span><strong>${escape(booking.id)}</strong></div><div class="row"><span>Janela</span><strong>${fmt(booking.start)}</strong></div><p class="hint">Identificação ilustrativa; sem integração com portaria ou leitura QR.</p><a class="btn btn-primary" href="#history" onclick="this.closest('dialog').close()">Ver agendamentos</a>`,
      );
      toast("Vaga reservada.");
    }
  } catch (error) {
    if (error?.name === "StorageError") state = cloneState(lastSavedState);
    showActionError(
      button,
      error.message || "Não foi possível concluir esta ação. Tente novamente.",
    );
  }
});
app.addEventListener("change", (e) => {
  if (e.target.id === "show-password") {
    const input = document.querySelector("#password");
    if (input) input.type = e.target.checked ? "text" : "password";
  }
  if (e.target.id === "status-filter") {
    statusFilter = e.target.value;
    render();
  }
});
app.addEventListener("input", (e) => {
  if (e.target.closest("form"))
    e.target.closest("form").querySelector(".form-error")?.remove();
  if (e.target.id === "search") {
    filter = e.target.value;
    const caret = e.target.selectionStart;
    render();
    const search = document.querySelector("#search");
    search?.focus();
    search?.setSelectionRange(caret, caret);
  }
});
window.addEventListener("hashchange", () => {
  filter = "";
  statusFilter = "";
  render();
});
window.addEventListener("scroll", updateTopbarShadow, { passive: true });
window.addEventListener("online", () => {
  render();
  toast("Conexão restabelecida. Os registros permanecem neste navegador.");
});
window.addEventListener("offline", render);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
render();
