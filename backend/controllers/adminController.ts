import type { Request, Response } from "express";
import mongoose from "mongoose";
import Bus from "../models/Bus";
import Route from "../models/Route";
import User from "../models/User";
import type { BusType, RouteStop, UserRole } from "../../shared/types";

const busTypes: BusType[] = ["seater", "semi-sleeper", "sleeper", "ac-sleeper"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRouteStop(value: unknown): value is RouteStop {
  if (!isRecord(value)) return false;
  return (
    typeof value.name === "string" &&
    !!value.name.trim() &&
    typeof value.lat === "number" &&
    Number.isFinite(value.lat) &&
    value.lat >= -90 &&
    value.lat <= 90 &&
    typeof value.lng === "number" &&
    Number.isFinite(value.lng) &&
    value.lng >= -180 &&
    value.lng <= 180 &&
    typeof value.offsetMinutes === "number" &&
    Number.isInteger(value.offsetMinutes) &&
    value.offsetMinutes >= 0
  );
}

export async function createBus(req: Request, res: Response): Promise<void> {
  const body: unknown = req.body;
  if (
    !isRecord(body) ||
    typeof body.busNumber !== "string" ||
    !body.busNumber.trim() ||
    typeof body.operatorName !== "string" ||
    !body.operatorName.trim() ||
    typeof body.busType !== "string" ||
    !busTypes.includes(body.busType as BusType) ||
    typeof body.totalSeats !== "number" ||
    !Number.isInteger(body.totalSeats) ||
    body.totalSeats < 1 ||
    !Array.isArray(body.seatLayout) ||
    !body.seatLayout.every((row) => Array.isArray(row) && row.every((seat) => typeof seat === "string"))
  ) {
    res.status(400).json({ message: "Provide valid bus details and a seat layout." });
    return;
  }
  const seatLayout = body.seatLayout as string[][];
  const seats = seatLayout.flat().filter(Boolean);
  if (seats.length !== body.totalSeats || new Set(seats).size !== seats.length) {
    res.status(400).json({ message: "Seat layout must contain exactly totalSeats unique seat labels." });
    return;
  }

  let driverId: mongoose.Types.ObjectId | null = null;
  if (body.driverId !== undefined && body.driverId !== null) {
    if (typeof body.driverId !== "string" || !mongoose.isObjectIdOrHexString(body.driverId)) {
      res.status(400).json({ message: "driverId must identify an existing driver account." });
      return;
    }
    const driver = await User.findOne({ _id: body.driverId, role: "driver" }).select("_id").exec();
    if (!driver) {
      res.status(400).json({ message: "driverId must identify an existing driver account." });
      return;
    }
    driverId = driver._id;
  }

  try {
    const bus = await Bus.create({
      busNumber: body.busNumber.trim(),
      operatorName: body.operatorName.trim(),
      busType: body.busType as BusType,
      totalSeats: body.totalSeats,
      seatLayout,
      driverId,
    });
    res.status(201).json({ message: "Bus created.", bus });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      res.status(409).json({ message: "A bus with that bus number already exists." });
      return;
    }
    throw error;
  }
}

export async function createRoute(req: Request, res: Response): Promise<void> {
  const body: unknown = req.body;
  if (
    !isRecord(body) ||
    typeof body.origin !== "string" ||
    !body.origin.trim() ||
    typeof body.destination !== "string" ||
    !body.destination.trim() ||
    !Array.isArray(body.stops) ||
    body.stops.length < 2 ||
    !body.stops.every(isRouteStop) ||
    typeof body.departureTime !== "string" ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(body.departureTime) ||
    typeof body.arrivalTime !== "string" ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(body.arrivalTime) ||
    typeof body.baseFare !== "number" ||
    !Number.isFinite(body.baseFare) ||
    body.baseFare < 0 ||
    typeof body.assignedBusId !== "string" ||
    !mongoose.isObjectIdOrHexString(body.assignedBusId)
  ) {
    res.status(400).json({ message: "Provide valid route details, stops, times, fare, and assigned bus." });
    return;
  }

  const bus = await Bus.findById(body.assignedBusId).select("_id").exec();
  if (!bus) {
    res.status(400).json({ message: "assignedBusId must identify an existing bus." });
    return;
  }
  const route = await Route.create({
    origin: body.origin.trim(),
    destination: body.destination.trim(),
    stops: body.stops,
    departureTime: body.departureTime,
    arrivalTime: body.arrivalTime,
    baseFare: body.baseFare,
    assignedBusId: bus._id,
  });
  res.status(201).json({ message: "Route created.", route });
}

