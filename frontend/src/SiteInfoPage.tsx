import { useEffect, useState } from "react";
import type { SiteContent } from "../../shared/types";
import { requestApi } from "./api";
import RoutezyLogo from "./components/RoutezyLogo";
import SiteFooter from "./components/SiteFooter";

interface SiteInfoPageProps {
  page: "about" | "contact";
}

function ContactDetail({
  label,
  value,
  href,
}: {
  label: string;
  value: string;
  href?: string;
}) {
  return (
    <article className="site-contact-card">
      <p>{label}</p>
      {value ? (
        href ? <a href={href}>{value}</a> : <strong>{value}</strong>
      ) : (
        <span className="site-contact-unset">Not provided yet</span>
      )}
    </article>
  );
}

export default function SiteInfoPage({ page }: SiteInfoPageProps) {
  const [siteContent, setSiteContent] = useState<SiteContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadSiteContent() {
      try {
        const { response, data } = await requestApi("/api/site-content");
        if (!response.ok || !data.siteContent) {
          if (active) setError(data.message || "Site information could not be loaded.");
          return;
        }
        if (active) setSiteContent(data.siteContent);
      } catch {
        if (active) setError("Cannot reach the server. Please try again later.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadSiteContent();
    return () => {
      active = false;
    };
  }, []);

  const isAbout = page === "about";
  const phoneHref = siteContent?.contactPhone.replace(/[^\d+]/g, "");

  return (
    <div className="site-info-page">
      <header className="site-info-header">
        <a href="/" aria-label="Routezy home">
          <RoutezyLogo />
        </a>
        <nav aria-label="Main navigation">
          <a href="/about" aria-current={isAbout ? "page" : undefined}>About us</a>
          <a href="/contact" aria-current={!isAbout ? "page" : undefined}>Contact us</a>
          <a className="return-home-link" href="/">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
              <path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7" />
            </svg>
            <span>Return to home</span>
          </a>
        </nav>
      </header>

      <main className="site-info-main">
        <section className="site-info-hero">
          <p className="eyebrow">ROUTEZY · MODERN, SMART TRAVELING</p>
          <h1>{isAbout ? siteContent?.aboutTitle ?? "About Routezy" : "Contact us"}</h1>
          <p className="site-info-intro">
            {isAbout
              ? siteContent?.aboutIntro ?? "Plan your next bus journey with Routezy."
              : siteContent?.contactMessage ?? "Our support team is here to help."}
          </p>
        </section>

        {loading ? (
          <p className="site-info-status" role="status">Loading information...</p>
        ) : error ? (
          <p className="site-info-status is-error" role="alert">{error}</p>
        ) : siteContent && isAbout ? (
          <div className="site-about-content">
            <section className="surface site-info-card">
              <h2>Travel with more confidence</h2>
              <p>{siteContent.aboutDescription}</p>
            </section>
            <section className="surface site-info-card">
              <h2>How to use Routezy</h2>
              <ol className="site-how-to-list">
                {siteContent.howToUse.map((step, index) => (
                  <li key={`${index}-${step}`}>
                    <span>{index + 1}</span>
                    <p>{step}</p>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        ) : siteContent ? (
          <div className="site-contact-content">
            <ContactDetail
              label="Phone"
              value={siteContent.contactPhone}
              href={phoneHref ? `tel:${phoneHref}` : undefined}
            />
            <ContactDetail
              label="Email"
              value={siteContent.contactEmail}
              href={siteContent.contactEmail ? `mailto:${siteContent.contactEmail}` : undefined}
            />
            <ContactDetail label="Office address" value={siteContent.contactAddress} />
            <ContactDetail label="Support hours" value={siteContent.contactHours} />
          </div>
        ) : null}
      </main>

      <SiteFooter />
    </div>
  );
}
