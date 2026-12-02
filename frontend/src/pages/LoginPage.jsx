import { Activity, Lock, ShieldCheck, User } from "lucide-react";
import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { apiOrigin } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { LinkAnimado } from "../components/LinkAnimado";
import SelectorModo from "../components/SelectorModo";
import { Button, Field, Input } from "../components/ui";
import { useNavegarAnimado } from "../lib/transiciones";

export default function LoginPage() {
  const { user, login, aviso } = useAuth();
  const navigate = useNavegarAnimado();
  const location = useLocation();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to={location.state?.from || "/"} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(form.username.trim(), form.password);
      navigate(location.state?.from || "/", { replace: true });
    } catch (err) {
      setError(err.status === 401 ? "Usuario o contraseña incorrectos." : err.friendly || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-acento-700 via-acento-600 to-acento-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/30">
            <Activity className="size-5" />
          </div>
          <span className="text-lg font-semibold">FitLife</span>
        </div>
        <div className="max-w-md">
          <h1 className="text-3xl font-semibold leading-tight">Gestión del centro deportivo en un solo lugar.</h1>
          <p className="mt-4 text-acento-50/90">
            Socios, membresías, pagos, clases con lista de espera y control de acceso por QR con aforo en tiempo real.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-acento-50/80">
          <ShieldCheck className="size-4" /> Sesión protegida con JWT sobre HTTPS
        </div>
        <div className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-white/10" />
      </div>

      <div className="relative flex items-center justify-center px-6 py-12">
        <div className="absolute top-4 right-4">
          <SelectorModo />
        </div>
        <form onSubmit={submit} method="post" className="animar-entrada w-full max-w-sm space-y-6">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-gris-900">Iniciar sesión</h2>
            <p className="mt-1 text-sm text-gris-500">Ingresa con tu cuenta de recepción o de socio.</p>
          </div>

          {aviso && !error && (
            <div className="rounded-lg border border-gris-200 bg-gris-50 px-4 py-3 text-sm text-gris-700">{aviso}</div>
          )}
          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

          <Field label="Usuario">
            {(id) => (
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-2.5 size-4 text-gris-400" />
                <Input
                  id={id}
                  className="pl-9"
                  autoComplete="username"
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                />
              </div>
            )}
          </Field>
          <Field label="Contraseña">
            {(id) => (
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 size-4 text-gris-400" />
                <Input
                  id={id}
                  type="password"
                  className="pl-9"
                  autoComplete="current-password"
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
            )}
          </Field>

          <Button type="submit" className="w-full" loading={loading}>
            Ingresar
          </Button>
          <p className="text-center text-sm text-gris-500">
            ¿Eres nuevo?{" "}
            <LinkAnimado to="/registro" className="font-medium text-marca-700 hover:underline">
              Crea tu cuenta de socio
            </LinkAnimado>
          </p>
          <p className="text-center text-xs text-gris-400">API: {apiOrigin()}</p>
        </form>
      </div>
    </div>
  );
}
