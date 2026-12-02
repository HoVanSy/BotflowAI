import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DashboardLayout } from './components/DashboardLayout';
import { LoginPage } from './pages/LoginPage';
import { ChatbotsPage } from './pages/ChatbotsPage';
import { ChatbotDetailPage } from './pages/ChatbotDetailPage';
import { WorkspaceSettingsPage } from './pages/WorkspaceSettingsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { InboxPage } from './pages/InboxPage';
import { BillingPage } from './pages/BillingPage';

function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Đang tải phiên làm việc...
      </div>
    );
  }
  if (!user && !localStorage.getItem('botflow_token')) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              <Route index element={<ChatbotsPage />} />
              <Route path="chatbots/:id" element={<ChatbotDetailPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="inbox" element={<InboxPage />} />
              <Route path="workspace" element={<WorkspaceSettingsPage />} />
              <Route path="billing" element={<BillingPage/>} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}