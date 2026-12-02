import { useCallback, useEffect, useState } from "react";

import { api } from "../api/client";
import { temasDeRuta } from "./vivo";

/**
 * Carga un recurso GET y expone { data, error, loading, reload }.
 * Vuelve a pedirlo cuando cambian `path` o `params` (comparados por valor),
 * si se indica `interval` cada `interval` milisegundos y, en silencio, cada vez
 * que la sincronización en vivo avisa que cambiaron sus datos (lib/vivo.js).
 */
export function useApi(path, params, { enabled = true, interval } = {}) {
  const clave = `${path}?${JSON.stringify(params ?? {})}`;
  const [version, setVersion] = useState(0);
  const [estado, setEstado] = useState({ clave: null, data: null, error: null });

  useEffect(() => {
    if (!enabled) return undefined;
    let vigente = true;
    const query = JSON.parse(clave.slice(clave.indexOf("?") + 1));
    const cargar = (silencioso = false) =>
      api
        .get(path, query)
        .then((data) => vigente && setEstado({ clave, data, error: null }))
        .catch((error) => vigente && !silencioso && setEstado((prev) => ({ clave, data: prev.data, error })));

    void cargar(); // los errores se capturan dentro de cargar()
    const id = interval ? setInterval(cargar, interval) : null;

    // Recarga en silencio cuando otra pestaña o usuario cambia estos datos. La pequeña
    // espera al azar reparte las recargas para no chocar con el límite de API Gateway.
    const temas = temasDeRuta(path);
    let pendiente = null;
    const alCambiar = (e) => {
      if (temas && !e.detail.some((t) => temas.includes(t))) return;
      clearTimeout(pendiente);
      pendiente = setTimeout(() => void cargar(true), 150 + Math.random() * 450);
    };
    if (!temas || temas.length) window.addEventListener("fitlife:cambios", alCambiar);

    return () => {
      vigente = false;
      if (id) clearInterval(id);
      clearTimeout(pendiente);
      window.removeEventListener("fitlife:cambios", alCambiar);
    };
  }, [path, clave, version, enabled, interval]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  return { data: estado.data, error: estado.error, loading: enabled && estado.clave !== clave, reload };
}

export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}
