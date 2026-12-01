import { CheckCircle2, QrCode, ScanLine, XCircle } from "lucide-react";
import { useRef, useState } from "react";

import { api } from "../api/client";
import { useToast } from "../components/Toast";
import { Button, Card, EmptyState, ErrorBanner, EstadoBadge, Input, PageHeader, Pagination, Select, Spinner, Table } from "../components/ui";
import { formatFecha, formatFechaHora } from "../lib/format";
import { useApi } from "../lib/useApi";

function Resultado({ r }) {
  const ok = r.resultado === "PERMITIDO";
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <div className={`rounded-xl border p-5 ${ok ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`}>
      <div className="flex items-center gap-3">
        <Icon className={`size-8 ${ok ? "text-emerald-600" : "text-red-600"}`} />
        <div>
          <p className={`text-lg font-semibold ${ok ? "text-emerald-800" : "text-red-800"}`}>
            {ok ? `${r.tipo === "ENTRADA" ? "Entrada" : "Salida"} permitida` : "Acceso denegado"}
          </p>
          <p className="text-sm text-slate-700">{r.socio_nombre || "Código no reconocido"}</p>
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-700">{r.motivo}</p>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs text-slate-600">
        <div>
          <dt>Membresía</dt>
          <dd className="font-medium text-slate-900">{r.membresia ? `${r.membresia.plan} · vence ${formatFecha(r.membresia.vence)}` : "—"}</dd>
        </div>
        <div>
          <dt>Validación</dt>
          <dd className="font-medium text-slate-900">{r.latencia_ms} ms</dd>
        </div>
        <div>
          <dt>Aforo actual</dt>
          <dd className="font-medium text-slate-900">{r.aforo}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function AccesosPage() {
  const toast = useToast();
  const input = useRef(null);
  const [codigo, setCodigo] = useState("");
  const [tipo, setTipo] = useState("AUTO");
  const [validando, setValidando] = useState(false);
  const [ultimo, setUltimo] = useState(null);
  const [filtro, setFiltro] = useState("");
  const [page, setPage] = useState(1);
  const bitacora = useApi("/accesos/", { resultado: filtro, page, ordering: "-fecha_hora" });

  const validar = async (e) => {
    e.preventDefault();
    if (!codigo.trim()) return;
    setValidando(true);
    try {
      setUltimo(await api.post("/acceso/validar/", { codigo: codigo.trim(), tipo }));
      setCodigo("");
      bitacora.reload();
    } catch (err) {
      toast.error(err.friendly);
    } finally {
      setValidando(false);
      input.current?.focus();
    }
  };

  return (
    <>
      <PageHeader title="Control de acceso" description="Valida el código QR del socio. Los lectores USB funcionan como teclado: escanea y se envía solo." />
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-6">
          <Card title="Validar código">
            <form method="post" onSubmit={validar} className="space-y-3">
              <div className="relative">
                <QrCode className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
                <Input
                  ref={input}
                  autoFocus
                  className="pl-9 font-mono"
                  placeholder="Código del QR"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  aria-label="Código QR"
                />
              </div>
              <Select value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo de registro">
                <option value="AUTO">Automático (entrada o salida)</option>
                <option value="ENTRADA">Forzar entrada</option>
                <option value="SALIDA">Forzar salida</option>
              </Select>
              <Button type="submit" className="w-full" icon={ScanLine} loading={validando}>
                Validar
              </Button>
            </form>
          </Card>
          {ultimo && <Resultado r={ultimo} />}
        </div>

        <Card
          className="min-w-0"
          title="Bitácora"
          description="Cada intento queda registrado con su motivo y latencia."
          padded={false}
          action={
            <Select className="w-40" value={filtro} onChange={(e) => { setFiltro(e.target.value); setPage(1); }} aria-label="Filtrar resultado">
              <option value="">Todos</option>
              <option value="PERMITIDO">Permitidos</option>
              <option value="DENEGADO">Denegados</option>
            </Select>
          }
        >
          <ErrorBanner error={bitacora.error} />
          {bitacora.loading && !bitacora.data ? (
            <Spinner />
          ) : (
            <>
              <Table
                rows={bitacora.data?.results}
                empty={<EmptyState icon={ScanLine} title="Sin registros" />}
                columns={[
                  { key: "fecha", header: "Fecha", render: (a) => formatFechaHora(a.fecha_hora) },
                  { key: "socio", header: "Socio", render: (a) => a.socio_nombre || <span className="text-slate-400">Desconocido</span> },
                  { key: "tipo", header: "Tipo", render: (a) => a.tipo.toLowerCase() },
                  { key: "resultado", header: "Resultado", render: (a) => <EstadoBadge estado={a.resultado} /> },
                  { key: "motivo", header: "Motivo", render: (a) => <span className="block max-w-xs truncate">{a.motivo}</span> },
                  { key: "lat", header: "ms", align: "right", render: (a) => a.latencia_ms.toFixed(1) },
                ]}
              />
              <Pagination page={page} count={bitacora.data?.count} onPage={setPage} />
            </>
          )}
        </Card>
      </div>
    </>
  );
}
