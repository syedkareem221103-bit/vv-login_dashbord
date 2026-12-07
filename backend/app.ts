import express from "express";
import { resolve } from "node:path";
import { errorHandler } from "./middleware/errorHandler";
import authRoutes from "./routes/auth";
import transportRoutes from "./routes/transport";

export function createApp() {
  const app = express();
  const frontendDist = resolve(import.meta.dir, "../frontend/dist");
  const frontendEntry = resolve(frontendDist, "index.html");

  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org https://*.tile.openstreetmap.org; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    );
    next();
  });

  app.use(express.json({ limit: "16kb" }));
  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use("/api", authRoutes);
  app.use("/api", transportRoutes);
  app.use("/api", (_req, res) => {
    res.status(404).json({ message: "API route not found." });
  });
  app.use(express.static(frontendDist, { index: false }));

  app.get(
    ["/", "/index.html", "/dashboard", "/dashboard.html", "/about", "/contact"],
    (_req, res, next) => {
      res.sendFile(frontendEntry, (error) => {
        if (error) next(error);
      });
    }
  );

  app.use(errorHandler);
  return app;
}
