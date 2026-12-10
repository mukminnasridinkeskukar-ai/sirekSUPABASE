/**
 * Rute grup admin (modul inti super admin).
 * Halaman inti: Dashboard, Users, Institutions, Periods, Stages, Vacancies.
 * Rute penutup (documents, applicants, distribution, broadcast, audit, settings)
 * dimuat dari file *Ops.tsx yang disiapkan oleh modul operasional (agent lain).
 *
 * Catatan teknis: file ini berakhiran .ts, sehingga sintaks JSX tidak tersedia
 * di sini. Elemen React dibuat dengan createElement() — hasil kompilasi identik
 * dengan pola JSX: element: (<RoleGate roles={['admin']}><Outlet /></RoleGate>).
 * Kode ini tetap valid jika kelak file diganti nama menjadi routes.tsx.
 */
import { createElement, lazy } from 'react';
import { Outlet, type RouteObject } from 'react-router-dom';
import { RoleGate } from '../../components/layout/AppShell';

const Dashboard = lazy(() => import('./Dashboard'));
const Users = lazy(() => import('./Users'));
const Institutions = lazy(() => import('./Institutions'));
const Periods = lazy(() => import('./Periods'));
const Stages = lazy(() => import('./Stages'));
const Vacancies = lazy(() => import('./Vacancies'));
const DocumentsOps = lazy(() => import('./DocumentsOps'));
const ApplicantsOps = lazy(() => import('./ApplicantsOps'));
const DistributionOps = lazy(() => import('./DistributionOps'));
const BroadcastOps = lazy(() => import('./BroadcastOps'));
const AuditLogsOps = lazy(() => import('./AuditLogsOps'));
const SettingsOps = lazy(() => import('./SettingsOps'));

export const adminRoutes: RouteObject[] = [
  {
    path: '/admin/*',
    element: createElement(RoleGate, { roles: ['admin'], children: createElement(Outlet) }),
    children: [
      { index: true, element: createElement(Dashboard) },
      { path: 'dashboard', element: createElement(Dashboard) },
      { path: 'users', element: createElement(Users) },
      { path: 'institutions', element: createElement(Institutions) },
      { path: 'periods', element: createElement(Periods) },
      { path: 'stages', element: createElement(Stages) },
      { path: 'vacancies', element: createElement(Vacancies) },
      // Rute modul operasional (diisi oleh agent lain)
      { path: 'documents', element: createElement(DocumentsOps) },
      { path: 'applicants', element: createElement(ApplicantsOps) },
      { path: 'distribution', element: createElement(DistributionOps) },
      { path: 'broadcast', element: createElement(BroadcastOps) },
      { path: 'audit', element: createElement(AuditLogsOps) },
      { path: 'settings', element: createElement(SettingsOps) },
    ],
  },
];
