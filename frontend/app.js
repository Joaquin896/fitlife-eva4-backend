// FitLife – Frontend separado (EC2 frontend) que consume la API REST vía API Gateway con JWT.
"use strict";

const API = window.FITLIFE_CONFIG.API_BASE.replace(/\/$/, "");
// Los tokens se guardan en sessionStorage (se borran al cerrar la pestaña).
// El access token dura 15 min; el refresh rota y se revoca al cerrar sesión.
const almacen = window.sessionStorage;
let perfil = null;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function esc(texto) {
  const d = document.createElement("div");
  d.textContent = texto == null ? "" : String(texto);
  return d.innerHTML;
}

function aviso(msg) {
  const el = $("#mensaje");
  el.textContent = msg;
  el.classList.add("visible");
  clearTimeout(aviso._t);
  aviso._t = setTimeout(() => el.classList.remove("visible"), 3500);
}

async function refrescarToken() {
  const refresh = almacen.getItem("refresh");
  if (!refresh) return false;
  const r = await fetch(`${API}/api/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!r.ok) return false;
  const data = await r.json();
  almacen.setItem("access", data.access);
  if (data.refresh) almacen.setItem("refresh", data.refresh);
  return true;
}

// Cliente HTTP: envía JSON y el JWT en la cabecera Authorization.
async function api(ruta, { method = "GET", body, reintento = true } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const access = almacen.getItem("access");
  if (access) headers.Authorization = `Bearer ${access}`;
  const r = await fetch(`${API}${ruta}`, {
    method, headers, body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401 && reintento && (await refrescarToken())) {
    return api(ruta, { method, body, reintento: false });
  }
  if (r.status === 401) { cerrarSesionLocal(); throw new Error("Sesión expirada. Ingrese nuevamente."); }
  if (r.status === 429) throw new Error("Demasiadas solicitudes (429): límite de API Gateway alcanzado. Espere un momento.");
  let data = null;
  try { data = await r.json(); } catch (e) { /* 204 sin cuerpo */ }
  if (!r.ok) {
    const msg = data && (data.detail || Object.entries(data).map(([k, v]) => `${k}: ${v}`).join(" · "));
    throw new Error(msg || `Error HTTP ${r.status}`);
  }
  return data;
}

// ---------------- Sesión ----------------
$("#api-base").textContent = API;

$("#form-login").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  $("#login-error").textContent = "";
  const f = new FormData(ev.target);
  try {
    const r = await fetch(`${API}/api/token/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: f.get("username"), password: f.get("password") }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 429 ? "Demasiados intentos, espere." : (data.detail || "Credenciales inválidas"));
    almacen.setItem("access", data.access);
    almacen.setItem("refresh", data.refresh);
    ev.target.reset();
    await iniciarApp();
  } catch (e) {
    $("#login-error").textContent = e.message;
  }
});

$("#btn-salir").addEventListener("click", async () => {
  try { await api("/api/token/logout/", { method: "POST", body: { refresh: almacen.getItem("refresh") } }); } catch (e) { /* ignorar */ }
  cerrarSesionLocal();
});

function cerrarSesionLocal() {
  almacen.clear();
  perfil = null;
  $("#vista-app").classList.add("oculto");
  $("#usuario").classList.add("oculto");
  $("#vista-login").classList.remove("oculto");
}

async function iniciarApp() {
  perfil = await api("/api/me/");
  $("#usuario-nombre").textContent = perfil.nombre || perfil.username;
  $("#usuario-rol").textContent = perfil.es_personal ? "Recepción" : (perfil.socio ? "Socio" : "Usuario");
  $$("[data-personal]").forEach((el) => el.classList.toggle("oculto", !perfil.es_personal));
  $("#vista-login").classList.add("oculto");
  $("#usuario").classList.remove("oculto");
  $("#vista-app").classList.remove("oculto");
  mostrarTab("planes");
}

// ---------------- Pestañas ----------------
const cargadores = { planes: cargarPlanes, clases: cargarClases, socios: cargarSocios, recursos: cargarRecursos, estado: cargarEstado };
$$(".tabs button").forEach((b) => b.addEventListener("click", () => mostrarTab(b.dataset.tab)));
function mostrarTab(nombre) {
  $$(".tabs button").forEach((b) => b.classList.toggle("activo", b.dataset.tab === nombre));
  $$(".tab").forEach((t) => t.classList.toggle("oculto", t.id !== `tab-${nombre}`));
  cargadores[nombre]().catch((e) => aviso(e.message));
}

// ---------------- Planes: CRUD completo ----------------
async function cargarPlanes() {
  const data = await api("/api/planes/");
  $("#tabla-planes").innerHTML = data.results.map((p) => `
    <tr><td>${p.id}</td><td>${esc(p.nombre)}</td><td>$${Number(p.precio).toLocaleString("es-CL")}</td>
    <td>${p.duracion_dias}</td><td>${p.activo ? "Sí" : "No"}</td>
    <td>${perfil.es_personal ? `<button class="btn mini sec" data-editar='${esc(JSON.stringify(p))}'>Editar</button>
        <button class="btn mini peligro" data-borrar="${p.id}">Eliminar</button>` : ""}</td></tr>`).join("");
  $$("[data-editar]").forEach((b) => b.addEventListener("click", () => editarPlan(JSON.parse(b.dataset.editar))));
  $$("[data-borrar]").forEach((b) => b.addEventListener("click", () => borrarPlan(b.dataset.borrar)));
}

