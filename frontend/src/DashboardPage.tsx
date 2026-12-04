import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type {
  ActivityItem,
  NotificationItem,
  PublicUser,
  UpdateAccountBody,
} from "../../shared/types";
import { requestApi } from "./api";
import syedWedLogo from "./images/syed-web-logo.png";

type DialogName = "profile" | "password" | "delete" | null;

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

export default function DashboardPage() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [csrfToken, setCsrfToken] = useState("");
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<DialogName>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [dashboardNotice, setDashboardNotice] = useState<Notice | null>(null);
  const [formNotice, setFormNotice] = useState<Notice | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [markingNotification, setMarkingNotification] = useState<string | null>(null);
  const profileNavRef = useRef<HTMLDivElement>(null);
  const navContainerRef = useRef<HTMLDivElement>(null);
  const passwordFormRef = useRef<HTMLFormElement>(null);
  const deleteFormRef = useRef<HTMLFormElement>(null);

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
    function closeProfileMenu(event: MouseEvent) {
      if (event.target instanceof Node) {
        if (!profileNavRef.current?.contains(event.target)) setProfileMenuOpen(false);
        if (!navContainerRef.current?.contains(event.target)) setNavOpen(false);
      }
    }
    function closeMenusOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setProfileMenuOpen(false);
        setNavOpen(false);
      }
    }
    document.addEventListener("click", closeProfileMenu);
    document.addEventListener("keydown", closeMenusOnEscape);
    return () => {
      document.removeEventListener("click", closeProfileMenu);
      document.removeEventListener("keydown", closeMenusOnEscape);
    };
  }, []);

  useEffect(() => {
    if (profileMenuOpen) {
      profileNavRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    }
  }, [profileMenuOpen]);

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
    setProfileMenuOpen(false);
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
      dept: String(formData.get("dept") ?? ""),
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
    setProfileMenuOpen(false);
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

  const department = user.dept || "Not set";
  const noticeClass = dashboardNotice?.error ? "dashboard-message error" : "dashboard-message";

  return (
    <>
      <nav className="site-nav" aria-label="Main navigation">
        <div className="nav-inner" ref={navContainerRef}>
          <a href="/" className="navbar-brand" aria-label="SYED_WED home">
            <img src={syedWedLogo} alt="SYED_WED" />
          </a>
          <div id="primaryNav" className={`nav-links${navOpen ? " is-open" : ""}`}>
            <a href="/">Home</a>
            <a href="/dashboard" className="active" aria-current="page">
              Dashboard
            </a>
          </div>
          <div className="nav-actions">
            <span className="nav-welcome">
              Welcome, <strong id="navUserName">{user.name}</strong>
            </span>
            <div className="profile-nav-item" ref={profileNavRef}>
              <button
                id="profileMenuBtn"
                className="profile-menu-btn"
                type="button"
                aria-label="Open account menu"
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                aria-controls="profileMenu"
                onClick={() => setProfileMenuOpen((isOpen) => !isOpen)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="8" r="3.5" />
                  <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
                </svg>
              </button>
              <div
                id="profileMenu"
                className={`profile-menu${profileMenuOpen ? "" : " hidden"}`}
                role="menu"
                aria-label="Account menu"
              >
                <div className="profile-menu-summary" role="presentation">
                  <p><span>Username</span><strong>{user.name}</strong></p>
                  <p><span>Email</span><strong>{user.email}</strong></p>
                  <p><span>Department</span><strong>{department}</strong></p>
                  <p><span>Account ID</span><strong>{user.id}</strong></p>
                </div>
                <button className="profile-menu-item" type="button" role="menuitem" onClick={() => openDialog("profile")}>
                  Edit profile
                </button>
                <button className="profile-menu-item" type="button" role="menuitem" onClick={() => openDialog("password")}>
                  Change password
                </button>
                <button className="profile-menu-item" type="button" role="menuitem" onClick={handleLogout}>
                  Log out
                </button>
              </div>
            </div>
            <button
              id="navToggle"
              className="nav-toggle"
              type="button"
              aria-label={navOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={navOpen}
              aria-controls="primaryNav"
              onClick={() => setNavOpen((isOpen) => !isOpen)}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
          </div>
        </div>
      </nav>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <p className="eyebrow">PERSONAL WORKSPACE</p>
            <h1>Welcome back, <span id="welcomeUserName">{user.name}</span></h1>
            <p className="dashboard-subtitle">A clear view of your account and its settings.</p>
          </div>
          <div className="header-status" aria-label="Account is active">
            <span className="status-dot" />
            Active account
          </div>
        </header>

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
              <p className="overview-label">Department</p>
              <p id="overviewDept" className="overview-value">{department}</p>
              <p className="overview-note">Your account department</p>
            </div>
          </article>
        </section>

        <section className="dashboard-grid" aria-label="Account management and quick actions">
          <article className="surface account-card">
            <div className="section-heading">
              <div><p className="eyebrow">YOUR ACCOUNT</p><h2>Account management</h2></div>
              <span className="section-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
              </span>
            </div>
            <dl className="account-details">
              <div><dt>Username</dt><dd id="accountName">{user.name}</dd></div>
              <div><dt>Email</dt><dd id="accountEmail">{user.email}</dd></div>
              <div><dt>Department</dt><dd id="accountDept">{department}</dd></div>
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

        <p className={noticeClass} role="status" aria-live="polite">{dashboardNotice?.text ?? ""}</p>
      </main>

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
          <label htmlFor="editDept">Department</label>
          <input id="editDept" name="dept" type="text" maxLength={80} defaultValue={user.dept} required />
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
