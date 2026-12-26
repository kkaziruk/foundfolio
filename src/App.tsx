import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { DemoBar } from './app/DemoBar';
import { landingFor, Require, SessionProvider, useAuth, useSession } from './app/session';
import { Login, NotFound, NotOnboarded, ResetPassword, StaffLogin } from './app/auth/pages';
import { useBackend } from './data/backend';
import { KeepPlace } from './lib/place';
import { Spinner, ToastProvider } from './ui';

const Site = lazy(() => import('./site/Site'));
const Campuses = lazy(() => import('./site/Campuses'));
const Credits = lazy(() => import('./site/Credits'));
const StudentLayout = lazy(() => import('./app/student/StudentLayout'));
const SearchPage = lazy(() => import('./app/student/SearchPage'));
const ItemPage = lazy(() => import('./app/student/ItemPage'));
const MinePage = lazy(() => import('./app/student/MinePage'));
const FoundPage = lazy(() => import('./app/student/FoundPage'));
const StaffLayout = lazy(() => import('./app/staff/StaffLayout'));
const InventoryPage = lazy(() => import('./app/staff/InventoryPage'));
const LogPage = lazy(() => import('./app/staff/LogPage'));
const RequestsPage = lazy(() => import('./app/staff/RequestsPage'));
const InsightsPage = lazy(() => import('./app/staff/InsightsPage'));
const SettingsPage = lazy(() => import('./app/staff/SettingsPage'));

export function App() {
  return (
    <SessionProvider>
      <ToastProvider>
        <DemoBar />
        <KeepPlace />
        <Suspense fallback={<Spinner />}>
          <Routes>
            <Route path="/" element={<Front />} />
            <Route path="/about" element={<Site />} />
            <Route path="/campuses" element={<Campuses />} />
            <Route path="/credits" element={<Credits />} />
            <Route path="/app" element={<GoHome />} />
            <Route path="/login" element={<Login />} />
            {/* Old links and printed flyers may still point at a campus or building sign-in. */}
            <Route path="/staff/*" element={<StaffLogin />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/not-onboarded" element={<NotOnboarded />} />
            <Route path="/search/:campus" element={<OldSearch />} />

            <Route element={<Require roles={['building_manager', 'campus_admin']} />}>
              <Route path="/admin/:campus" element={<StaffLayout />}>
                <Route index element={<InventoryPage />} />
                <Route path="log" element={<LogPage />} />
                <Route path="requests" element={<RequestsPage />} />
                <Route path="insights" element={<InsightsPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route element={<Require roles={['student', 'building_manager', 'campus_admin']} />}>
              <Route path="/found" element={<GoFound />} />
              <Route path="/:campus" element={<StudentLayout />}>
                <Route index element={<SearchPage />} />
                <Route path="item/:id" element={<ItemPage />} />
                <Route path="mine" element={<MinePage />} />
                <Route path="found" element={<FoundPage />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ToastProvider>
    </SessionProvider>
  );
}

/** Signed-in people go straight to work, except in the demo, which always starts at the front. Everyone else sees what FoundFolio is. */
function Front() {
  const { auth } = useAuth();
  const backend = useBackend();
  if (!auth) return <Spinner />;
  return auth.kind === 'signed-out' || backend.isDemo ? <Site /> : <GoHome />;
}

function GoHome() {
  const { auth } = useAuth();
  if (!auth) return <Spinner />;
  if (auth.kind === 'signed-out') return <Navigate to="/login" replace />;
  if (auth.kind === 'no-campus') return <Navigate to="/not-onboarded" replace />;
  return <Navigate to={landingFor(auth.session)} replace />;
}

/** "I found something" on the front page does not know the campus until the visitor has signed in. */
function GoFound() {
  return <Navigate to={`/${useSession().campus.slug}/found`} replace />;
}

function OldSearch() {
  return <Navigate to={`/${useParams().campus}`} replace />;
}
