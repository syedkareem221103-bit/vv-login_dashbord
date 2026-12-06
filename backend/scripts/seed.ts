import mongoose from "mongoose";
import { connectDatabase } from "../config/database";
import Bus from "../models/Bus";
import Route from "../models/Route";

const mongoUri = process.env.MONGODB_URI;

if (!mongoUri) {
  throw new Error("MONGODB_URI is required to seed sample buses and routes.");
}

try {
  await connectDatabase(mongoUri);

  const buses = [
    {
      busNumber: "SW-101",
      operatorName: "Routezy Express",
      busType: "seater" as const,
      totalSeats: 12,
      seatLayout: [
        ["A1", "A2", "", "A3", "A4"],
        ["B1", "B2", "", "B3", "B4"],
        ["C1", "C2", "", "C3", "C4"],
      ],
      driverId: null,
    },
    {
      busNumber: "SW-202",
      operatorName: "Routezy Express",
      busType: "semi-sleeper" as const,
      totalSeats: 12,
      seatLayout: [
        ["A1", "A2", "", "A3", "A4"],
        ["B1", "B2", "", "B3", "B4"],
        ["C1", "C2", "", "C3", "C4"],
      ],
      driverId: null,
    },
  ];

  const [firstBus, secondBus] = await Promise.all(
    buses.map(async (bus) => {
      const result = await Bus.findOneAndUpdate(
        { busNumber: bus.busNumber },
        { $set: bus },
        { upsert: true, returnDocument: "after", runValidators: true }
      ).exec();
      if (!result) throw new Error(`Could not seed bus ${bus.busNumber}.`);
      return result;
    })
  );

  const routes = [
    {
      origin: "Bengaluru",
      destination: "Mysuru",
      stops: [
        { name: "Bengaluru", lat: 12.9716, lng: 77.5946, offsetMinutes: 0 },
        { name: "Ramanagara", lat: 12.715, lng: 77.281, offsetMinutes: 60 },
        { name: "Mysuru", lat: 12.2958, lng: 76.6394, offsetMinutes: 180 },
      ],
      departureTime: "08:00",
      arrivalTime: "11:00",
      baseFare: 350,
      assignedBusId: firstBus._id,
    },
    {
      origin: "Mysuru",
      destination: "Bengaluru",
      stops: [
        { name: "Mysuru", lat: 12.2958, lng: 76.6394, offsetMinutes: 0 },
        { name: "Ramanagara", lat: 12.715, lng: 77.281, offsetMinutes: 120 },
        { name: "Bengaluru", lat: 12.9716, lng: 77.5946, offsetMinutes: 180 },
      ],
      departureTime: "14:00",
      arrivalTime: "17:00",
      baseFare: 350,
      assignedBusId: secondBus._id,
    },
  ];

  await Promise.all(
    routes.map((route) =>
      Route.updateOne(
        { origin: route.origin, destination: route.destination, departureTime: route.departureTime },
        { $set: route },
        { upsert: true, runValidators: true }
      ).exec()
    )
  );

  console.log(`Seeded ${buses.length} buses and ${routes.length} routes.`);
} finally {
  await mongoose.disconnect();
}
