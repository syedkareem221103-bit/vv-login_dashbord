import type { Request, Response } from "express";
import mongoose from "mongoose";
import Activity from "../models/Activity";
import Notification from "../models/Notification";
import type { ActivityItem, ApiResponse, NotificationItem } from "../../shared/types";

export async function getActivity(req: Request, res: Response<ApiResponse>): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ message: "Please log in to continue." });
    return;
  }

  const activities = await Activity.find({ userId: req.auth.userId })
    .sort({ createdAt: -1 })
    .limit(10)
    .lean()
    .exec();
  const activity: ActivityItem[] = activities.map((item) => ({
    id: item._id.toString(),
    title: item.title,
    description: item.description,
    createdAt: item.createdAt.toISOString(),
  }));
  res.json({ message: "Recent activity loaded.", activity });
}

export async function getNotifications(req: Request, res: Response<ApiResponse>): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ message: "Please log in to continue." });
    return;
  }

  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ userId: req.auth.userId })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean()
      .exec(),
    Notification.countDocuments({ userId: req.auth.userId, readAt: null }).exec(),
  ]);
  const items: NotificationItem[] = notifications.map((item) => ({
    id: item._id.toString(),
    title: item.title,
    message: item.message,
    type: item.type,
    createdAt: item.createdAt.toISOString(),
    readAt: item.readAt?.toISOString() ?? null,
  }));
  res.json({ message: "Notifications loaded.", notifications: items, unreadCount });
}

export async function markNotificationRead(
  req: Request<{ id: string }>,
  res: Response<ApiResponse>
): Promise<void> {
  const auth = req.auth;
  if (!auth || !mongoose.isObjectIdOrHexString(req.params.id)) {
    res.status(404).json({ message: "Notification not found." });
    return;
  }

  const result = await Notification.updateOne(
    { _id: req.params.id, userId: auth.userId, readAt: null },
    { $set: { readAt: new Date() } }
  ).exec();
  if (result.matchedCount === 0) {
    res.status(404).json({ message: "Notification not found." });
    return;
  }

  res.json({ message: "Notification marked as read." });
}
