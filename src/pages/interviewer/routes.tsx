/**
 * Rute grup Tim Pewawancara (/interview). Diakses role interviewer & admin.
 * Catatan: berkas memakai ekstensi .tsx karena berisi sintaks JSX.
 */
import { lazy } from 'react';
import { Outlet, type RouteObject } from 'react-router-dom';
import { RoleGate } from '../../components/layout/AppShell';

const Dashboard = lazy(() => import('./Dashboard'));
const Schedules = lazy(() => import('./Schedules'));
const ScheduleDetail = lazy(() => import('./ScheduleDetail'));
const Assessments = lazy(() => import('./Assessments'));
const History = lazy(() => import('./History'));

export const interviewerRoutes: RouteObject[] = [
  {
    path: '/interview/*',
    element: (
      <RoleGate roles={['interviewer', 'admin']}>
        <Outlet />
      </RoleGate>
    ),
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'schedules', element: <Schedules /> },
      { path: 'schedules/:scheduleId', element: <ScheduleDetail /> },
      { path: 'assessments', element: <Assessments /> },
      { path: 'history', element: <History /> },
    ],
  },
];
