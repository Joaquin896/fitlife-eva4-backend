import { BookOpen, Database, HardDrive, ShieldCheck, Zap } from "lucide-react";
import { useState } from "react";

import { apiOrigin, apiUrl } from "../api/client";
import { Badge, Button, Card, ErrorBanner, Field, Input, PageHeader, Spinner } from "../components/ui";
import { useApi } from "../lib/useApi";

function Fila({ label, children }) {
  return (
    <div className="flex items-center justify-between py-2.5 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-900">{children}</dd>
    </div>
  );
}

const si = (v, ok = "Sí", no = "No") => (v ? <Badge tone="green">{ok}</Badge> : <Badge tone="red">{no}</Badge>);

/**
 * Envía N solicitudes simultáneas al health-check. Las que superan el límite de
 * API Gateway (2 rps, ráfaga 5) vuelven con HTTP 429 sin llegar al backend.
 */
function PruebaRateLimit() {
  const [n, setN] = useState(30);
  const [resultado, setResultado] = useState(null);
  const [corriendo, setCorriendo] = useState(false);

  const ejecutar = async () => {
    setCorriendo(true);
    const inicio = performance.now();
    const codigos = await Promise.all(
      Array.from({ length: n }, () =>
        fetch(apiUrl("/salud/"))
          .then((r) => r.status)
          .catch(() => 0),
      ),
    );
    setResultado({ codigos, ms: Math.round(performance.now() - inicio) });
    setCorriendo(false);
  };

  const conteo = resultado?.codigos.reduce((acc, c) => ({ ...acc, [c]: (acc[c] || 0) + 1 }), {});

  return (
    <Card title="Prueba de límite de solicitudes" description="API Gateway: tasa de 2 solicitudes por segundo con ráfaga de 5.">
      <div className="flex items-end gap-3">
        <div className="w-32">
          <Field label="Solicitudes">
            {(id) => <Input id={id} type="number" min="1" max="100" value={n} onChange={(e) => setN(Math.min(100, Math.max(1, Number(e.target.value))))} />}
          </Field>
        </div>
        <Button icon={Zap} loading={corriendo} onClick={ejecutar}>
          Enviar en paralelo
        </Button>
      </div>
      {resultado && (
        <div className="mt-5 space-y-3">
          <div className="flex flex-wrap gap-2 text-sm">
            {Object.entries(conteo).map(([codigo, cantidad]) => (
              <Badge key={codigo} tone={codigo === "200" ? "green" : codigo === "429" ? "amber" : "red"}>
                HTTP {codigo === "0" ? "error de red" : codigo}: {cantidad}
              </Badge>
            ))}
            <span className="text-xs text-slate-500">en {resultado.ms} ms</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {resultado.codigos.map((c, i) => (
              <span
                key={i}
                title={`#${i + 1}: HTTP ${c}`}
                className={`size-5 rounded ${c === 200 ? "bg-emerald-500" : c === 429 ? "bg-amber-400" : "bg-red-500"}`}
              />
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Verde: respondida por el backend. Ámbar: rechazada por API Gateway (429 Too Many Requests). El límite funciona como un
            balde de tokens, por lo que la cantidad exacta de rechazos varía entre ejecuciones.
          </p>
        </div>
      )}
    </Card>
  );
}

export default function SistemaPage() {
  const { data, error, loading } = useApi("/salud/");
  const bd = data?.base_de_datos;

  return (
    <>
      <PageHeader
        title="Estado del sistema"
        description={`API: ${apiOrigin()}`}
        actions={
          <a
            href={apiUrl("/docs/")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-sm font-medium text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50"
          >
            <BookOpen className="size-4" /> Documentación de la API
          </a>
        }
      />
      <ErrorBanner error={error} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Servicio" description={data ? `Versión ${data.version} · ${data.hora_servidor}` : undefined}>
          {loading ? (
            <Spinner />
          ) : (
            data && (
              <div className="space-y-5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-5 text-emerald-600" />
                  <span className="text-sm font-medium">Estado: {data.estado === "ok" ? "operativo" : "degradado"}</span>
                </div>
                <div>
                  <h3 className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <Database className="size-3.5" /> Base de datos
                  </h3>
                  <dl className="divide-y divide-slate-100">
                    <Fila label="Motor">{bd.version}</Fila>
                    <Fila label="Amazon RDS">{si(bd.rds)}</Fila>
                    <Fila label="Conexión cifrada (TLS)">
                      {bd.tls == null ? <Badge>No aplica</Badge> : si(bd.tls, bd.tls_version || "Sí")}
                    </Fila>
                  </dl>
                </div>
                <div>
                  <h3 className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <HardDrive className="size-3.5" /> Almacenamiento
                  </h3>
                  <dl className="divide-y divide-slate-100">
                    <Fila label="Bucket S3 privado">{si(data.almacenamiento.s3, "Configurado", "No configurado")}</Fila>
                  </dl>
                </div>
              </div>
            )
          )}
        </Card>
        <PruebaRateLimit />
      </div>
    </>
  );
}
