import { Check, Eye, Monitor, Moon, Palette, RotateCcw, Save, Sun } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { api } from "../api/client";
import { useToast } from "../components/Toast";
import { Badge, Button, Card, Field, Input, PageHeader } from "../components/ui";
import { formatFechaHora } from "../lib/format";
import { useTema } from "../lib/TemaContext";
import {
  APARIENCIA_ORIGINAL,
  ESQUINAS,
  PASOS,
  TEMAS_LISTOS,
  TONOS_NEUTROS,
  contraste,
  escalaDesdeColor,
  oklchAHex,
  variablesTema,
} from "../lib/tema";

const CAMPOS = ["color_principal", "tono_neutro", "esquinas", "modo_predeterminado"];
const MODOS = [
  { valor: "sistema", nombre: "Según el sistema", icono: Monitor },
  { valor: "claro", nombre: "Claro", icono: Sun },
  { valor: "oscuro", nombre: "Oscuro", icono: Moon },
];

const soloCampos = (a) => Object.fromEntries(CAMPOS.map((c) => [c, a[c]]));
const iguales = (a, b) => CAMPOS.every((c) => a[c] === b[c]);
const esHex = (v) => /^#[0-9a-f]{6}$/i.test(v);

function Muestra({ color, className = "size-5" }) {
  return <span className={`inline-block rounded-full ring-1 ring-black/10 ${className}`} style={{ backgroundColor: color }} />;
}

function Opcion({ activa, onClick, children, className = "" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={`relative rounded-xl border p-3 text-left transition ${
        activa ? "border-marca-500 bg-marca-50 ring-2 ring-marca-500/30" : "border-gris-200 bg-superficie hover:border-gris-300 hover:bg-gris-50"
      } ${className}`}
    >
      {activa && <Check className="absolute top-2 right-2 size-4 text-marca-600" />}
      {children}
    </button>
  );
}

