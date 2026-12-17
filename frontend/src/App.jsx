import { Route, Routes } from "react-router-dom";
import { ProtectedRoute, PublicOnlyRoute } from "./components/RouteGuards";
import AppLayout from "./layouts/AppLayout";
import AuthLayout from "./layouts/AuthLayout";
import PublicLayout from "./layouts/PublicLayout";
import AnalysisResult from "./pages/AnalysisResult";
import AnalyzePosting from "./pages/AnalyzePosting";
import Dashboard from "./pages/Dashboard";
import ForgotPassword from "./pages/ForgotPassword";
import History from "./pages/History";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import { ComingSoon } from "./pages/Placeholders";
import Register from "./pages/Register";
import ResetPassword from "./pages/ResetPassword";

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
          <Route
            path="/screenshot"
            element={<ComingSoon title="Screenshot analysis" description="Upload a screenshot of a job ad and we will read the text and analyze it." />}
          />
          <Route
            path="/company-checker"
            element={<ComingSoon title="Company checker" description="Run technical checks on a company website and email domain." />}
          />
          <Route
            path="/reports"
            element={<ComingSoon title="Community reports" description="Read approved reports from other job seekers, or submit your own." />}
          />
          <Route
            path="/reports/new"
            element={<ComingSoon title="Report a posting" description="Tell the community about a suspicious opportunity, with optional evidence." />}
          />
          <Route
            path="/resources"
            element={<ComingSoon title="Safety resources" description="Tips for spotting scams and verifying employers." />}
          />
          <Route
            path="/profile"
            element={<ComingSoon title="My profile" description="Update your name and personal details." />}
          />

          {/* Staff pages: checked by role */}
          <Route element={<ProtectedRoute roles={["moderator", "admin"]} />}>
            <Route
              path="/moderation"
              element={<ComingSoon title="Moderation" description="Review community reports and their evidence." />}
            />
          </Route>
          <Route element={<ProtectedRoute roles={["admin"]} />}>
            <Route
              path="/admin"
              element={<ComingSoon title="Admin dashboard" description="Platform statistics, users and activity." />}
            />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}