import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import rateLimiter from "./middleware/rateLimiter.js";
import transactionsRoute from "./routes/transactionsRoute.js";
import { initDB, sql } from "./config/db.js";
import job from "./config/cron.js";

dotenv.config();

const app = express();
app.set("trust proxy", 1);

if (process.env.NODE_ENV !== "production" && process.env.API_URL) {
  job.start(); // cron job will run only in dev mode when API_URL is configured
}

app.use(cors());
app.use(express.json());

// Basic security headers and structured request logging
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  const start = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - start;
    console.log(JSON.stringify({ method: req.method, path: req.originalUrl, status: res.statusCode, durationMs }));
  });
  next();
});

// Liveness & readiness probes bypass rate limiting so orchestrators are never throttled
app.get("/api/health", (req, res) => {
  res.status(200).json({ message: "API is healthy" });
});

app.get("/api/health/ready", async (req, res) => {
  try {
    await sql`SELECT 1`;
    res.status(200).json({ status: "ready" });
  } catch (error) {
    console.error("Readiness check failed:", error);
    res.status(503).json({ status: "unavailable" });
  }
});

app.use("/api/transactions", rateLimiter, transactionsRoute);

app.use((err, req, res, _next) => {
  console.error("Unhandled server error:", err);
  res.status(500).json({ message: "Internal server error" });
});

const PORT = process.env.PORT || 5001;

initDB().then(() => {
  const server = app.listen(PORT, () => {
    console.log("Server is running on port: " + PORT);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
});