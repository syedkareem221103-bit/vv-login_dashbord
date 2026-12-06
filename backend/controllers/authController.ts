import { timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import mongoose from "mongoose";
import type {
  AdminSignupBody,
  ApiResponse,
  LoginBody,
  PublicUser,
  SignupBody,
  UserRole,
} from "../../shared/types";
import User from "../models/User";
import { createSession, setSessionCookie } from "../services/sessionService";
import { recordAudit } from "../services/auditService";
import { sendSmsNotification } from "../services/smsService";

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

function inviteCodesMatch(provided: string, configured: string): boolean {
  const providedBuffer = Buffer.from(provided);
  const configuredBuffer = Buffer.from(configured);
  return (
    configuredBuffer.length > 0 &&
    providedBuffer.length === configuredBuffer.length &&
    timingSafeEqual(providedBuffer, configuredBuffer)
  );
}

async function registerAccount(
  body: unknown,
  res: Response<ApiResponse>,
  role: UserRole
): Promise<void> {
  if (!isRecord(body)) {
    res.status(400).json({ message: "Please enter your name, email, phone number, and password." });
    return;
  }

  const { name, email, phoneNumber, smsConsent, dept, password } = body;
  const normalizedPhoneNumber =
    typeof phoneNumber === "string" ? phoneNumber.trim().replace(/[\s().-]/g, "") : "";
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 80 ||
    typeof email !== "string" ||
    email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    !/^\+[1-9]\d{7,14}$/.test(normalizedPhoneNumber) ||
    (smsConsent !== undefined && typeof smsConsent !== "boolean") ||
    (dept !== undefined && (typeof dept !== "string" || dept.trim().length > 80)) ||
    typeof password !== "string" ||
    password.length < 6 ||
    password.length > 128
  ) {
    res.status(400).json({
      message: "Enter a valid name, email, international phone number, and password (at least 6 characters).",
    });
    return;
  }
  const hasSmsConsent = smsConsent === true;

  if (role === "admin") {
    const configuredCode = process.env.ADMIN_SIGNUP_CODE;
    const providedCode = body.accessCode;
    if (!configuredCode) {
      res.status(503).json({ message: "Admin sign-up is not configured. Set ADMIN_SIGNUP_CODE on the server." });
      return;
    }
    if (typeof providedCode !== "string" || !inviteCodesMatch(providedCode, configuredCode)) {
      res.status(403).json({ message: "The admin invite code is invalid." });
      return;
    }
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
      phoneNumber: normalizedPhoneNumber,
      smsConsent: hasSmsConsent,
      smsConsentAt: hasSmsConsent ? new Date() : null,
      dept: typeof dept === "string" ? dept.trim() : "",
      password: hashedPassword,
      role,
    });

    const accountType = role === "admin" ? "administrator" : "passenger";
    await recordAudit(
      user._id,
      { title: "Account created", description: `Your Routezy ${accountType} account was created.` },
      { title: "Welcome to Routezy", message: "Your account is ready to use." }
    );
    if (hasSmsConsent) {
      await sendSmsNotification(
        user._id.toString(),
        "Welcome to Routezy",
        "Your account is ready. Booking confirmations and trip updates will be sent here by SMS."
      );
    }

    res.status(201).json({
      message: role === "admin"
        ? "Admin account created. Please sign in through the Admin portal."
        : "Signup successful! You can now log in.",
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

export async function signup(
  req: Request<{}, ApiResponse, Partial<SignupBody>>,
  res: Response<ApiResponse>
): Promise<void> {
  await registerAccount(req.body, res, "passenger");
}

export async function adminSignup(
  req: Request<{}, ApiResponse, Partial<AdminSignupBody>>,
  res: Response<ApiResponse>
): Promise<void> {
  await registerAccount(req.body, res, "admin");
}

export async function login(
  req: Request<{}, ApiResponse, Partial<LoginBody>>,
  res: Response<ApiResponse>
): Promise<void> {
  if (!isRecord(req.body)) {
    res.status(400).json({ message: "Please enter your email and password." });
    return;
  }

  const { email, password, portal } = req.body;
  if (
    typeof email !== "string" ||
    !email.trim() ||
    email.trim().length > 254 ||
    typeof password !== "string" ||
    !password ||
    password.length > 128 ||
    (portal !== undefined && portal !== "passenger" && portal !== "admin")
  ) {
    res.status(400).json({ message: "Please enter a valid email and password." });
    return;
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).exec();
  if (!user || !(await Bun.password.verify(password, user.password))) {
    res.status(401).json({ message: "Invalid email or password." });
    return;
  }

  if (portal === "admin" && user.role !== "admin") {
    res.status(403).json({
      message: "This account does not have administrator access. Use the Passenger portal or contact an administrator.",
    });
    return;
  }
  if (portal === "passenger" && user.role === "admin") {
    res.status(403).json({
      message: "This account has administrator access. Please use the Admin portal.",
    });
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
