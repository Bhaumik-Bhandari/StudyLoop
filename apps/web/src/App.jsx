import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import TopNav from "./components/TopNav.jsx";
import BestFocusReminder from "./components/BestFocusReminder.jsx";

const HomePage = lazy(() => import("./pages/HomePage.jsx"));
const WelcomePage = lazy(() => import("./pages/WelcomePage.jsx"));
const OnboardingPage = lazy(() => import("./pages/OnboardingPage.jsx"));
const SessionPage = lazy(() => import("./pages/SessionPage.jsx"));
const SessionsPage = lazy(() => import("./pages/SessionsPage.jsx"));
const SubjectsPage = lazy(() => import("./pages/SubjectsPage.jsx"));
const MarksPage = lazy(() => import("./pages/MarksPage.jsx"));
const InsightsPage = lazy(() => import("./pages/InsightsPage.jsx"));
const PlanPage = lazy(() => import("./pages/PlanPage.jsx"));
const SettingsPage = lazy(() => import("./pages/SettingsPage.jsx"));
const CoachPage = lazy(() => import("./pages/CoachPage.jsx"));
const AttendancePage = lazy(() => import("./pages/AttendancePage.jsx"));
const AccountPage = lazy(() => import("./pages/AccountPage.jsx"));
const ExtensionSetupPage = lazy(() => import("./pages/ExtensionSetupPage.jsx"));
const FriendsPage = lazy(() => import("./pages/FriendsPage.jsx"));
const ImportPage = lazy(() => import("./pages/ImportPage.jsx"));

function ConsentGate({ children }) {
  const accepted = useSelector((state) => Boolean(state.app.consentAcceptedAt));
  return accepted ? children : <Navigate to="/" replace />;
}

function EntryPage() {
  const accepted = useSelector((state) => Boolean(state.app.consentAcceptedAt));
  return accepted ? <HomePage /> : <WelcomePage />;
}

function AccountRoute() {
  const accepted = useSelector((state) => Boolean(state.app.consentAcceptedAt));
  const { state, search } = useLocation();
  const params = new URLSearchParams(search);
  const hasEmailAction = params.has("verifyEmail") || params.has("resetPassword");
  return accepted || state?.fromWelcome || hasEmailAction ? <AccountPage /> : <Navigate to="/" replace />;
}

export default function App() {
  const { pathname } = useLocation();
  const accepted = useSelector((state) => Boolean(state.app.consentAcceptedAt));
  const guarded = (page) => <ConsentGate>{page}</ConsentGate>;
  const minimalNav = !accepted || ["/welcome", "/onboarding", "/account", "/login"].includes(pathname);
  return <div className="app-shell"><div className="ambient-grain" aria-hidden="true" /><BestFocusReminder /><TopNav minimal={minimalNav} /><Suspense fallback={<main className="content-page route-loading" role="status"><div className="empty-records"><p>Opening this page…</p></div></main>}><Routes>
    <Route path="/welcome" element={<WelcomePage />} />
    <Route path="/onboarding" element={<OnboardingPage />} />
    <Route path="/account" element={<AccountRoute />} />
    <Route path="/login" element={<AccountRoute />} />
    <Route path="/" element={<EntryPage />} />
    <Route path="/session" element={guarded(<SessionPage />)} />
    <Route path="/sessions" element={guarded(<SessionsPage />)} />
    <Route path="/subjects" element={guarded(<SubjectsPage />)} />
    <Route path="/marks" element={guarded(<MarksPage />)} />
    <Route path="/insights" element={guarded(<InsightsPage />)} />
    <Route path="/plan" element={guarded(<PlanPage />)} />
    <Route path="/coach" element={guarded(<CoachPage />)} />
    <Route path="/attendance" element={guarded(<AttendancePage />)} />
    <Route path="/friends" element={guarded(<FriendsPage />)} />
    <Route path="/import" element={guarded(<ImportPage />)} />
    <Route path="/settings" element={guarded(<SettingsPage />)} />
    <Route path="/extension-setup" element={guarded(<ExtensionSetupPage />)} />
  </Routes></Suspense></div>;
}
