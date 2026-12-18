import { Route, Routes } from "react-router-dom";
import { ProtectedRoute, PublicOnlyRoute } from "./components/RouteGuards";
import AppLayout from "./layouts/AppLayout";
import AuthLayout from "./layouts/AuthLayout";
import PublicLayout from "./layouts/PublicLayout";
import AdminDashboard from "./pages/AdminDashboard";
import AdminUsers from "./pages/AdminUsers";
import AnalysisResult from "./pages/AnalysisResult";
import AnalyzePosting from "./pages/AnalyzePosting";
import CompanyChecker from "./pages/CompanyChecker";
import Dashboard from "./pages/Dashboard";
import ForgotPassword from "./pages/ForgotPassword";
import History from "./pages/History";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Moderation from "./pages/Moderation";
import ModerationReview from "./pages/ModerationReview";
import NotFound from "./pages/NotFound";
import { ComingSoon } from "./pages/Placeholders";
import Profile from "./pages/Profile";
import Register from "./pages/Register";
import ReportDetail from "./pages/ReportDetail";
import ReportNew from "./pages/ReportNew";
import Reports from "./pages/Reports";
import ResetPassword from "./pages/ResetPassword";
import Resources from "./pages/Resources";

export default function App() {
  return (
    <Routes>
      {/* Landing page: open to everyone */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Landing />} />
      </Route>

      {/* Login and Register: only for people who are logged out */}
      <Route element={<PublicOnlyRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
      </Route>

      {/* Password reset: open to everyone */}
      <Route element={<AuthLayout />}>
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password/:uid/:token" element={<ResetPassword />} />
      </Route>

      {/* The app: logged-in users only */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/analyze" element={<AnalyzePosting />} />
          <Route path="/analysis/:id" element={<AnalysisResult />} />
          <Route path="/history" element={<History />} />
          <Route path="/company-checker" element={<CompanyChecker />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/reports/new" element={<ReportNew />} />
          <Route path="/reports/:id" element={<ReportDetail />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/profile" element={<Profile />} />
          <Route
            path="/screenshot"
            element={<ComingSoon title="Screenshot analysis" description="Upload a screenshot of a job ad and we will read the text and analyze it." />}
          />

          {/* Staff pages: checked by role */}
          <Route element={<ProtectedRoute roles={["moderator", "admin"]} />}>
            <Route path="/moderation" element={<Moderation />} />
            <Route path="/moderation/:id" element={<ModerationReview />} />
          </Route>
          <Route element={<ProtectedRoute roles={["admin"]} />}>
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/users" element={<AdminUsers />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}