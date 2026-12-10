/**
 * Rute grup VERIFIKATOR BERKAS (/verify/*): dashboard, daftar pelamar,
 * pemeriksaan berkas per pelamar, riwayat verifikasi, dan sanggahan.
 * Seluruh halaman dijaga RoleGate (verifier/admin) dan lazy-load per halaman.
 */
import { lazy } from 'react';
import { Outlet, type RouteObject } from 'react-router-dom';
import { RoleGate } from '../../components/layout/AppShell';

const Dashboard = lazy(() => import('./Dashboard'));
const Applicants = lazy(() => import('./Applicants'));
const Review = lazy(() => import('./Review'));
const History = lazy(() => import('./History'));
const Objections = lazy(() => import('./Objections'));

export const verifierRoutes: RouteObject[] = [
  {
    path: '/verify/*',
    element: (
      <RoleGate roles={['verifier', 'admin']}>
        <Outlet />
      </RoleGate>
    ),
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'applicants', element: <Applicants /> },
      { path: 'review/:applicationId', element: <Review /> },
      { path: 'history', element: <History /> },
      { path: 'objections', element: <Objections /> },
    ],
  },
];
