import { Search, UserCheck, UserPlus, UserX, Users } from "lucide-react";
import { useState } from "react";

import { api } from "../api/client";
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
  Pagination,
  Select,
  Spinner,
  Table,
} from "../components/ui";
import { formatFecha, formatFechaHora } from "../lib/format";
import { useApi, useDebounced } from "../lib/useApi";

const CAMPOS = [
  { campo: "first_name", label: "Nombre" },
  { campo: "last_name", label: "Apellido" },
  { campo: "username", label: "Usuario", autoComplete: "off" },
  { campo: "email", label: "Correo", type: "email", required: false },
  { campo: "rut", label: "RUT", hint: "Formato 12.345.678-9" },
  { campo: "telefono", label: "Teléfono", required: false },
  { campo: "password", label: "Contraseña inicial", type: "password", autoComplete: "new-password", hint: "Mínimo 8 caracteres." },
];

function NuevoSocio({ onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(Object.fromEntries(CAMPOS.map((c) => [c.campo, ""])));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const socio = await api.post("/socios/", form);
      toast.success(`Socio ${socio.nombre} registrado.`);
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
      title="Registrar socio"
      description="Se crea la cuenta de acceso y el perfil con su código QR."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="socio-form" loading={saving}>
            Registrar
          </Button>
        </>
      }
    >
      <form id="socio-form" method="post" onSubmit={guardar} className="grid gap-4 sm:grid-cols-2">
        {CAMPOS.map(({ campo, label, type = "text", required = true, hint, autoComplete }) => (
          <Field key={campo} label={label} error={errors[campo]} hint={hint}>
            {(id) => (
              <Input
                id={id}
                type={type}
                required={required}
                autoComplete={autoComplete}
                value={form[campo]}
                invalid={errors[campo]}
                onChange={(e) => setForm({ ...form, [campo]: e.target.value })}
              />
            )}
          </Field>
        ))}
      </form>
    </Modal>
  );
}

const CONSECUENCIAS = [
  "No podrá volver a iniciar sesión y se cierran sus sesiones abiertas.",
  "Se cancelan sus reservas futuras y el cupo pasa a la lista de espera.",
  "Su membresía vigente termina hoy y su QR ya no abre el torniquete.",
  "Su historial de pagos, membresías y accesos se conserva.",
];

function Desvincular({ socio, onClose, onSaved }) {
  const toast = useToast();
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const confirmar = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const r = await api.post(`/socios/${socio.id}/desvincular/`, { motivo: motivo.trim() });
      const extra = [
        r.reservas_canceladas && `${r.reservas_canceladas} reserva(s) cancelada(s)`,
        r.membresias_terminadas && `${r.membresias_terminadas} membresía(s) terminada(s)`,
      ].filter(Boolean);
      toast.success(`${socio.nombre} fue desvinculado${extra.length ? `: ${extra.join(", ")}` : ""}.`);
      onSaved();
    } catch (err) {
      setError(err.errors?.motivo || err.friendly);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={`Desvincular a ${socio.nombre}`}
      description="El socio deja de pertenecer al centro."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="desvincular-form" variant="danger" icon={UserX} loading={saving}>
            Desvincular
          </Button>
        </>
      }
    >
      <form id="desvincular-form" method="post" onSubmit={confirmar} className="space-y-4">
        <ul className="space-y-1.5 rounded-lg border border-gris-200 bg-gris-50 p-4 text-sm text-gris-700">
          {CONSECUENCIAS.map((c) => (
            <li key={c} className="flex gap-2">
              <span className="text-gris-400">•</span>
              {c}
            </li>
          ))}
        </ul>
        <Field label="Motivo" error={error} hint="Queda registrado junto con quién lo desvinculó.">
          {(id) => (
            <Input
              id={id}
              required
              maxLength={200}
              autoFocus
              placeholder="Ej.: se cambió de ciudad, término de contrato…"
              value={motivo}
              invalid={Boolean(error)}
              onChange={(e) => setMotivo(e.target.value)}
            />
          )}
        </Field>
      </form>
    </Modal>
  );
}

