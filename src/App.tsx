import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { LoginPage } from './pages/auth/LoginPage';
import { CmsPlaceholderPage } from './pages/cms/CmsPlaceholderPage';
import { AdminPlaceholderPage } from './pages/admin/AdminPlaceholderPage';
import { TodayPlaceholderPage } from './pages/reader/TodayPlaceholderPage';
import { ArchivePlaceholderPage } from './pages/reader/ArchivePlaceholderPage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public Reader Routes */}
          <Route path="/" element={<Navigate to="/today" replace />} />
          <Route path="/today" element={<TodayPlaceholderPage />} />
          <Route path="/archive" element={<ArchivePlaceholderPage />} />

          {/* Staff Authentication */}
          <Route path="/login" element={<LoginPage />} />

          {/* Publishing CMS (editor, manager, super_admin) */}
          <Route
            element={
              <ProtectedRoute
                allowedRoles={['editor', 'manager', 'super_admin']}
              />
            }
          >
            <Route path="/cms" element={<CmsPlaceholderPage />} />
          </Route>

          {/* Management & Ad Finance Dashboard (manager, super_admin only) */}
          <Route
            element={<ProtectedRoute allowedRoles={['manager', 'super_admin']} />}
          >
            <Route path="/admin" element={<AdminPlaceholderPage />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;