function editarPlan(p) {
  const f = $("#form-plan");
  f.id.value = p.id; f.nombre.value = p.nombre; f.precio.value = p.precio;
  f.duracion_dias.value = p.duracion_dias; f.activo.checked = p.activo;
  $("#btn-plan").textContent = `Guardar (PUT #${p.id})`;
}

function limpiarPlan() {
  $("#form-plan").reset();
  $("#form-plan").id.value = "";
  $("#btn-plan").textContent = "Crear";
}
$("#btn-plan-cancelar").addEventListener("click", limpiarPlan);

$("#form-plan").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const body = {
    nombre: f.nombre.value.trim(), precio: Number(f.precio.value),
    duracion_dias: Number(f.duracion_dias.value), activo: f.activo.checked, descripcion: "",
  };
  try {
    if (f.id.value) {
      await api(`/api/planes/${f.id.value}/`, { method: "PUT", body });
      aviso(`Plan #${f.id.value} actualizado en PostgreSQL (RDS).`);
    } else {
      const nuevo = await api("/api/planes/", { method: "POST", body });
      aviso(`Plan #${nuevo.id} creado (201) y guardado en PostgreSQL (RDS).`);
    }
    limpiarPlan();
    await cargarPlanes();
  } catch (e) { aviso(e.message); }
});

async function borrarPlan(id) {
  try {
    await api(`/api/planes/${id}/`, { method: "DELETE" });
    aviso(`Plan #${id} eliminado (204).`);
    await cargarPlanes();
  } catch (e) { aviso(e.message); }
}

// ---------------- Clases / reservas ----------------
async function cargarClases() {
  const [sesiones, reservas] = await Promise.all([api("/api/sesiones/"), api("/api/reservas/")]);
  $("#tabla-sesiones").innerHTML = sesiones.results.map((s) => `
    <tr><td>${esc(s.clase_nombre || s.clase)}</td><td>${esc(s.inicio)}</td>
    <td>${esc(s.confirmadas ?? "")}/${esc(s.cupo_maximo ?? "")}</td>
    <td>${perfil.socio ? `<button class="btn mini" data-reservar="${s.id}">Reservar</button>` : ""}</td></tr>`).join("");
  $("#tabla-reservas").innerHTML = reservas.results.map((r) => `
    <tr><td>${r.id}</td><td>${esc(r.sesion_detalle || r.sesion)}</td><td>${esc(r.estado)}</td>
    <td>${r.estado !== "CANCELADA" ? `<button class="btn mini peligro" data-cancelar="${r.id}">Cancelar</button>` : ""}</td></tr>`).join("");
  $$("[data-reservar]").forEach((b) => b.addEventListener("click", async () => {
    try { const r = await api(`/api/sesiones/${b.dataset.reservar}/reservar/`, { method: "POST", body: {} }); aviso(`Reserva ${r.estado}`); await cargarClases(); }
    catch (e) { aviso(e.message); }
  }));
  $$("[data-cancelar]").forEach((b) => b.addEventListener("click", async () => {
    try { await api(`/api/reservas/${b.dataset.cancelar}/cancelar/`, { method: "POST", body: {} }); aviso("Reserva cancelada"); await cargarClases(); }
    catch (e) { aviso(e.message); }
  }));
}

// ---------------- Socios ----------------
async function cargarSocios() {
  if (!perfil.es_personal) return;
  const data = await api("/api/socios/");
  $("#tabla-socios").innerHTML = data.results.map((s) => `
    <tr><td>${s.id}</td><td>${esc(s.username)}</td><td>${esc(s.first_name)} ${esc(s.last_name)}</td>
    <td>${esc(s.rut)}</td><td>${esc(s.estado_membresia || "-")}</td></tr>`).join("");
}

// ---------------- Recursos S3 ----------------
async function cargarRecursos() {
  const data = await api("/api/recursos/");
  const ul = $("#lista-recursos");
  if (!data.archivos.length) { ul.innerHTML = `<li class="muted">${esc(data.detail || "Sin archivos")}</li>`; return; }
  ul.innerHTML = data.archivos.map((a) => {
    const url = new URL(a.url);
    const seguro = url.protocol === "https:" ? url.href : "#";
    return `<li><a href="${esc(seguro)}" target="_blank" rel="noopener noreferrer">${esc(a.nombre)}</a>
      <span class="muted small">(${(a.tamano_bytes / 1024).toFixed(1)} KB · expira en ${a.expira_en_segundos}s)</span></li>`;
  }).join("");
}

// ---------------- Estado y prueba de rate limit ----------------
async function cargarEstado() {
  $("#salud").textContent = JSON.stringify(await api("/api/salud/"), null, 2);
}

$("#btn-rafaga").addEventListener("click", async () => {
  const n = Math.min(100, Math.max(1, Number($("#n-solicitudes").value) || 20));
  $("#resultado-rafaga").textContent = `Enviando ${n} solicitudes simultáneas...`;
  const inicio = performance.now();
  const codigos = await Promise.all(Array.from({ length: n }, () =>
    fetch(`${API}/api/salud/`).then((r) => r.status).catch(() => "error")));
  const conteo = codigos.reduce((acc, c) => ((acc[c] = (acc[c] || 0) + 1), acc), {});
  $("#resultado-rafaga").textContent =
    `Total: ${n} en ${Math.round(performance.now() - inicio)} ms\n` +
    Object.entries(conteo).map(([c, k]) => `HTTP ${c}: ${k}`).join("\n") +
    `\nSecuencia: ${codigos.join(" ")}`;
});

// Reanudar sesión si hay token en esta pestaña
if (almacen.getItem("access")) iniciarApp().catch(() => cerrarSesionLocal());
