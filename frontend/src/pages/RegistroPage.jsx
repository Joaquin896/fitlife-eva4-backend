import { Activity, ArrowLeft, Check, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";

import { request } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { LinkAnimado } from "../components/LinkAnimado";
import SelectorModo from "../components/SelectorModo";
import { Button, Field, Input, Spinner } from "../components/ui";
import { formatCLP } from "../lib/format";
import { useNavegarAnimado } from "../lib/transiciones";

const VACIO = {
  first_name: "",
  last_name: "",
  rut: "",
  email: "",
  telefono: "",
  fecha_nacimiento: "",
  username: "",
  password: "",
  confirmar: "",
};

const duracion = (dias) => {
  if (dias === 365 || dias === 366) return "1 año";
  if (dias % 30 === 0) return `${dias / 30} ${dias === 30 ? "mes" : "meses"}`;
  return `${dias} días`;
};

/** Registro público: la persona crea su cuenta de socio y elige su plan. */
export default function RegistroPage() {
  const { user, registrar } = useAuth();
  const navigate = useNavegarAnimado();
  const [planes, setPlanes] = useState(null);
  const [plan, setPlan] = useState(null);
  const [form, setForm] = useState(VACIO);
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    request("GET", "/auth/registro/", { auth: false })
      .then((lista) => {
        setPlanes(lista);
        if (lista.length === 1) setPlan(lista[0].id);
      })
      .catch((err) => {
        setPlanes([]);
        setError(err.friendly || err.message);
      });
  }, []);

  if (user) return <Navigate to="/" replace />;

  const campo = (nombre) => ({
    value: form[nombre],
    invalid: Boolean(errores[nombre]),
    onChange: (e) => setForm((f) => ({ ...f, [nombre]: e.target.value })),
  });

  const enviar = async (e) => {
    e.preventDefault();
    setError(null);
    if (!plan) {
      setErrores({ plan: "Elige un plan." });
      return;
    }
    if (form.password !== form.confirmar) {
      setErrores({ confirmar: "Las contraseñas no coinciden." });
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      const { confirmar: _confirmar, fecha_nacimiento, ...datos } = form;
      await registrar({
        ...datos,
        username: datos.username.trim(),
        email: datos.email.trim(),
        ...(fecha_nacimiento ? { fecha_nacimiento } : {}),
        plan,
      });
      navigate("/", { replace: true });
    } catch (err) {
      setErrores(err.errors || {});
      setError(
        Object.keys(err.errors || {}).length ? "Revisa los campos marcados en rojo." : err.friendly || err.message,
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="min-h-screen bg-gris-50">
      <header className="flex items-center justify-between px-6 py-4">
        <LinkAnimado to="/login" className="flex items-center gap-2.5 text-gris-900">
          <div className="flex size-9 items-center justify-center rounded-lg bg-marca-600 text-white">
            <Activity className="size-5" />
          </div>
          <span className="text-lg font-semibold">FitLife</span>
        </LinkAnimado>
        <SelectorModo />
      </header>

      <form onSubmit={enviar} method="post" noValidate className="animar-entrada mx-auto max-w-3xl space-y-8 px-6 pb-16">
        <div>
          <LinkAnimado to="/login" className="inline-flex items-center gap-1 text-sm text-gris-500 hover:text-gris-900">
            <ArrowLeft className="size-4" /> Volver a iniciar sesión
          </LinkAnimado>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-gris-900">Crea tu cuenta de socio</h1>
          <p className="mt-1 text-sm text-gris-500">
            Elige tu plan y completa tus datos. Pagas en recepción y desde ese momento se activa tu acceso con QR.
          </p>
        </div>

        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-gris-900">1. Elige tu plan</h2>
          {planes === null ? (
            <Spinner label="Cargando planes…" />
          ) : planes.length === 0 ? (
            <p className="text-sm text-gris-500">No hay planes disponibles en este momento.</p>
          ) : (
            <div role="radiogroup" aria-label="Plan" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {planes.map((p) => {
                const elegido = plan === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={elegido}
                    onClick={() => {
                      setPlan(p.id);
                      setErrores((e) => ({ ...e, plan: undefined }));
                    }}
                    className={`relative rounded-xl border bg-superficie p-4 text-left transition ${
                      elegido
                        ? "border-marca-500 ring-2 ring-marca-500"
                        : "border-gris-200 hover:border-marca-300 hover:shadow-sm"
                    }`}
                  >
                    {elegido && (
                      <span className="absolute top-3 right-3 flex size-5 items-center justify-center rounded-full bg-marca-600 text-white">
                        <Check className="size-3.5" />
                      </span>
                    )}
                    <p className="pr-6 font-semibold text-gris-900">{p.nombre}</p>
                    <p className="mt-2 text-2xl font-semibold text-marca-700">{formatCLP(p.precio)}</p>
                    <p className="text-xs text-gris-500">por {duracion(p.duracion_dias)}</p>
                    {p.descripcion && <p className="mt-3 text-sm text-gris-600">{p.descripcion}</p>}
                  </button>
                );
              })}
            </div>
          )}
          {errores.plan && <p className="text-xs text-red-600">{[].concat(errores.plan)[0]}</p>}
        </section>

        <section className="space-y-4 rounded-xl border border-gris-200 bg-superficie p-6">
          <h2 className="text-sm font-semibold text-gris-900">2. Tus datos</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre" error={errores.first_name}>
              {(id) => <Input id={id} autoComplete="given-name" required {...campo("first_name")} />}
            </Field>
            <Field label="Apellido" error={errores.last_name}>
              {(id) => <Input id={id} autoComplete="family-name" required {...campo("last_name")} />}
            </Field>
            <Field label="RUT" error={errores.rut} hint="Con guion y dígito verificador.">
              {(id) => <Input id={id} placeholder="12.345.678-9" required {...campo("rut")} />}
            </Field>
            <Field label="Correo" error={errores.email}>
              {(id) => <Input id={id} type="email" autoComplete="email" required {...campo("email")} />}
            </Field>
            <Field label="Teléfono (opcional)" error={errores.telefono}>
              {(id) => <Input id={id} type="tel" autoComplete="tel" placeholder="+56 9 1234 5678" {...campo("telefono")} />}
            </Field>
            <Field label="Fecha de nacimiento (opcional)" error={errores.fecha_nacimiento}>
              {(id) => <Input id={id} type="date" autoComplete="bday" {...campo("fecha_nacimiento")} />}
            </Field>
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-gris-200 bg-superficie p-6">
          <h2 className="text-sm font-semibold text-gris-900">3. Tu cuenta</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Usuario" error={errores.username} hint="Con este nombre inicias sesión.">
              {(id) => <Input id={id} autoComplete="username" required {...campo("username")} />}
            </Field>
            <div className="hidden sm:block" />
            <Field label="Contraseña" error={errores.password} hint="Mínimo 8 caracteres, no sólo números ni parecida a tus datos.">
              {(id) => <Input id={id} type="password" autoComplete="new-password" required {...campo("password")} />}
            </Field>
            <Field label="Repite la contraseña" error={errores.confirmar}>
              {(id) => <Input id={id} type="password" autoComplete="new-password" required {...campo("confirmar")} />}
            </Field>
          </div>
        </section>

        <div className="flex flex-col-reverse items-center gap-3 sm:flex-row sm:justify-between">
          <p className="text-sm text-gris-500">
            ¿Ya tienes cuenta?{" "}
            <LinkAnimado to="/login" className="font-medium text-marca-700 hover:underline">
              Inicia sesión
            </LinkAnimado>
          </p>
          <Button type="submit" icon={UserPlus} loading={enviando} className="w-full sm:w-auto">
            Crear mi cuenta
          </Button>
        </div>
      </form>
    </div>
  );
}
