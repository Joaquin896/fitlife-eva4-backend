import { Search, UserPlus, Users } from "lucide-react";
import { useState } from "react";

import { api } from "../api/client";
import { useToast } from "../components/Toast";
import {
  Button,
  Card,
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
import { formatFecha } from "../lib/format";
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

export default function SociosPage() {
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("");
  const [page, setPage] = useState(1);
  const [creando, setCreando] = useState(false);
  const search = useDebounced(busqueda);
  const { data, error, loading, reload } = useApi("/socios/", { search, estado_membresia: estado, page });

  return (
    <>
      <PageHeader
        title="Socios"
        description="Personas inscritas en el centro y el estado de su membresía vigente."
        actions={<Button icon={UserPlus} onClick={() => setCreando(true)}>Registrar socio</Button>}
      />
      <ErrorBanner error={error} />
      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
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
                      <div className="flex size-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-700">
                        {(s.first_name[0] || "") + (s.last_name[0] || "")}
                      </div>
                      <div>
                        <p className="font-medium text-slate-900">{s.nombre}</p>
                        <p className="text-xs text-slate-500">{s.email || s.username}</p>
                      </div>
                    </div>
                  ),
                },
                { key: "rut", header: "RUT" },
                { key: "telefono", header: "Teléfono", render: (s) => s.telefono || "—" },
                { key: "estado", header: "Membresía", render: (s) => <EstadoBadge estado={s.estado_membresia} /> },
                { key: "creado", header: "Alta", render: (s) => formatFecha(s.creado) },
              ]}
            />
            <Pagination page={page} count={data?.count} onPage={setPage} />
          </>
        )}
      </Card>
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
