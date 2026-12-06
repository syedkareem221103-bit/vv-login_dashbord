import mongoose, { Schema, Types } from "mongoose";
import type { NotificationType } from "../../shared/types";

export interface INotification {
  userId: Types.ObjectId;
  title: string;
  message: string;
  type: NotificationType;
  readAt: Date | null;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, maxlength: 100 },
    message: { type: String, required: true, maxlength: 240 },
    type: {
      type: String,
      enum: ["general", "booking", "booking_confirmation", "trip_start", "bus_approaching"],
      default: "general",
      required: true,
    },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ userId: 1, createdAt: -1 });

const Notification = mongoose.model<INotification>("Notification", notificationSchema);

export default Notification;
