import { useEffect } from "react";
import AuthPage from "./AuthPage";
import DashboardPage from "./DashboardPage";
import SiteInfoPage from "./SiteInfoPage";

export default function App() {
  const path = window.location.pathname;
  const isDashboard =
    path === "/dashboard" ||
    path === "/dashboard.html";
  const siteInfoPage: "about" | "contact" | null =
    path === "/about" ? "about" : path === "/contact" ? "contact" : null;

  useEffect(() => {
    document.body.className = isDashboard
      ? "dashboard-page"
      : siteInfoPage
        ? "site-info-body"
        : "auth-page";

    if (path === "/dashboard.html") {
      window.history.replaceState(null, "", "/dashboard");
    }

    return () => {
      document.body.className = "";
    };
  }, [isDashboard, path, siteInfoPage]);

  if (isDashboard) return <DashboardPage />;
  if (siteInfoPage) return <SiteInfoPage page={siteInfoPage} />;
  return <AuthPage />;
}
