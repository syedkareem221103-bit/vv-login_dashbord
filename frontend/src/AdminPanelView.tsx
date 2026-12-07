import { useEffect, useState, type FormEvent } from "react";
import type {
  AdminOverview,
  BusType,
  RouteStop,
  UserRole,
} from "../../shared/types";
import { requestApi } from "./api";
import AdminSiteContentEditor from "./components/AdminSiteContentEditor";

interface AdminPanelViewProps {
  csrfToken: string;
}

const busTypes: BusType[] = ["seater", "semi-sleeper", "sleeper", "ac-sleeper"];
const roles: UserRole[] = ["passenger", "driver", "admin"];

function createSeatLayout(totalSeats: number): string[][] {
  const rows: string[][] = [];
  let seatNumber = 1;
  for (let rowIndex = 0; seatNumber <= totalSeats; rowIndex += 1) {
    const row = [String.fromCharCode(65 + rowIndex)];
    const seats: string[] = [];
    for (let seatIndex = 0; seatIndex < 4 && seatNumber <= totalSeats; seatIndex += 1) {
      seats.push(`${row[0]}${seatIndex + 1}`);
      seatNumber += 1;
    }
    rows.push(seats.length > 2
      ? [...seats.slice(0, 2), "", ...seats.slice(2)]
      : seats);
  }
  return rows;
}

function initialStops(): RouteStop[] {
  return [
    { name: "Bengaluru", lat: 12.9716, lng: 77.5946, offsetMinutes: 0 },
    { name: "Mysuru", lat: 12.2958, lng: 76.6394, offsetMinutes: 180 },
  ];
}

