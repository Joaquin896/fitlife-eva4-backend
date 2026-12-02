import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import * as client from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(client.tokens.access));
  const [aviso, setAviso] = useState(null);

  const cargarPerfil = useCallback(async () => {
    const perfil = await client.api.get("/auth/me/");
    setUser(perfil);
    return perfil;
  }, []);

  // Si hay un token de una visita anterior en esta pestaña, se restaura la sesión.
  useEffect(() => {
    if (!client.tokens.access) return;
    client.api
      .get("/auth/me/")
      .then(setUser)
      .catch(() => client.tokens.clear())
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const expirada = () => setUser(null);
    window.addEventListener("fitlife:sesion-expirada", expirada);
    return () => window.removeEventListener("fitlife:sesion-expirada", expirada);
  }, []);

  const login = useCallback(
    async (username, password) => {
      await client.login(username, password);
      setAviso(null);
      return cargarPerfil();
    },
    [cargarPerfil],
  );

  const registrar = useCallback(
    async (datos) => {
      await client.registrar(datos);
      return cargarPerfil();
    },
    [cargarPerfil],
  );

  const logout = useCallback(async () => {
    await client.logout();
    setUser(null);
  }, []);

  // Tras cancelar la suscripción el servidor ya revocó los tokens: basta con olvidarlos.
  const cerrarSesionLocal = useCallback((mensaje = null) => {
    client.tokens.clear();
    setAviso(mensaje);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      registrar,
      logout,
      recargarPerfil: cargarPerfil,
      cerrarSesionLocal,
      aviso,
      esPersonal: user?.rol === "personal",
      esSocio: user?.rol === "socio",
    }),
    [user, loading, login, registrar, logout, cargarPerfil, cerrarSesionLocal, aviso],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
}