export default function AparienciaPage() {
  const toast = useToast();
  const { apariencia, cargada, setApariencia, setVistaPrevia } = useTema();
  const original = useMemo(() => soloCampos(apariencia), [apariencia]);
  // Sólo se guardan los campos que el administrador tocó: si otro administrador guarda
  // mientras tanto, el resto se actualiza solo.
  const [cambios, setCambios] = useState(null);
  const [hexTexto, setHexTexto] = useState(null); // lo que se está escribiendo (puede estar incompleto)
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const borrador = useMemo(() => ({ ...original, ...cambios }), [original, cambios]);
  const cambiado = !iguales(borrador, original);
  const hexEscrito = hexTexto ?? borrador.color_principal;

  // Vista previa en vivo en toda la página mientras se edita; al salir se descarta.
  useEffect(() => {
    setVistaPrevia(cambiado ? borrador : null);
  }, [borrador, cambiado, setVistaPrevia]);
  useEffect(() => () => setVistaPrevia(null), [setVistaPrevia]);

  const cambiar = (datos) => {
    setError(null);
    setCambios((c) => ({ ...c, ...datos }));
  };

  const escala = useMemo(() => escalaDesdeColor(borrador.color_principal).map(([L, C, H]) => oklchAHex(L, C, H)), [borrador.color_principal]);
  const contrasteBoton = contraste(escala[6], "#ffffff");

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      const guardada = await api.patch("/apariencia/", borrador);
      setApariencia(guardada);
      setCambios(null);
      setHexTexto(null);
      toast.success("Apariencia guardada: ya la ven todos los usuarios.");
    } catch (err) {
      setError(err.friendly);
      toast.error(err.friendly);
    } finally {
      setGuardando(false);
    }
  };

  const descartar = () => {
    setCambios(null);
    setHexTexto(null);
    setError(null);
  };

  return (
    <>
      <PageHeader
        title="Apariencia del sitio"
        description="Elige los colores de FitLife para todos los usuarios. Cada persona elige además modo claro u oscuro con el botón del encabezado."
        actions={
          <>
            <Button variant="secondary" icon={RotateCcw} onClick={() => {
                setHexTexto(null);
                cambiar(APARIENCIA_ORIGINAL);
              }} disabled={iguales(borrador, APARIENCIA_ORIGINAL)}>
              Original
            </Button>
            {cambiado && (
              <Button variant="secondary" onClick={descartar}>
                Descartar
              </Button>
            )}
            <Button icon={Save} loading={guardando} disabled={!cambiado || !cargada || !esHex(borrador.color_principal)} onClick={guardar}>
              Guardar
            </Button>
          </>
        }
      />

      {cambiado && (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-marca-200 bg-marca-50 px-4 py-3 text-sm text-marca-800">
          <Eye className="size-4 shrink-0" />
          <span>
            <strong>Vista previa.</strong> Así se verá el sitio; nadie más lo ve hasta que presiones <strong>Guardar</strong>.
          </span>
        </div>
      )}
      {error && <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Temas listos" description="Combinaciones de color principal y tono de grises probadas para que todo se lea bien.">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
              {TEMAS_LISTOS.map((t) => {
                const activo = borrador.color_principal === t.color_principal && borrador.tono_neutro === t.tono_neutro;
                const grises = variablesTema({ tono_neutro: t.tono_neutro }, false);
                return (
                  <Opcion key={t.nombre} activa={activo} onClick={() => {
                      setHexTexto(null);
                      cambiar({ color_principal: t.color_principal, tono_neutro: t.tono_neutro });
                    }}>
                    <div className="flex -space-x-1.5">
                      <Muestra color={t.color_principal} className="size-6" />
                      <Muestra color={grises["--color-gris-300"]} className="size-6" />
                      <Muestra color={grises["--color-gris-700"]} className="size-6" />
                    </div>
                    <p className="mt-2 text-sm font-medium text-gris-900">{t.nombre}</p>
                  </Opcion>
                );
              })}
            </div>
          </Card>

          <Card title="Color principal" description="Botones, enlaces, menú activo e insignias. Elige cualquier color: los tonos se ajustan solos.">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
              <Field label="Color">
                {(id) => (
                  <div className="flex items-center gap-3">
                    <input
                      id={id}
                      type="color"
                      value={esHex(borrador.color_principal) ? borrador.color_principal : "#059669"}
                      onChange={(e) => {
                        setHexTexto(null);
                        cambiar({ color_principal: e.target.value.toLowerCase() });
                      }}
                      className="h-10 w-14 cursor-pointer rounded-lg border border-gris-300 bg-superficie p-1"
                      aria-label="Elegir color principal"
                    />
                    <Input
                      className="w-32 font-mono uppercase"
                      value={hexEscrito}
                      maxLength={7}
                      invalid={!esHex(hexEscrito)}
                      aria-label="Código hexadecimal"
                      onChange={(e) => {
                        const v = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
                        setHexTexto(v);
                        if (esHex(v)) cambiar({ color_principal: v.toLowerCase() });
                      }}
                    />
                  </div>
                )}
              </Field>
              <div className="flex-1">
                <p className="mb-1.5 text-sm font-medium text-gris-700">Tonos generados</p>
                <div className="flex overflow-hidden rounded-lg ring-1 ring-black/10">
                  {escala.map((hex, i) => (
                    <span key={PASOS[i]} className="h-9 flex-1" style={{ backgroundColor: hex }} title={`${PASOS[i]} · ${hex}`} />
                  ))}
                </div>
              </div>
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm text-gris-600">
              Contraste del texto blanco sobre los botones:
              <Badge tone={contrasteBoton >= 4.5 ? "green" : "amber"}>
                {contrasteBoton.toFixed(1)} : 1 {contrasteBoton >= 4.5 ? "· cumple WCAG AA" : "· bajo"}
              </Badge>
            </p>
          </Card>

          <Card title="Tono de grises" description="Textos, bordes y fondos. En modo oscuro se usan los mismos tonos invertidos.">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
              {TONOS_NEUTROS.map((n) => {
                const v = variablesTema({ tono_neutro: n.valor }, false);
                return (
                  <Opcion key={n.valor} activa={borrador.tono_neutro === n.valor} onClick={() => cambiar({ tono_neutro: n.valor })}>
                    <div className="flex overflow-hidden rounded-md ring-1 ring-black/10">
                      {[100, 300, 500, 700, 900].map((p) => (
                        <span key={p} className="h-5 flex-1" style={{ backgroundColor: v[`--color-gris-${p}`] }} />
                      ))}
                    </div>
                    <p className="mt-2 text-sm font-medium text-gris-900">{n.nombre}</p>
                    <p className="text-xs text-gris-500">{n.detalle}</p>
                  </Opcion>
                );
              })}
            </div>
          </Card>

          <div className="grid gap-6 2xl:grid-cols-2">
            <Card title="Esquinas" description="Qué tan redondeadas se ven tarjetas, botones y campos.">
              <div className="grid grid-cols-3 gap-3">
                {ESQUINAS.map((e) => (
                  <Opcion key={e.valor} activa={borrador.esquinas === e.valor} onClick={() => cambiar({ esquinas: e.valor })} className="text-center">
                    <span
                      className="mx-auto block size-10 border-2 border-marca-500 bg-marca-100"
                      style={{ borderRadius: `${0.5 * e.escala}rem` }}
                    />
                    <p className="mt-2 text-xs font-medium text-gris-900">{e.nombre}</p>
                  </Opcion>
                ))}
              </div>
            </Card>

            <Card title="Modo predeterminado" description="Para quienes aún no eligen claro u oscuro en su navegador.">
              <div className="grid gap-2 sm:grid-cols-3">
                {MODOS.map(({ valor, nombre, icono: Icono }) => (
                  <Opcion
                    key={valor}
                    activa={borrador.modo_predeterminado === valor}
                    onClick={() => cambiar({ modo_predeterminado: valor })}
                    className="flex w-full items-center gap-3 py-2.5"
                  >
                    <Icono className="size-4 text-gris-500" />
                    <span className="text-sm font-medium text-gris-900">{nombre}</span>
                  </Opcion>
                ))}
              </div>
            </Card>
          </div>
        </div>

        <div className="space-y-6">
          <Card title="Así se ve" description="Componentes con el tema elegido.">
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button size="sm">Principal</Button>
                <Button size="sm" variant="secondary">
                  Secundario
                </Button>
                <Button size="sm" variant="danger">
                  Eliminar
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="green">Activa</Badge>
                <Badge tone="amber">En espera</Badge>
                <Badge tone="red">Vencida</Badge>
                <Badge tone="sky">Asistió</Badge>
                <Badge tone="violet">Recepción</Badge>
                <Badge>Cancelada</Badge>
              </div>
              <Input placeholder="Buscar socio…" />
              <div className="rounded-lg border border-gris-200 p-4">
                <p className="text-sm font-semibold text-gris-900">Spinning · 19:00</p>
                <p className="text-sm text-gris-500">Sala 2 · 12 de 20 cupos</p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-gris-100">
                  <div className="h-full w-3/5 rounded-full bg-marca-500" />
                </div>
                <a className="mt-3 inline-block text-sm font-medium text-marca-600 hover:underline" href="#apariencia" onClick={(e) => e.preventDefault()}>
                  Ver detalle
                </a>
              </div>
            </div>
          </Card>

          <Card title="Último cambio">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-gris-500">Color</dt>
                <dd className="flex items-center gap-2 font-mono text-gris-900">
                  <Muestra color={original.color_principal} className="size-3.5" />
                  {original.color_principal}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gris-500">Guardado por</dt>
                <dd className="font-medium text-gris-900">{apariencia.actualizado_por || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gris-500">Fecha</dt>
                <dd className="font-medium text-gris-900">{apariencia.actualizado ? formatFechaHora(apariencia.actualizado) : "—"}</dd>
              </div>
            </dl>
            <p className="mt-4 flex items-start gap-2 text-xs text-gris-500">
              <Palette className="mt-0.5 size-3.5 shrink-0" />
              Al guardar, las pestañas abiertas de todos los usuarios cambian de color al instante.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
