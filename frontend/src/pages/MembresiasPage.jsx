import { Pause, Play, Ticket } from "lucide-react";
import { useState } from "react";

import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";
import { Badge, Button, Card, EmptyState, ErrorBanner, EstadoBadge, PageHeader, Pagination, Select, Spinner, Table } from "../components/ui";
import { formatCLP, formatFecha } from "../lib/format";
import { useApi } from "../lib/useApi";

export default function MembresiasPage() {
  const { esPersonal } = useAuth();
  const toast = useToast();
  const [estado, setEstado] = useState("");
  const [page, setPage] = useState(1);
  const [procesando, setProcesando] = useState(null);
  const { data, error, loading, reload } = useApi("/membresias/", { estado, page, ordering: "-fecha_inicio" });

  const accion = async (m, tipo) => {
    setProcesando(m.id);
    try {
      const r = await api.post(`/membresias/${m.id}/${tipo}/`);
      toast.success(
        tipo === "congelar" ? `Membresía de ${m.socio_nombre} congelada.` : `Membresía reactivada; se extendió ${r.dias_extendidos} día(s).`,
      );
      reload();
    } catch (err) {
      toast.error(err.friendly);
    } finally {
      setProcesando(null);
    }
  };

  const columnas = [
    ...(esPersonal ? [{ key: "socio", header: "Socio", render: (m) => <span className="font-medium text-slate-900">{m.socio_nombre}</span> }] : []),
    { key: "plan", header: "Plan", render: (m) => m.plan_nombre },
    { key: "periodo", header: "Vigencia", render: (m) => `${formatFecha(m.fecha_inicio)} → ${formatFecha(m.fecha_fin)}` },
    { key: "estado", header: "Estado", render: (m) => <EstadoBadge estado={m.estado} /> },
    {
      key: "pago",
      header: "Pago",
      render: (m) => (m.esta_pagada ? <Badge tone="green">Pagada</Badge> : <Badge tone="amber">{formatCLP(m.total_pagado)} abonado</Badge>),
    },
    { key: "dias", header: "Días restantes", align: "right", render: (m) => m.dias_restantes },
    ...(esPersonal
      ? [
          {
            key: "acciones",
            header: "",
            align: "right",
            render: (m) =>
              m.estado === "ACTIVA" ? (
                <Button size="sm" variant="secondary" icon={Pause} loading={procesando === m.id} onClick={() => accion(m, "congelar")}>
                  Congelar
                </Button>
              ) : m.estado === "CONGELADA" ? (
                <Button size="sm" variant="secondary" icon={Play} loading={procesando === m.id} onClick={() => accion(m, "descongelar")}>
                  Reactivar
                </Button>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title="Membresías"
        description={esPersonal ? "Vigencia, pagos y congelamiento de las membresías." : "Historial de tus membresías."}
        actions={
          <Select className="w-48" value={estado} onChange={(e) => { setEstado(e.target.value); setPage(1); }} aria-label="Filtrar por estado">
            <option value="">Todos los estados</option>
            <option value="ACTIVA">Activas</option>
            <option value="VENCIDA">Vencidas</option>
            <option value="CONGELADA">Congeladas</option>
          </Select>
        }
      />
      <ErrorBanner error={error} />
      <Card padded={false}>
        {loading && !data ? (
          <Spinner />
        ) : (
          <>
            <Table columns={columnas} rows={data?.results} empty={<EmptyState icon={Ticket} title="No hay membresías para mostrar" />} />
            <Pagination page={page} count={data?.count} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
