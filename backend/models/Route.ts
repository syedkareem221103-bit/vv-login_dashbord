import mongoose, { Schema, Types } from "mongoose";
import type { RouteStop } from "../../shared/types";

export interface IRoute {
  origin: string;
  destination: string;
  stops: RouteStop[];
  departureTime: string;
  arrivalTime: string;
  baseFare: number;
  assignedBusId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const stopSchema = new Schema<RouteStop>(
  {
    name: { type: String, required: true, trim: true },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    offsetMinutes: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const routeSchema = new Schema<IRoute>(
  {
    origin: { type: String, required: true, trim: true },
    destination: { type: String, required: true, trim: true },
    stops: { type: [stopSchema], required: true, default: [] },
    departureTime: { type: String, required: true, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    arrivalTime: { type: String, required: true, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    baseFare: { type: Number, required: true, min: 0 },
    assignedBusId: { type: Schema.Types.ObjectId, ref: "Bus", required: true },
  },
  { timestamps: true }
);

routeSchema.index({ origin: 1, destination: 1, departureTime: 1 });

const Route = mongoose.model<IRoute>("Route", routeSchema);

export default Route;
