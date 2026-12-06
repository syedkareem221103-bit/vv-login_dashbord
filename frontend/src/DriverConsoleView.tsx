import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DriverRouteSummary, VerifiedTicket } from "../../shared/types";
import { requestApi } from "./api";
import type { BusLocationUpdate, PassengerSocket, TripRequest } from "./useSocket";

interface DriverConsoleViewProps {
  csrfToken: string;
  socket: PassengerSocket | null;
  connected: boolean;
}

interface GPSPoint {
  lat: number;
  lng: number;
  speed: number | null;
  heading: number | null;
}

interface BarcodeResult {
  rawValue: string;
}

interface BarcodeDetectorInstance {
  detect(source: HTMLVideoElement): Promise<BarcodeResult[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats: string[] }): BarcodeDetectorInstance;
}

function todayDate(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

function simulatedRoutePoints(route: DriverRouteSummary): GPSPoint[] {
  const points: GPSPoint[] = [];
  for (let stopIndex = 0; stopIndex < route.stops.length - 1; stopIndex += 1) {
    const start = route.stops[stopIndex];
    const end = route.stops[stopIndex + 1];
    const longitudeDelta = ((end.lng - start.lng) * Math.PI) / 180;
    const latitude1 = (start.lat * Math.PI) / 180;
    const latitude2 = (end.lat * Math.PI) / 180;
    const y = Math.sin(longitudeDelta) * Math.cos(latitude2);
    const x =
      Math.cos(latitude1) * Math.sin(latitude2) -
      Math.sin(latitude1) * Math.cos(latitude2) * Math.cos(longitudeDelta);
    const heading = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    const steps = 12;
    for (let step = 0; step < steps; step += 1) {
      const progress = step / steps;
      points.push({
        lat: start.lat + (end.lat - start.lat) * progress,
        lng: start.lng + (end.lng - start.lng) * progress,
        speed: 12.5,
        heading,
      });
    }
  }
  const lastStop = route.stops.at(-1);
  if (lastStop) points.push({ lat: lastStop.lat, lng: lastStop.lng, speed: 12.5, heading: 0 });
  return points;
}

export default function DriverConsoleView({ csrfToken, socket, connected }: DriverConsoleViewProps) {
  const [travelDate, setTravelDate] = useState(todayDate);
  const [routes, setRoutes] = useState<DriverRouteSummary[]>([]);
  const [routeId, setRouteId] = useState("");
  const [activeTrip, setActiveTrip] = useState<TripRequest | null>(null);
  const [gpsPoint, setGpsPoint] = useState<GPSPoint | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [loadingRoutes, setLoadingRoutes] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [ticketCode, setTicketCode] = useState("");
  const [bookingId, setBookingId] = useState("");
  const [verification, setVerification] = useState<VerifiedTicket | null>(null);
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [scannerNotice, setScannerNotice] = useState("");
  const [scannerNoticeError, setScannerNoticeError] = useState(false);
  const watchId = useRef<number | null>(null);
  const demoTimer = useRef<number | null>(null);
  const demoIndex = useRef(0);
  const lastBroadcastAt = useRef(0);
  const activeTripRef = useRef<TripRequest | null>(null);
  const cameraStream = useRef<MediaStream | null>(null);
  const cameraVideo = useRef<HTMLVideoElement>(null);
  const scannerTimer = useRef<number | null>(null);
  const scannerRunning = useRef(false);

  const selectedRoute = routes.find((route) => route.id === routeId) ?? null;

  useEffect(() => {
    let active = true;
    async function loadRoutes() {
      setLoadingRoutes(true);
      setNotice("");
      try {
        const query = new URLSearchParams({ date: travelDate });
        const { response, data } = await requestApi(`/api/driver/routes?${query.toString()}`);
        if (!active) return;
        if (!response.ok) {
          setNotice(data.message || "Assigned routes could not be loaded.");
          setNoticeError(true);
          return;
        }
        const availableRoutes = data.driverRoutes ?? [];
        setRoutes(availableRoutes);
        setRouteId((current) =>
          availableRoutes.some((route) => route.id === current) ? current : availableRoutes[0]?.id ?? ""
        );
        setNoticeError(false);
      } catch {
        if (active) {
          setNotice("Cannot reach the server while loading routes.");
          setNoticeError(true);
        }
      } finally {
        if (active) setLoadingRoutes(false);
      }
    }
    void loadRoutes();
    return () => {
      active = false;
    };
  }, [travelDate]);

  useEffect(() => {
    if (!socket) return;
    const handleTripError = (payload: { message: string }) => {
      setNotice(payload.message);
      setNoticeError(true);
    };
    socket.on("trip:error", handleTripError);
    return () => {
      socket.off("trip:error", handleTripError);
    };
  }, [socket]);

  useEffect(() => () => {
    if (watchId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId.current);
    }
    if (demoTimer.current !== null) window.clearInterval(demoTimer.current);
    if (scannerTimer.current !== null) window.clearTimeout(scannerTimer.current);
    scannerRunning.current = false;
    cameraStream.current?.getTracks().forEach((track) => track.stop());
    const trip = activeTripRef.current;
    if (trip && socket?.connected) socket.emit("driver:stopTrip", trip);
  }, [socket]);

  function broadcastPoint(trip: TripRequest, point: GPSPoint, force = false) {
    setGpsPoint(point);
    const now = Date.now();
    if (!force && now - lastBroadcastAt.current < 2500) return;
    lastBroadcastAt.current = now;
    if (!socket?.connected) {
      setNotice("Socket disconnected. Location is not being broadcast.");
      setNoticeError(true);
      return;
    }
    const update: BusLocationUpdate = { ...trip, ...point };
    socket.emit("driver:locationUpdate", update);
  }

  function beginGPS(trip: TripRequest) {
    if (!navigator.geolocation) {
      setNotice("Geolocation is not available in this browser. Use the demo simulator instead.");
      setNoticeError(true);
      return;
    }
    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        const point: GPSPoint = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          speed: position.coords.speed,
          heading: position.coords.heading,
        };
        broadcastPoint(trip, point);
      },
      (error) => {
        setNotice(`GPS error: ${error.message}`);
        setNoticeError(true);
        if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
    );
    setNotice("Trip started. Waiting for the first GPS position...");
    setNoticeError(false);
  }

  function beginSimulation(trip: TripRequest, route: DriverRouteSummary) {
    const points = simulatedRoutePoints(route);
    if (!points.length) {
      setNotice("This route has no stop coordinates to simulate.");
      setNoticeError(true);
      return;
    }
    demoIndex.current = 0;
    broadcastPoint(trip, points[demoIndex.current], true);
    demoTimer.current = window.setInterval(() => {
      demoIndex.current = (demoIndex.current + 1) % points.length;
      broadcastPoint(trip, points[demoIndex.current], true);
    }, 2500);
    setNotice("Demo movement is broadcasting along the route.");
    setNoticeError(false);
  }

  function startTrip(simulate = false) {
    if (!selectedRoute || !socket?.connected) {
      setNotice(selectedRoute ? "Connect to live updates before starting a trip." : "Choose an assigned route first.");
      setNoticeError(true);
      return;
    }
    if (!simulate && !navigator.geolocation) {
      setNotice("Geolocation is unavailable. Use the demo movement button instead.");
      setNoticeError(true);
      return;
    }
    const trip = { routeId: selectedRoute.id, travelDate };
    socket.emit("driver:startTrip", trip, (result) => {
      if (!result.ok) {
        setNotice(result.message || "The trip could not be started.");
        setNoticeError(true);
        return;
      }
      activeTripRef.current = trip;
      setActiveTrip(trip);
      setDemoMode(simulate);
      lastBroadcastAt.current = 0;
      if (simulate) beginSimulation(trip, selectedRoute);
      else beginGPS(trip);
    });
  }

  function stopTrip() {
    const trip = activeTripRef.current;
    if (watchId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    }
    if (demoTimer.current !== null) {
      window.clearInterval(demoTimer.current);
      demoTimer.current = null;
    }
    activeTripRef.current = null;
    setActiveTrip(null);
    setDemoMode(false);
    if (trip && socket?.connected) {
      socket.emit("driver:stopTrip", trip, (result) => {
        setNotice(result.ok ? "Trip stopped. GPS updates have ended." : result.message || "Trip stop could not be confirmed.");
        setNoticeError(!result.ok);
      });
    } else {
      setNotice("Local GPS broadcast stopped.");
      setNoticeError(false);
    }
  }

  async function verifyTicket(code = ticketCode, id = bookingId) {
    if (!code.trim()) {
      setScannerNotice("Scan a ticket or enter its ticket code.");
      setScannerNoticeError(true);
      return;
    }
    setVerifying(true);
    setVerification(null);
    setScannerNotice("");
    try {
      const endpoint = id.trim()
        ? `/api/bookings/${encodeURIComponent(id.trim())}/verify`
        : "/api/bookings/verify";
      const method = id.trim() ? "PATCH" : "POST";
      const { response, data } = await requestApi(
        endpoint,
        method,
        { ticketCode: code.trim() },
        csrfToken
      );
      if (!response.ok || !data.verifiedTicket) {
        setScannerNotice(data.message || "Ticket could not be verified.");
        setScannerNoticeError(true);
        return;
      }
      setVerification(data.verifiedTicket);
      setTicketCode("");
      setBookingId("");
      setScannerNotice(data.message);
      setScannerNoticeError(false);
    } catch {
      setScannerNotice("Cannot reach the server. Ticket was not verified.");
      setScannerNoticeError(true);
    } finally {
      setVerifying(false);
    }
  }

  function stopCamera() {
    scannerRunning.current = false;
    if (scannerTimer.current !== null) {
      window.clearTimeout(scannerTimer.current);
      scannerTimer.current = null;
    }
    cameraStream.current?.getTracks().forEach((track) => track.stop());
    cameraStream.current = null;
    if (cameraVideo.current) cameraVideo.current.srcObject = null;
    setCameraActive(false);
    setCameraStarting(false);
  }

  async function startCamera() {
    const Detector = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setScannerNotice("Camera QR scanning is not supported here. Enter the ticket code manually.");
      setScannerNoticeError(true);
      return;
    }
    setCameraStarting(true);
    setScannerNotice("Requesting camera access...");
    setScannerNoticeError(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
      });
      cameraStream.current = stream;
      const video = cameraVideo.current;
      if (!video) throw new Error("Scanner preview is unavailable.");
      video.srcObject = stream;
      setCameraActive(true);
      await video.play();
      const detector = new Detector({ formats: ["qr_code"] });
      scannerRunning.current = true;
      setCameraStarting(false);
      setScannerNotice("Point the camera at a ticket QR code.");

      const scanFrame = async () => {
        const video = cameraVideo.current;
        if (!scannerRunning.current || !video) return;
        if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
          scannerTimer.current = window.setTimeout(() => void scanFrame(), 100);
          return;
        }
        try {
          const codes = await detector.detect(video);
          if (codes[0]?.rawValue) {
            const scannedValue = codes[0].rawValue;
            stopCamera();
            setTicketCode(scannedValue);
            await verifyTicket(scannedValue, "");
            return;
          }
        } catch {
          stopCamera();
          setScannerNotice("Could not read the QR code. You can enter its ticket code manually.");
          setScannerNoticeError(true);
          return;
        }
        scannerTimer.current = window.setTimeout(() => void scanFrame(), 450);
      };
      void scanFrame();
    } catch (error) {
      stopCamera();
      const reason = error instanceof Error ? ` (${error.name})` : "";
      setScannerNotice(`Camera could not start${reason}. Check browser permission or enter the ticket code manually.`);
      setScannerNoticeError(true);
    }
  }

  useEffect(() => () => {
    scannerRunning.current = false;
    if (scannerTimer.current !== null) window.clearTimeout(scannerTimer.current);
    cameraStream.current?.getTracks().forEach((track) => track.stop());
  }, []);

  function submitManualVerification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void verifyTicket();
  }

  return (
    <section className="passenger-view role-workspace" aria-labelledby="driver-console-heading">
      <div className="passenger-view-heading">
        <div>
          <p className="eyebrow">DRIVER WORKSPACE</p>
          <h2 id="driver-console-heading">Driver console</h2>
          <p>Broadcast your trip location and verify boarding tickets.</p>
        </div>
        <span className={`driver-socket-status${connected ? " is-online" : ""}`}>
          {connected ? "Socket connected" : "Socket offline"}
        </span>
      </div>

      <div className="driver-console-grid">
        <article className="surface driver-trip-card">
          <div className="section-heading">
            <div><p className="eyebrow">LIVE GPS</p><h3>Trip broadcaster</h3></div>
          </div>
          <label className="workspace-field">
            Route
            <select value={routeId} onChange={(event) => setRouteId(event.target.value)} disabled={Boolean(activeTrip)}>
              <option value="">{loadingRoutes ? "Loading assigned routes..." : "Select a route"}</option>
              {routes.map((route) => (
                <option value={route.id} key={route.id}>
                  {route.origin} → {route.destination} · {route.bus.busNumber} ({route.bookingCount} bookings)
                </option>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            Travel date
            <input type="date" value={travelDate} onChange={(event) => setTravelDate(event.target.value)} disabled={Boolean(activeTrip)} />
          </label>

          {selectedRoute && (
            <div className="driver-route-summary">
              <strong>{selectedRoute.bus.operatorName} · {selectedRoute.bus.busNumber}</strong>
              <span>{selectedRoute.departureTime} departure · {selectedRoute.bookingCount} passenger bookings</span>
              <span>{selectedRoute.stops.map((stop) => stop.name).join(" → ")}</span>
            </div>
          )}

          <div className="driver-trip-actions">
            <button
              className={`btn ${activeTrip ? "btn-secondary" : "btn-primary"}`}
              type="button"
              disabled={!activeTrip && (!selectedRoute || !connected)}
              onClick={() => activeTrip ? stopTrip() : startTrip()}
            >
              {activeTrip ? "Stop Trip" : "Start Trip & Broadcast GPS"}
            </button>
            <button
              className="btn btn-secondary"
              type="button"
              disabled={!selectedRoute || !connected || Boolean(activeTrip)}
              onClick={() => startTrip(true)}
            >
              Simulate Route Movement
            </button>
          </div>

          {activeTrip && (
            <div className="trip-room-indicator" role="status">
              <span className="tracking-connection-dot is-connected" />
              <span>Active room <code>trip_{activeTrip.routeId}_{activeTrip.travelDate}</code></span>
              {demoMode && <strong>Demo mode</strong>}
            </div>
          )}
          {gpsPoint && (
            <dl className="gps-readout">
              <div><dt>Latitude</dt><dd>{gpsPoint.lat.toFixed(5)}</dd></div>
              <div><dt>Longitude</dt><dd>{gpsPoint.lng.toFixed(5)}</dd></div>
              <div><dt>Speed</dt><dd>{gpsPoint.speed === null ? "—" : `${(gpsPoint.speed * 3.6).toFixed(1)} km/h`}</dd></div>
              <div><dt>Heading</dt><dd>{gpsPoint.heading === null ? "—" : `${Math.round(gpsPoint.heading)}°`}</dd></div>
            </dl>
          )}
          {notice && <p className={`passenger-notice${noticeError ? " is-error" : ""}`} role="status">{notice}</p>}
          {!loadingRoutes && routes.length === 0 && (
            <p className="driver-no-routes">No assigned routes found for this date. Ask an admin to assign a bus and route.</p>
          )}
        </article>

        <article className="surface ticket-verifier-card">
          <div className="section-heading">
            <div><p className="eyebrow">BOARDING</p><h3>Verify a ticket</h3></div>
          </div>
          <div className="scanner-actions">
            {!cameraActive ? (
              <button
                className="btn btn-secondary"
                type="button"
                disabled={cameraStarting}
                onClick={() => void startCamera()}
              >
                {cameraStarting ? "Starting camera..." : "Open camera scanner"}
              </button>
            ) : (
              <button className="btn btn-secondary" type="button" onClick={stopCamera}>Close camera</button>
            )}
          </div>
          {scannerNotice && (
            <p className={`passenger-notice${scannerNoticeError ? " is-error" : ""}`} role="status">
              {scannerNotice}
            </p>
          )}
          <video
            ref={cameraVideo}
            className={`ticket-scanner-video${cameraActive ? "" : " is-hidden"}`}
            autoPlay
            playsInline
            muted
            aria-label="Ticket QR scanner"
            aria-hidden={!cameraActive}
          />
          <form className="ticket-verify-form" onSubmit={submitManualVerification}>
            <label className="workspace-field">
              Ticket code
              <input value={ticketCode} onChange={(event) => setTicketCode(event.target.value)} placeholder="Paste or scan ticket code" autoComplete="off" />
            </label>
            <label className="workspace-field">
              Booking ID <span>(optional)</span>
              <input value={bookingId} onChange={(event) => setBookingId(event.target.value)} placeholder="Required only for ID-based verify" autoComplete="off" />
            </label>
            <button className="btn btn-primary" type="submit" disabled={verifying || !ticketCode.trim()}>
              {verifying ? "Verifying..." : "Verify ticket"}
            </button>
          </form>

          {verification && (
            <div className="verification-result" role="status">
              <span aria-hidden="true">✓</span>
              <div>
                <strong>Passenger boarded</strong>
                <p>{verification.passengerName} · Seats {verification.seatsBooked.join(", ")}</p>
                {verification.passengerDetails && (
                  <small>
                    Age: {verification.passengerDetails.age} years
                    {verification.passengerDetails.accessibilityNeeds.length > 0 &&
                      ` · Assistance: ${verification.passengerDetails.accessibilityNeeds
                        .map((need) => need.replaceAll("_", " "))
                        .join(", ")}`}
                    {verification.passengerDetails.accessibilityNote &&
                      ` · Note: ${verification.passengerDetails.accessibilityNote}`}
                  </small>
                )}
                <small>{verification.ticketCode}</small>
              </div>
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
