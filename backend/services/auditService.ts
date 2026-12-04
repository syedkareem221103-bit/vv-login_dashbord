import type { Types } from "mongoose";
import Activity from "../models/Activity";
import Notification from "../models/Notification";

export async function recordActivity(
  userId: Types.ObjectId,
  title: string,
  description: string
): Promise<void> {
  await Activity.create({ userId, title, description });
}

export async function createNotification(
  userId: Types.ObjectId,
  title: string,
  message: string
): Promise<void> {
  await Notification.create({ userId, title, message });
}

export async function recordAudit(
  userId: Types.ObjectId,
  activity: { title: string; description: string },
  notification?: { title: string; message: string }
): Promise<void> {
  const writes = [
    { label: "activity", write: recordActivity(userId, activity.title, activity.description) },
    ...(notification
      ? [{
          label: "notification",
          write: createNotification(userId, notification.title, notification.message),
        }]
      : []),
  ];
  const results = await Promise.allSettled(writes.map(({ write }) => write));

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      const message = result.reason instanceof Error ? result.reason.message : "Unknown error";
      console.error(`Could not record account ${writes[index].label}: ${message}`);
    }
  });
}
