import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { NotificationItem } from "../../shared/types";

export interface TripRequest {
  routeId: string;
  travelDate: string;
}

export interface BusLocationUpdate extends TripRequest {
  lat: number;
  lng: number;
  speed: number | null;
  heading: number | null;
}

interface SocketAck {
  ok: boolean;
  message?: string;
}

interface ServerToClientEvents {
  "notification:new": (notification: NotificationItem) => void;
  "bus:locationUpdated": (location: BusLocationUpdate) => void;
  "trip:started": (trip: TripRequest) => void;
  "trip:stopped": (trip: TripRequest) => void;
  "trip:error": (payload: { message: string }) => void;
}

interface ClientToServerEvents {
  "trip:join": (trip: TripRequest, acknowledge?: (result: SocketAck) => void) => void;
  "trip:leave": (trip: TripRequest) => void;
  "driver:startTrip": (trip: TripRequest, acknowledge?: (result: SocketAck) => void) => void;
  "driver:stopTrip": (trip: TripRequest, acknowledge?: (result: SocketAck) => void) => void;
  "driver:locationUpdate": (location: BusLocationUpdate) => void;
}

export type PassengerSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function useSocket(enabled: boolean) {
  const [socket, setSocket] = useState<PassengerSocket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setSocket(null);
      setConnected(false);
      return;
    }

    const client: PassengerSocket = io({ withCredentials: true });
    const handleConnect = () => setConnected(true);
    const handleDisconnect = () => setConnected(false);
    client.on("connect", handleConnect);
    client.on("disconnect", handleDisconnect);
    setSocket(client);

    return () => {
      client.off("connect", handleConnect);
      client.off("disconnect", handleDisconnect);
      client.disconnect();
      setConnected(false);
    };
  }, [enabled]);

  return { socket, connected };
}
