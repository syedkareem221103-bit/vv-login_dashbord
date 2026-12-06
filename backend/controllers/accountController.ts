import type { Request, Response } from "express";
import mongoose from "mongoose";
import Activity from "../models/Activity";
import Notification from "../models/Notification";
import Session from "../models/Session";
import User from "../models/User";
import type { ApiResponse, ChangePasswordBody, DeleteAccountBody, PublicUser, UpdateAccountBody } from "../../shared/types";
import { createSession, clearSessionCookie, setSessionCookie } from "../services/sessionService";
import { recordAudit } from "../services/auditService";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function publicUser(user: {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  phoneNumber?: string;
  dept: string;
  role: PublicUser["role"];
  createdAt: Date;
}): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phoneNumber: user.phoneNumber ?? null,
    dept: user.dept,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function getCurrentUser(req: Request, res: Response<ApiResponse>): Promise<void> {
  const auth = req.auth;
  if (!auth) {
    res.status(401).json({ message: "Please log in to continue." });
    return;
  }

  res.json({
    message: "Current account loaded.",
    user: publicUser(auth.user),
    csrfToken: auth.csrfToken,
  });
}

export async function updateProfile(
  req: Request<{}, ApiResponse, Partial<UpdateAccountBody>>,
  res: Response<ApiResponse>
): Promise<void> {
  const auth = req.auth;
  const body: unknown = req.body;
  if (!auth || !isRecord(body)) {
    res.status(400).json({ message: "Please enter your username, email, and current password." });
    return;
  }

  const { name, email, dept, currentPassword } = body;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 80 ||
    typeof email !== "string" ||
    email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    (dept !== undefined &&
      (typeof dept !== "string" || !dept.trim() || dept.trim().length > 80)) ||
    typeof currentPassword !== "string" ||
    !currentPassword ||
    currentPassword.length > 128
  ) {
    res.status(400).json({ message: "Enter a valid username, email, and current password." });
    return;
  }

  if (!(await Bun.password.verify(currentPassword, auth.user.password))) {
    res.status(401).json({ message: "Your current password is incorrect." });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await User.findOne({
    email: normalizedEmail,
    _id: { $ne: auth.userId },
  }).exec();
  if (existingUser) {
    res.status(409).json({ message: "That email address is already in use." });
    return;
  }

  auth.user.name = name.trim();
  auth.user.email = normalizedEmail;
  if (typeof dept === "string") auth.user.dept = dept.trim();

  try {
    await auth.user.save();
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === 11000) {
      res.status(409).json({ message: "That email address is already in use." });
      return;
    }
    throw error;
  }

  await recordAudit(
    auth.userId,
    { title: "Profile updated", description: "Your username or email was updated." },
    { title: "Profile updated", message: "Your account profile details were changed." }
  );

  res.json({
    message: "Your profile has been updated.",
    user: publicUser(auth.user),
  });
}

export async function changePassword(
  req: Request<{}, ApiResponse, Partial<ChangePasswordBody>>,
  res: Response<ApiResponse>
): Promise<void> {
  const auth = req.auth;
  const body: unknown = req.body;
  if (!auth || !isRecord(body)) {
    res.status(400).json({ message: "Enter your current password and a new password." });
    return;
  }

  const { currentPassword, newPassword } = body;
  if (
    typeof currentPassword !== "string" ||
    !currentPassword ||
    currentPassword.length > 128 ||
    typeof newPassword !== "string" ||
    newPassword.length < 6 ||
    newPassword.length > 128
  ) {
    res.status(400).json({ message: "Your new password must be between 6 and 128 characters." });
    return;
  }

  if (!(await Bun.password.verify(currentPassword, auth.user.password))) {
    res.status(401).json({ message: "Your current password is incorrect." });
    return;
  }

  auth.user.password = await Bun.password.hash(newPassword);
  await auth.user.save();

  const newSession = await createSession(auth.userId);
  await Session.deleteMany({
    userId: auth.userId,
    _id: { $ne: new mongoose.Types.ObjectId(newSession.id) },
  }).exec();
  setSessionCookie(res, newSession.token);

  await recordAudit(
    auth.userId,
    { title: "Password changed", description: "Your account password was changed." },
    { title: "Password changed", message: "Your account password was changed successfully." }
  );

  res.json({
    message: "Your password has been changed. Other sessions have been signed out.",
    user: publicUser(auth.user),
    csrfToken: newSession.csrfToken,
  });
}

export async function logout(req: Request, res: Response<ApiResponse>): Promise<void> {
  const auth = req.auth;
  if (!auth) {
    clearSessionCookie(res);
    res.status(401).json({ message: "Please log in to continue." });
    return;
  }

  await recordAudit(auth.userId, { title: "Signed out", description: "You signed out of your account." });
  await Session.deleteOne({ _id: auth.sessionId }).exec();
  clearSessionCookie(res);
  res.json({ message: "You have been logged out." });
}

export async function deleteAccount(
  req: Request<{}, ApiResponse, Partial<DeleteAccountBody>>,
  res: Response<ApiResponse>
): Promise<void> {
  const auth = req.auth;
  const body: unknown = req.body;
  if (!auth || !isRecord(body) || typeof body.password !== "string" || !body.password) {
    res.status(400).json({ message: "Enter your current password to delete your account." });
    return;
  }

  if (!(await Bun.password.verify(body.password, auth.user.password))) {
    res.status(401).json({ message: "Your current password is incorrect." });
    return;
  }

  await Promise.all([
    Session.deleteMany({ userId: auth.userId }).exec(),
    Activity.deleteMany({ userId: auth.userId }).exec(),
    Notification.deleteMany({ userId: auth.userId }).exec(),
  ]);
  await User.deleteOne({ _id: auth.userId }).exec();
  clearSessionCookie(res);
  res.json({ message: "Your account has been permanently deleted." });
}
