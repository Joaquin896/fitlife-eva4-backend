import { CalendarDays, Clock, MapPin, UserRound } from "lucide-react";
import { useMemo, useState } from "react";

import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";
import { Badge, Button, Card, EmptyState, ErrorBanner, EstadoBadge, PageHeader, Spinner, Table } from "../components/ui";
import { formatDia, formatFechaHora, formatHora } from "../lib/format";
import { useApi } from "../lib/useApi";

function SesionCard({ sesion, puedeReservar, onReservar, reservando }) {
  const ocupacion = Math.round((sesion.confirmadas / sesion.cupo_maximo) * 100);
  const llena = sesion.cupos_disponibles === 0;
  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-slate-900">{sesion.clase_nombre}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
            <UserRound className="size-3.5" /> {sesion.instructor}
          </p>
        </div>
        {sesion.mi_reserva ? <EstadoBadge estado={sesion.mi_reserva.estado} /> : llena && <Badge tone="amber">Lista de espera</Badge>}
      </div>
      <div className="mt-3 flex gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1">
          <Clock className="size-3.5" /> {formatHora(sesion.inicio)} – {formatHora(sesion.fin)}
        </span>
        <span className="flex items-center gap-1">
          <MapPin className="size-3.5" /> {sesion.sala}
        </span>
      </div>
      <div className="mt-3">
        <div className="flex justify-between text-xs text-slate-500">
          <span>
            {sesion.confirmadas}/{sesion.cupo_maximo} cupos
          </span>
          {sesion.en_espera > 0 && <span>{sesion.en_espera} en espera</span>}
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full ${llena ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${ocupacion}%` }} />
        </div>
      </div>
      {puedeReservar && !sesion.mi_reserva && (
        <Button className="mt-4" size="sm" variant={llena ? "secondary" : "primary"} loading={reservando} onClick={() => onReservar(sesion)}>
          {llena ? "Unirme a la lista de espera" : "Reservar"}
        </Button>
      )}
      {sesion.mi_reserva?.posicion_espera && (
        <p className="mt-3 text-xs text-amber-700">Posición {sesion.mi_reserva.posicion_espera} en la lista de espera</p>
      )}
    </div>
  );
}

export default function ClasesPage() {
  const { esSocio, esPersonal } = useAuth();
  const toast = useToast();
  const sesiones = useApi("/sesiones/", { page_size: 100 });
  const reservas = useApi("/reservas/", { ordering: "-creada" });
  const [reservando, setReservando] = useState(null);
  const [cancelando, setCancelando] = useState(null);

  const porDia = useMemo(() => {
    const grupos = new Map();
    (sesiones.data?.results || []).forEach((s) => {
      const clave = s.inicio.slice(0, 10);
      grupos.set(clave, [...(grupos.get(clave) || []), s]);
    });
    return [...grupos.entries()];
  }, [sesiones.data]);

  const recargar = () => {
    sesiones.reload();
    reservas.reload();
  };

  const reservar = async (sesion) => {
    setReservando(sesion.id);
    try {
      const r = await api.post(`/sesiones/${sesion.id}/reservar/`);
      toast.success(r.estado === "CONFIRMADA" ? `Reserva confirmada para ${sesion.clase_nombre}.` : "Quedaste en la lista de espera.");
      recargar();
    } catch (err) {
      toast.error(err.friendly);
    } finally {
      setReservando(null);
    }
  };

  const cancelar = async (reserva) => {
    setCancelando(reserva.id);
    try {
      const r = await api.post(`/reservas/${reserva.id}/cancelar/`);
      toast.success(r.promovida ? `Reserva cancelada; ${r.promovida.socio_nombre} pasó de la lista de espera.` : "Reserva cancelada.");
      recargar();
    } catch (err) {
      toast.error(err.friendly);
    } finally {
      setCancelando(null);
    }
  };

  const vigentes = (reservas.data?.results || []).filter((r) => r.estado !== "CANCELADA");

  return (
    <>
      <PageHeader
        title="Clases y reservas"
        description="Próximas sesiones con su ocupación. Si una clase está llena, la reserva queda en lista de espera."
      />
      <ErrorBanner error={sesiones.error || reservas.error} />

      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <div className="min-w-0 space-y-6">
          {sesiones.loading && !sesiones.data ? (
            <Spinner />
          ) : porDia.length === 0 ? (
            <Card>
              <EmptyState icon={CalendarDays} title="No hay sesiones programadas" />
            </Card>
          ) : (
            porDia.map(([dia, items]) => (
              <section key={dia}>
                <h2 className="mb-3 text-sm font-semibold text-slate-700 first-letter:uppercase">{formatDia(dia)}</h2>
                <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                  {items.map((s) => (
                    <SesionCard key={s.id} sesion={s} puedeReservar={esSocio} onReservar={reservar} reservando={reservando === s.id} />
                  ))}
                </div>
              </section>
            ))
          )}
        </div>

        <Card title={esPersonal ? "Reservas recientes" : "Mis reservas"} padded={false} className="self-start">
          <Table
            rows={vigentes.slice(0, 15)}
            empty={<EmptyState icon={CalendarDays} title="Sin reservas vigentes" />}
            columns={[
              {
                key: "clase",
                header: "Clase",
                render: (r) => (
                  <div>
                    <p className="font-medium text-slate-900">{r.clase_nombre}</p>
                    <p className="text-xs text-slate-500">{esPersonal ? r.socio_nombre : formatFechaHora(r.inicio)}</p>
                  </div>
                ),
              },
              { key: "estado", header: "Estado", render: (r) => <EstadoBadge estado={r.estado} /> },
              {
                key: "acc",
                header: "",
                align: "right",
                render: (r) => (
                  <Button size="sm" variant="ghost" loading={cancelando === r.id} onClick={() => cancelar(r)}>
                    Cancelar
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
