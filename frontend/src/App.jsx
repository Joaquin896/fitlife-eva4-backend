import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { useAuth } from "./auth/AuthContext";
import Layout from "./components/Layout";
import { Spinner } from "./components/ui";
import AccesosPage from "./pages/AccesosPage";
import AparienciaPage from "./pages/AparienciaPage";
import ClasesPage from "./pages/ClasesPage";
import DashboardPage from "./pages/DashboardPage";
import LoginPage from "./pages/LoginPage";
import MembresiasPage from "./pages/MembresiasPage";
import PlanesPage from "./pages/PlanesPage";
import RegistroPage from "./pages/RegistroPage";
import RecursosPage from "./pages/RecursosPage";
import SistemaPage from "./pages/SistemaPage";
import SociosPage from "./pages/SociosPage";

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner label="Restaurando sesión…" />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return children;
}

function SoloPersonal({ children }) {
  const { esPersonal } = useAuth();
  return esPersonal ? children : <Navigate to="/" replace />;
}

function SoloAdmin({ children }) {
  const { user } = useAuth();
  return user?.es_admin ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/registro" element={<RegistroPage />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="planes" element={<PlanesPage />} />
        <Route path="socios" element={<SoloPersonal><SociosPage /></SoloPersonal>} />
        <Route path="membresias" element={<MembresiasPage />} />
        <Route path="clases" element={<ClasesPage />} />
        <Route path="accesos" element={<SoloPersonal><AccesosPage /></SoloPersonal>} />
        <Route path="recursos" element={<RecursosPage />} />
        <Route path="sistema" element={<SistemaPage />} />
        <Route path="apariencia" element={<SoloAdmin><AparienciaPage /></SoloAdmin>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