export async function getAdminOverview(_req: Request, res: Response): Promise<void> {
  const [buses, routes, users] = await Promise.all([
    Bus.find().sort({ busNumber: 1 }).lean().exec(),
    Route.find().sort({ origin: 1, destination: 1 }).lean().exec(),
    User.find().select("_id name email role").sort({ name: 1 }).lean().exec(),
  ]);
  const driverIds = buses.flatMap((bus) => (bus.driverId ? [bus.driverId] : []));
  const drivers = await User.find({ _id: { $in: driverIds } }).select("_id name").lean().exec();
  const busById = new Map(buses.map((bus) => [bus._id.toString(), bus]));
  const driverNameById = new Map(drivers.map((driver) => [driver._id.toString(), driver.name]));

  res.json({
    message: "Admin overview loaded.",
    adminOverview: {
      buses: buses.map((bus) => ({
        id: bus._id.toString(),
        busNumber: bus.busNumber,
        operatorName: bus.operatorName,
        busType: bus.busType,
        totalSeats: bus.totalSeats,
        seatLayout: bus.seatLayout,
        driverId: bus.driverId?.toString() ?? null,
        driverName: bus.driverId ? driverNameById.get(bus.driverId.toString()) ?? null : null,
      })),
      routes: routes.flatMap((route) => {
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
          assignedBusId: bus._id.toString(),
          bus: {
            id: bus._id.toString(),
            busNumber: bus.busNumber,
            operatorName: bus.operatorName,
            busType: bus.busType,
            totalSeats: bus.totalSeats,
            seatLayout: bus.seatLayout,
          },
        }];
      }),
      users: users.map((user) => ({
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      })),
    },
  });
}

export async function updateUserRole(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const body: unknown = req.body;
  const roles: UserRole[] = ["passenger", "driver", "admin"];
  if (
    !mongoose.isObjectIdOrHexString(id) ||
    !isRecord(body) ||
    typeof body.role !== "string" ||
    !roles.includes(body.role as UserRole)
  ) {
    res.status(400).json({ message: "Provide a valid user ID and role." });
    return;
  }

  const user = await User.findById(id).exec();
  if (!user) {
    res.status(404).json({ message: "User not found." });
    return;
  }
  const nextRole = body.role as UserRole;
  if (user.role === "admin" && nextRole !== "admin") {
    const adminCount = await User.countDocuments({ role: "admin" }).exec();
    if (adminCount <= 1) {
      res.status(409).json({ message: "The last administrator cannot be demoted." });
      return;
    }
  }

  user.role = nextRole;
  await user.save();
  if (nextRole !== "driver") {
    await Bus.updateMany({ driverId: user._id }, { $set: { driverId: null } }).exec();
  }
  res.json({
    message: "User role updated.",
    user: { id: user._id.toString(), name: user.name, email: user.email, role: user.role },
  });
}

export async function assignBusDriver(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const body: unknown = req.body;
  if (
    !mongoose.isObjectIdOrHexString(id) ||
    !isRecord(body) ||
    !(body.driverId === null || typeof body.driverId === "string")
  ) {
    res.status(400).json({ message: "Provide a valid bus ID and driver ID (or null to unassign)." });
    return;
  }

  let driverId: mongoose.Types.ObjectId | null = null;
  if (body.driverId !== null) {
    if (!mongoose.isObjectIdOrHexString(body.driverId)) {
      res.status(400).json({ message: "driverId must identify an existing driver account." });
      return;
    }
    const driver = await User.findOne({ _id: body.driverId, role: "driver" }).select("_id").exec();
    if (!driver) {
      res.status(400).json({ message: "driverId must identify an existing driver account." });
      return;
    }
    driverId = driver._id;
  }

  const bus = await Bus.findOneAndUpdate(
    { _id: id },
    { $set: { driverId } },
    { returnDocument: "after", runValidators: true }
  ).exec();
  if (!bus) {
    res.status(404).json({ message: "Bus not found." });
    return;
  }
  res.json({
    message: "Bus assignment updated.",
    bus: { id: bus._id.toString(), busNumber: bus.busNumber, driverId: bus.driverId?.toString() ?? null },
  });
}
