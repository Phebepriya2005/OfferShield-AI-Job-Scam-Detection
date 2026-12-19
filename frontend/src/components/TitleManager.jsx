import { useEffect } from "react";
import { matchPath, useLocation } from "react-router-dom";

const HOME_TITLE = "OfferShield - Find Opportunities. Avoid Scams. Apply with Confidence.";

// More specific paths come first: "/reports/new" must be listed before "/reports/:id"
const TITLES = [
  ["/login", "Log in"],
  ["/register", "Create an account"],
  ["/forgot-password", "Reset your password"],
  ["/reset-password/:uid/:token", "Choose a new password"],
  ["/dashboard", "Dashboard"],
  ["/analyze", "Analyze a posting"],
  ["/screenshot", "Screenshot analysis"],
  ["/analysis/:id", "Analysis result"],
  ["/history", "Analysis history"],
  ["/company-checker", "Company checker"],
  ["/reports", "Community reports"],
  ["/reports/new", "Report a posting"],
  ["/reports/:id", "Report"],
  ["/notifications", "Notifications"],
  ["/feedback", "Send feedback"],
  ["/resources", "Safety resources"],
  ["/profile", "My profile"],
  ["/moderation", "Moderation"],
  ["/moderation/:id", "Review report"],
  ["/admin", "Admin dashboard"],
  ["/admin/users", "Users"],
];

/** Keeps the browser tab title in step with the page. Renders nothing. */
export default function TitleManager() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (pathname === "/") {
      document.title = HOME_TITLE;
      return;
    }
    const match = TITLES.find(([pattern]) => matchPath({ path: pattern, end: true }, pathname));
    document.title = `${match ? match[1] : "Page not found"} | OfferShield`;
  }, [pathname]);

  return null;
}