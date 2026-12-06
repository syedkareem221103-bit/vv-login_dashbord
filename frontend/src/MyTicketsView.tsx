import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type {
  AccessibilityNeed,
  MyBooking,
  PassengerGender,
  TicketRoute,
} from "../../shared/types";
import { requestApi } from "./api";

interface MyTicketsViewProps {
  refreshKey: number;
  onTrack: (trip: { routeId: string; travelDate: string; route: TicketRoute }) => void;
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(date);
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

function statusLabel(status: MyBooking["bookingStatus"]): string {
  return status.replaceAll("_", " ");
}

const genderLabels: Record<PassengerGender, string> = {
  woman: "Woman",
  man: "Man",
  non_binary: "Non-binary",
  other: "Other",
  prefer_not_to_say: "Prefer not to say",
};

const accessibilityLabels: Record<AccessibilityNeed, string> = {
  wheelchair_access: "Wheelchair access",
  boarding_assistance: "Boarding assistance",
  mobility_assistance: "Mobility assistance",
  visual_assistance: "Visual assistance",
  hearing_assistance: "Hearing assistance",
  other: "Other assistance",
};

export default function MyTicketsView({ refreshKey, onTrack }: MyTicketsViewProps) {
  const [bookings, setBookings] = useState<MyBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadBookings() {
      setLoading(true);
      setNotice("");
      try {
        const { response, data } = await requestApi("/api/bookings/my");
        if (!active) return;
        if (!response.ok) {
          setNotice(data.message || "Your tickets could not be loaded.");
          setError(true);
          return;
        }
        setBookings(data.bookings ?? []);
        setError(false);
      } catch {
        if (active) {
          setNotice("Cannot reach the server. Please try again.");
          setError(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadBookings();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  return (
    <section className="passenger-view" aria-labelledby="my-tickets-heading">
      <div className="passenger-view-heading">
        <div>
          <p className="eyebrow">YOUR JOURNEYS</p>
          <h2 id="my-tickets-heading">My tickets</h2>
          <p>Your booking details and scannable boarding codes.</p>
        </div>
      </div>

      {notice && <p className={`passenger-notice${error ? " is-error" : ""}`} role="status">{notice}</p>}
      {loading ? (
        <div className="surface passenger-empty"><p>Loading your tickets...</p></div>
      ) : bookings.length ? (
        <div className="ticket-list">
          {bookings.map((booking) => (
            <article className="surface ticket-card" key={booking.id}>
              <div className="ticket-information">
                <div className="ticket-heading">
                  <div>
                    <p className="eyebrow">{booking.route?.bus.operatorName ?? "Bus ticket"}</p>
                    <h3>{booking.route ? `${booking.route.origin} → ${booking.route.destination}` : "Route details unavailable"}</h3>
                  </div>
                  <span className={`booking-status status-${booking.bookingStatus}`}>{statusLabel(booking.bookingStatus)}</span>
                </div>
                <div className="ticket-details">
                  <p><span>Travel date</span><strong>{formatDate(booking.travelDate)}</strong></p>
                  <p><span>Departure</span><strong>{booking.route?.departureTime ?? "—"}</strong></p>
                  <p><span>Seats</span><strong>{booking.seatsBooked.join(", ")}</strong></p>
                  <p><span>Total fare</span><strong>{formatCurrency(booking.totalAmount)}</strong></p>
                </div>
                {booking.passengerDetails && (
                  <div className="ticket-passenger-summary">
                    <p>
                      <span>Lead passenger</span>
                      <strong>{booking.passengerDetails.name}</strong>
                    </p>
                    <p>
                      <span>Age · Gender</span>
                      <strong>
                        {booking.passengerDetails.age} years ·{" "}
                        {genderLabels[booking.passengerDetails.gender]}
                      </strong>
                    </p>
                    {booking.passengerDetails.accessibilityNeeds.length > 0 && (
                      <p>
                        <span>Assistance requested</span>
                        <strong>
                          {booking.passengerDetails.accessibilityNeeds
                            .map((need) => accessibilityLabels[need])
                            .join(", ")}
                        </strong>
                      </p>
                    )}
                    {booking.passengerDetails.accessibilityNote && (
                      <p>
                        <span>Assistance note</span>
                        <strong>{booking.passengerDetails.accessibilityNote}</strong>
                      </p>
                    )}
                  </div>
                )}
                <p className="ticket-code">Ticket code <code>{booking.ticketCode}</code></p>
                {booking.bookingStatus === "confirmed" && booking.route && (
                  <button
                    className="btn btn-primary ticket-track-button"
                    type="button"
                    onClick={() => onTrack({
                      routeId: booking.routeId,
                      travelDate: booking.travelDate,
                      route: booking.route as TicketRoute,
                    })}
                  >
                    Track live bus
                  </button>
                )}
              </div>
              <div className="ticket-qr" aria-label={`QR ticket for ${booking.ticketCode}`}>
                <QRCodeSVG value={booking.ticketCode} size={148} level="M" includeMargin />
                <span>Scan to verify ticket</span>
              </div>
            </article>
          ))}
        </div>
      ) : !notice ? (
        <div className="surface passenger-empty">
          <h3>No tickets yet</h3>
          <p>Search buses and book a seat to see your tickets here.</p>
        </div>
      ) : null}
    </section>
  );
}