export default function SociosPage() {
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("");
  const [vinculo, setVinculo] = useState("true");
  const [page, setPage] = useState(1);
  const [creando, setCreando] = useState(false);
  const [desvinculando, setDesvinculando] = useState(null);
  const [reincorporando, setReincorporando] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const toast = useToast();
  const search = useDebounced(busqueda);
  const { data, error, loading, reload } = useApi("/socios/", { search, estado_membresia: estado, activo: vinculo, page });

  const reincorporar = async () => {
    setProcesando(true);
    try {
      await api.post(`/socios/${reincorporando.id}/reincorporar/`);
      toast.success(`${reincorporando.nombre} fue reincorporado. Asígnale una membresía para que pueda entrar.`);
      setReincorporando(null);
      reload();
    } catch (err) {
      toast.error(err.friendly);
    } finally {
      setProcesando(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Socios"
        description="Personas inscritas en el centro y el estado de su membresía vigente."
        actions={<Button icon={UserPlus} onClick={() => setCreando(true)}>Registrar socio</Button>}
      />
      <ErrorBanner error={error} />
      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-gris-100 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-gris-400" />
            <Input
              className="pl-9"
              placeholder="Buscar por nombre, usuario, correo o RUT"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            className="sm:w-44"
            value={vinculo}
            onChange={(e) => {
              setVinculo(e.target.value);
              setPage(1);
            }}
            aria-label="Vínculo con el centro"
          >
            <option value="true">Socios vigentes</option>
            <option value="false">Desvinculados</option>
            <option value="">Todos</option>
          </Select>
          <Select className="sm:w-52" value={estado} onChange={(e) => setEstado(e.target.value)} aria-label="Estado de membresía">
            <option value="">Todas las membresías</option>
            <option value="ACTIVA">Activa</option>
            <option value="VENCIDA">Vencida</option>
            <option value="CONGELADA">Congelada</option>
          </Select>
        </div>
        {loading && !data ? (
          <Spinner />
        ) : (
          <>
            <Table
              rows={data?.results}
              empty={<EmptyState icon={Users} title="No se encontraron socios" />}
              columns={[
                {
                  key: "nombre",
                  header: "Socio",
                  render: (s) => (
                    <div className="flex items-center gap-3">
                      <div className="flex size-8 items-center justify-center rounded-full bg-marca-100 text-xs font-semibold text-marca-700">
                        {(s.first_name[0] || "") + (s.last_name[0] || "")}
                      </div>
                      <div>
                        <p className="font-medium text-gris-900">{s.nombre}</p>
                        <p className="text-xs text-gris-500">{s.email || s.username}</p>
                      </div>
                    </div>
                  ),
                },
                { key: "rut", header: "RUT" },
                { key: "telefono", header: "Teléfono", render: (s) => s.telefono || "—" },
                {
                  key: "estado",
                  header: "Membresía",
                  render: (s) =>
                    s.activo ? (
                      <EstadoBadge estado={s.estado_membresia} />
                    ) : (
                      <span
                        title={`${s.motivo_desvinculacion} · ${formatFechaHora(s.desvinculado_el)}${
                          s.desvinculado_por ? ` · ${s.desvinculado_por}` : ""
                        }`}
                      >
                        <Badge tone="red">Desvinculado</Badge>
                      </span>
                    ),
                },
                {
                  key: "creado",
                  header: "Alta",
                  render: (s) =>
                    s.activo ? (
                      formatFecha(s.creado)
                    ) : (
                      <div>
                        <p>{formatFecha(s.creado)}</p>
                        <p className="max-w-48 truncate text-xs text-gris-500" title={s.motivo_desvinculacion}>
                          Baja {formatFecha(s.desvinculado_el)}: {s.motivo_desvinculacion}
                        </p>
                      </div>
                    ),
                },
                {
                  key: "acciones",
                  header: "",
                  render: (s) => (
                    <div className="flex justify-end">
                      {s.activo ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={UserX}
                          title={`Desvincular a ${s.nombre}`}
                          aria-label={`Desvincular a ${s.nombre}`}
                          onClick={() => setDesvinculando(s)}
                        >
                          <span className="hidden xl:inline">Desvincular</span>
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={UserCheck}
                          title={`Reincorporar a ${s.nombre}`}
                          aria-label={`Reincorporar a ${s.nombre}`}
                          onClick={() => setReincorporando(s)}
                        >
                          <span className="hidden xl:inline">Reincorporar</span>
                        </Button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
            <Pagination page={page} count={data?.count} onPage={setPage} />
          </>
        )}
      </Card>
      {desvinculando && (
        <Desvincular
          socio={desvinculando}
          onClose={() => setDesvinculando(null)}
          onSaved={() => {
            setDesvinculando(null);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(reincorporando)}
        title={`Reincorporar a ${reincorporando?.nombre ?? ""}`}
        message="Podrá volver a iniciar sesión. Para entrar al gimnasio necesitará una membresía nueva."
        confirmLabel="Reincorporar"
        variant="primary"
        loading={procesando}
        onConfirm={reincorporar}
        onClose={() => setReincorporando(null)}
      />
      {creando && (
        <NuevoSocio
          onClose={() => setCreando(false)}
          onSaved={() => {
            setCreando(false);
            reload();
          }}
        />
      )}
    </>
  );
}
