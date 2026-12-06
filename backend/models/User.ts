// ------------------------------------------------------------
// models/User.ts
// A "model" describes what a User looks like in the database.
// Mongoose will create a collection called "users" in MongoDB.
// ------------------------------------------------------------

import mongoose, { Schema } from "mongoose";
import type { UserRole } from "../../shared/types";

// 1. A TypeScript interface: the shape of a user in our code
export interface IUser {
  name: string;
  email: string;
  phoneNumber?: string;
  smsConsent?: boolean;
  smsConsentAt?: Date | null;
  dept: string;
  password: string; // this is the HASH, never the real password
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

// 2. A Mongoose schema: the rules for a user in the database
//    <IUser> links the two, so TypeScript knows what fields a user has
const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true, // two users cannot have the same email
      lowercase: true, // "Ravi@Mail.com" is saved as "ravi@mail.com"
      trim: true,
    },
    phoneNumber: {
      type: String,
      trim: true,
    },
    smsConsent: {
      type: Boolean,
      default: false,
    },
    smsConsentAt: {
      type: Date,
      default: null,
    },
    dept: {
      type: String,
      default: "",
      trim: true,
      uppercase: true,
    },
    password: {
      type: String,
      required: true,
      // NOTE: we never save the real password.
      // We save a "hash" (scrambled version) made by Bun.password.
    },
    role: {
      type: String,
      enum: ["passenger", "driver", "admin"],
      default: "passenger",
      required: true,
    },
  },
  {
    timestamps: true, // automatically adds createdAt and updatedAt
  }
);

// 3. The model: what we use to find, create and update users
const User = mongoose.model<IUser>("User", userSchema);

export default User;
