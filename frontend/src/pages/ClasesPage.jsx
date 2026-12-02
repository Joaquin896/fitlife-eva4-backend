import {
  CalendarDays,
  Clock,
  Dumbbell,
  MapPin,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";

import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  EstadoBadge,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
  Table,
} from "../components/ui";
import { formatDia, formatFechaHora, formatHora } from "../lib/format";
import { useApi } from "../lib/useApi";

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const CLASE_VACIA = {
  nombre: "",
  descripcion: "",
  instructor: "",
  sala: "Sala 1",
  cupo_maximo: 15,
  duracion_minutos: 60,
  dias_semana: "0,2,4",
  hora_inicio: "19:00",
  activa: true,
};

function resumenProgramacion({ programadas, actualizadas, eliminadas }) {
  const partes = [];
  if (programadas) partes.push(`${programadas} sesiones programadas`);
  if (actualizadas) partes.push(`${actualizadas} con cupo ajustado`);
  if (eliminadas && !programadas) partes.push(`${eliminadas} retiradas de la agenda`);
  return partes.length ? ` (${partes.join(", ")}).` : ".";
}

/* ------------------------------------------------------------------------- */
/* Formularios de recepción                                                   */
/* ------------------------------------------------------------------------- */

function ClaseForm({ clase, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(
    clase ? { ...clase, hora_inicio: clase.hora_inicio.slice(0, 5), descripcion: clase.descripcion || "" } : CLASE_VACIA,
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (campo) => (e) => setForm({ ...form, [campo]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const dias = form.dias_semana.split(",").filter(Boolean).map(Number);
  const alternarDia = (d) => {
    const nuevos = dias.includes(d) ? dias.filter((x) => x !== d) : [...dias, d];
    setForm({ ...form, dias_semana: nuevos.sort((a, b) => a - b).join(",") });
  };

  const guardar = async (e) => {
    e.preventDefault();
    if (!dias.length) {
      setErrors({ dias_semana: ["Elija al menos un día."] });
      return;
    }
    setSaving(true);
    setErrors({});
    const body = {
      nombre: form.nombre,
      descripcion: form.descripcion,
      instructor: form.instructor,
      sala: form.sala,
      cupo_maximo: Number(form.cupo_maximo),
      duracion_minutos: Number(form.duracion_minutos),
      dias_semana: form.dias_semana,
      hora_inicio: form.hora_inicio,
      activa: form.activa,
    };
    try {
      const r = clase ? await api.put(`/clases/${clase.id}/`, body) : await api.post("/clases/", body);
      toast.success(`Clase "${r.nombre}" ${clase ? "actualizada" : "creada"}${resumenProgramacion(r.programacion)}`);
      onSaved();
    } catch (err) {
      setErrors(err.errors || {});
      if (!Object.keys(err.errors || {}).length) toast.error(err.friendly);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      size="lg"
      title={clase ? `Editar ${clase.nombre}` : "Nueva clase"}
      description="Al guardar se programan las sesiones de los próximos 7 días y quedan disponibles para reservar."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="clase-form" loading={saving}>
            {clase ? "Guardar cambios" : "Crear clase"}
          </Button>
        </>
      }
    >
      <form id="clase-form" method="post" onSubmit={guardar} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" error={errors.nombre}>
          {(id) => <Input id={id} value={form.nombre} onChange={set("nombre")} required maxLength={80} invalid={errors.nombre} />}
        </Field>
        <Field label="Instructor" error={errors.instructor}>
          {(id) => <Input id={id} value={form.instructor} onChange={set("instructor")} required maxLength={100} invalid={errors.instructor} />}
        </Field>
        <Field label="Sala" error={errors.sala}>
          {(id) => <Input id={id} value={form.sala} onChange={set("sala")} required maxLength={50} invalid={errors.sala} />}
        </Field>
        <Field label="Cupo por sesión" error={errors.cupo_maximo}>
          {(id) => <Input id={id} type="number" min="1" value={form.cupo_maximo} onChange={set("cupo_maximo")} required invalid={errors.cupo_maximo} />}
        </Field>
        <Field label="Hora de inicio" error={errors.hora_inicio}>
          {(id) => <Input id={id} type="time" value={form.hora_inicio} onChange={set("hora_inicio")} required invalid={errors.hora_inicio} />}
        </Field>
        <Field label="Duración (minutos)" error={errors.duracion_minutos}>
          {(id) => (
            <Input id={id} type="number" min="15" step="5" value={form.duracion_minutos} onChange={set("duracion_minutos")} required invalid={errors.duracion_minutos} />
          )}
        </Field>
        <div className="sm:col-span-2">
          <p className="mb-1.5 text-sm font-medium text-slate-700">Días en que se dicta</p>
          <div className="flex flex-wrap gap-2">
            {DIAS.map((nombre, d) => (
              <button
                key={nombre}
                type="button"
                onClick={() => alternarDia(d)}
                aria-pressed={dias.includes(d)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ring-inset transition ${
                  dias.includes(d) ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50"
                }`}
              >
                {nombre}
              </button>
            ))}
          </div>
          {errors.dias_semana && <p className="mt-1 text-xs text-red-600">{[].concat(errors.dias_semana).join(" ")}</p>}
        </div>
        <div className="sm:col-span-2">
          <Field label="Descripción" error={errors.descripcion}>
            {(id) => (
              <textarea
                id={id}
                rows={2}
                value={form.descripcion}
                onChange={set("descripcion")}
                className="block w-full rounded-lg border-0 px-3 py-2 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            )}
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" checked={form.activa} onChange={set("activa")} className="size-4 rounded border-slate-300 text-emerald-600" />
          Clase activa (aparece en la agenda de los socios)
        </label>
        {clase && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 sm:col-span-2">
            Las sesiones que ya tienen reservas conservan su horario; sólo se ajusta su cupo, que nunca queda bajo las
            reservas confirmadas.
          </p>
        )}
      </form>
    </Modal>
  );
}

function CupoModal({ sesion, onClose, onSaved }) {
  const toast = useToast();
  const [cupo, setCupo] = useState(sesion.cupo_maximo);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/sesiones/${sesion.id}/`, { cupo_maximo: Number(cupo) });
      toast.success(`Cupo de ${sesion.clase_nombre} actualizado a ${cupo}.`);
      onSaved();
    } catch (err) {
      setError(err.errors?.cupo_maximo);
      if (!err.errors?.cupo_maximo) toast.error(err.friendly);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={`Cupo de ${sesion.clase_nombre}`}
      description={`${formatFechaHora(sesion.inicio)} · ${sesion.confirmadas} confirmadas, ${sesion.en_espera} en espera.`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="cupo-form" loading={saving}>
            Guardar cupo
          </Button>
        </>
      }
    >
      <form id="cupo-form" method="post" onSubmit={guardar}>
        <Field label="Cupo máximo de esta sesión" error={error} hint="Si se amplía, la lista de espera pasa a confirmada en orden de llegada.">
          {(id) => <Input id={id} type="number" min={Math.max(1, sesion.confirmadas)} value={cupo} onChange={(e) => setCupo(e.target.value)} required invalid={error} />}
        </Field>
      </form>
    </Modal>
  );
}

function SuspenderModal({ titulo, descripcion, aviso, ruta, onClose, onSaved, mensaje }) {
  const toast = useToast();
  const [motivo, setMotivo] = useState("");
  const [saving, setSaving] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api.post(ruta, { motivo });
      toast.success(mensaje(r));
      onSaved();
    } catch (err) {
      toast.error(err.friendly);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={titulo}
      description={descripcion}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Volver
          </Button>
          <Button type="submit" form="suspender-form" variant="danger" icon={PauseCircle} loading={saving}>
            Suspender
          </Button>
        </>
      }
    >
      <form id="suspender-form" method="post" onSubmit={guardar} className="space-y-4">
        <Field label="Motivo (opcional)" hint="Los socios lo ven en la agenda. Ej.: «Instructor enfermo», «Falla del aire acondicionado».">
          {(id) => <Input id={id} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={120} placeholder="¿Por qué se suspende?" />}
        </Field>
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{aviso}</p>
      </form>
    </Modal>
  );
}

function ReservarParaSocio({ sesion, onClose, onSaved }) {
  const toast = useToast();
  const socios = useApi("/socios/", { page_size: 100 });
  const [socio, setSocio] = useState("");
  const [saving, setSaving] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api.post(`/sesiones/${sesion.id}/reservar/`, { socio: Number(socio) });
      toast.success(r.estado === "CONFIRMADA" ? `Reserva confirmada para ${r.socio_nombre}.` : `${r.socio_nombre} quedó en la lista de espera.`);
      onSaved();
    } catch (err) {
      toast.error(err.friendly);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={`Reservar ${sesion.clase_nombre}`}
      description={`${formatFechaHora(sesion.inicio)} · ${sesion.cupos_disponibles} cupos disponibles.`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="reserva-socio-form" loading={saving} disabled={!socio}>
            Reservar
          </Button>
        </>
      }
    >
      <form id="reserva-socio-form" method="post" onSubmit={guardar}>
        <Field label="Socio" hint="Se valida que tenga una membresía activa y pagada.">
          {(id) => (
            <Select id={id} value={socio} onChange={(e) => setSocio(e.target.value)} required>
              <option value="">{socios.loading ? "Cargando socios…" : "Seleccione un socio"}</option>
              {(socios.data?.results || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre} · {s.rut}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------------- */
/* Agenda                                                                     */
/* ------------------------------------------------------------------------- */

function SesionCard({ sesion, esSocio, esPersonal, onReservar, reservando, onAccion }) {
  const ocupacion = Math.min(100, Math.round((sesion.confirmadas / sesion.cupo_maximo) * 100));
  const llena = sesion.cupos_disponibles === 0;
  const cancelada = sesion.cancelada;
  return (
    <div className={`flex flex-col rounded-xl border bg-white p-4 shadow-xs ${cancelada ? "border-slate-200 opacity-70" : "border-slate-200"}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className={`font-semibold text-slate-900 ${cancelada ? "line-through" : ""}`}>{sesion.clase_nombre}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
            <UserRound className="size-3.5" /> {sesion.instructor}
          </p>
        </div>
        {cancelada ? (
          <Badge tone="amber">Suspendida</Badge>
        ) : sesion.mi_reserva ? (
          <EstadoBadge estado={sesion.mi_reserva.estado} />
        ) : (
          llena && <Badge tone="amber">Lista de espera</Badge>
        )}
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
      {cancelada && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {sesion.motivo_cancelacion ? `Motivo: ${sesion.motivo_cancelacion}` : "Esta sesión está suspendida por el momento."}
        </p>
      )}
      {esSocio && !cancelada && !sesion.mi_reserva && (
        <Button className="mt-4" size="sm" variant={llena ? "secondary" : "primary"} loading={reservando} onClick={() => onReservar(sesion)}>
          {llena ? "Unirme a la lista de espera" : "Reservar"}
        </Button>
      )}
      {sesion.mi_reserva?.posicion_espera && !cancelada && (
        <p className="mt-3 text-xs text-amber-700">Posición {sesion.mi_reserva.posicion_espera} en la lista de espera</p>
      )}
      {esPersonal && !cancelada && (
        <div className="mt-4 flex flex-wrap gap-1 border-t border-slate-100 pt-3">
          <Button size="sm" variant="ghost" icon={UserPlus} onClick={() => onAccion("reservar", sesion)}>
            Reservar
          </Button>
          <Button size="sm" variant="ghost" icon={Users} onClick={() => onAccion("cupo", sesion)}>
            Cupo
          </Button>
          <Button size="sm" variant="ghost" icon={PauseCircle} onClick={() => onAccion("suspender", sesion)}>
            Suspender
          </Button>
        </div>
      )}
      {esPersonal && cancelada && new Date(sesion.inicio) > new Date() && (
        <div className="mt-3 border-t border-slate-100 pt-3">
          <Button size="sm" variant="secondary" icon={PlayCircle} onClick={() => onAccion("reanudar", sesion)}>
            Reanudar sesión
          </Button>
        </div>
      )}
    </div>
  );
}

function Agenda({ esSocio, esPersonal }) {
  const toast = useToast();
  const sesiones = useApi("/sesiones/", { page_size: 100 });
  const reservas = useApi("/reservas/", { ordering: "-creada" });
  const [reservando, setReservando] = useState(null);
  const [cancelando, setCancelando] = useState(null);
  const [accion, setAccion] = useState(null); // { tipo, sesion }
  const [anulando, setAnulando] = useState(false);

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
  const cerrarAccion = () => setAccion(null);
  const trasGuardar = () => {
    setAccion(null);
    recargar();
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

  const cancelarReserva = async (reserva) => {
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

  const reanudarSesion = async () => {
    setAnulando(true);
    try {
      const r = await api.post(`/sesiones/${accion.sesion.id}/reanudar/`);
      const { confirmadas, en_espera: espera } = r.reservas_restauradas;
      toast.success(
        `Sesión de ${accion.sesion.clase_nombre} reanudada` +
          (confirmadas + espera ? `: se restauraron ${confirmadas} reservas confirmadas y ${espera} en espera.` : "."),
      );
      trasGuardar();
    } catch (err) {
      toast.error(err.friendly);
    } finally {
      setAnulando(false);
    }
  };

  const vigentes = (reservas.data?.results || []).filter((r) => r.estado !== "CANCELADA");

  return (
    <>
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
                    <SesionCard
                      key={s.id}
                      sesion={s}
                      esSocio={esSocio}
                      esPersonal={esPersonal}
                      onReservar={reservar}
                      reservando={reservando === s.id}
                      onAccion={(tipo, sesion) => setAccion({ tipo, sesion })}
                    />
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
                    <p className="text-xs text-slate-500">{esPersonal ? `${r.socio_nombre} · ${formatFechaHora(r.inicio)}` : formatFechaHora(r.inicio)}</p>
                  </div>
                ),
              },
              { key: "estado", header: "Estado", render: (r) => <EstadoBadge estado={r.estado} /> },
              {
                key: "acc",
                header: "",
                align: "right",
                render: (r) => (
                  <Button size="sm" variant="ghost" loading={cancelando === r.id} onClick={() => cancelarReserva(r)}>
                    Cancelar
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      </div>

      {accion?.tipo === "cupo" && <CupoModal sesion={accion.sesion} onClose={cerrarAccion} onSaved={trasGuardar} />}
      {accion?.tipo === "reservar" && <ReservarParaSocio sesion={accion.sesion} onClose={cerrarAccion} onSaved={trasGuardar} />}
      {accion?.tipo === "suspender" && (
        <SuspenderModal
          titulo={`Suspender ${accion.sesion.clase_nombre}`}
          descripcion={`${formatFechaHora(accion.sesion.inicio)} · ${accion.sesion.confirmadas} confirmadas, ${accion.sesion.en_espera} en espera.`}
          aviso="Las reservas de esta sesión se anulan mientras esté suspendida. Si luego la reanudas, se restauran en el mismo orden."
          ruta={`/sesiones/${accion.sesion.id}/suspender/`}
          mensaje={(r) => `Sesión suspendida; ${r.reservas_anuladas} reservas quedaron en pausa.`}
          onClose={cerrarAccion}
          onSaved={trasGuardar}
        />
      )}
      <ConfirmDialog
        open={accion?.tipo === "reanudar"}
        title="Reanudar sesión"
        message={`¿Volver a poner en marcha la sesión de ${accion?.sesion.clase_nombre} del ${
          accion ? formatFechaHora(accion.sesion.inicio) : ""
        }? Las reservas que se anularon por la suspensión se restauran en orden de llegada.`}
        confirmLabel="Reanudar"
        variant="primary"
        loading={anulando}
        onConfirm={reanudarSesion}
        onClose={cerrarAccion}
      />
    </>
  );
}

/* ------------------------------------------------------------------------- */
/* Gestión de clases (recepción y administrador)                              */
/* ------------------------------------------------------------------------- */

function GestionClases() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/clases/", { page_size: 100, ordering: "nombre" });
  const [editando, setEditando] = useState(null); // null | "nueva" | clase
  const [eliminando, setEliminando] = useState(null);
  const [borrando, setBorrando] = useState(false);
  const [suspendiendo, setSuspendiendo] = useState(null);
  const [reanudando, setReanudando] = useState(null);
  const [procesando, setProcesando] = useState(false);

  const reanudar = async () => {
    setProcesando(true);
    try {
      const r = await api.post(`/clases/${reanudando.id}/reanudar/`);
      const { reanudadas, programadas } = r.programacion;
      toast.success(`Clase "${r.nombre}" reanudada: ${reanudadas} sesiones recuperadas con sus reservas y ${programadas} nuevas.`);
      setReanudando(null);
      reload();
    } catch (err) {
      toast.error(err.friendly);
    } finally {
      setProcesando(false);
    }
  };

  const eliminar = async () => {
    setBorrando(true);
    try {
      await api.delete(`/clases/${eliminando.id}/`);
      toast.success(`Clase "${eliminando.nombre}" eliminada.`);
      setEliminando(null);
      reload();
    } catch (err) {
      toast.error(err.friendly);
    } finally {
      setBorrando(false);
    }
  };

  const columnas = [
    {
      key: "nombre",
      header: "Clase",
      render: (c) => (
        <div>
          <p className="font-medium text-slate-900">{c.nombre}</p>
          <p className="text-xs text-slate-500">
            {c.instructor} · {c.sala}
          </p>
        </div>
      ),
    },
    {
      key: "horario",
      header: "Horario",
      render: (c) => (
        <div>
          <p>{c.dias_legibles}</p>
          <p className="text-xs text-slate-500">
            {c.hora_inicio.slice(0, 5)} · {c.duracion_minutos} min
          </p>
        </div>
      ),
    },
    { key: "cupo_maximo", header: "Cupo", align: "right" },
    { key: "sesiones_proximas", header: "Próx. sesiones", align: "right" },
    {
      key: "activa",
      header: "Estado",
      render: (c) =>
        c.activa ? (
          <Badge tone="green">Activa</Badge>
        ) : (
          <div className="max-w-[12rem]">
            <Badge tone="amber">Suspendida</Badge>
            {c.motivo_suspension && <p className="mt-1 truncate text-xs text-slate-500" title={c.motivo_suspension}>{c.motivo_suspension}</p>}
          </div>
        ),
    },
    {
      key: "acciones",
      header: "",
      align: "right",
      render: (c) => (
        <div className="flex justify-end gap-1">
          {c.activa ? (
            <Button size="sm" variant="ghost" icon={PauseCircle} onClick={() => setSuspendiendo(c)} title="Suspender" aria-label={`Suspender ${c.nombre}`} />
          ) : (
            <Button size="sm" variant="ghost" icon={PlayCircle} onClick={() => setReanudando(c)} title="Reanudar" aria-label={`Reanudar ${c.nombre}`} />
          )}
          <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditando(c)} title="Editar" aria-label={`Editar ${c.nombre}`} />
          <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setEliminando(c)} aria-label={`Eliminar ${c.nombre}`} />
        </div>
      ),
    },
  ];

  return (
    <>
      <ErrorBanner error={error} />
      <Card
        title="Clases grupales"
        description="Programación semanal. Cada clase activa genera sus sesiones de los próximos 7 días."
        action={
          <Button size="sm" icon={Plus} onClick={() => setEditando("nueva")}>
            Nueva clase
          </Button>
        }
        padded={false}
      >
        {loading && !data ? (
          <Spinner />
        ) : (
          <Table columns={columnas} rows={data?.results} empty={<EmptyState icon={Dumbbell} title="Aún no hay clases" />} />
        )}
      </Card>

      {editando && (
        <ClaseForm
          clase={editando === "nueva" ? null : editando}
          onClose={() => setEditando(null)}
          onSaved={() => {
            setEditando(null);
            reload();
          }}
        />
      )}
      {suspendiendo && (
        <SuspenderModal
          titulo={`Suspender la clase ${suspendiendo.nombre}`}
          descripcion="Deja de programarse hasta que la reanudes."
          aviso="Las sesiones futuras que tienen reservas quedan suspendidas (sus reservas en pausa) y las demás se retiran de la agenda. Al reanudar la clase todo vuelve a quedar como estaba."
          ruta={`/clases/${suspendiendo.id}/suspender/`}
          mensaje={(r) => `Clase "${r.nombre}" suspendida; ${r.programacion.suspendidas} sesiones con reservas quedaron en pausa.`}
          onClose={() => setSuspendiendo(null)}
          onSaved={() => {
            setSuspendiendo(null);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(reanudando)}
        title="Reanudar clase"
        message={`¿Volver a poner en marcha "${reanudando?.nombre}"? Se recuperan las sesiones suspendidas con sus reservas y se programan las que falten de los próximos 7 días.`}
        confirmLabel="Reanudar"
        variant="primary"
        loading={procesando}
        onConfirm={reanudar}
        onClose={() => setReanudando(null)}
      />
      <ConfirmDialog
        open={Boolean(eliminando)}
        title="Eliminar clase"
        message={`¿Eliminar la clase "${eliminando?.nombre}" y sus sesiones? Si tiene reservas no se podrá eliminar; en ese caso suspéndela.`}
        confirmLabel="Eliminar"
        loading={borrando}
        onConfirm={eliminar}
        onClose={() => setEliminando(null)}
      />
    </>
  );
}

export default function ClasesPage() {
  const { esSocio, esPersonal } = useAuth();
  const [vista, setVista] = useState("agenda");

  return (
    <>
      <PageHeader
        title="Clases y reservas"
        description={
          esPersonal
            ? "Agenda de la semana, reservas de los socios y programación de las clases grupales."
            : "Próximas sesiones con su ocupación. Si una clase está llena, la reserva queda en lista de espera."
        }
      />
      {esPersonal && (
        <div className="mb-6 inline-flex rounded-lg bg-slate-100 p-1" role="tablist">
          {[
            ["agenda", "Agenda"],
            ["clases", "Gestionar clases"],
          ].map(([clave, etiqueta]) => (
            <button
              key={clave}
              role="tab"
              aria-selected={vista === clave}
              onClick={() => setVista(clave)}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
                vista === clave ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
      )}
      <div key={vista} className="animar-entrada">
        {esPersonal && vista === "clases" ? <GestionClases /> : <Agenda esSocio={esSocio} esPersonal={esPersonal} />}
      </div>
    </>
  );
}
