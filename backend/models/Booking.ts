import { randomUUID } from "node:crypto";
import mongoose, { Schema, Types } from "mongoose";
import {
  ACCESSIBILITY_NEEDS,
  PASSENGER_GENDERS,
  type BookingStatus,
  type PassengerDetails,
  type PaymentStatus,
} from "../../shared/types";

export interface IBooking {
  userId: Types.ObjectId;
  routeId: Types.ObjectId;
  travelDate: Date;
  seatsBooked: string[];
  passengerDetails?: PassengerDetails;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  ticketCode: string;
  createdAt: Date;
  updatedAt: Date;
}

const passengerDetailsSchema = new Schema<PassengerDetails>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    age: {
      type: Number,
      required: true,
      min: 0,
      max: 120,
      validate: { validator: Number.isInteger, message: "Age must be a whole number." },
    },
    gender: { type: String, enum: PASSENGER_GENDERS, required: true },
    accessibilityNeeds: {
      type: [{ type: String, enum: ACCESSIBILITY_NEEDS }],
      default: [],
    },
    accessibilityNote: { type: String, trim: true, maxlength: 240 },
  },
  { _id: false }
);

const bookingSchema = new Schema<IBooking>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    routeId: { type: Schema.Types.ObjectId, ref: "Route", required: true },
    travelDate: { type: Date, required: true },
    seatsBooked: { type: [String], required: true, validate: [(seats: string[]) => seats.length > 0, "At least one seat is required."] },
    passengerDetails: { type: passengerDetailsSchema, required: true },
    totalAmount: { type: Number, required: true, min: 0 },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
      required: true,
    },
    bookingStatus: {
      type: String,
      enum: ["pending", "confirmed", "boarded", "cancelled", "completed"],
      default: "pending",
      required: true,
    },
    ticketCode: { type: String, required: true, unique: true, default: () => randomUUID().toString() },
  },
  { timestamps: true }
);

bookingSchema.index({ routeId: 1, travelDate: 1 });
bookingSchema.index({ userId: 1, travelDate: -1 });
bookingSchema.index(
  { routeId: 1, travelDate: 1, seatsBooked: 1 },
  { unique: true, name: "unique_route_date_seat" }
);

const Booking = mongoose.model<IBooking>("Booking", bookingSchema);

export default Booking;
