// Cliente HTTP de la API de FitLife.
// - Envía y recibe JSON.
// - Adjunta el access token (JWT) en la cabecera Authorization.
// - Si el access token expiró, lo renueva una vez con el refresh token y reintenta.

const API_BASE = (window.FITLIFE_CONFIG?.apiBase ?? "").replace(/\/$/, "");
const PREFIX = "/api/v1";

// sessionStorage: los tokens se borran al cerrar la pestaña.
const store = window.sessionStorage;
const ACCESS = "fitlife.access";
const REFRESH = "fitlife.refresh";

export const tokens = {
  get access() {
    return store.getItem(ACCESS);
  },
  get refresh() {
    return store.getItem(REFRESH);
  },
  set({ access, refresh }) {
    if (access) store.setItem(ACCESS, access);
    if (refresh) store.setItem(REFRESH, refresh);
  },
  clear() {
    store.removeItem(ACCESS);
    store.removeItem(REFRESH);
  },
};

export class ApiError extends Error {
  constructor(status, body = {}, requestId = null) {
    super(body.detail || `Error HTTP ${status}`);
    this.status = status;
    this.code = body.code;
    this.errors = body.errors || {};
    this.requestId = body.request_id || requestId;
  }

  /** Mensaje para el usuario, incluyendo el primer error de campo si existe. */
  get friendly() {
    if (this.status === 429) return "Demasiadas solicitudes: se alcanzó el límite de la API. Espera unos segundos.";
    const [campo, mensajes] = Object.entries(this.errors)[0] || [];
    if (campo && mensajes) return `${campo === "non_field_errors" ? "" : `${campo}: `}${[].concat(mensajes)[0]}`;
    return this.message;
  }
}

export const apiUrl = (path) => `${API_BASE}${PREFIX}${path}`;
export const apiOrigin = () => API_BASE || window.location.origin;

let refreshing = null;

async function refreshAccess() {
  if (!tokens.refresh) return false;
  refreshing ??= fetch(apiUrl("/auth/token/refresh/"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: tokens.refresh }),
  })
    .then(async (r) => {
      if (!r.ok) return false;
      tokens.set(await r.json());
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

function buildQuery(params) {
  if (!params) return "";
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") q.append(k, v);
  });
  const s = q.toString();
  return s ? `?${s}` : "";
}

export async function request(method, path, { body, params, auth = true, retry = true } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth && tokens.access) headers.Authorization = `Bearer ${tokens.access}`;

  const response = await fetch(apiUrl(path) + buildQuery(params), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401 && auth && retry && (await refreshAccess())) {
    return request(method, path, { body, params, auth, retry: false });
  }

  const requestId = response.headers.get("X-Request-ID");
  const data = response.status === 204 || response.status === 205 ? null : await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && auth) {
      tokens.clear();
      window.dispatchEvent(new Event("fitlife:sesion-expirada"));
    }
    throw new ApiError(response.status, data || {}, requestId);
  }
  // Versiones de datos que produjo este cambio (ver lib/vivo.js).
  const versionDatos = response.headers.get("X-Datos-Version");
  if (versionDatos) window.dispatchEvent(new CustomEvent("fitlife:datos-version", { detail: versionDatos }));
  return data;
}

export const api = {
  get: (path, params) => request("GET", path, { params }),
  post: (path, body = {}) => request("POST", path, { body }),
  put: (path, body) => request("PUT", path, { body }),
  patch: (path, body) => request("PATCH", path, { body }),
  delete: (path) => request("DELETE", path),
};

export async function login(username, password) {
  const data = await request("POST", "/auth/token/", { body: { username, password }, auth: false });
  tokens.set(data);
  return data;
}

/** Registro público de socios: crea la cuenta y deja la sesión iniciada. */
export async function registrar(datos) {
  const data = await request("POST", "/auth/registro/", { body: datos, auth: false });
  tokens.set(data);
  return data;
}

export async function logout() {
  try {
    if (tokens.refresh) await api.post("/auth/logout/", { refresh: tokens.refresh });
  } finally {
    tokens.clear();
  }
}
