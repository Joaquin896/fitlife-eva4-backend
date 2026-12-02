import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useTema } from "../lib/TemaContext";

const OPCIONES = [
  { valor: "claro", nombre: "Claro", icono: Sun },
  { valor: "oscuro", nombre: "Oscuro", icono: Moon },
  { valor: "sistema", nombre: "Según el sistema", icono: Monitor },
];

/** Botón del encabezado para elegir modo claro, oscuro o el del sistema (por navegador). */
export default function SelectorModo() {
  const { modo, elegirModo, oscuro } = useTema();
  const [abierto, setAbierto] = useState(false);
  const caja = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => !caja.current?.contains(e.target) && setAbierto(false);
    const tecla = (e) => e.key === "Escape" && setAbierto(false);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  const Icono = oscuro ? Moon : Sun;
  return (
    <div className="relative" ref={caja}>
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        className="rounded-lg p-2 text-gris-500 transition hover:bg-gris-100 hover:text-gris-900"
        title="Modo claro u oscuro"
        aria-haspopup="menu"
        aria-expanded={abierto}
      >
        <Icono className="size-5" />
      </button>
      {abierto && (
        <div
          role="menu"
          className="animar-entrada absolute right-0 z-50 mt-2 w-52 rounded-xl border border-gris-200 bg-superficie p-1 shadow-lg"
        >
          {OPCIONES.map(({ valor, nombre, icono: Ico }) => (
            <button
              key={valor}
              role="menuitemradio"
              aria-checked={modo === valor}
              type="button"
              onClick={() => {
                elegirModo(valor);
                setAbierto(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition ${
                modo === valor ? "bg-marca-50 font-medium text-marca-700" : "text-gris-700 hover:bg-gris-100"
              }`}
            >
              <Ico className="size-4" />
              <span className="flex-1 text-left">{nombre}</span>
              {modo === valor && <Check className="size-4" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
