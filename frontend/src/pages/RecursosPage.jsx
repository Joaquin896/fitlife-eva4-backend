import { Download, FileText, Lock } from "lucide-react";

import { Card, EmptyState, ErrorBanner, PageHeader, Spinner } from "../components/ui";
import { useApi } from "../lib/useApi";

const tamano = (bytes) => (bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);

export default function RecursosPage() {
  const { data, error, loading } = useApi("/recursos/");
  const archivos = data?.archivos || [];

  return (
    <>
      <PageHeader title="Documentos" description="Reglamento y archivos del centro." />
      <ErrorBanner error={error} />
      <Card padded={false}>
        <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-5 py-3 text-xs text-slate-500">
          <Lock className="size-3.5" />
          Los archivos están en un bucket S3 privado. Cada enlace está firmado y expira a los pocos minutos.
        </div>
        {loading ? (
          <Spinner />
        ) : archivos.length === 0 ? (
          <EmptyState icon={FileText} title="No hay documentos disponibles" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {archivos.map((a) => (
              <li key={a.nombre} className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-red-50 p-2 text-red-600">
                    <FileText className="size-5" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-900">{a.nombre}</p>
                    <p className="text-xs text-slate-500">
                      {tamano(a.tamano_bytes)} · enlace válido {Math.round(a.expira_en_segundos / 60)} min
                    </p>
                  </div>
                </div>
                <a
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-50"
                >
                  <Download className="size-4" /> Descargar
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
