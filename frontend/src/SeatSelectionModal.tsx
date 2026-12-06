import { useEffect, useRef, useState } from "react";
import {
  ACCESSIBILITY_NEEDS,
  PASSENGER_GENDERS,
  type AccessibilityNeed,
  type PassengerGender,
  type RouteSearchResult,
} from "../../shared/types";
import { requestApi } from "./api";

interface SeatSelectionModalProps {
  route: RouteSearchResult;
  csrfToken: string;
  passengerName: string;
  onClose: () => void;
  onBooked: () => void;
  onConflict: () => Promise<void>;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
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

export default function SeatSelectionModal({
  route,
  csrfToken,
  passengerName,
  onClose,
  onBooked,
  onConflict,
}: SeatSelectionModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [leadPassengerName, setLeadPassengerName] = useState(passengerName);
  const [age, setAge] = useState<number | "">("");
  const [gender, setGender] = useState<PassengerGender | "">("");
  const [accessibilityNeeds, setAccessibilityNeeds] = useState<AccessibilityNeed[]>([]);
  const [accessibilityNote, setAccessibilityNote] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    setSelectedSeats((seats) => seats.filter((seat) => !route.bookedSeats.includes(seat)));
  }, [route.bookedSeats]);

  function toggleSeat(seat: string) {
    setNotice("");
    setSelectedSeats((current) =>
      current.includes(seat) ? current.filter((item) => item !== seat) : [...current, seat]
    );
  }

  async function confirmBooking() {
    if (!selectedSeats.length) return;
    if (!leadPassengerName.trim() || age === "" || !Number.isInteger(age) || age < 0 || age > 120 || !gender) {
      setNotice("Enter the lead passenger's name, age (0–120), and gender to continue.");
      return;
    }

    setSubmitting(true);
    setNotice("");
    try {
      const { response, data } = await requestApi(
        "/api/bookings",
        "POST",
        {
          routeId: route.id,
          travelDate: route.travelDate,
          seatsBooked: selectedSeats,
          passengerDetails: {
            name: leadPassengerName.trim(),
            age,
            gender,
            accessibilityNeeds,
            accessibilityNote: accessibilityNote.trim(),
          },
        },
        csrfToken
      );
      if (response.status === 409) {
        await onConflict();
        setNotice(data.message || "Those seats were just booked. Availability has been refreshed.");
        return;
      }
      if (!response.ok) {
        setNotice(data.message || "Your booking could not be completed.");
        return;
      }
      onBooked();
    } catch {
      setNotice("Cannot reach the server. Your seats have not been booked.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="seat-dialog"
      aria-labelledby="seat-dialog-heading"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="seat-dialog-content"
        onSubmit={(event) => {
          event.preventDefault();
          void confirmBooking();
        }}
      >
        <div className="seat-dialog-heading">
          <div>
            <p className="eyebrow">SELECT YOUR SEATS</p>
            <h2 id="seat-dialog-heading">{route.origin} <span aria-hidden="true">→</span> {route.destination}</h2>
            <p>{route.bus.busNumber} · {route.bus.busType.replaceAll("-", " ")}</p>
          </div>
          <button type="button" className="dialog-close" onClick={onClose} aria-label="Close seat selection">×</button>
        </div>

        <div className="seat-legend" aria-label="Seat availability legend">
          <span><i className="seat-swatch available" /> Available</span>
          <span><i className="seat-swatch booked" /> Booked</span>
          <span><i className="seat-swatch selected" /> Selected</span>
        </div>

        <div className="bus-cabin" aria-label="Bus seat layout">
          <div className="bus-front"><span aria-hidden="true">◉</span> Driver</div>
          <div className="seat-layout">
            {route.bus.seatLayout.map((row, rowIndex) => (
              <div className="seat-row" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(34px, 1fr))` }} key={`row-${rowIndex}`}>
                {row.map((seat, seatIndex) => {
                  if (!seat) return <span className="seat-aisle" aria-hidden="true" key={`aisle-${rowIndex}-${seatIndex}`} />;
                  const booked = route.bookedSeats.includes(seat);
                  const selected = selectedSeats.includes(seat);
                  return (
                    <button
                      type="button"
                      key={seat}
                      className={`seat${booked ? " is-booked" : ""}${selected ? " is-selected" : ""}`}
                      disabled={booked}
                      aria-pressed={selected}
                      aria-label={`Seat ${seat}${booked ? ", booked" : selected ? ", selected" : ", available"}`}
                      onClick={() => toggleSeat(seat)}
                    >
                      {seat}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="seat-booking-summary">
          <p><span>Selected seats</span><strong>{selectedSeats.length ? selectedSeats.join(", ") : "None"}</strong></p>
          <p><span>Fare per seat</span><strong>{formatCurrency(route.baseFare)}</strong></p>
          <p className="seat-total"><span>Total</span><strong>{formatCurrency(route.baseFare * selectedSeats.length)}</strong></p>
        </div>
        <section className="lead-passenger-section" aria-labelledby="lead-passenger-heading">
          <div className="lead-passenger-heading">
            <h3 id="lead-passenger-heading">Lead passenger details</h3>
            <p>One passenger record is saved for this booking, even when booking multiple seats.</p>
          </div>
          <label htmlFor="leadPassengerName">Passenger name</label>
          <input
            id="leadPassengerName"
            name="passengerName"
            type="text"
            autoComplete="name"
            maxLength={80}
            value={leadPassengerName}
            onChange={(event) => setLeadPassengerName(event.currentTarget.value)}
            required
          />
          <div className="lead-passenger-fields">
            <div>
              <label htmlFor="passengerAge">Age (years)</label>
              <input
                id="passengerAge"
                name="age"
                type="number"
                min={0}
                max={120}
                step={1}
                inputMode="numeric"
                placeholder="Enter exact age"
                value={age}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setAge(value === "" ? "" : Number(value));
                }}
                required
              />
            </div>
            <div>
              <label htmlFor="passengerGender">Gender</label>
              <select
                id="passengerGender"
                name="gender"
                value={gender}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setGender(PASSENGER_GENDERS.find((option) => option === value) ?? "");
                }}
                required
              >
                <option value="">Select gender</option>
                {PASSENGER_GENDERS.map((value) => (
                  <option value={value} key={value}>{genderLabels[value]}</option>
                ))}
              </select>
            </div>
          </div>
          <fieldset className="accessibility-needs">
            <legend>Accessibility assistance <span>Optional</span></legend>
            <p>Select any support needed for this trip. Please do not include medical details.</p>
            <div className="accessibility-options">
              {ACCESSIBILITY_NEEDS.map((need) => (
                <label key={need}>
                  <input
                    type="checkbox"
                    checked={accessibilityNeeds.includes(need)}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked;
                      setAccessibilityNeeds((current) =>
                        checked
                          ? [...current, need]
                          : current.filter((value) => value !== need)
                      );
                    }}
                  />
                  <span>{accessibilityLabels[need]}</span>
                </label>
              ))}
            </div>
            <label htmlFor="accessibilityNote">Additional note <span>Optional</span></label>
            <textarea
              id="accessibilityNote"
              name="accessibilityNote"
              rows={2}
              maxLength={240}
              value={accessibilityNote}
              onChange={(event) => setAccessibilityNote(event.currentTarget.value)}
              placeholder="Briefly describe assistance needed"
            />
          </fieldset>
        </section>
        {notice && <p className="passenger-notice is-error" role="alert">{notice}</p>}
        <div className="seat-dialog-actions">
          <button className="btn btn-secondary" type="button" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" type="submit" disabled={!selectedSeats.length || submitting}>
            {submitting ? "Booking..." : "Confirm & Book Ticket"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
