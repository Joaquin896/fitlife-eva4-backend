import { CreditCard, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";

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
  Field,
  Input,
  Modal,
  PageHeader,
  Pagination,
  Select,
  Spinner,
  Table,
} from "../components/ui";
import { formatCLP } from "../lib/format";
import { useApi, useDebounced } from "../lib/useApi";

const VACIO = { nombre: "", descripcion: "", precio: "", duracion_dias: "", activo: true };

function PlanForm({ plan, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(plan ? { ...plan } : VACIO);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (campo) => (e) => setForm({ ...form, [campo]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const guardar = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    const body = {
      nombre: form.nombre,
      descripcion: form.descripcion,
      precio: Number(form.precio),
      duracion_dias: Number(form.duracion_dias),
      activo: form.activo,
    };
    try {
      const guardado = plan ? await api.put(`/planes/${plan.id}/`, body) : await api.post("/planes/", body);
      toast.success(plan ? `Plan "${guardado.nombre}" actualizado.` : `Plan "${guardado.nombre}" creado.`);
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
      title={plan ? "Editar plan" : "Nuevo plan"}
      description="Los cambios se guardan en PostgreSQL (Amazon RDS)."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="plan-form" loading={saving}>
            {plan ? "Guardar cambios" : "Crear plan"}
          </Button>
        </>
      }
    >
      <form id="plan-form" method="post" onSubmit={guardar} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Nombre" error={errors.nombre}>
            {(id) => <Input id={id} value={form.nombre} onChange={set("nombre")} required maxLength={100} invalid={errors.nombre} />}
          </Field>
        </div>
        <Field label="Precio (CLP)" error={errors.precio}>
          {(id) => <Input id={id} type="number" min="0" value={form.precio} onChange={set("precio")} required invalid={errors.precio} />}
        </Field>
        <Field label="Duración (días)" error={errors.duracion_dias}>
          {(id) => (
            <Input id={id} type="number" min="1" value={form.duracion_dias} onChange={set("duracion_dias")} required invalid={errors.duracion_dias} />
          )}
        </Field>
        <div className="sm:col-span-2">
          <Field label="Descripción" error={errors.descripcion}>
            {(id) => (
              <textarea
                id={id}
                rows={3}
                value={form.descripcion}
                onChange={set("descripcion")}
                className="block w-full rounded-lg border-0 px-3 py-2 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            )}
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" checked={form.activo} onChange={set("activo")} className="size-4 rounded border-slate-300 text-emerald-600" />
          Disponible para la venta
        </label>
      </form>
    </Modal>
  );
}

export default function PlanesPage() {
  const { esPersonal } = useAuth();
  const toast = useToast();
  const [busqueda, setBusqueda] = useState("");
  const [activo, setActivo] = useState("");
  const [page, setPage] = useState(1);
  const [editando, setEditando] = useState(null); // null | "nuevo" | plan
  const [eliminando, setEliminando] = useState(null);
  const [borrando, setBorrando] = useState(false);
  const search = useDebounced(busqueda);
  const { data, error, loading, reload } = useApi("/planes/", { search, activo, page, ordering: "precio" });

  const eliminar = async () => {
    setBorrando(true);
    try {
      await api.delete(`/planes/${eliminando.id}/`);
      toast.success(`Plan "${eliminando.nombre}" eliminado.`);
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
      header: "Plan",
      render: (p) => (
        <div>
          <p className="font-medium text-slate-900">{p.nombre}</p>
          {p.descripcion && <p className="max-w-xs truncate text-xs text-slate-500">{p.descripcion}</p>}
        </div>
      ),
    },
    { key: "precio", header: "Precio", align: "right", render: (p) => formatCLP(p.precio) },
    { key: "duracion_dias", header: "Duración", align: "right", render: (p) => `${p.duracion_dias} días` },
    ...(esPersonal ? [{ key: "membresias_vigentes", header: "Socios activos", align: "right" }] : []),
    { key: "activo", header: "Estado", render: (p) => (p.activo ? <Badge tone="green">Activo</Badge> : <Badge>Inactivo</Badge>) },
    ...(esPersonal
      ? [
          {
            key: "acciones",
            header: "",
            align: "right",
            render: (p) => (
              <div className="flex justify-end gap-1">
                <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditando(p)} aria-label={`Editar ${p.nombre}`} />
                <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setEliminando(p)} aria-label={`Eliminar ${p.nombre}`} />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title="Planes"
        description="Planes de membresía disponibles en el centro."
        actions={esPersonal && <Button icon={Plus} onClick={() => setEditando("nuevo")}>Nuevo plan</Button>}
      />
      <ErrorBanner error={error} />
      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Buscar por nombre o descripción"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setPage(1);
              }}
            />
          </div>
          {esPersonal && (
            <Select className="sm:w-44" value={activo} onChange={(e) => setActivo(e.target.value)} aria-label="Filtrar por estado">
              <option value="">Todos los estados</option>
              <option value="true">Activos</option>
              <option value="false">Inactivos</option>
            </Select>
          )}
        </div>
        {loading && !data ? (
          <Spinner />
        ) : (
          <>
            <Table columns={columnas} rows={data?.results} empty={<EmptyState icon={CreditCard} title="No hay planes que coincidan" />} />
            <Pagination page={page} count={data?.count} onPage={setPage} />
          </>
        )}
      </Card>

      {editando && (
        <PlanForm
          plan={editando === "nuevo" ? null : editando}
          onClose={() => setEditando(null)}
          onSaved={() => {
            setEditando(null);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(eliminando)}
        title="Eliminar plan"
        message={`¿Eliminar el plan "${eliminando?.nombre}"? Si tiene membresías asociadas no se podrá eliminar; en ese caso desactívalo.`}
        confirmLabel="Eliminar"
        loading={borrando}
        onConfirm={eliminar}
        onClose={() => setEliminando(null)}
      />
    </>
  );
}
