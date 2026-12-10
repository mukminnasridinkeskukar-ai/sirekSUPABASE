/**
 * Rute grup Kepala Dinas (/head). Diakses role head & admin.
 * Catatan: berkas memakai ekstensi .tsx karena berisi sintaks JSX.
 */
import { lazy } from 'react';
import { Outlet, type RouteObject } from 'react-router-dom';
import { RoleGate } from '../../components/layout/AppShell';

const Dashboard = lazy(() => import('./Dashboard'));
const Recap = lazy(() => import('./Recap'));
const Approval = lazy(() => import('./Approval'));
const Publish = lazy(() => import('./Publish'));
const Reports = lazy(() => import('./Reports'));

export const headRoutes: RouteObject[] = [
  {
    path: '/head/*',
    element: (
      <RoleGate roles={['head', 'admin']}>
        <Outlet />
      </RoleGate>
    ),
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'recap', element: <Recap /> },
      { path: 'approval', element: <Approval /> },
      { path: 'publish', element: <Publish /> },
      { path: 'reports', element: <Reports /> },
    ],
  },
];
