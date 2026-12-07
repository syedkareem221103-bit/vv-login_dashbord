import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import type { NotificationItem, UserRole } from "../../shared/types";
import Booking from "../models/Booking";
import Bus from "../models/Bus";
import Notification from "../models/Notification";
import Route from "../models/Route";
import Session from "../models/Session";
import User from "../models/User";
import {
  getTravelDayRange,
  isObjectId,
  parseTravelDate,
  tripRoom,
} from "./bookingUtils";
import { hashSessionToken, readSessionCookie } from "./sessionService";
import { sendSmsNotification } from "./smsService";

interface TripRequest {
  routeId: string;
  travelDate: string;
}

interface LocationUpdate extends TripRequest {
  lat: number;
  lng: number;
  speed: number | null;
  heading: number | null;
}

interface SocketAck {
  ok: boolean;
  message?: string;
}

interface ClientToServerEvents {
  "trip:join": (payload: TripRequest, acknowledge?: (result: SocketAck) => void) => void;
  "trip:leave": (payload: TripRequest) => void;
  "driver:locationUpdate": (payload: LocationUpdate) => void;
  "driver:startTrip": (payload: TripRequest, acknowledge?: (result: SocketAck) => void) => void;
  "driver:stopTrip": (payload: TripRequest, acknowledge?: (result: SocketAck) => void) => void;
  "driver:tripStarted": (payload: TripRequest) => void;
}

interface ServerToClientEvents {
  "bus:locationUpdated": (payload: LocationUpdate) => void;
  "notification:new": (notification: NotificationItem) => void;
  "trip:started": (payload: TripRequest) => void;
  "trip:stopped": (payload: TripRequest) => void;
  "trip:error": (payload: { message: string }) => void;
}

interface InterServerEvents {}

interface SocketData {
  userId: string;
  role: UserRole;
}

type AuthenticatedSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

const activeBookingStatuses = ["pending", "confirmed", "boarded"] as const;
const tripStopProgress = new Map<string, number>();
const startedTrips = new Set<string>();
let socketServer: AuthenticatedSocketServer | null = null;

export function emitUserNotification(userId: string, notification: NotificationItem): void {
  socketServer?.to(`user_${userId}`).emit("notification:new", notification);
}

function isValidLocation(payload: LocationUpdate): boolean {
  return (
    Number.isFinite(payload.lat) &&
    payload.lat >= -90 &&
    payload.lat <= 90 &&
    Number.isFinite(payload.lng) &&
    payload.lng >= -180 &&
    payload.lng <= 180 &&
    (payload.speed === null || (Number.isFinite(payload.speed) && payload.speed >= 0)) &&
    (payload.heading === null ||
      (Number.isFinite(payload.heading) && payload.heading >= 0 && payload.heading <= 360))
  );
}

