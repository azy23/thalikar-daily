import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { LoadingScreen } from './components/ui/LoadingScreen';

const ReaderEditionPage = lazy(() =>
  import('./pages/reader/ReaderEditionPage').then((m) => ({
    default: m.ReaderEditionPage,
  })),
);
const ArchivePage = lazy(() =>
  import('./pages/reader/ArchivePage').then((m) => ({
    default: m.ArchivePage,
  })),
);
const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const CmsPage = lazy(() =>
  import('./pages/cms/CmsPage').then((m) => ({ default: m.CmsPage })),
);
const AdminPage = lazy(() =>
  import('./pages/admin/AdminPage').then((m) => ({ default: m.AdminPage })),
);

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<LoadingScreen message="စာမျက်နှာ ဖွင့်နေပါသည်..." />}>
          <Routes>
            {/* Public Reader PWA Routes */}
            <Route path="/" element={<Navigate to="/today" replace />} />
            <Route path="/today" element={<ReaderEditionPage />} />
            <Route path="/edition/:date" element={<ReaderEditionPage />} />
            <Route path="/archive" element={<ArchivePage />} />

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
              <Route path="/cms" element={<CmsPage />} />
            </Route>

            {/* Management & Ad Finance Dashboard (manager, super_admin only) */}
            <Route
              element={
                <ProtectedRoute allowedRoles={['manager', 'super_admin']} />
              }
            >
              <Route path="/admin" element={<AdminPage />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/today" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;