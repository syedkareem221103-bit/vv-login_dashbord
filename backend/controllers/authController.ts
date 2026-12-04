import type { Request, Response } from "express";
import mongoose from "mongoose";
import type { ApiResponse, LoginBody, PublicUser, SignupBody } from "../../shared/types";
import User from "../models/User";
import {
  createSession,
  setSessionCookie,
} from "../services/sessionService";
import { recordAudit } from "../services/auditService";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function publicUser(user: {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  dept: string;
  createdAt: Date;
}): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    dept: user.dept,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function signup(
  req: Request<{}, ApiResponse, Partial<SignupBody>>,
  res: Response<ApiResponse>
): Promise<void> {
  if (!isRecord(req.body)) {
    res.status(400).json({ message: "Please enter your name, email, department, and password." });
    return;
  }

  const { name, email, dept, password } = req.body;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 80 ||
    typeof email !== "string" ||
    email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof dept !== "string" ||
    !dept.trim() ||
    dept.trim().length > 80 ||
    typeof password !== "string" ||
    password.length < 6 ||
    password.length > 128
  ) {
    res.status(400).json({ message: "Enter a valid name, email, department, and password (at least 6 characters)." });
    return;
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail }).exec();
    if (existingUser) {
      res.status(409).json({ message: "This email is already registered. Please log in." });
      return;
    }

    const hashedPassword = await Bun.password.hash(password);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      dept: dept.trim(),
      password: hashedPassword,
    });

    await recordAudit(
      user._id,
      { title: "Account created", description: "Your SYED_WED account was created." },
      { title: "Welcome to SYED_WED", message: "Your account is ready to use." }
    );

    res.status(201).json({
      message: "Signup successful! You can now log in.",
      user: publicUser(user),
    });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === 11000) {
      res.status(409).json({ message: "This email is already registered. Please log in." });
      return;
    }
    throw error;
  }
}

export async function login(
  req: Request<{}, ApiResponse, Partial<LoginBody>>,
  res: Response<ApiResponse>
): Promise<void> {
  if (!isRecord(req.body)) {
    res.status(400).json({ message: "Please enter your email and password." });
    return;
  }

  const { email, password } = req.body;
  if (
    typeof email !== "string" ||
    !email.trim() ||
    email.trim().length > 254 ||
    typeof password !== "string" ||
    !password ||
    password.length > 128
  ) {
    res.status(400).json({ message: "Please enter a valid email and password." });
    return;
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).exec();
  if (!user || !(await Bun.password.verify(password, user.password))) {
    res.status(401).json({ message: "Invalid email or password." });
    return;
  }

  const session = await createSession(user._id);
  setSessionCookie(res, session.token);
  await recordAudit(user._id, { title: "Signed in", description: "You signed in to your account." });

  res.json({
    message: `Welcome back, ${user.name}!`,
    user: publicUser(user),
    csrfToken: session.csrfToken,
  });
}
