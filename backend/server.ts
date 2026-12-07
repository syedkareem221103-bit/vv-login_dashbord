import { createServer } from "node:http";
import { connectDatabase } from "./config/database";
import { createApp } from "./app";
import { attachSocketServer } from "./services/socket";

const port = Number(process.env.PORT) || 3000;
const mongoUri = process.env.MONGODB_URI;

if (!mongoUri) {
  console.error("❌ MONGODB_URI is missing. Create the root .env file from .env.example.");
  process.exit(1);
}

try {
  await connectDatabase(mongoUri);
  console.log("✅ Connected to MongoDB Atlas");

  const app = createApp();
  const httpServer = createServer(app);
  attachSocketServer(httpServer);
  httpServer.listen(port, () => {
    console.log(`🚀 Routezy API and frontend are running at http://routezy.duckdns.org:${port}`);
  });
} catch (error) {
  const message = error instanceof Error ? error.message : "Unknown connection error";
  console.error("❌ Could not connect to MongoDB:", message);
  process.exit(1);
}
