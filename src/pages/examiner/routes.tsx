/**
 * Rute grup examiner (Tim Penguji). Semua halaman dimuat lazy agar bundle
 * awal tetap kecil, dan dilindungi RoleGate (examiner + admin).
 */
import { lazy } from 'react';
import { Outlet, type RouteObject } from 'react-router-dom';
import { RoleGate } from '../../components/layout/AppShell';

const Dashboard = lazy(() => import('./Dashboard'));
const Banks = lazy(() => import('./Banks'));
const Questions = lazy(() => import('./Questions'));
const Schedules = lazy(() => import('./Schedules'));
const Participants = lazy(() => import('./Participants'));
const Results = lazy(() => import('./Results'));
const Health = lazy(() => import('./Health'));

export const examinerRoutes: RouteObject[] = [
  {
    path: '/exam/*',
    element: (
      <RoleGate roles={['examiner', 'admin']}>
        <Outlet />
      </RoleGate>
    ),
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'banks', element: <Banks /> },
      { path: 'banks/:bankId', element: <Questions /> },
      { path: 'schedules', element: <Schedules /> },
      { path: 'schedules/:scheduleId', element: <Participants /> },
      { path: 'results', element: <Results /> },
      { path: 'health', element: <Health /> },
    ],
  },
];
