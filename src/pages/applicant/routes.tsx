/**
 * Rute modul pelamar (/app): di-guard oleh RoleGate role applicant.
 * Semua halaman di-lazy-load agar bundle awal sekecil mungkin.
 */
import { lazy } from 'react';
import { Outlet, type RouteObject } from 'react-router-dom';
import { RoleGate } from '../../components/layout/AppShell';

const Dashboard = lazy(() => import('./Dashboard'));
const Vacancies = lazy(() => import('./Vacancies'));
const Biodata = lazy(() => import('./Biodata'));
const Documents = lazy(() => import('./Documents'));
const Verification = lazy(() => import('./Verification'));
const Objection = lazy(() => import('./Objection'));
const Cbt = lazy(() => import('./Cbt'));
const Health = lazy(() => import('./Health'));
const Interview = lazy(() => import('./Interview'));
const Result = lazy(() => import('./Result'));

export const applicantRoutes: RouteObject[] = [
  {
    path: '/app/*',
    element: (
      <RoleGate roles={['applicant']}>
        <Outlet />
      </RoleGate>
    ),
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'vacancies', element: <Vacancies /> },
      { path: 'biodata', element: <Biodata /> },
      { path: 'documents', element: <Documents /> },
      { path: 'verification', element: <Verification /> },
      { path: 'objection', element: <Objection /> },
      { path: 'cbt', element: <Cbt /> },
      { path: 'health', element: <Health /> },
      { path: 'interview', element: <Interview /> },
      { path: 'result', element: <Result /> },
    ],
  },
];
