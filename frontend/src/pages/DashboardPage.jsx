import { AlertTriangle, CalendarClock, DoorOpen, Gauge, LogIn, ShieldX, Timer, Users } from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import { LinkAnimado } from "../components/LinkAnimado";
import { Badge, Card, EmptyState, ErrorBanner, EstadoBadge, PageHeader, Spinner, Table } from "../components/ui";
import { formatCLP, formatFecha } from "../lib/format";
import { useApi } from "../lib/useApi";

function Stat({ label, value, hint, icon: Icon, tone = "slate" }) {
  const tones = { slate: "bg-gris-100 text-gris-600", green: "bg-marca-50 text-marca-600", red: "bg-red-50 text-red-600", amber: "bg-amber-50 text-amber-600" };
  return (
    <div className="rounded-xl border border-gris-200 bg-superficie p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-gris-500">{label}</p>
        <span className={`rounded-lg p-2 ${tones[tone]}`}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-gris-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-gris-500">{hint}</p>}
    </div>
  );
}

function Ocupacion({ datos }) {
  const color = { normal: "bg-marca-500", alerta: "bg-amber-500", lleno: "bg-red-500" }[datos.nivel];
  return (
    <Card title={`Aforo · ${datos.instalacion}`} description={`Actualizado ${datos.actualizado} · se refresca cada 10 s`}>
      <div className="flex items-end justify-between">
        <p className="text-4xl font-semibold tracking-tight">
          {datos.ocupacion}
          <span className="text-lg font-normal text-gris-400"> / {datos.capacidad}</span>
        </p>
        <Badge tone={datos.nivel === "normal" ? "green" : datos.nivel === "alerta" ? "amber" : "red"}>
          {datos.porcentaje}% ocupado
        </Badge>
      </div>
      <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-gris-100">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${Math.min(datos.porcentaje, 100)}%` }} />
      </div>
      <p className="mt-2 text-xs text-gris-500">
        {datos.disponibles} lugares disponibles · alerta desde {datos.umbral_alerta}%
      </p>
    </Card>
  );
}

function PanelPersonal() {
  const { data, error, loading } = useApi("/aforo/", null, { interval: 10000 });
  if (loading && !data) return <Spinner />;
  if (!data) return <ErrorBanner error={error} />;

  return (
    <div className="space-y-6">
      <ErrorBanner error={error} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Personas dentro" value={data.ocupacion} hint={`de ${data.capacidad} permitidas`} icon={Users} tone="green" />
        <Stat label="Ingresos hoy" value={data.ingresos_hoy} hint={`${data.salidas_hoy} salidas registradas`} icon={LogIn} />
        <Stat label="Accesos denegados" value={data.denegados_hoy} hint="QR inválido, membresía o aforo" icon={ShieldX} tone={data.denegados_hoy ? "red" : "slate"} />
        <Stat
          label="Validación QR"
          value={data.latencia_promedio_ms != null ? `${data.latencia_promedio_ms} ms` : "—"}
          hint="latencia promedio en el servidor"
          icon={Timer}
          tone="amber"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <Ocupacion datos={data} />
          <Card title="Membresías" description="Estado de las membresías vigentes">
            <dl className="grid grid-cols-3 gap-3 text-center">
              {Object.entries(data.membresias).map(([estado, n]) => (
                <div key={estado} className="rounded-lg bg-gris-50 py-3">
                  <dd className="text-xl font-semibold text-gris-900">{n}</dd>
                  <dt className="mt-1">
                    <EstadoBadge estado={estado} />
                  </dt>
                </div>
              ))}
            </dl>
          </Card>
        </div>

        <Card title="Clases de hoy" className="lg:col-span-2" padded={false} action={<LinkAnimado to="/clases" className="text-sm font-medium text-marca-700 hover:underline">Ver agenda</LinkAnimado>}>
          <Table
            rows={data.clases_hoy}
            empty={<EmptyState icon={CalendarClock} title="No hay clases programadas hoy" />}
            columns={[
              { key: "hora", header: "Hora" },
              { key: "clase", header: "Clase", render: (c) => <span className="font-medium text-gris-900">{c.clase}</span> },
              { key: "sala", header: "Sala" },
              { key: "cupo", header: "Cupos", render: (c) => `${c.confirmadas}/${c.cupo}` },
              { key: "espera", header: "En espera", render: (c) => (c.en_espera ? <Badge tone="amber">{c.en_espera}</Badge> : "—") },
              { key: "estado", header: "", render: (c) => (c.finalizada ? <Badge>Finalizada</Badge> : <Badge tone="green">Programada</Badge>) },
            ]}
          />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Dentro del recinto" padded={false}>
          <Table
            rowKey="rut"
            rows={data.dentro}
            empty={<EmptyState icon={DoorOpen} title="No hay socios dentro en este momento" />}
            columns={[
              { key: "socio", header: "Socio", render: (s) => <span className="font-medium text-gris-900">{s.socio}</span> },
              { key: "rut", header: "RUT" },
              { key: "desde", header: "Ingreso" },
            ]}
          />
        </Card>
        <Card title="Últimos accesos" padded={false} action={<LinkAnimado to="/accesos" className="text-sm font-medium text-marca-700 hover:underline">Validar QR</LinkAnimado>}>
          <Table
            rowKey="_k"
            rows={data.ultimos_accesos.map((a, i) => ({ ...a, _k: i }))}
            empty={<EmptyState icon={Gauge} title="Sin accesos registrados hoy" />}
            columns={[
              { key: "hora", header: "Hora" },
              { key: "socio", header: "Socio" },
              { key: "tipo", header: "Tipo", render: (a) => a.tipo.toLowerCase() },
              { key: "resultado", header: "Resultado", render: (a) => <EstadoBadge estado={a.resultado} /> },
            ]}
          />
        </Card>
      </div>
    </div>
  );
}

