import mongoose from "mongoose";
import type { UserRole } from "../../shared/types";
import { connectDatabase } from "../config/database";
import Bus from "../models/Bus";
import User from "../models/User";

const [emailArgument, roleArgument] = process.argv.slice(2);
const roles: UserRole[] = ["passenger", "driver", "admin"];

try {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required to change an account role.");
  }
  if (!emailArgument || !roleArgument || !roles.includes(roleArgument as UserRole)) {
    throw new Error("Usage: bun run --cwd backend set-role <email> <passenger|driver|admin>");
  }

  await connectDatabase(process.env.MONGODB_URI);
  const user = await User.findOneAndUpdate(
    { email: emailArgument.trim().toLowerCase() },
    { $set: { role: roleArgument as UserRole } },
    { returnDocument: "after", runValidators: true }
  ).exec();
  if (!user) {
    throw new Error(`No account found for ${emailArgument.trim().toLowerCase()}.`);
  }

  if (user.role !== "driver") {
    await Bus.updateMany({ driverId: user._id }, { $set: { driverId: null } }).exec();
  }
  console.log(`Updated ${user.email} to role ${user.role}.`);
} catch (error) {
  const message = error instanceof Error ? error.message : "Unknown role update error.";
  console.error(message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