export default function AdminPanelView({ csrfToken }: AdminPanelViewProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [busNumber, setBusNumber] = useState("");
  const [operatorName, setOperatorName] = useState("");
  const [busType, setBusType] = useState<BusType>("seater");
  const [totalSeats, setTotalSeats] = useState(40);
  const [driverId, setDriverId] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [stops, setStops] = useState<RouteStop[]>(initialStops);
  const [departureTime, setDepartureTime] = useState("08:00");
  const [arrivalTime, setArrivalTime] = useState("11:00");
  const [baseFare, setBaseFare] = useState(350);
  const [assignedBusId, setAssignedBusId] = useState("");

  async function loadOverview() {
    setLoading(true);
    try {
      const { response, data } = await requestApi("/api/admin/overview");
      if (!response.ok || !data.adminOverview) {
        setNotice(data.message || "Admin overview could not be loaded.");
        setNoticeError(true);
        return;
      }
      setOverview(data.adminOverview);
      setNotice("");
      setNoticeError(false);
      setAssignedBusId((current) =>
        data.adminOverview?.buses.some((bus) => bus.id === current)
          ? current
          : data.adminOverview?.buses[0]?.id ?? ""
      );
    } catch {
      setNotice("Cannot reach the server while loading admin data.");
      setNoticeError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  async function saveBus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setNotice("");
    try {
      const { response, data } = await requestApi(
        "/api/buses",
        "POST",
        {
          busNumber,
          operatorName,
          busType,
          totalSeats,
          seatLayout: createSeatLayout(totalSeats),
          driverId: driverId || null,
        },
        csrfToken
      );
      if (!response.ok) {
        setNotice(data.message || "Bus could not be created.");
        setNoticeError(true);
        return;
      }
      setBusNumber("");
      setOperatorName("");
      setNotice(data.message);
      setNoticeError(false);
      await loadOverview();
    } catch {
      setNotice("Cannot reach the server. Bus was not created.");
      setNoticeError(true);
    } finally {
      setSubmitting(false);
    }
  }

  async function saveRoute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assignedBusId || stops.length < 2) {
      setNotice("Add a bus and at least two route stops before saving.");
      setNoticeError(true);
      return;
    }
    const routeStops = stops.map((stop, index) => ({
      ...stop,
      name: index === 0 ? origin.trim() : index === stops.length - 1 ? destination.trim() : stop.name.trim(),
    }));
    setSubmitting(true);
    setNotice("");
    try {
      const { response, data } = await requestApi(
        "/api/routes",
        "POST",
        {
          origin,
          destination,
          stops: routeStops,
          departureTime,
          arrivalTime,
          baseFare,
          assignedBusId,
        },
        csrfToken
      );
      if (!response.ok) {
        setNotice(data.message || "Route could not be created.");
        setNoticeError(true);
        return;
      }
      setNotice(data.message);
      setNoticeError(false);
      await loadOverview();
    } catch {
      setNotice("Cannot reach the server. Route was not created.");
      setNoticeError(true);
    } finally {
      setSubmitting(false);
    }
  }

  async function changeRole(userId: string, role: UserRole) {
    setSubmitting(true);
    setNotice("");
    try {
      const { response, data } = await requestApi(
        `/api/admin/users/${encodeURIComponent(userId)}/role`,
        "PATCH",
        { role },
        csrfToken
      );
      if (!response.ok) {
        setNotice(data.message || "User role could not be updated.");
        setNoticeError(true);
        return;
      }
      setNotice(data.message);
      setNoticeError(false);
      await loadOverview();
    } catch {
      setNotice("Cannot reach the server. User role was not changed.");
      setNoticeError(true);
    } finally {
      setSubmitting(false);
    }
  }

  async function changeBusDriver(busId: string, nextDriverId: string) {
    setSubmitting(true);
    setNotice("");
    try {
      const { response, data } = await requestApi(
        `/api/admin/buses/${encodeURIComponent(busId)}/driver`,
        "PATCH",
        { driverId: nextDriverId || null },
        csrfToken
      );
      if (!response.ok) {
        setNotice(data.message || "Bus assignment could not be updated.");
        setNoticeError(true);
        return;
      }
      setNotice(data.message);
      setNoticeError(false);
      await loadOverview();
    } catch {
      setNotice("Cannot reach the server. Bus assignment was not changed.");
      setNoticeError(true);
    } finally {
      setSubmitting(false);
    }
  }

  function updateStop(index: number, field: keyof RouteStop, value: string) {
    setStops((current) => current.map((stop, stopIndex) => {
      if (stopIndex !== index) return stop;
      if (field === "name") return { ...stop, name: value };
      return { ...stop, [field]: Number(value) };
    }));
  }

  function addIntermediateStop() {
    setStops((current) => [
      ...current.slice(0, -1),
      { name: "", lat: 0, lng: 0, offsetMinutes: 60 },
      current[current.length - 1],
    ]);
  }

  function removeIntermediateStop(index: number) {
    setStops((current) => current.filter((_stop, stopIndex) => stopIndex !== index));
  }

  const drivers = overview?.users.filter((user) => user.role === "driver") ?? [];

  return (
    <section className="passenger-view role-workspace" aria-labelledby="admin-panel-heading">
      <div className="passenger-view-heading">
        <div>
          <p className="eyebrow">FLEET MANAGEMENT</p>
          <h2 id="admin-panel-heading">Admin panel</h2>
          <p>Create buses and routes, assign drivers, and manage account roles.</p>
        </div>
        <button className="btn btn-secondary admin-refresh-button" type="button" disabled={loading} onClick={() => void loadOverview()}>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {notice && <p className={`passenger-notice${noticeError ? " is-error" : ""}`} role="status">{notice}</p>}

      <AdminSiteContentEditor csrfToken={csrfToken} />

      <div className="admin-forms-grid">
        <form className="surface admin-form" onSubmit={(event) => void saveBus(event)}>
          <div className="section-heading">
            <div><p className="eyebrow">FLEET</p><h3>Add bus</h3></div>
          </div>
          <div className="admin-form-grid">
            <label className="workspace-field">Bus number
              <input value={busNumber} onChange={(event) => setBusNumber(event.target.value)} required maxLength={24} placeholder="SW-303" />
            </label>
            <label className="workspace-field">Operator name
              <input value={operatorName} onChange={(event) => setOperatorName(event.target.value)} required maxLength={80} placeholder="Routezy Transit" />
            </label>
            <label className="workspace-field">Bus type
              <select value={busType} onChange={(event) => setBusType(event.target.value as BusType)}>
                {busTypes.map((type) => <option key={type} value={type}>{type.replaceAll("-", " ")}</option>)}
              </select>
            </label>
            <label className="workspace-field">Total seats
              <input type="number" min={1} max={80} value={totalSeats} onChange={(event) => setTotalSeats(Number(event.target.value))} required />
            </label>
            <label className="workspace-field admin-field-full">Assign driver
              <select value={driverId} onChange={(event) => setDriverId(event.target.value)}>
                <option value="">Unassigned</option>
                {drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.name} · {driver.email}</option>)}
              </select>
            </label>
          </div>
          <p className="admin-form-hint">A 2+2 seat layout will be generated automatically ({totalSeats} seats).</p>
          <button className="btn btn-primary" type="submit" disabled={submitting}>{submitting ? "Saving..." : "Create bus"}</button>
        </form>

        <form className="surface admin-form" onSubmit={(event) => void saveRoute(event)}>
          <div className="section-heading">
            <div><p className="eyebrow">SCHEDULE</p><h3>Add route</h3></div>
          </div>
          <div className="admin-form-grid">
            <label className="workspace-field">Origin
              <input value={origin} onChange={(event) => setOrigin(event.target.value)} required maxLength={80} />
            </label>
            <label className="workspace-field">Destination
              <input value={destination} onChange={(event) => setDestination(event.target.value)} required maxLength={80} />
            </label>
            <label className="workspace-field">Departure
              <input type="time" value={departureTime} onChange={(event) => setDepartureTime(event.target.value)} required />
            </label>
            <label className="workspace-field">Arrival
              <input type="time" value={arrivalTime} onChange={(event) => setArrivalTime(event.target.value)} required />
            </label>
            <label className="workspace-field">Base fare
              <input type="number" min={0} step="1" value={baseFare} onChange={(event) => setBaseFare(Number(event.target.value))} required />
            </label>
            <label className="workspace-field">Assigned bus
              <select value={assignedBusId} onChange={(event) => setAssignedBusId(event.target.value)} required>
                <option value="">Select a bus</option>
                {overview?.buses.map((bus) => <option key={bus.id} value={bus.id}>{bus.busNumber} · {bus.operatorName}</option>)}
              </select>
            </label>
          </div>

          <div className="route-stop-editor">
            <div className="route-stop-editor-heading"><strong>Stops & coordinates</strong><button type="button" onClick={addIntermediateStop}>+ Add stop</button></div>
            {stops.map((stop, index) => (
              <div className="admin-stop-row" key={`stop-${index}`}>
                <div className="admin-stop-title">
                  <strong>{index === 0 ? "Origin stop" : index === stops.length - 1 ? "Destination stop" : `Stop ${index + 1}`}</strong>
                  {index > 0 && index < stops.length - 1 && <button type="button" onClick={() => removeIntermediateStop(index)} aria-label={`Remove stop ${index + 1}`}>Remove</button>}
                </div>
                <div className="admin-stop-fields">
                  <label className="workspace-field">Name
                    <input value={index === 0 ? origin : index === stops.length - 1 ? destination : stop.name} onChange={(event) => updateStop(index, "name", event.target.value)} required disabled={index === 0 || index === stops.length - 1} />
                  </label>
                  <label className="workspace-field">Latitude
                    <input type="number" min={-90} max={90} step="any" value={stop.lat} onChange={(event) => updateStop(index, "lat", event.target.value)} required />
                  </label>
                  <label className="workspace-field">Longitude
                    <input type="number" min={-180} max={180} step="any" value={stop.lng} onChange={(event) => updateStop(index, "lng", event.target.value)} required />
                  </label>
                  <label className="workspace-field">Offset (min)
                    <input type="number" min={0} step={1} value={stop.offsetMinutes} onChange={(event) => updateStop(index, "offsetMinutes", event.target.value)} required />
                  </label>
                </div>
              </div>
            ))}
          </div>
          <button className="btn btn-primary" type="submit" disabled={submitting || !overview?.buses.length}>{submitting ? "Saving..." : "Create route"}</button>
        </form>
      </div>

      {loading && !overview ? (
        <div className="surface passenger-empty"><p>Loading fleet and users...</p></div>
      ) : overview && (
        <div className="admin-data-grid">
          <article className="surface admin-table-card">
            <div className="section-heading"><div><p className="eyebrow">FLEET</p><h3>Buses & drivers</h3></div></div>
            {overview.buses.length ? (
              <div className="admin-table-scroll">
                <table className="admin-table">
                  <thead><tr><th>Bus</th><th>Type / Seats</th><th>Assigned driver</th></tr></thead>
                  <tbody>
                    {overview.buses.map((bus) => (
                      <tr key={bus.id}>
                        <td><strong>{bus.busNumber}</strong><small>{bus.operatorName}</small></td>
                        <td><span className="capitalize">{bus.busType.replaceAll("-", " ")}</span><small>{bus.totalSeats} seats</small></td>
                        <td>
                          <select
                            aria-label={`Assign driver to ${bus.busNumber}`}
                            value={bus.driverId ?? ""}
                            disabled={submitting}
                            onChange={(event) => void changeBusDriver(bus.id, event.target.value)}
                          >
                            <option value="">Unassigned</option>
                            {drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.name}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="table-empty">No buses yet.</p>}
          </article>

          <article className="surface admin-table-card">
            <div className="section-heading"><div><p className="eyebrow">NETWORK</p><h3>Routes</h3></div></div>
            {overview.routes.length ? (
              <div className="admin-table-scroll">
                <table className="admin-table">
                  <thead><tr><th>Route</th><th>Schedule</th><th>Bus</th><th>Fare</th></tr></thead>
                  <tbody>
                    {overview.routes.map((route) => (
                      <tr key={route.id}>
                        <td><strong>{route.origin} → {route.destination}</strong><small>{route.stops.length} stops</small></td>
                        <td>{route.departureTime}<small>{route.arrivalTime}</small></td>
                        <td>{route.bus.busNumber}</td>
                        <td>₹{route.baseFare}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="table-empty">No routes yet.</p>}
          </article>

          <article className="surface admin-table-card admin-users-card">
            <div className="section-heading"><div><p className="eyebrow">ACCESS CONTROL</p><h3>Users & roles</h3></div></div>
            {overview.users.length ? (
              <div className="admin-table-scroll">
                <table className="admin-table">
                  <thead><tr><th>User</th><th>Email</th><th>Role</th></tr></thead>
                  <tbody>
                    {overview.users.map((user) => (
                      <tr key={user.id}>
                        <td><strong>{user.name}</strong></td>
                        <td>{user.email}</td>
                        <td>
                          <select
                            aria-label={`Role for ${user.name}`}
                            value={user.role}
                            disabled={submitting}
                            onChange={(event) => void changeRole(user.id, event.target.value as UserRole)}
                          >
                            {roles.map((role) => <option key={role} value={role}>{role}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="table-empty">No users found.</p>}
          </article>
        </div>
      )}
    </section>
  );
}
