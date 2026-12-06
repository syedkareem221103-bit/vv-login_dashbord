import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { LatLngBoundsExpression, LatLngExpression } from "leaflet";
import type { TicketRoute } from "../../shared/types";
import { busMarkerIcon, stopMarkerIcon } from "./leafletSetup";
import type { BusLocationUpdate, PassengerSocket } from "./useSocket";

interface LiveTrackingViewProps {
  routeId: string;
  travelDate: string;
  route: TicketRoute;
  socket: PassengerSocket | null;
  connected: boolean;
  onBack: () => void;
}

function RouteMapBounds({ bounds }: { bounds: LatLngBoundsExpression }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(bounds, { padding: [32, 32] });
  }, [bounds, map]);
  return null;
}

function distanceMeters(
  first: { lat: number; lng: number },
  second: { lat: number; lng: number }
): number {
  const radians = (degrees: number) => degrees * (Math.PI / 180);
  const latitudeDelta = radians(second.lat - first.lat);
  const longitudeDelta = radians(second.lng - first.lng);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(first.lat)) *
      Math.cos(radians(second.lat)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export default function LiveTrackingView({
  routeId,
  travelDate,
  route,
  socket,
  connected,
  onBack,
}: LiveTrackingViewProps) {
  const [location, setLocation] = useState<BusLocationUpdate | null>(null);
  const [joinError, setJoinError] = useState("");
  const positions = useMemo<LatLngExpression[]>(
    () => route.stops.map((stop) => [stop.lat, stop.lng]),
    [route.stops]
  );
  const bounds = useMemo<LatLngBoundsExpression>(
    () => route.stops.map((stop) => [stop.lat, stop.lng] as [number, number]),
    [route.stops]
  );
  const lastStop = route.stops.at(-1);
  const etaMinutes =
    location && lastStop && location.speed && location.speed > 0
      ? Math.ceil(distanceMeters(location, lastStop) / location.speed / 60)
      : null;

  useEffect(() => {
    if (!socket) return;

    const joinTrip = () => {
      socket.emit("trip:join", { routeId, travelDate }, (result) => {
        setJoinError(result.ok ? "" : result.message ?? "You cannot access this trip.");
      });
    };
    const handleLocation = (update: BusLocationUpdate) => {
      if (update.routeId === routeId && update.travelDate === travelDate) setLocation(update);
    };
    const handleTripError = (payload: { message: string }) => setJoinError(payload.message);
    const handleTripStopped = (trip: { routeId: string; travelDate: string }) => {
      if (trip.routeId === routeId && trip.travelDate === travelDate) setLocation(null);
    };

    socket.on("connect", joinTrip);
    socket.on("bus:locationUpdated", handleLocation);
    socket.on("trip:error", handleTripError);
    socket.on("trip:stopped", handleTripStopped);
    if (socket.connected) joinTrip();
    return () => {
      socket.off("connect", joinTrip);
      socket.off("bus:locationUpdated", handleLocation);
      socket.off("trip:error", handleTripError);
      socket.off("trip:stopped", handleTripStopped);
      if (socket.connected) socket.emit("trip:leave", { routeId, travelDate });
    };
  }, [routeId, socket, travelDate]);

  return (
    <section className="passenger-view live-tracking-view" aria-labelledby="live-tracking-heading">
      <div className="passenger-view-heading tracking-heading">
        <div>
          <p className="eyebrow">ON THE MOVE</p>
          <h2 id="live-tracking-heading">Live bus tracking</h2>
          <p>{route.origin} → {route.destination} · {travelDate}</p>
        </div>
        <button className="btn btn-secondary" type="button" onClick={onBack}>Back to tickets</button>
      </div>

      <div className="tracking-status surface">
        <span className={`tracking-connection-dot${connected ? " is-connected" : ""}`} />
        <span>{connected ? "Live connection ready" : "Connecting to live updates..."}</span>
        {location && (
          <div className="tracking-metrics">
            <span>{location.speed === null ? "Speed unavailable" : `${Math.round(location.speed * 3.6)} km/h`}</span>
            <span>{etaMinutes === null ? "ETA unavailable" : `Destination ETA ~${etaMinutes} min`}</span>
          </div>
        )}
      </div>

      {joinError && <p className="passenger-notice is-error" role="alert">{joinError}</p>}

      <div className="live-map-shell surface">
        <MapContainer
          center={positions[0] ?? ([0, 0] as LatLngExpression)}
          zoom={8}
          scrollWheelZoom
          className="live-map"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {route.stops.length > 1 && <RouteMapBounds bounds={bounds} />}
          {positions.length > 1 && <Polyline positions={positions} pathOptions={{ color: "#10B981", weight: 5, opacity: 0.8 }} />}
          {route.stops.map((stop, index) => (
            <Marker key={`${stop.name}-${index}`} position={[stop.lat, stop.lng]} icon={stopMarkerIcon}>
              <Tooltip>{stop.name}</Tooltip>
            </Marker>
          ))}
          {location && (
            <Marker position={[location.lat, location.lng]} icon={busMarkerIcon} zIndexOffset={1000}>
              <Tooltip direction="top" offset={[0, -18]}>Live bus</Tooltip>
            </Marker>
          )}
        </MapContainer>
        {!location && (
          <div className="map-waiting" role="status">
            <span aria-hidden="true">🚌</span>
            <strong>Waiting for driver to start trip...</strong>
            <p>The bus marker will appear when location sharing begins.</p>
          </div>
        )}
      </div>
      <div className="tracking-stop-list surface">
        <h3>Route stops</h3>
        <ol className="route-stops">
          {route.stops.map((stop) => (
            <li key={stop.name}><span>{stop.name}</span><small>{stop.offsetMinutes === 0 ? "Departure" : `+${stop.offsetMinutes} min`}</small></li>
          ))}
        </ol>
      </div>
    </section>
  );
}
