import RoutezyLogo from "./RoutezyLogo";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <a href="/" aria-label="Routezy home">
            <RoutezyLogo compact />
          </a>
          <p>Modern, smart traveling.</p>
        </div>
        <nav className="site-footer-links" aria-label="Company information">
          <a href="/about">About us</a>
          <a href="/contact">Contact us</a>
        </nav>
      </div>
    </footer>
  );
}
