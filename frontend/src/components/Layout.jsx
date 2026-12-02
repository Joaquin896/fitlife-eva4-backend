import {
  Activity,
  CalendarDays,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Palette,
  ScanLine,
  ServerCog,
  Ticket,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import { iniciarSincronizacion, useEstadoVivo } from "../lib/vivo";
import { NavLinkAnimado } from "./LinkAnimado";
import SelectorModo from "./SelectorModo";
import { Badge } from "./ui";

const NAV = [
  { to: "/", label: "Panel", icon: LayoutDashboard, end: true },
  { to: "/planes", label: "Planes", icon: CreditCard },
  { to: "/socios", label: "Socios", icon: Users, personal: true },
  { to: "/membresias", label: "Membresías", icon: Ticket },
  { to: "/clases", label: "Clases y reservas", icon: CalendarDays },
  { to: "/accesos", label: "Control de acceso", icon: ScanLine, personal: true },
  { to: "/recursos", label: "Documentos", icon: FileText },
  { to: "/sistema", label: "Estado del sistema", icon: ServerCog },
  { to: "/apariencia", label: "Apariencia", icon: Palette, admin: true },
];

function Sidebar({ onNavigate }) {
  const { esPersonal, user } = useAuth();
  return (
    <nav className="flex flex-1 flex-col gap-1 px-3 py-4">
      {NAV.filter((i) => (!i.personal || esPersonal) && (!i.admin || user?.es_admin)).map(({ to, label, icon: Icon, end }) => (
        <NavLinkAnimado
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              isActive ? "bg-marca-50 text-marca-700" : "text-gris-600 hover:bg-gris-100 hover:text-gris-900"
            }`
          }
        >
          <Icon className="size-4" />
          {label}
        </NavLinkAnimado>
      ))}
    </nav>
  );
}

function IndicadorVivo() {
  const estado = useEstadoVivo();
  if (estado === "detenido") return null;
  const enVivo = estado === "en-vivo";
  return (
    <span
      className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex ${
        enVivo ? "bg-marca-50 text-marca-700" : "bg-amber-50 text-amber-700"
      }`}
      title={enVivo ? "Los cambios de otras pestañas y usuarios aparecen al instante" : "Reconectando con el servidor"}
    >
      <span className="relative flex size-2">
        {enVivo && <span className="absolute inline-flex size-full animate-ping rounded-full bg-marca-400 opacity-75" />}
        <span className={`relative inline-flex size-2 rounded-full ${enVivo ? "bg-marca-500" : "bg-amber-500"}`} />
      </span>
      {enVivo ? "En vivo" : "Reconectando…"}
    </span>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex size-8 items-center justify-center rounded-lg bg-marca-600 text-white">
        <Activity className="size-4.5" />
      </div>
      <span className="text-base font-semibold tracking-tight">
        Fit<span className="text-marca-600">Life</span>
      </span>
    </div>
  );
}

export default function Layout() {
  const { user, logout, esPersonal } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const { pathname } = useLocation();

  // Mientras haya sesión, la pestaña escucha los cambios del servidor (lib/vivo.js).
  useEffect(() => iniciarSincronizacion(), []);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="hidden border-r border-gris-200 bg-superficie lg:flex lg:flex-col">
        <div className="flex h-16 items-center border-b border-gris-200 px-6">
          <Brand />
        </div>
        <Sidebar />
      </aside>

      {abierto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="animar-fondo absolute inset-0 cursor-default bg-black/50"
            onClick={() => setAbierto(false)}
            aria-label="Cerrar menú"
            tabIndex={-1}
          />
          <aside className="animar-cajon relative flex h-full w-64 flex-col bg-superficie shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-gris-200 px-5">
              <Brand />
              <button onClick={() => setAbierto(false)} aria-label="Cerrar menú">
                <X className="size-5 text-gris-500" />
              </button>
            </div>
            <Sidebar onNavigate={() => setAbierto(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-gris-200 bg-superficie/90 px-4 backdrop-blur sm:px-8">
          <button className="lg:hidden" onClick={() => setAbierto(true)} aria-label="Abrir menú">
            <Menu className="size-5 text-gris-600" />
          </button>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-3 sm:gap-4">
            <IndicadorVivo />
            <SelectorModo />
            <div className="text-right">
              <p className="text-sm font-medium text-gris-900">{user?.nombre}</p>
              <div className="flex justify-end">
                <Badge tone={esPersonal ? "violet" : "green"}>{user?.es_admin ? "Administrador" : esPersonal ? "Recepción" : "Socio"}</Badge>
              </div>
            </div>
            <button
              onClick={logout}
              className="rounded-lg p-2 text-gris-500 transition hover:bg-gris-100 hover:text-gris-900"
              title="Cerrar sesión"
            >
              <LogOut className="size-5" />
            </button>
          </div>
        </header>
        <main className="vista-pagina mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-8">
          {/* La clave por ruta vuelve a montar el contenedor y dispara la animación de entrada. */}
          <div key={pathname} className="pagina">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
