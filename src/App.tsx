/**
 * Root aplikasi SIREK: provider auth + pohon rute.
 * Rute per role di-definisikan pada masing-masing grup halaman (folder src/pages per peran)
 * dengan lazy loading per halaman agar bundle awal sekecil mungkin.
 */
import { Suspense } from 'react';
import { Navigate, useRoutes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/store';
import { HOME_BY_ROLE } from './lib/rbac';
import { AppShell } from './components/layout/AppShell';
import { Loading } from './components/ui';
import { applicantRoutes } from './pages/applicant/routes';
import { verifierRoutes } from './pages/verifier/routes';
import { examinerRoutes } from './pages/examiner/routes';
import { interviewerRoutes } from './pages/interviewer/routes';
import { headRoutes } from './pages/head/routes';
import { adminRoutes } from './pages/admin/routes';
import { AccountPage, NotificationsPage } from './pages/shared/SharedPages';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-app dark:bg-app-dark">
      <Loading label="Memuat SIREK..." />
    </div>
  );
}

function AppRoutes() {
  const { status, user } = useAuth();
  const routes = useRoutes([
    { path: '/login', element: status === 'authed' && user ? <Navigate to={HOME_BY_ROLE[user.roles[0]]} replace /> : <Login /> },
    { path: '/register', element: status === 'authed' && user ? <Navigate to={HOME_BY_ROLE[user.roles[0]]} replace /> : <Register /> },
    {
      element: status === 'authed' && user ? <AppShell /> : status === 'loading' ? <Splash /> : <Navigate to="/login" replace />,
      children: [
        ...applicantRoutes,
        ...verifierRoutes,
        ...examinerRoutes,
        ...interviewerRoutes,
        ...headRoutes,
        ...adminRoutes,
        { path: 'account', element: <AccountPage /> },
        { path: 'notifications', element: <NotificationsPage /> },
        {
          path: '*',
          element: <Navigate to={user ? HOME_BY_ROLE[user.roles[0]] : '/login'} replace />,
        },
      ],
    },
  ]);
  return routes;
}

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<Splash />}>
        <AppRoutes />
      </Suspense>
    </AuthProvider>
  );
}
