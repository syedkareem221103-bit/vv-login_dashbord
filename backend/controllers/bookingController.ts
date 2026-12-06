import type { Request, Response } from "express";
import mongoose from "mongoose";
import Activity from "../models/Activity";
import Booking, { type IBooking } from "../models/Booking";
import Bus from "../models/Bus";
import Notification from "../models/Notification";
import Route from "../models/Route";
import User from "../models/User";
import type { NotificationItem } from "../../shared/types";
import { emitUserNotification } from "../services/socket";
import { getTravelDayRange, isObjectId, parseTravelDate } from "../services/bookingUtils";
import { sendSmsNotification } from "../services/smsService";
import { parsePassengerDetails } from "../services/passengerDetails";

const activeBookingStatuses = ["pending", "confirmed", "boarded"] as const;

function hasDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

export async function createBooking(req: Request, res: Response): Promise<void> {
  const auth = req.auth;
  const { routeId, travelDate: dateValue, seatsBooked } = req.body ?? {};
  const passengerDetails = parsePassengerDetails(req.body?.passengerDetails);
  const travelDate = parseTravelDate(dateValue);
  if (
    !auth ||
    !isObjectId(routeId) ||
    !travelDate ||
    !Array.isArray(seatsBooked) ||
    seatsBooked.length === 0 ||
    !seatsBooked.every((seat: unknown) => typeof seat === "string" && seat.trim() === seat && seat.length > 0) ||
    new Set(seatsBooked).size !== seatsBooked.length
  ) {
    res.status(400).json({ message: "Provide a route, valid travel date, and unique seat numbers." });
    return;
  }
  if (!passengerDetails) {
    res.status(400).json({
      message: "Provide the lead passenger's name, exact age, gender, and valid accessibility selections.",
    });
    return;
  }

  const route = await Route.findById(routeId).exec();
  if (!route) {
    res.status(404).json({ message: "Route not found." });
    return;
  }
  const bus = await Bus.findById(route.assignedBusId).exec();
  if (!bus) {
    res.status(409).json({ message: "This route does not have an available bus." });
    return;
  }
  const validSeats = new Set(bus.seatLayout.flat().filter(Boolean));
  if (seatsBooked.some((seat: string) => !validSeats.has(seat)) || seatsBooked.length > bus.totalSeats) {
    res.status(400).json({ message: "One or more selected seats are not available on this bus." });
    return;
  }

  await Booking.init();
  const session = await mongoose.startSession();
  let booking: (mongoose.HydratedDocument<IBooking> & { _id: mongoose.Types.ObjectId }) | undefined;
  try {
    await session.withTransaction(async () => {
      const existing = await Booking.find({
        routeId,
        travelDate: getTravelDayRange(travelDate),
        bookingStatus: { $in: activeBookingStatuses },
      })
        .select("seatsBooked")
        .session(session)
        .lean()
        .exec();
      const bookedSeats = new Set(existing.flatMap((item) => item.seatsBooked));
      if (seatsBooked.some((seat: string) => bookedSeats.has(seat))) {
        const conflict = new Error("One or more selected seats have already been booked.");
        conflict.name = "SeatConflictError";
        throw conflict;
      }

      const [created] = await Booking.create(
        [{
          userId: auth.userId,
          routeId,
          travelDate,
          seatsBooked,
          passengerDetails,
          totalAmount: route.baseFare * seatsBooked.length,
          paymentStatus: "pending",
          bookingStatus: "confirmed",
        }],
        { session }
      );
      booking = created;
    });
  } catch (error) {
    if (error instanceof Error && error.name === "SeatConflictError") {
      res.status(409).json({ message: error.message });
      return;
    }
    if (hasDuplicateKey(error)) {
      res.status(409).json({ message: "One or more selected seats have just been booked." });
      return;
    }
    throw error;
  } finally {
    await session.endSession();
  }

  if (!booking) throw new Error("Seat booking transaction completed without creating a booking.");

  const message =
    `Your booking for ${seatsBooked.join(", ")} is confirmed. Departure is ${route.departureTime} ` +
    `on ${travelDate.toISOString().slice(0, 10)}.`;
  const [notification] = await Promise.all([
    Notification.create({
      userId: auth.userId,
      title: "Booking confirmed",
      message,
      type: "booking",
    }),
    Activity.create({
      userId: auth.userId,
      title: "Ticket booked",
      description: `${route.origin} to ${route.destination} on ${travelDate.toISOString().slice(0, 10)} — seats ${seatsBooked.join(", ")}.`,
    }),
  ]);
  const notificationItem: NotificationItem = {
    id: notification._id.toString(),
    title: notification.title,
    message: notification.message,
    type: notification.type,
    createdAt: notification.createdAt.toISOString(),
    readAt: null,
  };
  emitUserNotification(auth.userId.toString(), notificationItem);
  sendSmsNotification(
    auth.userId.toString(),
    notification.title,
    `Seats ${seatsBooked.join(", ")} are booked from ${route.origin} to ${route.destination} ` +
      `for ${travelDate.toISOString().slice(0, 10)}. Departure is ${route.departureTime}.`
  );

  res.status(201).json({
    message: "Booking confirmed.",
    booking: {
      id: booking._id.toString(),
      routeId: route._id.toString(),
      travelDate: travelDate.toISOString().slice(0, 10),
      seatsBooked: booking.seatsBooked,
      passengerDetails: booking.passengerDetails,
      totalAmount: booking.totalAmount,
      paymentStatus: booking.paymentStatus,
      bookingStatus: booking.bookingStatus,
      ticketCode: booking.ticketCode,
    },
  });
}