function PanelSocio() {
  const { user } = useAuth();
  const m = user.membresia;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card title="Mi membresía" className="lg:col-span-2">
        {m ? (
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-sm text-gris-500">Plan</p>
              <p className="mt-1 text-2xl font-semibold text-gris-900">{m.plan_nombre}</p>
              <div className="mt-3 flex gap-2">
                <EstadoBadge estado={m.estado} />
                <Badge tone={m.esta_pagada ? "green" : "amber"}>{m.esta_pagada ? "Pagada" : "Pago pendiente"}</Badge>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-gris-500">Inicio</dt>
                <dd className="font-medium">{formatFecha(m.fecha_inicio)}</dd>
              </div>
              <div>
                <dt className="text-gris-500">Vence</dt>
                <dd className="font-medium">{formatFecha(m.fecha_fin)}</dd>
              </div>
              <div>
                <dt className="text-gris-500">Días restantes</dt>
                <dd className="font-medium">{m.dias_restantes}</dd>
              </div>
              <div>
                <dt className="text-gris-500">Pagado</dt>
                <dd className="font-medium">{formatCLP(m.total_pagado)}</dd>
              </div>
            </dl>
            {!m.esta_pagada && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 sm:col-span-2">
                Paga tu plan en recepción para activar tu acceso con QR. Mientras tanto ya puedes revisar las clases y tu
                historial.
              </p>
            )}
          </div>
        ) : (
          <EmptyState icon={AlertTriangle} title="No tienes una membresía vigente" description="Acércate a recepción para contratar un plan." />
        )}
      </Card>
      <Card title="Accesos rápidos">
        <div className="flex flex-col gap-2 text-sm">
          <LinkAnimado to="/clases" className="rounded-lg border border-gris-200 px-4 py-3 font-medium hover:border-marca-300 hover:bg-marca-50">
            Reservar una clase →
          </LinkAnimado>
          <LinkAnimado to="/membresias" className="rounded-lg border border-gris-200 px-4 py-3 font-medium hover:border-marca-300 hover:bg-marca-50">
            Historial de membresías →
          </LinkAnimado>
          <LinkAnimado to="/recursos" className="rounded-lg border border-gris-200 px-4 py-3 font-medium hover:border-marca-300 hover:bg-marca-50">
            Reglamento y documentos →
          </LinkAnimado>
        </div>
      </Card>
    </div>
  );
}

export default function DashboardPage() {
  const { user, esPersonal } = useAuth();
  return (
    <>
      <PageHeader
        title={`Hola, ${user.nombre.split(" ")[0]}`}
        description={esPersonal ? "Resumen de la operación del día." : "Tu membresía y tus clases."}
      />
      {esPersonal ? <PanelPersonal /> : <PanelSocio />}
    </>
  );
}
