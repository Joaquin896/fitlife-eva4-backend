import { useCallback } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router-dom";

const sinAnimacion = () =>
  typeof document.startViewTransition !== "function" ||
  document.visibilityState !== "visible" ||
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Ejecuta un cambio de interfaz dentro de una View Transition: el navegador toma
 * una captura de la página actual, aplica el cambio (de forma síncrona con
 * flushSync) y anima entre ambas según los estilos `::view-transition-*` de
 * index.css. Si el navegador no lo soporta, el cambio se aplica directamente.
 */
export function conTransicion(cambio) {
  if (sinAnimacion()) {
    cambio();
    return;
  }
  document.startViewTransition(() => flushSync(cambio));
}

/** Igual que useNavigate, pero la navegación se anima. */
export function useNavegarAnimado() {
  const navigate = useNavigate();
  return useCallback((to, opciones) => conTransicion(() => navigate(to, opciones)), [navigate]);
}

/** onClick para <Link>/<NavLink>: respeta Ctrl/Cmd+clic (abrir en otra pestaña). */
export function useClicAnimado(to) {
  const navegar = useNavegarAnimado();
  return useCallback(
    (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      navegar(to);
    },
    [navegar, to],
  );
}
