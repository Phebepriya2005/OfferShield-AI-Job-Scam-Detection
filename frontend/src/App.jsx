import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { ProtectedRoute, PublicOnlyRoute } from "./components/RouteGuards";
import { ContentLoader } from "./components/Spinner";
import TitleManager from "./components/TitleManager";
import AppLayout from "./layouts/AppLayout";
import AuthLayout from "./layouts/AuthLayout";
import PublicLayout from "./layouts/PublicLayout";
// The two most common entry pages load straight away. Every other page loads when visited.
import Landing from "./pages/Landing";
import Login from "./pages/Login";

const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const AdminUsers = lazy(() => import("./pages/AdminUsers"));
const AnalysisResult = lazy(() => import("./pages/AnalysisResult"));
const AnalyzePosting = lazy(() => import("./pages/AnalyzePosting"));
const CompanyChecker = lazy(() => import("./pages/CompanyChecker"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Feedback = lazy(() => import("./pages/Feedback"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const History = lazy(() => import("./pages/History"));
const Moderation = lazy(() => import("./pages/Moderation"));
const ModerationReview = lazy(() => import("./pages/ModerationReview"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Notifications = lazy(() => import("./pages/Notifications"));
const Profile = lazy(() => import("./pages/Profile"));
const Register = lazy(() => import("./pages/Register"));
const ReportDetail = lazy(() => import("./pages/ReportDetail"));
const ReportNew = lazy(() => import("./pages/ReportNew"));
const Reports = lazy(() => import("./pages/Reports"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Resources = lazy(() => import("./pages/Resources"));
const Screenshot = lazy(() => import("./pages/Screenshot"));

/** Shows a spinner in the content area while a page's code is downloaded. */
function page(Page) {
  return (
    <Suspense fallback={<ContentLoader />}>
      <Page />
    </Suspense>
  );
}

export default function App() {
  return (
    <>
      <TitleManager />
      <Routes>
        {/* Landing page: open to everyone */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Landing />} />
        </Route>

        {/* Login and Register: only for people who are logged out */}
        <Route element={<PublicOnlyRoute />}>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={page(Register)} />
          </Route>
        </Route>

        {/* Password reset: open to everyone */}
        <Route element={<AuthLayout />}>
          <Route path="/forgot-password" element={page(ForgotPassword)} />
          <Route path="/reset-password/:uid/:token" element={page(ResetPassword)} />
        </Route>

        {/* The app: logged-in users only */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={page(Dashboard)} />
            <Route path="/analyze" element={page(AnalyzePosting)} />
            <Route path="/screenshot" element={page(Screenshot)} />
            <Route path="/analysis/:id" element={page(AnalysisResult)} />
            <Route path="/history" element={page(History)} />
            <Route path="/company-checker" element={page(CompanyChecker)} />
            <Route path="/reports" element={page(Reports)} />
            <Route path="/reports/new" element={page(ReportNew)} />
            <Route path="/reports/:id" element={page(ReportDetail)} />
            <Route path="/notifications" element={page(Notifications)} />
            <Route path="/feedback" element={page(Feedback)} />
            <Route path="/resources" element={page(Resources)} />
            <Route path="/profile" element={page(Profile)} />

            {/* Staff pages: checked by role */}
            <Route element={<ProtectedRoute roles={["moderator", "admin"]} />}>
              <Route path="/moderation" element={page(Moderation)} />
              <Route path="/moderation/:id" element={page(ModerationReview)} />
            </Route>
            <Route element={<ProtectedRoute roles={["admin"]} />}>
              <Route path="/admin" element={page(AdminDashboard)} />
              <Route path="/admin/users" element={page(AdminUsers)} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={page(NotFound)} />
      </Routes>
    </>
  );
}