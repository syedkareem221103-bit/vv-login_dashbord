import mongoose, { Schema, Types } from "mongoose";

export interface IActivity {
  userId: Types.ObjectId;
  title: string;
  description: string;
  createdAt: Date;
}

const activitySchema = new Schema<IActivity>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, maxlength: 100 },
    description: { type: String, required: true, maxlength: 240 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

activitySchema.index({ userId: 1, createdAt: -1 });

const Activity = mongoose.model<IActivity>("Activity", activitySchema);

export default Activity;
