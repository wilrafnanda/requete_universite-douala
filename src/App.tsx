import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { RequestsListPage } from './pages/RequestsListPage.tsx';
import { NewRequestPage } from './pages/NewRequestPage.tsx';
import { RequestDetailPage } from './pages/RequestDetailPage.tsx';
import { TransfersPage } from './pages/TransfersPage.tsx';
import { VerificationsPage } from './pages/VerificationsPage.tsx';
import { MessagesPage } from './pages/MessagesPage.tsx';
import { NotificationsPage } from './pages/NotificationsPage.tsx';
import { StaffManagementPage } from './pages/StaffManagementPage.tsx';
import { RoutingConfigPage } from './pages/RoutingConfigPage.tsx';
import { RegistryImportPage } from './pages/RegistryImportPage.tsx';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-[#475569]">
        Chargement de votre espace…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/requests"
        element={
          <ProtectedRoute>
            <RequestsListPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/requests/new"
        element={
          <ProtectedRoute>
            <NewRequestPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/requests/:id"
        element={
          <ProtectedRoute>
            <RequestDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/transfers"
        element={
          <ProtectedRoute>
            <TransfersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/verifications"
        element={
          <ProtectedRoute>
            <VerificationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/messages"
        element={
          <ProtectedRoute>
            <MessagesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <ProtectedRoute>
            <NotificationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/subcontractors"
        element={
          <ProtectedRoute>
            <StaffManagementPage mode="subcontractors" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/teachers"
        element={
          <ProtectedRoute>
            <StaffManagementPage mode="teachers" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/routing"
        element={
          <ProtectedRoute>
            <RoutingConfigPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/registry"
        element={
          <ProtectedRoute>
            <RegistryImportPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <HashRouter>
          <AppRoutes />
        </HashRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
