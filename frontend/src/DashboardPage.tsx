import { lazy, Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import type {
  ActivityItem,
  MyBooking,
  NotificationItem,
  PublicUser,
  TicketRoute,
  UpdateAccountBody,
} from "../../shared/types";
import { requestApi } from "./api";
import BusSearchView from "./BusSearchView";
import MyTicketsView from "./MyTicketsView";
import SiteFooter from "./components/SiteFooter";
import RoutezyLogo from "./components/RoutezyLogo";
import { useSocket } from "./useSocket";

const AdminPanelView = lazy(() => import("./AdminPanelView"));
const DriverConsoleView = lazy(() => import("./DriverConsoleView"));
const LiveTrackingView = lazy(() => import("./LiveTrackingView"));

type DialogName = "profile" | "password" | "delete" | null;
type DashboardView = "overview" | "search" | "tickets" | "tracking" | "driver" | "admin" | "account";

interface TrackingSelection {
  routeId: string;
  travelDate: string;
  route: TicketRoute;
}

interface Notice {
  text: string;
  error?: boolean;
}

interface AppDialogProps {
  id: string;
  open: boolean;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}

function AppDialog({ id, open, className = "", onClose, children }: AppDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      id={id}
      className={`app-dialog ${className}`.trim()}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function dateAfter(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function DashboardNavIcon({ view }: { view: DashboardView }) {
  const iconPath: Record<DashboardView, string> = {
    overview: "M3 11 12 3l9 8v10h-6v-6H9v6H3z",
    search: "M5 6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v12H5V6ZM5 11h14M8 7v2M12 7v2M16 7v2M7 18v2M17 18v2M8 14h.01M16 14h.01",
    tickets: "M4 5h16v14H4zM8 9h8M8 13h5M8 17h3",
    tracking: "M4 20c4-7 6-10 10-10 2.7 0 4 1.5 6 4M6 4h.01M20 20h.01",
    driver: "M3 7h18l-2 12H5L3 7ZM7 7V4h10v3M7 14h.01M17 14h.01",
    admin: "M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M9 14h.01M15 14h.01",
    account: "M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
      <path d={iconPath[view]} />
    </svg>
  );
}

export default function DashboardPage() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [csrfToken, setCsrfToken] = useState("");
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [myBookings, setMyBookings] = useState<MyBooking[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<DialogName>(null);
  const [dashboardNotice, setDashboardNotice] = useState<Notice | null>(null);
  const [formNotice, setFormNotice] = useState<Notice | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [markingNotification, setMarkingNotification] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<DashboardView>("overview");
  const [searchDefaults, setSearchDefaults] = useState<{
    from: string;
    to: string;
    travelDate: string;
  } | null>(null);
  const [ticketRefreshKey, setTicketRefreshKey] = useState(0);
  const [trackingTrip, setTrackingTrip] = useState<TrackingSelection | null>(null);
  const [notificationToast, setNotificationToast] = useState<NotificationItem | null>(null);
  const { socket, connected } = useSocket(Boolean(user));
  const passwordFormRef = useRef<HTMLFormElement>(null);
  const deleteFormRef = useRef<HTMLFormElement>(null);
  const notificationToastTimeout = useRef<number | null>(null);
  const seenRealtimeNotifications = useRef(new Set<string>());

  useEffect(() => {
    let active = true;
    window.localStorage.removeItem("vvUser");

    async function loadDashboard() {
      try {
        const { response, data } = await requestApi("/api/me");
        if (response.status === 401) {
          window.location.replace("/");
          return;
        }
        if (!response.ok || !data.user || !data.csrfToken) {
          if (active) setDashboardNotice({ text: data.message || "Your account could not be loaded.", error: true });
          return;
        }
        if (!active) return;

        setUser(data.user);
        setCsrfToken(data.csrfToken);
        if (
          data.user.role === "admin" &&
          new URLSearchParams(window.location.search).get("view") === "admin"
        ) {
          setActiveView("admin");
        }

        const [activityResult, notificationResult] = await Promise.all([
          requestApi("/api/activity"),
          requestApi("/api/notifications"),
        ]);
        if (!active) return;

        if (activityResult.response.ok) {
          setActivity(activityResult.data.activity ?? []);
        } else {
          setDashboardNotice({
            text: activityResult.data.message || "Recent activity could not be loaded.",
            error: true,
          });
        }
        if (notificationResult.response.ok) {
          setNotifications(notificationResult.data.notifications ?? []);
          setUnreadCount(notificationResult.data.unreadCount ?? 0);
        } else {
          setDashboardNotice({
            text: notificationResult.data.message || "Notifications could not be loaded.",
            error: true,
          });
        }
      } catch {
        if (active) setDashboardNotice({ text: "Cannot reach the server. Please try again.", error: true });
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;

    let active = true;
    async function loadBookings() {
      try {
        const { response, data } = await requestApi("/api/bookings/my");
        if (!active) return;
        if (response.ok) {
          setMyBookings(data.bookings ?? []);
        } else {
          setDashboardNotice({
            text: data.message || "Your ticket summary could not be loaded.",
            error: true,
          });
        }
      } catch {
        if (active) {
          setDashboardNotice({ text: "Cannot reach the server. Your ticket summary could not be loaded.", error: true });
        }
      }
    }

    void loadBookings();
    return () => {
      active = false;
    };
  }, [user?.id, ticketRefreshKey]);

  useEffect(() => {
    if (!socket) return;

    function handleNotification(notification: NotificationItem) {
      if (seenRealtimeNotifications.current.has(notification.id)) return;
      seenRealtimeNotifications.current.add(notification.id);
      setNotifications((current) => [notification, ...current].slice(0, 10));
      setUnreadCount((count) => count + 1);
      setNotificationToast(notification);
      if (notificationToastTimeout.current !== null) {
        window.clearTimeout(notificationToastTimeout.current);
      }
      notificationToastTimeout.current = window.setTimeout(() => setNotificationToast(null), 6500);
    }

    socket.on("notification:new", handleNotification);
    return () => {
      socket.off("notification:new", handleNotification);
      if (notificationToastTimeout.current !== null) {
        window.clearTimeout(notificationToastTimeout.current);
      }
    };
  }, [socket]);

  async function refreshNotifications() {
    const { response, data } = await requestApi("/api/notifications");
    if (!response.ok) {
      setDashboardNotice({ text: data.message || "Notifications could not be loaded.", error: true });
      return;
    }
    setNotifications(data.notifications ?? []);
    setUnreadCount(data.unreadCount ?? 0);
  }

  function openDialog(name: Exclude<DialogName, null>) {
    setFormNotice(null);
    if (name === "password") {
      passwordFormRef.current?.reset();
    } else if (name === "delete") {
      deleteFormRef.current?.reset();
    }
    setDialog(name);
  }

  async function handleProfileUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const body: UpdateAccountBody = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      currentPassword: String(formData.get("currentPassword") ?? ""),
    };

    setSubmitting(true);
    setFormNotice(null);
    try {
      const { response, data } = await requestApi("/api/account", "PUT", body, csrfToken);
      if (!response.ok || !data.user) {
        setFormNotice({ text: data.message || "Your changes could not be saved.", error: true });
        return;
      }
      setUser(data.user);
      setDashboardNotice({ text: data.message });
      setDialog(null);
    } catch {
      setFormNotice({ text: "Cannot reach the server. Your profile was not updated.", error: true });
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const currentPassword = String(formData.get("currentPassword") ?? "");
    const newPassword = String(formData.get("newPassword") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      setFormNotice({ text: "The new passwords do not match.", error: true });
      return;
    }

    setSubmitting(true);
    setFormNotice(null);
    try {
      const { response, data } = await requestApi(
        "/api/account/password",
        "PATCH",
        { currentPassword, newPassword },
        csrfToken
      );
      if (!response.ok || !data.user || !data.csrfToken) {
        setFormNotice({ text: data.message || "Your password could not be changed.", error: true });
        return;
      }
      setUser(data.user);
      setCsrfToken(data.csrfToken);
      setDashboardNotice({ text: data.message });
      setDialog(null);
      form.reset();
    } catch {
      setFormNotice({ text: "Cannot reach the server. Your password was not changed.", error: true });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    try {
      const { response, data } = await requestApi("/api/logout", "POST", {}, csrfToken);
      if (!response.ok) {
        setDashboardNotice({ text: data.message || "You could not be logged out.", error: true });
        return;
      }
      window.location.replace("/");
    } catch {
      setDashboardNotice({ text: "Cannot reach the server. You are still signed in.", error: true });
    }
  }

  async function handleDeleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setSubmitting(true);
    setFormNotice(null);
    try {
      const { response, data } = await requestApi(
        "/api/account",
        "DELETE",
        { password: String(formData.get("password") ?? "") },
        csrfToken
      );
      if (!response.ok) {
        setFormNotice({ text: data.message || "Your account could not be deleted.", error: true });
        return;
      }
      window.location.replace("/");
    } catch {
      setFormNotice({ text: "Cannot reach the server. Your account was not deleted.", error: true });
    } finally {
      setSubmitting(false);
    }
  }

  async function markNotificationRead(notificationId: string) {
    setMarkingNotification(notificationId);
    try {
      const { response, data } = await requestApi(
        `/api/notifications/${encodeURIComponent(notificationId)}/read`,
        "PATCH",
        {},
        csrfToken
      );
      if (!response.ok) {
        setDashboardNotice({ text: data.message || "Notification could not be updated.", error: true });
        return;
      }
      await refreshNotifications();
    } catch {
      setDashboardNotice({ text: "Cannot reach the server. Notification was not updated.", error: true });
    } finally {
      setMarkingNotification(null);
    }
  }

  if (loading || !user) {
    return (
      <main className="dashboard-main">
        <p className={`dashboard-message${dashboardNotice?.error ? " error" : ""}`} role="status" aria-live="polite">
          {loading ? "Loading your account..." : dashboardNotice?.text || "Your account could not be loaded."}
        </p>
      </main>
    );
  }

  const noticeClass = dashboardNotice?.error ? "dashboard-message error" : "dashboard-message";
  const viewSubtitle: Record<DashboardView, string> = {
    overview: "Plan your next trip, keep your tickets close, and follow your bus.",
    search: "Choose your route and travel date to find a bus and book your seats.",
    tickets: "Review your bookings and boarding codes.",
    tracking: "Follow your bus along the route in real time.",
    driver: "Broadcast trip location and verify passenger tickets.",
    admin: "Manage buses, routes, and account roles.",
    account: "Manage your Routezy profile and account security.",
  };
  const passengerNavItems: { view: DashboardView; label: string }[] = [
    { view: "overview", label: "Overview" },
    { view: "search", label: "Book Ticket" },
    { view: "tickets", label: "My Trips" },
    { view: "tracking", label: "Live Tracking" },
    { view: "account", label: "Account details" },
  ];
  const navItems = user.role === "passenger"
    ? passengerNavItems
    : [
    ...passengerNavItems.slice(0, 4),
    ...(user.role === "driver" || user.role === "admin"
      ? [{ view: "driver" as const, label: "Driver Console" }]
      : []),
    ...(user.role === "admin" ? [{ view: "admin" as const, label: "Admin Panel" }] : []),
    passengerNavItems[4],
  ];
  const upcomingBookings = myBookings.filter(
    (booking) => booking.bookingStatus === "confirmed" && booking.travelDate >= dateAfter(0)
  );
  const latestBooking =
    upcomingBookings[0] ?? myBookings.find((booking) => booking.bookingStatus === "confirmed") ?? myBookings[0];
  const latestRoute = latestBooking?.route;

  function navigateToView(view: DashboardView) {
    setDashboardNotice(null);
    if (view === "tracking" && !trackingTrip) {
      setActiveView("tickets");
      setDashboardNotice({ text: "Choose a confirmed trip from My Trips to open live tracking." });
      return;
    }
    setActiveView(view);
  }

  function searchSampleRoute(from: string, to: string) {
    const search = { from, to, travelDate: dateAfter(1) };
    setSearchDefaults(search);
    setDashboardNotice(null);
    setActiveView("search");
  }

  return (
    <>
      <div className="dashboard-layout">
        <aside className="dashboard-sidebar">
          <a href="/" className="sidebar-brand" aria-label="Routezy home">
            <RoutezyLogo />
          </a>
          <nav className="sidebar-links" aria-label="Dashboard sections">
            {navItems.map(({ view, label }) => (
              <button
                key={view}
                type="button"
                className={`sidebar-link${activeView === view ? " is-active" : ""}`}
                aria-current={activeView === view ? "page" : undefined}
                title={view === "tracking" && !trackingTrip ? "Choose a trip from My Trips to start tracking" : undefined}
                onClick={() => navigateToView(view)}
              >
                <DashboardNavIcon view={view} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="sidebar-account">
            <span className="sidebar-avatar" aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</span>
            <span className="sidebar-account-copy">
              <strong>{user.name}</strong>
              <small>{user.role}</small>
            </span>
          </div>
        </aside>

        <div className="dashboard-content">
          <header className="dashboard-topbar">
            <a href="/" className="mobile-brand" aria-label="Routezy home">
              <RoutezyLogo compact />
            </a>
            <span className="nav-welcome">
              Welcome, <strong id="navUserName">{user.name}</strong>
            </span>
            <a className="site-nav-link dashboard-info-nav-link" href="/about">
              About us
            </a>
            <a className="site-nav-link dashboard-info-nav-link" href="/contact">
              Contact us
            </a>
            <a className="return-home-link dashboard-home-link" href="/">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                <path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7" />
              </svg>
              <span>Return to home</span>
            </a>
            <button
              className="btn btn-primary topbar-search-btn"
              type="button"
              onClick={() => navigateToView("search")}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                <circle cx="10.8" cy="10.8" r="6.8" />
                <path d="m16 16 4.5 4.5" />
              </svg>
              <span>Search buses</span>
            </button>
          </header>

      {notificationToast && (
        <aside className="live-notification-toast" role="status" aria-live="polite">
          <span className="toast-indicator" aria-hidden="true">●</span>
          <div><strong>{notificationToast.title}</strong><p>{notificationToast.message}</p></div>
          <button type="button" onClick={() => setNotificationToast(null)} aria-label="Dismiss notification">×</button>
        </aside>
      )}

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <p className="eyebrow">ROUTEZY · MODERN, SMART TRAVELING</p>
            <h1>Welcome back, <span id="welcomeUserName">{user.name}</span></h1>
            <p className="dashboard-subtitle">{viewSubtitle[activeView]}</p>
          </div>
          <div className="header-status" aria-label={connected ? "Live notifications connected" : "Account is active"}>
            <span className="status-dot" />
            {connected ? "Live updates on" : "Active account"}
          </div>
        </header>

        {activeView === "overview" && (
          <>
            <section className="dashboard-stat-grid" aria-label="Travel overview">
              <article className="dashboard-stat-card">
                <span className="dashboard-stat-icon mint-icon" aria-hidden="true">↗</span>
                <div><p>Active trips</p><strong>{upcomingBookings.length}</strong><small>Confirmed journeys ahead</small></div>
              </article>
              <article className="dashboard-stat-card">
                <span className="dashboard-stat-icon blue-icon" aria-hidden="true">▦</span>
                <div><p>Digital tickets</p><strong>{myBookings.length}</strong><small>QR boarding passes ready</small></div>
              </article>
              <article className="dashboard-stat-card">
                <span className="dashboard-stat-icon mint-icon" aria-hidden="true">●</span>
                <div><p>Live alerts</p><strong>{unreadCount}</strong><small>Route and booking updates</small></div>
              </article>
            </section>

            <section className="routezy-overview-grid" aria-label="Routes and live tracking">
              <article className="surface available-routes-card">
                <div className="section-heading">
                  <div><p className="eyebrow">PLAN YOUR JOURNEY</p><h2>Available bus routes</h2></div>
                  <button className="text-action" type="button" onClick={() => navigateToView("search")}>Explore all</button>
                </div>
                <p className="panel-intro">Start with a popular route, then choose your seats from live availability.</p>
                <div className="route-shortcut-list">
                  <button type="button" className="route-shortcut" onClick={() => searchSampleRoute("Bengaluru", "Mysuru")}>
                    <span className="route-shortcut-icon" aria-hidden="true">↗</span>
                    <span><strong>Bengaluru <i>→</i> Mysuru</strong><small>Check available buses and seats</small></span>
                    <span className="route-shortcut-arrow" aria-hidden="true">›</span>
                  </button>
                  <button type="button" className="route-shortcut" onClick={() => searchSampleRoute("Mysuru", "Bengaluru")}>
                    <span className="route-shortcut-icon" aria-hidden="true">↗</span>
                    <span><strong>Mysuru <i>→</i> Bengaluru</strong><small>Check available buses and seats</small></span>
                    <span className="route-shortcut-arrow" aria-hidden="true">›</span>
                  </button>
                </div>
              </article>

              <article className="surface live-route-card">
                <div className="section-heading">
                  <div><p className="eyebrow">REAL-TIME GPS</p><h2>Live route map</h2></div>
                  <span className="live-map-badge"><span /> Live</span>
                </div>
                <div className="route-map-preview" aria-hidden="true">
                  <svg viewBox="0 0 420 150" preserveAspectRatio="none">
                    <path className="map-road" d="M-10 118 C55 65 93 132 151 81S237 29 285 69s78 10 145-38" />
                    <path className="map-route" d="M-10 118 C55 65 93 132 151 81S237 29 285 69s78 10 145-38" />
                    <circle cx="78" cy="93" r="7" />
                    <circle cx="292" cy="72" r="7" />
                    <path className="map-pin" d="M351 17c-9 0-16 7-16 16 0 12 16 26 16 26s16-14 16-26c0-9-7-16-16-16Z" />
                    <circle className="map-pin-center" cx="351" cy="33" r="5" />
                  </svg>
                  <span className="map-neighborhood map-neighborhood-one">Routezy</span>
                  <span className="map-neighborhood map-neighborhood-two">Your next stop</span>
                </div>
                {latestRoute ? (
                  <div className="live-route-summary">
                    <div><strong>{latestRoute.origin}</strong><span>to</span><strong>{latestRoute.destination}</strong></div>
                    <p>{latestBooking?.travelDate} · {latestRoute.bus.operatorName}</p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={latestBooking?.bookingStatus !== "confirmed"}
                      onClick={() => {
                        if (!latestBooking || !latestBooking.route) return;
                        setTrackingTrip({
                          routeId: latestBooking.routeId,
                          travelDate: latestBooking.travelDate,
                          route: latestBooking.route,
                        });
                        setActiveView("tracking");
                      }}
                    >
                      Live Status
                    </button>
                  </div>
                ) : (
                  <div className="live-route-summary">
                    <strong>Your journey, in real time</strong>
                    <p>Book a trip to see its route and live bus location here.</p>
                    <button type="button" className="btn btn-primary" onClick={() => navigateToView("search")}>Find a bus</button>
                  </div>
                )}
              </article>
            </section>

            <section className="routezy-ticket-grid" aria-label="Digital ticket and recent alerts">
              <article className="surface digital-ticket-card">
                <div className="section-heading">
                  <div><p className="eyebrow">READY TO BOARD</p><h2>Digital QR ticket</h2></div>
                  {latestBooking && <span className={`booking-status status-${latestBooking.bookingStatus}`}>{latestBooking.bookingStatus}</span>}
                </div>
                {latestBooking ? (
                  <div className="overview-boarding-pass">
                    <div className="boarding-pass-details">
                      <p className="boarding-route">
                        {latestRoute ? `${latestRoute.origin} → ${latestRoute.destination}` : "Route details unavailable"}
                      </p>
                      <p><span>Travel date</span><strong>{latestBooking.travelDate}</strong></p>
                      <p><span>Seats</span><strong>{latestBooking.seatsBooked.join(", ")}</strong></p>
                      <code>{latestBooking.ticketCode}</code>
                    </div>
                    <div className="overview-ticket-qr">
                      <QRCodeSVG value={latestBooking.ticketCode} size={104} level="M" includeMargin />
                      <small>Scan to board</small>
                    </div>
                  </div>
                ) : (
                  <div className="ticket-empty-prompt">
                    <p>Your booked tickets and QR boarding passes will appear here.</p>
                    <button className="text-action" type="button" onClick={() => navigateToView("search")}>Book a seat</button>
                  </div>
                )}
              </article>

              <article className="surface overview-alert-card">
                <div className="section-heading">
                  <div><p className="eyebrow">STAY IN THE LOOP</p><h2>Recent alerts</h2></div>
                  <span className="notification-count">{unreadCount} new</span>
                </div>
                {notifications.length ? (
                  <div className="overview-alert-list">
                    {notifications.slice(0, 3).map((notification) => (
                      <div className="overview-alert-item" key={notification.id}>
                        <span className="alert-dot" />
                        <div><strong>{notification.title}</strong><p>{notification.message}</p></div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="ticket-empty-prompt">
                    <p>Booking confirmations and stop arrival alerts show up here.</p>
                  </div>
                )}
              </article>
            </section>
          </>
        )}

        {activeView === "account" && <>
        <section className="overview-grid" aria-label="Account overview">
          <article className="overview-card status-overview">
            <div className="overview-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none"><path d="m5 12 4 4L19 6" /><circle cx="12" cy="12" r="9" /></svg>
            </div>
            <div>
              <p className="overview-label">Account status</p>
              <p className="overview-value"><span className="status-dot" /> Active</p>
              <p className="overview-note">You are currently signed in</p>
            </div>
          </article>
          <article className="overview-card">
            <div className="overview-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
            </div>
            <div className="overview-copy">
              <p className="overview-label">Email address</p>
              <p id="overviewEmail" className="overview-value overview-email">{user.email}</p>
              <p className="overview-note">Your account contact</p>
            </div>
          </article>
          <article className="overview-card">
            <div className="overview-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 21v-4h4v4" /></svg>
            </div>
            <div>
              <p className="overview-label">Phone number</p>
              <p id="overviewPhone" className="overview-value">{user.phoneNumber || "Not provided"}</p>
              <p className="overview-note">Your passenger contact</p>
            </div>
          </article>
        </section>

        <section className="dashboard-grid" aria-label="Account management and quick actions">
          <article className="surface account-card">
            <div className="section-heading">
              <div><p className="eyebrow">YOUR ACCOUNT</p><h2>{user.role === "passenger" ? "Passenger account details" : "Account management"}</h2></div>
              <span className="section-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
              </span>
            </div>
            <dl className="account-details">
              <div><dt>Username</dt><dd id="accountName">{user.name}</dd></div>
              <div><dt>Email</dt><dd id="accountEmail">{user.email}</dd></div>
              <div><dt>Phone number</dt><dd id="accountPhone">{user.phoneNumber || "Not provided"}</dd></div>
              <div><dt>Account type</dt><dd>{user.role}</dd></div>
              <div><dt>Account ID</dt><dd id="accountId">{user.id}</dd></div>
              <div><dt>Member since</dt><dd id="accountCreatedAt">{formatDate(user.createdAt)}</dd></div>
            </dl>
            <div className="account-actions">
              <button className="btn btn-primary" type="button" data-dashboard-action="edit-profile" onClick={() => openDialog("profile")}>Edit profile</button>
              <button className="btn btn-secondary" type="button" data-dashboard-action="change-password" onClick={() => openDialog("password")}>Change password</button>
            </div>
          </article>

          <article className="surface quick-actions-card">
            <div className="section-heading">
              <div><p className="eyebrow">SHORTCUTS</p><h2>Quick actions</h2></div>
            </div>
            <div className="quick-actions">
              <button className="quick-action" type="button" data-dashboard-action="edit-profile" onClick={() => openDialog("profile")}>
                <span className="quick-action-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg>
                </span>
                <span><strong>Edit profile</strong><small>Update your account details</small></span>
                <span className="action-arrow" aria-hidden="true">›</span>
              </button>
              <button className="quick-action" type="button" data-dashboard-action="change-password" onClick={() => openDialog("password")}>
                <span className="quick-action-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3" /></svg>
                </span>
                <span><strong>Change password</strong><small>Keep your account protected</small></span>
                <span className="action-arrow" aria-hidden="true">›</span>
              </button>
              <button className="quick-action" type="button" data-dashboard-action="logout" onClick={handleLogout}>
                <span className="quick-action-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></svg>
                </span>
                <span><strong>Log out</strong><small>End your current session</small></span>
                <span className="action-arrow" aria-hidden="true">›</span>
              </button>
              <button className="quick-action quick-action-danger" type="button" data-dashboard-action="delete-account" onClick={() => openDialog("delete")}>
                <span className="quick-action-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 4v6m4-6v6" /></svg>
                </span>
                <span><strong>Delete account</strong><small>Permanently remove your account</small></span>
                <span className="action-arrow" aria-hidden="true">›</span>
              </button>
            </div>
          </article>
        </section>

        <section className="activity-grid" aria-label="Activity and notifications">
          <article className="surface activity-card">
            <div className="section-heading">
              <div><p className="eyebrow">YOUR ACCOUNT</p><h2>Recent activity</h2></div>
              <span id="activityCount" className="activity-count">{activity.length} {activity.length === 1 ? "event" : "events"}</span>
            </div>
            {activity.length ? (
              <div id="activityList" className="feed-list" aria-live="polite">
                {activity.map((item) => (
                  <article className="feed-item" key={item.id}>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                  </article>
                ))}
              </div>
            ) : (
              <div id="activityEmpty" className="empty-state">
                <span className="empty-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                </span>
                <h3>No recent activity yet</h3>
                <p>Account activity will appear here when you sign in or update your profile.</p>
              </div>
            )}
          </article>

          <article className="surface notifications-card">
            <div className="section-heading">
              <div><p className="eyebrow">UPDATES</p><h2>Notifications</h2></div>
              <span id="notificationCount" className="notification-count">{unreadCount} new</span>
            </div>
            {notifications.length ? (
              <div id="notificationList" className="feed-list" aria-live="polite">
                {notifications.map((item) => (
                  <article className={`feed-item notification-item${item.readAt ? " is-read" : ""}`} key={item.id}>
                    <div className="feed-item-heading">
                      <h3>{item.title}</h3>
                      <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                    </div>
                    <p>{item.message}</p>
                    {!item.readAt && (
                      <button
                        className="mark-read"
                        type="button"
                        disabled={markingNotification === item.id}
                        onClick={() => void markNotificationRead(item.id)}
                      >
                        {markingNotification === item.id ? "Updating..." : "Mark as read"}
                      </button>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <div id="notificationEmpty" className="empty-state">
                <span className="empty-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
                </span>
                <h3>You're all caught up</h3>
                <p>Account notifications will appear here when there are updates.</p>
              </div>
            )}
          </article>
        </section>
        </>}

        {activeView === "search" && (
          <BusSearchView
            csrfToken={csrfToken}
            passengerName={user.name}
            initialSearch={searchDefaults}
            onBookingComplete={() => {
              setTicketRefreshKey((key) => key + 1);
              setActiveView("tickets");
              setDashboardNotice({ text: "Your booking is confirmed. Your ticket is ready." });
            }}
          />
        )}
        {activeView === "tickets" && (
          <MyTicketsView
            refreshKey={ticketRefreshKey}
            onTrack={(trip) => {
              setTrackingTrip(trip);
              setActiveView("tracking");
            }}
          />
        )}
        {activeView === "tracking" && trackingTrip && (
          <Suspense fallback={<p className="dashboard-message" role="status">Loading live map...</p>}>
            <LiveTrackingView
              routeId={trackingTrip.routeId}
              travelDate={trackingTrip.travelDate}
              route={trackingTrip.route}
              socket={socket}
              connected={connected}
              onBack={() => setActiveView("tickets")}
            />
          </Suspense>
        )}
        {activeView === "driver" && (user.role === "driver" || user.role === "admin") && (
          <Suspense fallback={<p className="dashboard-message" role="status">Loading driver console...</p>}>
            <DriverConsoleView csrfToken={csrfToken} socket={socket} connected={connected} />
          </Suspense>
        )}
        {activeView === "admin" && user.role === "admin" && (
          <Suspense fallback={<p className="dashboard-message" role="status">Loading admin panel...</p>}>
            <AdminPanelView csrfToken={csrfToken} />
          </Suspense>
        )}

        <p className={noticeClass} role="status" aria-live="polite">{dashboardNotice?.text ?? ""}</p>
      </main>
          <SiteFooter />
        </div>
      </div>

      {dialog === "profile" && <AppDialog id="editProfileDialog" open onClose={() => setDialog(null)}>
        <form className="dialog-form" onSubmit={handleProfileUpdate}>
          <div className="dialog-heading">
            <div><p className="eyebrow">ACCOUNT SETTINGS</p><h2>Edit profile</h2></div>
            <button className="dialog-close" type="button" onClick={() => setDialog(null)} aria-label="Close dialog">×</button>
          </div>
          <p className="dialog-description">Update the personal details connected to your account.</p>
          <label htmlFor="editName">Username</label>
          <input id="editName" name="name" type="text" autoComplete="name" maxLength={80} defaultValue={user.name} required />
          <label htmlFor="editEmail">Email address</label>
          <input id="editEmail" name="email" type="email" autoComplete="email" maxLength={254} defaultValue={user.email} required />
          <label htmlFor="profileCurrentPassword">Current password <span>Required to save changes</span></label>
          <input id="profileCurrentPassword" name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required />
          <p className={`form-message${formNotice?.error ? " error" : ""}`} role="status" aria-live="polite">{formNotice?.text ?? ""}</p>
          <div className="dialog-actions">
            <button className="btn btn-secondary" type="button" onClick={() => setDialog(null)}>Cancel</button>
            <button className="btn btn-primary" type="submit" disabled={submitting}>{submitting ? "Saving..." : "Save changes"}</button>
          </div>
        </form>
      </AppDialog>}

      <AppDialog id="changePasswordDialog" open={dialog === "password"} onClose={() => setDialog(null)}>
        <form ref={passwordFormRef} className="dialog-form" onSubmit={handlePasswordChange}>
          <div className="dialog-heading">
            <div><p className="eyebrow">ACCOUNT SECURITY</p><h2>Change password</h2></div>
            <button className="dialog-close" type="button" onClick={() => setDialog(null)} aria-label="Close dialog">×</button>
          </div>
          <p className="dialog-description">Choose a new password with at least 6 characters.</p>
          <label htmlFor="passwordCurrent">Current password</label>
          <input id="passwordCurrent" name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required />
          <label htmlFor="passwordNew">New password</label>
          <input id="passwordNew" name="newPassword" type="password" autoComplete="new-password" minLength={6} maxLength={128} required />
          <label htmlFor="passwordConfirm">Confirm new password</label>
          <input id="passwordConfirm" name="confirmPassword" type="password" autoComplete="new-password" minLength={6} maxLength={128} required />
          <p className={`form-message${formNotice?.error ? " error" : ""}`} role="status" aria-live="polite">{formNotice?.text ?? ""}</p>
          <div className="dialog-actions">
            <button className="btn btn-secondary" type="button" onClick={() => setDialog(null)}>Cancel</button>
            <button className="btn btn-primary" type="submit" disabled={submitting}>{submitting ? "Updating..." : "Update password"}</button>
          </div>
        </form>
      </AppDialog>

      <AppDialog id="deleteAccountDialog" className="delete-dialog" open={dialog === "delete"} onClose={() => setDialog(null)}>
        <form ref={deleteFormRef} className="dialog-form" onSubmit={handleDeleteAccount}>
          <div className="dialog-heading">
            <div><p className="eyebrow danger-eyebrow">PERMANENT ACTION</p><h2>Delete account?</h2></div>
            <button className="dialog-close" type="button" onClick={() => setDialog(null)} aria-label="Close dialog">×</button>
          </div>
          <p className="dialog-description">This permanently deletes your account and cannot be undone. Confirm with your current password.</p>
          <label htmlFor="deletePassword">Current password</label>
          <input id="deletePassword" name="password" type="password" autoComplete="current-password" maxLength={128} required />
          <label className="confirmation-check">
            <input id="deleteConfirmation" type="checkbox" required />
            <span>I understand this will permanently delete my account.</span>
          </label>
          <p className={`form-message${formNotice?.error ? " error" : ""}`} role="status" aria-live="polite">{formNotice?.text ?? ""}</p>
          <div className="dialog-actions">
            <button className="btn btn-secondary" type="button" onClick={() => setDialog(null)}>Keep account</button>
            <button className="btn btn-danger" type="submit" disabled={submitting}>{submitting ? "Deleting..." : "Delete account"}</button>
          </div>
        </form>
      </AppDialog>
    </>
  );
}
