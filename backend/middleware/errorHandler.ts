import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const status =
    typeof error === "object" && error !== null && "status" in error &&
    typeof error.status === "number" && error.status >= 400 && error.status < 500
      ? error.status
      : 500;

  if (status === 500) {
    const name = error instanceof Error ? error.name : "UnknownError";
    console.error("Unhandled request error:", name);
  }

  res.status(status).json({
    message: status === 500 ? "Something went wrong. Please try again." : "The request could not be processed.",
  });
};
