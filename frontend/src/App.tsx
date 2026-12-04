import { useEffect } from "react";
import AuthPage from "./AuthPage";
import DashboardPage from "./DashboardPage";

export default function App() {
  const isDashboard =
    window.location.pathname === "/dashboard" ||
    window.location.pathname === "/dashboard.html";

  useEffect(() => {
    document.body.className = isDashboard ? "dashboard-page" : "auth-page";

    if (window.location.pathname === "/dashboard.html") {
      window.history.replaceState(null, "", "/dashboard");
    }

    return () => {
      document.body.className = "";
    };
  }, [isDashboard]);

  return isDashboard ? <DashboardPage /> : <AuthPage />;
}
