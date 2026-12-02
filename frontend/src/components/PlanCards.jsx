import { Check } from "lucide-react";

import { formatCLP } from "../lib/format";

const duracionPlan = (dias) => {
  if (dias === 365 || dias === 366) return "1 año";
  if (dias % 30 === 0) return `${dias / 30} ${dias === 30 ? "mes" : "meses"}`;
  return `${dias} días`;
};

/** Tarjetas para elegir un plan (registro público y cambio de plan del socio). */
export default function PlanCards({ planes, valor, onChange, actual, columnas = "sm:grid-cols-2 lg:grid-cols-3" }) {
  return (
    <div role="radiogroup" aria-label="Plan" className={`grid gap-3 ${columnas}`}>
      {planes.map((p) => {
        const elegido = valor === p.id;
        return (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={elegido}
            onClick={() => onChange(p.id)}
            className={`relative rounded-xl border bg-superficie p-4 text-left transition ${
              elegido ? "border-marca-500 ring-2 ring-marca-500" : "border-gris-200 hover:border-marca-300 hover:shadow-sm"
            }`}
          >
            {elegido && (
              <span className="absolute top-3 right-3 flex size-5 items-center justify-center rounded-full bg-marca-600 text-white">
                <Check className="size-3.5" />
              </span>
            )}
            <p className="pr-6 font-semibold text-gris-900">{p.nombre}</p>
            {actual === p.id && <p className="text-xs font-medium text-marca-700">Tu plan actual</p>}
            <p className="mt-2 text-2xl font-semibold text-marca-700">{formatCLP(p.precio)}</p>
            <p className="text-xs text-gris-500">por {duracionPlan(p.duracion_dias)}</p>
            {p.descripcion && <p className="mt-3 text-sm text-gris-600">{p.descripcion}</p>}
          </button>
        );
      })}
    </div>
  );
}
