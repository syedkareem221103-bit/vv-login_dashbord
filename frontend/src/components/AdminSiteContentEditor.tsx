import { useEffect, useState, type FormEvent } from "react";
import type { SiteContent } from "../../../shared/types";
import { requestApi } from "../api";

type EditableSiteContentField = Exclude<keyof SiteContent, "howToUse">;

export default function AdminSiteContentEditor({ csrfToken }: { csrfToken: string }) {
  const [siteContent, setSiteContent] = useState<SiteContent | null>(null);
  const [howToUseText, setHowToUseText] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadSiteContent() {
      try {
        const { response, data } = await requestApi("/api/site-content");
        if (!response.ok || !data.siteContent) {
          if (active) {
            setNotice(data.message || "About and Contact content could not be loaded.");
            setNoticeError(true);
          }
          return;
        }
        if (active) {
          setSiteContent(data.siteContent);
          setHowToUseText(data.siteContent.howToUse.join("\n"));
          setNotice("");
          setNoticeError(false);
        }
      } catch {
        if (active) {
          setNotice("Cannot reach the server while loading About and Contact content.");
          setNoticeError(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadSiteContent();
    return () => {
      active = false;
    };
  }, []);

  function updateField(field: EditableSiteContentField, value: string) {
    setSiteContent((current) => current ? { ...current, [field]: value } : current);
  }

  async function saveSiteContent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!siteContent) return;

    setSubmitting(true);
    setNotice("");
    const updatedContent = {
      ...siteContent,
      howToUse: howToUseText.split(/\r?\n/).map((step) => step.trim()).filter(Boolean),
    };

    try {
      const { response, data } = await requestApi(
        "/api/admin/site-content",
        "PATCH",
        updatedContent,
        csrfToken
      );
      if (!response.ok || !data.siteContent) {
        setNotice(data.message || "About and Contact content could not be saved.");
        setNoticeError(true);
        return;
      }
      setSiteContent(data.siteContent);
      setHowToUseText(data.siteContent.howToUse.join("\n"));
      setNotice(data.message);
      setNoticeError(false);
    } catch {
      setNotice("Cannot reach the server. About and Contact content was not saved.");
      setNoticeError(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <article className="surface admin-site-content-editor">
      <div className="section-heading">
        <div>
          <p className="eyebrow">PUBLIC PAGES</p>
          <h3>Edit About & Contact</h3>
        </div>
      </div>

      {notice && (
        <p className={`passenger-notice${noticeError ? " is-error" : ""}`} role="status">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="dashboard-message" role="status">Loading public page content...</p>
      ) : siteContent ? (
        <form className="admin-site-content-form" onSubmit={(event) => void saveSiteContent(event)}>
          <h4>About us</h4>
          <div className="admin-form-grid">
            <label className="workspace-field">Page title
              <input value={siteContent.aboutTitle} onChange={(event) => updateField("aboutTitle", event.target.value)} maxLength={80} required />
            </label>
            <label className="workspace-field">Introduction
              <input value={siteContent.aboutIntro} onChange={(event) => updateField("aboutIntro", event.target.value)} maxLength={200} required />
            </label>
            <label className="workspace-field admin-field-full">About Routezy
              <textarea value={siteContent.aboutDescription} onChange={(event) => updateField("aboutDescription", event.target.value)} maxLength={1200} rows={4} required />
            </label>
            <label className="workspace-field admin-field-full">How to use this website (one step per line)
              <textarea value={howToUseText} onChange={(event) => setHowToUseText(event.target.value)} rows={5} required />
            </label>
          </div>

          <h4>Contact us</h4>
          <div className="admin-form-grid">
            <label className="workspace-field">Phone number
              <input type="tel" value={siteContent.contactPhone} onChange={(event) => updateField("contactPhone", event.target.value)} maxLength={40} placeholder="Add your support phone number" />
            </label>
            <label className="workspace-field">Email address
              <input type="email" value={siteContent.contactEmail} onChange={(event) => updateField("contactEmail", event.target.value)} maxLength={254} placeholder="Add your support email" />
            </label>
            <label className="workspace-field">Office address
              <input value={siteContent.contactAddress} onChange={(event) => updateField("contactAddress", event.target.value)} maxLength={250} placeholder="Add your office address" />
            </label>
            <label className="workspace-field">Support hours
              <input value={siteContent.contactHours} onChange={(event) => updateField("contactHours", event.target.value)} maxLength={120} placeholder="e.g. Monday–Saturday, 9 AM–6 PM" />
            </label>
            <label className="workspace-field admin-field-full">Contact introduction
              <textarea value={siteContent.contactMessage} onChange={(event) => updateField("contactMessage", event.target.value)} maxLength={240} rows={2} required />
            </label>
          </div>

          <div className="admin-site-content-actions">
            <p className="admin-form-hint">Changes appear on the public About and Contact pages after saving.</p>
            <button className="btn btn-primary" type="submit" disabled={submitting}>
              {submitting ? "Saving..." : "Save public content"}
            </button>
          </div>
        </form>
      ) : null}
    </article>
  );
}
