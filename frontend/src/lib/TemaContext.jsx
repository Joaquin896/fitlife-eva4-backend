import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { request } from "../api/client";
import {
  APARIENCIA_ORIGINAL,
  CLAVE_MODO,
  aplicarTema,
  consultaOscuro,
  guardarModoUsuario,
  leerModoUsuario,
  resolverOscuro,
} from "./tema";

const TemaContext = createContext(null);

/**
 * Mantiene aplicado el tema del sitio:
 *  - la apariencia que definió el administrador (se recarga sola cuando la cambia,
 *    gracias a la sincronización en vivo: tema "apariencia");
 *  - el modo claro/oscuro que eligió este usuario en este navegador;
 *  - una vista previa temporal mientras el administrador prueba colores.
 */
export function TemaProvider({ children }) {
  const [apariencia, setApariencia] = useState(null);
  const [vistaPrevia, setVistaPrevia] = useState(null);
  const [modoUsuario, setModoUsuario] = useState(leerModoUsuario);
  const [sistemaOscuro, setSistemaOscuro] = useState(() => consultaOscuro().matches);

  const cargar = useCallback(
    () =>
      request("GET", "/apariencia/", { auth: false })
        .then(setApariencia)
        .catch(() => setApariencia((actual) => actual ?? APARIENCIA_ORIGINAL)),
    [],
  );

  useEffect(() => {
    void cargar();
    const alCambiar = (e) => e.detail.includes("apariencia") && void cargar();
    window.addEventListener("fitlife:cambios", alCambiar);
    return () => window.removeEventListener("fitlife:cambios", alCambiar);
  }, [cargar]);

  // El modo "según el sistema" sigue al sistema operativo en vivo, y el modo elegido
  // en otra pestaña del mismo navegador se aplica aquí también.
  useEffect(() => {
    const consulta = consultaOscuro();
    const alSistema = (e) => setSistemaOscuro(e.matches);
    const alAlmacen = (e) => e.key === CLAVE_MODO && setModoUsuario(leerModoUsuario());
    consulta.addEventListener("change", alSistema);
    window.addEventListener("storage", alAlmacen);
    return () => {
      consulta.removeEventListener("change", alSistema);
      window.removeEventListener("storage", alAlmacen);
    };
  }, []);

  const efectiva = vistaPrevia || apariencia;
  const oscuro = resolverOscuro(modoUsuario, efectiva);

  useEffect(() => {
    if (efectiva) aplicarTema(efectiva, oscuro, { guardar: !vistaPrevia });
  }, [efectiva, oscuro, vistaPrevia, sistemaOscuro]);

  const elegirModo = useCallback((modo) => {
    guardarModoUsuario(modo);
    setModoUsuario(modo);
  }, []);

  const value = useMemo(
    () => ({
      apariencia: apariencia || APARIENCIA_ORIGINAL,
      cargada: Boolean(apariencia),
      setApariencia,
      vistaPrevia,
      setVistaPrevia,
      modo: modoUsuario || (apariencia || APARIENCIA_ORIGINAL).modo_predeterminado,
      modoElegido: modoUsuario,
      elegirModo,
      oscuro,
    }),
    [apariencia, vistaPrevia, modoUsuario, elegirModo, oscuro],
  );

  return <TemaContext.Provider value={value}>{children}</TemaContext.Provider>;
}

export function useTema() {
  const ctx = useContext(TemaContext);
  if (!ctx) throw new Error("useTema debe usarse dentro de TemaProvider");
  return ctx;
}
