import type { Request, Response } from "express";
import mongoose from "mongoose";
import Booking from "../models/Booking";
import Bus from "../models/Bus";
import Route from "../models/Route";
import type { DriverRouteSummary } from "../../shared/types";
import { getTravelDayRange, parseTravelDate } from "../services/bookingUtils";

const activeBookingStatuses = ["pending", "confirmed", "boarded"] as const;

export async function getDriverRoutes(req: Request, res: Response): Promise<void> {
  const dateValue = req.query.date;
  const travelDate = dateValue === undefined
    ? new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`)
    : parseTravelDate(dateValue);
  if (!travelDate) {
    res.status(400).json({ message: "Provide a valid travel date (YYYY-MM-DD)." });
    return;
  }
  if (!req.auth) {
    res.status(401).json({ message: "Please log in to continue." });
    return;
  }

  const assignedBuses = req.auth.user.role === "admin"
    ? await Bus.find().select("_id").lean().exec()
    : await Bus.find({ driverId: req.auth.userId }).select("_id").lean().exec();
  const routes = await Route.find({
    assignedBusId: { $in: assignedBuses.map((bus) => bus._id) },
  })
    .sort({ departureTime: 1 })
    .lean()
    .exec();
  const buses = await Bus.find({ _id: { $in: routes.map((route) => route.assignedBusId) } })
    .lean()
    .exec();
  const groupedBookings = await Booking.aggregate<{
    _id: mongoose.Types.ObjectId;
    bookingCount: number;
  }>([
    {
      $match: {
        routeId: { $in: routes.map((route) => route._id) },
        travelDate: getTravelDayRange(travelDate),
        bookingStatus: { $in: activeBookingStatuses },
      },
    },
    { $group: { _id: "$routeId", bookingCount: { $sum: 1 } } },
  ]).exec();
  const busById = new Map(buses.map((bus) => [bus._id.toString(), bus]));
  const bookingsByRoute = new Map(groupedBookings.map((row) => [row._id.toString(), row.bookingCount]));

  const driverRoutes: DriverRouteSummary[] = routes.flatMap((route) => {
    const bus = busById.get(route.assignedBusId.toString());
    if (!bus) return [];
    return [{
      id: route._id.toString(),
      origin: route.origin,
      destination: route.destination,
      stops: route.stops,
      departureTime: route.departureTime,
      arrivalTime: route.arrivalTime,
      baseFare: route.baseFare,
      bus: {
        id: bus._id.toString(),
        busNumber: bus.busNumber,
        operatorName: bus.operatorName,
        busType: bus.busType,
        totalSeats: bus.totalSeats,
        seatLayout: bus.seatLayout,
      },
      bookingCount: bookingsByRoute.get(route._id.toString()) ?? 0,
    }];
  });

  res.json({
    message: "Assigned routes loaded.",
    travelDate: travelDate.toISOString().slice(0, 10),
    driverRoutes,
  });
}