function distanceMeters(
  first: { lat: number; lng: number },
  second: { lat: number; lng: number }
): number {
  const radians = (degrees: number) => degrees * (Math.PI / 180);
  const latitudeDelta = radians(second.lat - first.lat);
  const longitudeDelta = radians(second.lng - first.lng);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(first.lat)) *
      Math.cos(radians(second.lat)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function reportSocketFailure(operation: string, error: unknown): void {
  const detail = error instanceof Error ? error.message : "Unknown error";
  console.error(`Socket ${operation} failed: ${detail}`);
}

async function isAssignedDriver(userId: string, routeId: string): Promise<boolean> {
  const route = await Route.findById(routeId).select("assignedBusId").lean().exec();
  if (!route) return false;
  const bus = await Bus.findById(route.assignedBusId).select("driverId").lean().exec();
  return bus?.driverId?.toString() === userId;
}

async function canOperateTrip(userId: string, role: UserRole, routeId: string): Promise<boolean> {
  if (role === "admin") return Boolean(await Route.exists({ _id: routeId }).exec());
  return role === "driver" && isAssignedDriver(userId, routeId);
}

async function canJoinTrip(userId: string, role: UserRole, routeId: string, date: Date): Promise<boolean> {
  if (role === "admin") return true;
  if (role === "driver") return isAssignedDriver(userId, routeId);
  return Boolean(
    await Booking.exists({
      userId,
      routeId,
      travelDate: getTravelDayRange(date),
      bookingStatus: { $in: activeBookingStatuses },
    }).exec()
  );
}

async function notifyTripPassengers(
  io: AuthenticatedSocketServer,
  routeId: string,
  travelDate: Date,
  title: string,
  message: string,
  type: "trip_start" | "bus_approaching"
): Promise<void> {
  const bookings = await Booking.find({
    routeId,
    travelDate: getTravelDayRange(travelDate),
    bookingStatus: { $in: activeBookingStatuses },
  })
    .select("userId")
    .lean()
    .exec();
  const userIds = [...new Set(bookings.map((booking) => booking.userId.toString()))];
  await Promise.all(
    userIds.map(async (userId) => {
      const [notification] = await Notification.create([{
        userId,
        title,
        message,
        type,
      }]);
      const item: NotificationItem = {
        id: notification._id.toString(),
        title: notification.title,
        message: notification.message,
        type: notification.type,
        createdAt: notification.createdAt.toISOString(),
        readAt: null,
      };
      io.to(`user_${userId}`).emit("notification:new", item);
      sendSmsNotification(userId, title, message);
    })
  );
}

function scheduledStopArrival(departureTime: string, offsetMinutes: number): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(departureTime);
  if (!match) return "the scheduled time";

  const totalMinutes = (Number(match[1]) * 60 + Number(match[2]) + offsetMinutes) % 1440;
  const hours = Math.floor(totalMinutes / 60).toString().padStart(2, "0");
  const minutes = (totalMinutes % 60).toString().padStart(2, "0");
  return `${hours}:${minutes} local time`;
}

