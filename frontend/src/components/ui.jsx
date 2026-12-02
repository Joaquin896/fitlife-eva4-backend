import { Loader2, X } from "lucide-react";
import { useEffect, useId } from "react";

import { ESTADOS } from "../lib/format";

const cx = (...c) => c.filter(Boolean).join(" ");

const BUTTON = {
  primary: "bg-marca-600 text-white hover:brightness-110 shadow-sm",
  secondary: "bg-superficie text-gris-700 ring-1 ring-inset ring-gris-300 hover:bg-gris-50",
  danger: "bg-red-600 text-white hover:brightness-110 shadow-sm",
  ghost: "text-gris-600 hover:bg-gris-100",
};

export function Button({ variant = "primary", size = "md", loading, icon: Icon, children, className, ...props }) {
  return (
    <button
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-60",
        size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm",
        BUTTON[variant],
        className,
      )}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon && <Icon className="size-4" />}
      {children}
    </button>
  );
}

export function Card({ title, description, action, children, className, padded = true }) {
  return (
    <section className={cx("rounded-xl border border-gris-200 bg-superficie shadow-xs", className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-4 border-b border-gris-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-gris-900">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-gris-500">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

const TONES = {
  green: "bg-marca-50 text-marca-700 ring-marca-600/20",
  red: "bg-red-50 text-red-700 ring-red-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
  sky: "bg-sky-50 text-sky-700 ring-sky-600/20",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/20",
  slate: "bg-gris-100 text-gris-600 ring-gris-500/20",
};

export function Badge({ tone = "slate", children }) {
  return (
    <span className={cx("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset", TONES[tone])}>
      {children}
    </span>
  );
}

export function EstadoBadge({ estado }) {
  if (!estado) return <span className="text-gris-400">—</span>;
  const info = ESTADOS[estado] || { label: estado, tone: "slate" };
  return <Badge tone={info.tone}>{info.label}</Badge>;
}

export function Field({ label, error, hint, children }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-gris-700">
        {label}
      </label>
      {children(id)}
      {error ? <p className="text-xs text-red-600">{[].concat(error)[0]}</p> : hint && <p className="text-xs text-gris-500">{hint}</p>}
    </div>
  );
}

const INPUT =
  "block rounded-lg border-0 bg-superficie px-3 py-2 text-sm text-gris-900 ring-1 ring-inset ring-gris-300 placeholder:text-gris-400 focus:ring-2 focus:ring-marca-500 focus:outline-none";

// Ancho completo salvo que el llamador indique uno propio (w-40, sm:w-52, …).
const ancho = (className) => (/(^|\s)w-/.test(className || "") ? "" : "w-full");

export function Input({ invalid, className, ...props }) {
  return <input className={cx(INPUT, ancho(className), invalid && "ring-red-400", className)} {...props} />;
}

export function Select({ className, children, ...props }) {
  return (
    <select className={cx(INPUT, ancho(className), "pr-8", className)} {...props}>
      {children}
    </select>
  );
}

export function Modal({ open, title, description, onClose, children, footer, size = "md" }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" role="dialog" aria-modal="true">
      <button
        type="button"
        className="animar-fondo absolute inset-0 cursor-default bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-label="Cerrar"
        tabIndex={-1}
      />
      <div className={cx("animar-modal relative w-full rounded-xl bg-superficie shadow-xl", size === "lg" ? "max-w-2xl" : "max-w-lg")}>
        <header className="flex items-start justify-between border-b border-gris-100 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-gris-900">{title}</h3>
            {description && <p className="mt-1 text-sm text-gris-500">{description}</p>}
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-gris-400 hover:bg-gris-100 hover:text-gris-600" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </header>
        <div className="max-h-[70vh] overflow-y-auto px-6 py-5">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-gris-100 bg-gris-50/60 px-6 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = "Confirmar", onConfirm, onClose, loading, variant = "danger" }) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant={variant} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-gris-600">{message}</p>
    </Modal>
  );
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-gris-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-gris-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Spinner({ label = "Cargando…" }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-gris-500">
      <Loader2 className="size-4 animate-spin" /> {label}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 rounded-full bg-gris-100 p-3 text-gris-400">
          <Icon className="size-6" />
        </div>
      )}
      <p className="text-sm font-medium text-gris-900">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-gris-500">{description}</p>}
    </div>
  );
}

export function ErrorBanner({ error }) {
  if (!error) return null;
  return (
    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {error.friendly || error.message}
      {error.requestId && <span className="ml-2 font-mono text-xs text-red-400">ID {error.requestId.slice(0, 12)}</span>}
    </div>
  );
}

export function Table({ columns, rows, rowKey = "id", empty }) {
  if (!rows?.length) return empty;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gris-200 text-sm">
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={cx(
                  "whitespace-nowrap px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gris-500",
                  c.align === "right" && "text-right",
                )}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gris-100">
          {rows.map((row) => (
            <tr key={row[rowKey]} className="hover:bg-gris-50/70">
              {columns.map((c) => (
                <td key={c.key} className={cx("whitespace-nowrap px-5 py-3 text-gris-700", c.align === "right" && "text-right")}>
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, count, pageSize = 20, onPage }) {
  const pages = Math.max(1, Math.ceil((count || 0) / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-gris-100 px-5 py-3 text-sm text-gris-500">
      <span>
        {count} registros · página {page} de {pages}
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Anterior
        </Button>
        <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Siguiente
        </Button>
      </div>
    </div>
  );
}
