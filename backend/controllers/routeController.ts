import type { Request, Response } from "express";
import Booking from "../models/Booking";
import Bus from "../models/Bus";
import Route from "../models/Route";
import { getTravelDayRange, parseTravelDate } from "../services/bookingUtils";

const activeBookingStatuses = ["pending", "confirmed", "boarded"] as const;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function searchRoutes(req: Request, res: Response): Promise<void> {
  const { from, to } = req.query;
  const travelDate = parseTravelDate(req.query.date);
  if (
    typeof from !== "string" ||
    !from.trim() ||
    typeof to !== "string" ||
    !to.trim() ||
    !travelDate
  ) {
    res.status(400).json({ message: "Provide origin, destination, and a valid travel date (YYYY-MM-DD)." });
    return;
  }

  const routes = await Route.find({
    origin: new RegExp(`^${escapeRegex(from.trim())}$`, "i"),
    destination: new RegExp(`^${escapeRegex(to.trim())}$`, "i"),
  })
    .sort({ departureTime: 1 })
    .lean()
    .exec();
  const routeIds = routes.map((route) => route._id);
  const [buses, bookings] = await Promise.all([
    Bus.find({ _id: { $in: routes.map((route) => route.assignedBusId) } }).lean().exec(),
    Booking.find({
      routeId: { $in: routeIds },
      travelDate: getTravelDayRange(travelDate),
      bookingStatus: { $in: activeBookingStatuses },
    })
      .select("routeId seatsBooked")
      .lean()
      .exec(),
  ]);
  const busById = new Map(buses.map((bus) => [bus._id.toString(), bus]));
  const bookedByRoute = new Map<string, Set<string>>();
  for (const booking of bookings) {
    const routeId = booking.routeId.toString();
    const seats = bookedByRoute.get(routeId) ?? new Set<string>();
    booking.seatsBooked.forEach((seat) => seats.add(seat));
    bookedByRoute.set(routeId, seats);
  }

  res.json({
    message: "Routes loaded.",
    routes: routes.flatMap((route) => {
      const bus = busById.get(route.assignedBusId.toString());
      if (!bus) return [];
      const bookedSeats = [...(bookedByRoute.get(route._id.toString()) ?? new Set<string>())];
      return [{
        id: route._id.toString(),
        origin: route.origin,
        destination: route.destination,
        stops: route.stops,
        departureTime: route.departureTime,
        arrivalTime: route.arrivalTime,
        baseFare: route.baseFare,
        travelDate: travelDate.toISOString().slice(0, 10),
        bus: {
          id: bus._id.toString(),
          busNumber: bus.busNumber,
          operatorName: bus.operatorName,
          busType: bus.busType,
          totalSeats: bus.totalSeats,
          seatLayout: bus.seatLayout,
        },
        bookedSeats,
        availableSeats: Math.max(0, bus.totalSeats - bookedSeats.length),
      }];
    }),
  });
}
