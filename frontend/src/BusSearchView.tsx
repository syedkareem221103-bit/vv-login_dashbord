import { useEffect, useState, type FormEvent } from "react";
import type { RouteSearchResult } from "../../shared/types";
import { requestApi } from "./api";
import SeatSelectionModal from "./SeatSelectionModal";

interface BusSearchViewProps {
  csrfToken: string;
  passengerName: string;
  onBookingComplete: () => void;
  initialSearch?: {
    from: string;
    to: string;
    travelDate: string;
  } | null;
}

function tomorrowDate(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export default function BusSearchView({
  csrfToken,
  passengerName,
  onBookingComplete,
  initialSearch,
}: BusSearchViewProps) {
  const [from, setFrom] = useState(initialSearch?.from ?? "");
  const [to, setTo] = useState(initialSearch?.to ?? "");
  const [travelDate, setTravelDate] = useState(initialSearch?.travelDate ?? tomorrowDate);
  const [routes, setRoutes] = useState<RouteSearchResult[]>([]);
  const [selectedRoute, setSelectedRoute] = useState<RouteSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);
  const [searchPerformed, setSearchPerformed] = useState(false);

  async function searchRoutes(origin = from, destination = to, date = travelDate) {
    if (!origin.trim() || !destination.trim() || !date) {
      setNotice("Enter both cities and choose your travel date.");
      setError(true);
      return;
    }
    setLoading(true);
    setNotice("");
    setError(false);
    setSearchPerformed(true);
    try {
      const query = new URLSearchParams({ from: origin.trim(), to: destination.trim(), date });
      const { response, data } = await requestApi(`/api/routes/search?${query.toString()}`);
      if (!response.ok) {
        setNotice(data.message || "Routes could not be loaded.");
        setError(true);
        return;
      }
      setFrom(origin);
      setTo(destination);
      setTravelDate(date);
      setRoutes(data.routes ?? []);
      setSelectedRoute((current) =>
        current ? data.routes?.find((route) => route.id === current.id) ?? current : null
      );
      if (!data.routes?.length) setNotice("No matching buses found. Try one of the sample routes below.");
    } catch {
      setNotice("Cannot reach the server. Please try again.");
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void searchRoutes();
  }

  async function refreshAvailability() {
    await searchRoutes();
  }

  useEffect(() => {
    if (!initialSearch?.from.trim() || !initialSearch.to.trim() || !initialSearch.travelDate) return;
    void searchRoutes(initialSearch.from, initialSearch.to, initialSearch.travelDate);
  }, [initialSearch?.from, initialSearch?.to, initialSearch?.travelDate]);

  return (
    <section className="passenger-view" aria-labelledby="bus-search-heading">
      <div className="passenger-view-heading">
        <div>
          <p className="eyebrow">FIND YOUR RIDE</p>
          <h2 id="bus-search-heading">Book your ticket</h2>
          <p>Choose your route and travel date to see live seat availability.</p>
        </div>
      </div>

      <form className="bus-search-form surface" onSubmit={handleSubmit}>
        <label>
          From
          <input value={from} onChange={(event) => setFrom(event.target.value)} placeholder="Departure city" required />
        </label>
        <label>
          To
          <input value={to} onChange={(event) => setTo(event.target.value)} placeholder="Destination city" required />
        </label>
        <label>
          Date
          <input
            type="date"
            min={new Date().toLocaleDateString("en-CA")}
            value={travelDate}
            onChange={(event) => setTravelDate(event.target.value)}
            required
          />
        </label>
        <button className="btn btn-primary" type="submit" disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      <div className="sample-routes" aria-label="Sample routes">
        <span>Try a sample:</span>
        <button type="button" onClick={() => void searchRoutes("Bengaluru", "Mysuru")}>Bengaluru → Mysuru</button>
        <button type="button" onClick={() => void searchRoutes("Mysuru", "Bengaluru")}>Mysuru → Bengaluru</button>
      </div>

      {notice && <p className={`passenger-notice${error ? " is-error" : ""}`} role="status">{notice}</p>}

      {routes.length > 0 && (
        <div className="bus-results" aria-live="polite">
          {routes.map((route) => (
            <article className="surface bus-result-card" key={route.id}>
              <div className="bus-result-topline">
                <div>
                  <p className="eyebrow">{route.bus.operatorName}</p>
                  <h3>{route.origin} <span aria-hidden="true">→</span> {route.destination}</h3>
                  <p className="bus-result-type">{route.bus.busNumber} · {route.bus.busType.replaceAll("-", " ")}</p>
                </div>
                <div className="bus-fare">{formatCurrency(route.baseFare)}<small> per seat</small></div>
              </div>
              <div className="bus-times">
                <div><strong>{route.departureTime}</strong><span>{route.origin}</span></div>
                <div className="bus-duration-line" aria-hidden="true"><span /></div>
                <div><strong>{route.arrivalTime}</strong><span>{route.destination}</span></div>
              </div>
              <ol className="route-stops">
                {route.stops.map((stop) => (
                  <li key={`${route.id}-${stop.name}`}>
                    <span>{stop.name}</span>
                    <small>{stop.offsetMinutes === 0 ? "Departure" : `+${stop.offsetMinutes} min`}</small>
                  </li>
                ))}
              </ol>
              <div className="bus-result-footer">
                <span className={route.availableSeats ? "seats-available" : "seats-sold-out"}>
                  {route.availableSeats} of {route.bus.totalSeats} seats available
                </span>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={!route.availableSeats}
                  onClick={() => setSelectedRoute(route)}
                >
                  {route.availableSeats ? "Choose seats" : "Sold out"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {searchPerformed && !loading && routes.length === 0 && !notice && (
        <div className="surface passenger-empty">
          <h3>No matching buses</h3>
          <p>Try a sample route or adjust your search.</p>
        </div>
      )}

      {selectedRoute && (
        <SeatSelectionModal
          route={selectedRoute}
          csrfToken={csrfToken}
          passengerName={passengerName}
          onClose={() => setSelectedRoute(null)}
          onBooked={() => {
            setSelectedRoute(null);
            onBookingComplete();
          }}
          onConflict={refreshAvailability}
        />
      )}
    </section>
  );
}
