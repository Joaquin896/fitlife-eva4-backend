import { useSyncExternalStore } from "react";

import { api } from "../api/client";

/**
 * Sincronización en vivo entre pestañas y usuarios.
 *
 * Cada pestaña mantiene abierta una consulta a /cambios/ (long polling): el
 * servidor responde apenas cambia la versión de algún tema (planes, clases,
 * reservas…) o a los 20 s si no pasó nada. Al detectar un cambio se emite el
 * evento "fitlife:cambios" con los temas afectados y cada useApi que muestra
 * esos datos se recarga en silencio.
 *
 * Así se gasta una solicitud cada ~20 s por pestaña, compatible con el límite
 * de 2 solicitudes/s de API Gateway, y el cambio llega en menos de un segundo.
 */

const ESPERA_SERVIDOR = 20;

// Qué temas afectan a cada ruta de la API. Una ruta que no aparece se recarga con cualquier cambio.
const TEMAS_POR_RUTA = [
  ["/planes", ["planes", "membresias"]],
  ["/socios", ["socios", "membresias", "pagos"]],
  ["/membresias", ["membresias", "pagos", "planes"]],
  ["/pagos", ["pagos", "membresias"]],
  ["/clases", ["clases", "sesiones"]],
  ["/sesiones", ["sesiones", "reservas", "clases"]],
  ["/reservas", ["reservas", "sesiones"]],
  ["/aforo", ["accesos", "sesiones", "reservas", "membresias"]],
  ["/accesos", ["accesos"]],
  ["/auth/me", ["socios", "membresias", "pagos"]],
  ["/recursos", []],
  ["/salud", []],
  ["/cambios", []],
];

export function temasDeRuta(path) {
  const encontrado = TEMAS_POR_RUTA.find(([prefijo]) => path.startsWith(prefijo));
  return encontrado ? encontrado[1] : null;
}

let conocidas = null; // { tema: version }
let generacion = 0;
let estado = "detenido"; // detenido | conectando | en-vivo | reconectando
const oyentes = new Set();

function cambiarEstado(nuevo) {
  if (estado === nuevo) return;
  estado = nuevo;
  oyentes.forEach((f) => f());
}

const suma = () => Object.values(conocidas || {}).reduce((a, b) => a + b, 0);
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const esperarVisible = () =>
  new Promise((resolver) => {
    const alCambiar = () => {
      if (document.visibilityState === "visible") {
        document.removeEventListener("visibilitychange", alCambiar);
        resolver();
      }
    };
    document.addEventListener("visibilitychange", alCambiar);
  });

function aplicar(temas) {
  if (!conocidas) {
    conocidas = { ...temas };
    return;
  }
  const cambiados = Object.keys(temas).filter((t) => temas[t] > (conocidas[t] ?? 0));
  Object.entries(temas).forEach(([t, v]) => {
    conocidas[t] = Math.max(conocidas[t] ?? 0, v);
  });
  if (cambiados.length) window.dispatchEvent(new CustomEvent("fitlife:cambios", { detail: cambiados }));
}

// Versiones producidas por las solicitudes de esta misma pestaña (cabecera X-Datos-Version):
// se registran como conocidas para no recargar dos veces por un cambio propio.
window.addEventListener("fitlife:datos-version", (e) => {
  if (!conocidas) return;
  String(e.detail)
    .split(",")
    .forEach((par) => {
      const [tema, version] = par.split(":");
      if (tema && version) conocidas[tema] = Math.max(conocidas[tema] ?? 0, Number(version));
    });
});

async function ciclo(gen) {
  let espera = 0; // la primera consulta sólo toma la línea base
  while (gen === generacion) {
    if (document.visibilityState === "hidden") {
      await esperarVisible();
      espera = 0; // al volver a la pestaña, ponerse al día de inmediato
      if (gen !== generacion) return;
    }
    try {
      const r = await api.get("/cambios/", { v: conocidas ? suma() : -1, espera });
      if (gen !== generacion) return;
      aplicar(r.temas);
      cambiarEstado("en-vivo");
      espera = ESPERA_SERVIDOR;
    } catch (err) {
      if (gen !== generacion || err.status === 401) return;
      cambiarEstado("reconectando");
      await dormir(err.status === 429 ? 5000 : 3000);
    }
  }
}

/** Inicia la sincronización (una sola por pestaña). Devuelve la función para detenerla. */
export function iniciarSincronizacion() {
  const gen = ++generacion;
  conocidas = null;
  cambiarEstado("conectando");
  void ciclo(gen);
  return () => {
    if (gen === generacion) {
      generacion++;
      cambiarEstado("detenido");
    }
  };
}

export function useEstadoVivo() {
  return useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    () => estado,
  );
}