export async function getMyBookings(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ message: "Please log in to continue." });
    return;
  }

  const records = await Booking.find({ userId: req.auth.userId })
    .sort({ travelDate: -1, createdAt: -1 })
    .lean()
    .exec();
  const routes = await Route.find({ _id: { $in: records.map((item) => item.routeId) } })
    .lean()
    .exec();
  const buses = await Bus.find({ _id: { $in: routes.map((route) => route.assignedBusId) } })
    .lean()
    .exec();
  const routeById = new Map(routes.map((route) => [route._id.toString(), route]));
  const busById = new Map(buses.map((bus) => [bus._id.toString(), bus]));

  const bookings = records.map((item) => {
    const route = routeById.get(item.routeId.toString());
    const bus = route ? busById.get(route.assignedBusId.toString()) : null;
    return {
      id: item._id.toString(),
      routeId: item.routeId.toString(),
      route: route && bus
        ? {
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
          }
        : null,
      travelDate: item.travelDate.toISOString().slice(0, 10),
      seatsBooked: item.seatsBooked,
      passengerDetails: item.passengerDetails,
      totalAmount: item.totalAmount,
      paymentStatus: item.paymentStatus,
      bookingStatus: item.bookingStatus,
      ticketCode: item.ticketCode,
      createdAt: item.createdAt.toISOString(),
    };
  });
  res.json({ message: "Your bookings loaded.", bookings });
}

async function completeTicketVerification(
  req: Request,
  res: Response,
  query: { _id?: string; ticketCode: string }
): Promise<void> {
  const auth = req.auth;
  if (!auth) {
    res.status(401).json({ message: "Please log in to continue." });
    return;
  }
  const candidate = await Booking.findOne({
    ...query,
    bookingStatus: { $in: ["pending", "confirmed"] },
  }).exec();
  if (!candidate) {
    res.status(404).json({ message: "Ticket is invalid or has already been used." });
    return;
  }
  if (auth.user.role === "driver") {
    const route = await Route.findById(candidate.routeId).exec();
    const bus = route ? await Bus.findById(route.assignedBusId).exec() : null;
    if (!bus || bus.driverId?.toString() !== auth.userId.toString()) {
      res.status(403).json({ message: "You are not assigned to this trip." });
      return;
    }
  }

  const passenger = await User.findById(candidate.userId).select("name").lean().exec();
  if (!passenger) {
    res.status(404).json({ message: "Passenger account not found." });
    return;
  }

  const booking = await Booking.findOneAndUpdate(
    {
      _id: candidate._id,
      ticketCode: query.ticketCode,
      bookingStatus: { $in: ["pending", "confirmed"] },
    },
    { $set: { bookingStatus: "boarded" } },
    { returnDocument: "after", runValidators: true }
  ).exec();
  if (!booking) {
    res.status(409).json({ message: "Ticket has already been verified." });
    return;
  }

  res.json({
    message: "Ticket verified.",
    verifiedTicket: {
      id: booking._id.toString(),
      ticketCode: booking.ticketCode,
      passengerName: candidate.passengerDetails?.name ?? passenger.name,
      passengerDetails: booking.passengerDetails
        ? {
          age: booking.passengerDetails.age,
            accessibilityNeeds: booking.passengerDetails.accessibilityNeeds,
            accessibilityNote: booking.passengerDetails.accessibilityNote,
          }
        : undefined,
      seatsBooked: booking.seatsBooked,
      bookingStatus: booking.bookingStatus,
    },
  });
}

export async function verifyBooking(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const { ticketCode } = req.body ?? {};
  if (!req.auth || !isObjectId(id) || typeof ticketCode !== "string" || !ticketCode.trim()) {
    res.status(400).json({ message: "Provide a valid booking ID and ticket code." });
    return;
  }
  await completeTicketVerification(req, res, { _id: id, ticketCode: ticketCode.trim() });
}

export async function verifyBookingByCode(req: Request, res: Response): Promise<void> {
  const { ticketCode } = req.body ?? {};
  if (!req.auth || typeof ticketCode !== "string" || !ticketCode.trim()) {
    res.status(400).json({ message: "Provide a valid ticket code." });
    return;
  }
  await completeTicketVerification(req, res, { ticketCode: ticketCode.trim() });
}
