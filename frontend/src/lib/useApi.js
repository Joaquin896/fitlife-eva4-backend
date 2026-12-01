import { useCallback, useEffect, useState } from "react";

import { api } from "../api/client";

/**
 * Carga un recurso GET y expone { data, error, loading, reload }.
 * Vuelve a pedirlo cuando cambian `path` o `params` (comparados por valor) y,
 * si se indica `interval`, cada `interval` milisegundos.
 */
export function useApi(path, params, { enabled = true, interval } = {}) {
  const clave = `${path}?${JSON.stringify(params ?? {})}`;
  const [version, setVersion] = useState(0);
  const [estado, setEstado] = useState({ clave: null, data: null, error: null });

  useEffect(() => {
    if (!enabled) return undefined;
    let vigente = true;
    const query = JSON.parse(clave.slice(clave.indexOf("?") + 1));
    const cargar = () =>
      api
        .get(path, query)
        .then((data) => vigente && setEstado({ clave, data, error: null }))
        .catch((error) => vigente && setEstado((prev) => ({ clave, data: prev.data, error })));

    void cargar(); // los errores se capturan dentro de cargar()
    const id = interval ? setInterval(cargar, interval) : null;
    return () => {
      vigente = false;
      if (id) clearInterval(id);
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