export function attachSocketServer(httpServer: HttpServer): AuthenticatedSocketServer {
  const configuredOrigins = process.env.FRONTEND_ORIGIN
    ?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const allowedOrigins = configuredOrigins?.length
    ? configuredOrigins
    : ["http://routezy.duckdns.org:5173"];
  const io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(
    httpServer,
    {
      cors: {
        origin: true,
        credentials: true,
      },
    }
  );
  socketServer = io;

  io.use(async (socket, next) => {
    try {
      const origin = socket.handshake.headers.origin;
      const forwardedProtocol = socket.handshake.headers["x-forwarded-proto"];
      const protocol = typeof forwardedProtocol === "string"
        ? forwardedProtocol.split(",")[0].trim()
        : "http";
      const sameOrigin = origin === `${protocol}://${socket.handshake.headers.host}`;
      if (origin && !sameOrigin && !allowedOrigins.includes(origin)) {
        next(new Error("Origin is not allowed."));
        return;
      }

      const token = readSessionCookie(socket.handshake.headers.cookie);
      if (!token) {
        next(new Error("Authentication required."));
        return;
      }
      const session = await Session.findOne({
        tokenHash: hashSessionToken(token),
        expiresAt: { $gt: new Date() },
      }).exec();
      if (!session) {
        next(new Error("Session is invalid or expired."));
        return;
      }
      const user = await User.findById(session.userId).select("_id role").exec();
      if (!user) {
        next(new Error("Authentication required."));
        return;
      }
      socket.data.userId = user._id.toString();
      socket.data.role = user.role;
      next();
    } catch (error) {
      next(error instanceof Error ? error : new Error("Socket authentication failed."));
    }
  });

  io.on("connection", (socket) => {
    socket.join(`user_${socket.data.userId}`);

    socket.on("trip:join", (payload, acknowledge) => {
      const respond = (result: SocketAck) => acknowledge?.(result);
      void (async () => {
        const travelDate = parseTravelDate(payload?.travelDate);
        if (!isObjectId(payload?.routeId) || !travelDate) {
          respond({ ok: false, message: "Invalid trip details." });
          return;
        }
        const permitted = await canJoinTrip(
          socket.data.userId,
          socket.data.role,
          payload.routeId,
          travelDate
        );
        if (!permitted) {
          respond({ ok: false, message: "You are not booked or assigned to this trip." });
          return;
        }
        socket.join(tripRoom(payload.routeId, travelDate));
        respond({ ok: true });
      })().catch((error: unknown) => {
        reportSocketFailure("trip join", error);
        respond({ ok: false, message: "The trip could not be joined." });
      });
    });

    socket.on("trip:leave", (payload) => {
      const travelDate = parseTravelDate(payload?.travelDate);
      if (isObjectId(payload?.routeId) && travelDate) {
        socket.leave(tripRoom(payload.routeId, travelDate));
      }
    });

    socket.on("driver:locationUpdate", (payload) => {
      void (async () => {
        const travelDate = parseTravelDate(payload?.travelDate);
        if (
          (socket.data.role !== "driver" && socket.data.role !== "admin") ||
          !isObjectId(payload?.routeId) ||
          !travelDate ||
          !isValidLocation(payload)
        ) {
          socket.emit("trip:error", { message: "Invalid location update or driver permission." });
          return;
        }
        const room = tripRoom(payload.routeId, travelDate);
        if (!(await canOperateTrip(socket.data.userId, socket.data.role, payload.routeId))) {
          socket.emit("trip:error", { message: "You are not assigned to this route." });
          return;
        }
        if (!startedTrips.has(room)) {
          socket.emit("trip:error", { message: "Start the trip before broadcasting location." });
          return;
        }
        socket.join(room);
        io.to(room).emit("bus:locationUpdated", payload);

        const route = await Route.findById(payload.routeId)
          .select("stops departureTime")
          .lean()
          .exec();
        if (!route || route.stops.length < 2) return;
        const nextStopIndex = tripStopProgress.get(room) ?? 1;
        const nextStop = route.stops[nextStopIndex];
        if (!nextStop || distanceMeters(payload, nextStop) > 1_000) return;

        tripStopProgress.set(room, nextStopIndex + 1);
        await notifyTripPassengers(
          io,
          payload.routeId,
          travelDate,
          "Bus approaching",
          `The bus is approaching ${nextStop.name}. Scheduled arrival is about ${scheduledStopArrival(
            route.departureTime,
            nextStop.offsetMinutes
          )}.`,
          "bus_approaching"
        );
      })().catch((error: unknown) => {
        reportSocketFailure("driver location update", error);
        socket.emit("trip:error", { message: "Location update could not be processed." });
      });
    });

    const handleTripStart = (payload: TripRequest, acknowledge?: (result: SocketAck) => void) => {
      const respond = (result: SocketAck) => acknowledge?.(result);
      void (async () => {
        const travelDate = parseTravelDate(payload?.travelDate);
        if (
          (socket.data.role !== "driver" && socket.data.role !== "admin") ||
          !isObjectId(payload?.routeId) ||
          !travelDate ||
          !(await canOperateTrip(socket.data.userId, socket.data.role, payload.routeId))
        ) {
          respond({ ok: false, message: "You are not authorized to start this trip." });
          return;
        }

        const room = tripRoom(payload.routeId, travelDate);
        socket.join(room);
        if (!startedTrips.has(room)) {
          startedTrips.add(room);
          io.to(room).emit("trip:started", payload);
          await notifyTripPassengers(
            io,
            payload.routeId,
            travelDate,
            "Trip started",
            "Your bus trip has started.",
            "trip_start"
          );
        }
        respond({ ok: true });
      })().catch((error: unknown) => {
        reportSocketFailure("trip start", error);
        respond({ ok: false, message: "The trip could not be started." });
      });
    };

    socket.on("driver:startTrip", handleTripStart);
    socket.on("driver:tripStarted", (payload) => handleTripStart(payload));

    socket.on("driver:stopTrip", (payload, acknowledge) => {
      const respond = (result: SocketAck) => acknowledge?.(result);
      void (async () => {
        const travelDate = parseTravelDate(payload?.travelDate);
        if (
          (socket.data.role !== "driver" && socket.data.role !== "admin") ||
          !isObjectId(payload?.routeId) ||
          !travelDate ||
          !(await canOperateTrip(socket.data.userId, socket.data.role, payload.routeId))
        ) {
          respond({ ok: false, message: "You are not authorized to stop this trip." });
          return;
        }
        const room = tripRoom(payload.routeId, travelDate);
        startedTrips.delete(room);
        tripStopProgress.delete(room);
        io.to(room).emit("trip:stopped", payload);
        respond({ ok: true });
      })().catch((error: unknown) => {
        reportSocketFailure("trip stop", error);
        respond({ ok: false, message: "The trip could not be stopped." });
      });
    });
  });

  return io;
}
