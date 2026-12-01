const clp = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
const fecha = new Intl.DateTimeFormat("es-CL", { day: "2-digit", month: "short", year: "numeric" });
const fechaHora = new Intl.DateTimeFormat("es-CL", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const hora = new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit" });
const dia = new Intl.DateTimeFormat("es-CL", { weekday: "long", day: "numeric", month: "long" });

export const formatCLP = (n) => clp.format(n ?? 0);
// Las fechas sin hora (YYYY-MM-DD) se interpretan en hora local para no correr un día.
const parse = (v) => (typeof v === "string" && v.length === 10 ? new Date(`${v}T00:00`) : new Date(v));
export const formatFecha = (v) => (v ? fecha.format(parse(v)) : "—");
export const formatFechaHora = (v) => (v ? fechaHora.format(parse(v)) : "—");
export const formatHora = (v) => (v ? hora.format(parse(v)) : "—");
export const formatDia = (v) => (v ? dia.format(parse(v)) : "—");

export const ESTADOS = {
  ACTIVA: { label: "Activa", tone: "green" },
  VENCIDA: { label: "Vencida", tone: "red" },
  CONGELADA: { label: "Congelada", tone: "sky" },
  CONFIRMADA: { label: "Confirmada", tone: "green" },
  EN_ESPERA: { label: "En espera", tone: "amber" },
  CANCELADA: { label: "Cancelada", tone: "slate" },
  ASISTIO: { label: "Asistió", tone: "violet" },
  PAGADO: { label: "Pagado", tone: "green" },
  PENDIENTE: { label: "Pendiente", tone: "amber" },
  ANULADO: { label: "Anulado", tone: "slate" },
  PERMITIDO: { label: "Permitido", tone: "green" },
  DENEGADO: { label: "Denegado", tone: "red" },
};
