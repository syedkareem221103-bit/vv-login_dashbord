import mongoose, { Schema, Types } from "mongoose";

export interface ISession {
  userId: Types.ObjectId;
  tokenHash: string;
  csrfToken: string;
  expiresAt: Date;
  createdAt: Date;
}

const sessionSchema = new Schema<ISession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    csrfToken: { type: String, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const Session = mongoose.model<ISession>("Session", sessionSchema);

export default Session;
