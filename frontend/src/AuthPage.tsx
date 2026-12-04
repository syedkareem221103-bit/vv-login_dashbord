import { useState, type FormEvent } from "react";
import type { LoginBody, SignupBody } from "../../shared/types";
import { requestApi } from "./api";

interface Notice {
  text: string;
  success: boolean;
}

export default function AuthPage() {
  const [activeTab, setActiveTab] = useState<"login" | "signup">("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const body: SignupBody = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      dept: String(formData.get("dept") ?? ""),
      password: String(formData.get("password") ?? ""),
    };

    setSubmitting(true);
    setNotice(null);
    try {
      const { response, data } = await requestApi("/api/signup", "POST", body);
      setNotice({ text: data.message, success: response.ok });
      if (response.ok) {
        form.reset();
        setLoginEmail(body.email);
        setActiveTab("login");
        setNotice({ text: "Account created. Please log in.", success: true });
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
      dept: String(formData.get("dept") ?? ""),
      password: String(formData.get("password") ?? ""),
    };

    setSubmitting(true);
    setNotice(null);
    try {
      const { response, data } = await requestApi("/api/login", "POST", body);
      if (response.ok && data.user && data.csrfToken) {
        window.location.assign("/dashboard");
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

  function selectTab(tab: "login" | "signup") {
    setActiveTab(tab);
    setNotice(null);
  }

  return (
    <>
      <nav className="auth-nav" aria-label="Main navigation">
        <a className="navbar-brand" href="/">
            <svg
              width="190"
              height="55"
              viewBox="0 0 300 80"
              xmlns="http://www.w3.org/2000/svg"
            >
                <rect x="2" y="5" width="65" height="65" rx="16" fill="#102A43" />
                <path
                  d="M48 23 C42 15 19 17 18 30 C17 42 49 38 49 51 C49 65 23 65 15 55"
                  fill="none"
                  stroke="#35D0C5"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                <text x="80" y="48" fontSize="36" fontWeight="800" fill="#102A43">
                  SYED_
                </text>
                <text x="190" y="48" fontSize="36" fontWeight="800" fill="#16B8B0">
                  WED
                </text>
                <text
                  x="82"
                  y="65"
                  fontSize="10"
                  letterSpacing="3"
                  fill="#64748B"
                >
                  LEARN • CONNECT • GROW
                </text>
              </svg>
            </a>
          <a className="auth-nav-link" href="/dashboard">
            Dashboard
          </a>
      </nav>

      <main className="auth-main">
        <section className="auth-intro" aria-labelledby="authTitle">
          <span className="auth-kicker">
            <span className="auth-kicker-dot" /> YOUR PERSONAL WORKSPACE
          </span>
          <h1 id="authTitle">A simpler way to manage your account.</h1>
          <p>Sign in to see your profile, manage account security, and stay up to date.</p>
          <div className="auth-feature">
            <span className="auth-feature-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="m5 12 4 4L19 6" />
                <circle cx="12" cy="12" r="9" />
              </svg>
            </span>
            <span>
              <strong>One secure place</strong>
              <small>Your profile and account settings, together.</small>
            </span>
          </div>
        </section>

        <section className="auth-card" aria-label="Account access">
          <header className="auth-card-heading">
            <span className="auth-card-mark" aria-hidden="true">
              S
            </span>
            <p className="eyebrow">WELCOME TO SYED_WED</p>
            <h2>{activeTab === "login" ? "Sign in to your account" : "Create your account"}</h2>
            <p>
              {activeTab === "login"
                ? "New here? Create an account in a few steps."
                : "Enter your details to get started."}
            </p>
          </header>

          <div className="auth-tabs" role="tablist" aria-label="Account access options">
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
              Create account
            </button>
          </div>

          {activeTab === "login" ? (
            <form key="login" id="loginForm" className="auth-form" role="tabpanel" aria-labelledby="loginTab" onSubmit={handleLogin}>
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
              <label htmlFor="loginDept">Department</label>
              <input
                type="text"
                id="loginDept"
                name="dept"
                placeholder="Your department"
                autoComplete="organization-title"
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
                {submitting ? "Signing in..." : "Sign in"}
              </button>
            </form>
          ) : (
            <form key="signup" id="signupForm" className="auth-form" role="tabpanel" aria-labelledby="signupTab" onSubmit={handleSignup}>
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
              <label htmlFor="signupDept">Department</label>
              <input
                type="text"
                id="signupDept"
                name="dept"
                placeholder="Your department"
                maxLength={80}
                required
              />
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
                {submitting ? "Creating account..." : "Create account"}
              </button>
            </form>
          )}

          <p className={`auth-message${notice ? (notice.success ? " success" : " error") : ""}`} role="status" aria-live="polite">
            {notice?.text ?? ""}
          </p>
          <p className="auth-security-note">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="10" width="16" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 1 1 8 0v3" />
            </svg>
            Your account is protected with secure sign-in.
          </p>
        </section>
      </main>
    </>
  );
}
