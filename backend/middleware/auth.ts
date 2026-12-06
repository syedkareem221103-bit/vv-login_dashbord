import { timingSafeEqual } from "node:crypto";
import type { HydratedDocument, Types } from "mongoose";
import type { Request, RequestHandler } from "express";
import User, { type IUser } from "../models/User";
import Session from "../models/Session";
import { hashSessionToken, readSessionCookie } from "../services/sessionService";
import type { UserRole } from "../../shared/types";

export interface AuthContext {
  user: HydratedDocument<IUser>;
  userId: Types.ObjectId;
  sessionId: string;
  tokenHash: string;
  csrfToken: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export const requireRequestHeader: RequestHandler = (req, res, next) => {
  if (req.get("X-Requested-With") !== "SYED_WED") {
    res.status(403).json({ message: "Request could not be verified. Refresh the page and try again." });
    return;
  }
  next();
};

export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    const token = readSessionCookie(req.headers.cookie);
    if (!token) {
      res.status(401).json({ message: "Please log in to continue." });
      return;
    }

    const tokenHash = hashSessionToken(token);
    const session = await Session.findOne({
      tokenHash,
      expiresAt: { $gt: new Date() },
    }).exec();

    if (!session) {
      res.status(401).json({ message: "Your session has expired. Please log in again." });
      return;
    }

    const user = await User.findById(session.userId).exec();
    if (!user) {
      await Session.deleteOne({ _id: session._id }).exec();
      res.status(401).json({ message: "Please log in to continue." });
      return;
    }

    req.auth = {
      user,
      userId: user._id,
      sessionId: session._id.toString(),
      tokenHash,
      csrfToken: session.csrfToken,
    };
    next();
  } catch (error) {
    next(error);
  }
};

function tokensMatch(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export const requireSessionCsrf: RequestHandler = (req: Request, res, next) => {
  const providedToken = req.get("X-CSRF-Token");
  if (!req.auth || !providedToken || !tokensMatch(providedToken, req.auth.csrfToken)) {
    res.status(403).json({ message: "Request could not be verified. Refresh the page and try again." });
    return;
  }
  next();
};

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, res, next) => {
    if (!req.auth) {
      res.status(401).json({ message: "Please log in to continue." });
      return;
    }
    if (!roles.includes(req.auth.user.role)) {
      res.status(403).json({ message: "You do not have permission to perform this action." });
      return;
    }
    next();
  };
}
