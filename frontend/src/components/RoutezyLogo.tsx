import routezyMark from "../assets/routezy-mark.png";

interface RoutezyLogoProps {
  className?: string;
  compact?: boolean;
}

export default function RoutezyLogo({
  className = "",
  compact = false,
}: RoutezyLogoProps) {
  const classes = ["routezy-logo", compact ? "is-compact" : "", className].filter(Boolean).join(" ");

  return (
    <span className={classes} role="img" aria-label="Routezy — Modern, Smart Traveling">
      <img className="routezy-logo-mark" src={routezyMark} alt="" aria-hidden="true" />
      <span className="routezy-logo-copy">
        <strong>Route<span>zy</span></strong>
        {!compact && (
          <small>Modern, Smart Traveling</small>
        )}
      </span>
    </span>
  );
}
