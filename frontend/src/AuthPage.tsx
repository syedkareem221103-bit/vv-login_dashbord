import { useState, type FormEvent } from "react";
import type { AdminSignupBody, LoginBody, SignupBody } from "../../shared/types";
import { requestApi } from "./api";
import RoutezyLogo from "./components/RoutezyLogo";
import SiteFooter from "./components/SiteFooter";

type Portal = "passenger" | "admin";
type AuthTab = "login" | "signup";

interface Notice {
  text: string;
  success: boolean;
}

export default function AuthPage() {
  const [portal, setPortal] = useState<Portal>("passenger");
  const [activeTab, setActiveTab] = useState<AuthTab>("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const accountDetails = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      phoneNumber: String(formData.get("phoneNumber") ?? ""),
      smsConsent: formData.get("smsConsent") === "on",
      password: String(formData.get("password") ?? ""),
    };
    const body: SignupBody | AdminSignupBody =
      portal === "admin"
        ? {
            ...accountDetails,
            accessCode: String(formData.get("accessCode") ?? ""),
          }
        : accountDetails;

    setSubmitting(true);
    setNotice(null);
    try {
      const endpoint = portal === "admin" ? "/api/admin/signup" : "/api/signup";
      const { response, data } = await requestApi(endpoint, "POST", body);
      if (response.ok) {
        form.reset();
        setLoginEmail(accountDetails.email);
        setActiveTab("login");
        setNotice({
          text: portal === "admin"
            ? "Admin account created. Sign in through the Admin portal."
            : "Account created. Please sign in to book your trip.",
          success: true,
        });
      } else {
        setNotice({ text: data.message, success: false });
      }
    } catch {
      setNotice({ text: "Cannot reach the server. Your account was not created.", success: false });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const body: LoginBody = {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      portal,
    };

    setSubmitting(true);
    setNotice(null);
    try {
      const { response, data } = await requestApi("/api/login", "POST", body);
      if (response.ok && data.user && data.csrfToken) {
        window.location.assign(portal === "admin" ? "/dashboard?view=admin" : "/dashboard");
        return;
      }
      setNotice({
        text: response.ok ? "Login response was incomplete. Please try again." : data.message,
        success: false,
      });
    } catch {
      setNotice({ text: "Cannot reach the server. Is it running?", success: false });
    } finally {
      setSubmitting(false);
    }
  }

  function selectPortal(nextPortal: Portal) {
    setPortal(nextPortal);
    setNotice(null);
  }

  function selectTab(tab: AuthTab) {
    setActiveTab(tab);
    setNotice(null);
  }

  const portalLabel = portal === "admin" ? "Admin" : "Passenger";

  return (
    <>
      <nav className="auth-nav" aria-label="Main navigation">
        <a className="auth-home-link" href="/" aria-label="Routezy home">
          <RoutezyLogo />
        </a>
        <div className="auth-nav-actions">
          <a className="site-nav-link auth-info-nav-link" href="/about">
            About us
          </a>
          <a className="site-nav-link auth-info-nav-link" href="/contact">
            Contact us
          </a>
          <a className="auth-nav-link" href="/dashboard">
            Dashboard
          </a>
          <a className="return-home-link" href="/">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
              <path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7" />
            </svg>
            <span>Return to home</span>
          </a>
        </div>
      </nav>

      <main className="auth-main">
        <section className="auth-intro" aria-labelledby="authTitle">
          <span className="auth-kicker">
            <span className="auth-kicker-dot" /> BUS TICKETS • LIVE TRIP UPDATES
          </span>
          <h1 id="authTitle">Modern, Smart Traveling</h1>
          <p className="auth-intro-brand">Your next journey starts with Routezy.</p>
          <p>
            Reserve your seat in moments, keep a QR ticket on your phone, and watch your bus move
            along its route in real time.
          </p>
          <div className="auth-features" aria-label="Travel features">
            <div className="auth-feature">
              <span className="auth-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="m5 12 4 4L19 6" />
                  <circle cx="12" cy="12" r="9" />
                </svg>
              </span>
              <span>
                <strong>Instant seat booking</strong>
                <small>Choose available seats before they’re gone.</small>
              </span>
            </div>
            <div className="auth-feature">
              <span className="auth-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <rect x="4" y="4" width="6" height="6" />
                  <rect x="14" y="4" width="6" height="6" />
                  <rect x="4" y="14" width="6" height="6" />
                  <path d="M14 14h2v2h-2zm4 0h2v6h-2zm-4 4h2v2h-2z" />
                </svg>
              </span>
              <span>
                <strong>QR digital tickets</strong>
                <small>Keep your boarding pass ready on your phone.</small>
              </span>
            </div>
            <div className="auth-feature">
              <span className="auth-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
                  <circle cx="12" cy="10" r="2.5" />
                </svg>
              </span>
              <span>
                <strong>Live bus tracking</strong>
                <small>Follow your bus on the route map.</small>
              </span>
            </div>
            <div className="auth-feature">
              <span className="auth-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                  <path d="M10 21h4" />
                </svg>
              </span>
              <span>
                <strong>Stop arrival alerts</strong>
                <small>Get notified as your stop gets closer.</small>
              </span>
            </div>
          </div>
        </section>

        <section className="auth-card" aria-label={`${portalLabel} account access`}>
          <header className="auth-card-heading">
            <RoutezyLogo className="auth-card-logo" />
            <p className="eyebrow">{portal === "admin" ? "ADMIN PORTAL" : "ROUTEZY TRAVEL"}</p>
            <h2>{portalLabel} {activeTab === "login" ? "sign in" : "sign up"}</h2>
            <p>
              {portal === "admin"
                ? "Authorized administrators only."
                : "Find a route and get ready for your next trip."}
            </p>
          </header>

          <div className="auth-portal-switch" role="group" aria-label="Choose a portal">
            <button
              className="auth-portal-button"
              type="button"
              aria-pressed={portal === "passenger"}
              onClick={() => selectPortal("passenger")}
            >
              Passenger
            </button>
            <button
              className="auth-portal-button"
              type="button"
              aria-pressed={portal === "admin"}
              onClick={() => selectPortal("admin")}
            >
              Admin
            </button>
          </div>

          <div className="auth-tabs" role="tablist" aria-label={`${portalLabel} access options`}>
            <button
              id="loginTab"
              className={`auth-tab${activeTab === "login" ? " active" : ""}`}
              type="button"
              role="tab"
              aria-controls="loginForm"
              aria-selected={activeTab === "login"}
              onClick={() => selectTab("login")}
            >
              Sign in
            </button>
            <button
              id="signupTab"
              className={`auth-tab${activeTab === "signup" ? " active" : ""}`}
              type="button"
              role="tab"
              aria-controls="signupForm"
              aria-selected={activeTab === "signup"}
              onClick={() => selectTab("signup")}
            >
              Sign up
            </button>
          </div>

          {activeTab === "login" ? (
            <form
              key={`${portal}-login`}
              id="loginForm"
              className="auth-form"
              role="tabpanel"
              aria-labelledby="loginTab"
              onSubmit={handleLogin}
            >
              <label htmlFor="loginEmail">Email address</label>
              <input
                type="email"
                id="loginEmail"
                name="email"
                placeholder="you@example.com"
                autoComplete="email"
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.currentTarget.value)}
                required
              />
              <label htmlFor="loginPassword">Password</label>
              <input
                type="password"
                id="loginPassword"
                name="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
              <button type="submit" className="btn auth-submit" disabled={submitting}>
                {submitting ? "Signing in..." : `Sign in as ${portalLabel.toLowerCase()}`}
              </button>
            </form>
          ) : (
            <form
              key={`${portal}-signup`}
              id="signupForm"
              className="auth-form"
              role="tabpanel"
              aria-labelledby="signupTab"
              onSubmit={handleSignup}
            >
              <label htmlFor="signupName">Full name</label>
              <input
                type="text"
                id="signupName"
                name="name"
                placeholder="Your name"
                autoComplete="name"
                maxLength={80}
                required
              />
              <label htmlFor="signupEmail">Email address</label>
              <input
                type="email"
                id="signupEmail"
                name="email"
                placeholder="you@example.com"
                autoComplete="email"
                maxLength={254}
                required
              />
              <label htmlFor="signupPhoneNumber">Phone number</label>
              <input
                type="tel"
                id="signupPhoneNumber"
                name="phoneNumber"
                placeholder="+91 98765 43210"
                autoComplete="tel"
                inputMode="tel"
                title="Use international format, e.g. +91 98765 43210"
                maxLength={24}
                required
              />
              <label className="auth-sms-consent">
                <input type="checkbox" name="smsConsent" />
                <span>
                  Send me booking confirmations and trip updates by SMS. Message and data rates may apply.
                </span>
              </label>
              {portal === "admin" && (
                <>
                  <label htmlFor="adminAccessCode">Admin invite code</label>
                  <input
                    type="password"
                    id="adminAccessCode"
                    name="accessCode"
                    placeholder="Enter your admin invite code"
                    autoComplete="off"
                    maxLength={256}
                    required
                  />
                </>
              )}
              <label htmlFor="signupPassword">Password</label>
              <input
                type="password"
                id="signupPassword"
                name="password"
                placeholder="At least 6 characters"
                autoComplete="new-password"
                minLength={6}
                maxLength={128}
                required
              />
              <button type="submit" className="btn auth-submit" disabled={submitting}>
                {submitting ? "Creating account..." : `Create ${portalLabel.toLowerCase()} account`}
              </button>
            </form>
          )}

          <p
            className={`auth-message${notice ? (notice.success ? " success" : " error") : ""}`}
            role="status"
            aria-live="polite"
          >
            {notice?.text ?? ""}
          </p>
          <p className="auth-security-note">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="10" width="16" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 1 1 8 0v3" />
            </svg>
            Secure sign-in protects your account and travel details.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
