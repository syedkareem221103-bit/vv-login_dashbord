import mongoose, { Schema, Types } from "mongoose";
import type { BusType, SeatLayout } from "../../shared/types";

export interface IBus {
  busNumber: string;
  operatorName: string;
  busType: BusType;
  totalSeats: number;
  seatLayout: SeatLayout;
  driverId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const busSchema = new Schema<IBus>(
  {
    busNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    operatorName: { type: String, required: true, trim: true },
    busType: {
      type: String,
      enum: ["seater", "semi-sleeper", "sleeper", "ac-sleeper"],
      required: true,
    },
    totalSeats: { type: Number, required: true, min: 1 },
    seatLayout: { type: [[String]], required: true },
    driverId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

const Bus = mongoose.model<IBus>("Bus", busSchema);

export default Bus;
