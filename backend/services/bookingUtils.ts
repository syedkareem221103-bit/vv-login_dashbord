import mongoose from "mongoose";

export function parseTravelDate(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

export function getTravelDayRange(date: Date): { $gte: Date; $lt: Date } {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { $gte: start, $lt: end };
}

export function isObjectId(value: unknown): value is string {
  return typeof value === "string" && mongoose.isObjectIdOrHexString(value);
}

export function tripRoom(routeId: string, travelDate: Date): string {
  return `trip_${routeId}_${travelDate.toISOString().slice(0, 10)}`;
}
