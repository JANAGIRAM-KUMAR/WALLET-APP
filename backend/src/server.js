import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import rateLimiter from "./middleware/rateLimiter.js";
import requireAuth from "./middleware/requireAuth.js";
import transactionsRoute from "./routes/transactionsRoute.js";
import { initDB, sql } from "./config/db.js";
import job from "./config/cron.js";

dotenv.config();

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);

if (process.env.NODE_ENV !== "production" && process.env.API_URL) {
  job.start(); // cron job will run only in dev mode when API_URL is configured
}

const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const LOCAL_DEV_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

app.use(
  cors({
    origin(origin, callback) {
      // Allow native mobile / curl / server-to-server requests that have no Origin header
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      if (process.env.NODE_ENV !== "production" && LOCAL_DEV_ORIGIN_RE.test(origin)) {
        return callback(null, true);
      }
      if (process.env.NODE_ENV !== "production" && allowedOrigins.length === 0) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
    allowedHeaders: ["Content-Type", "Authorization"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  })
);
app.use(express.json({ limit: "16kb" }));

// Security headers and structured request logging
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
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

app.use("/api/transactions", rateLimiter, requireAuth, transactionsRoute);

app.use((err, req, res, _next) => {
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ message: "Request body too large" });
  }
  if (err?.message === "Origin not allowed by CORS") {
    return res.status(403).json({ message: "Origin not allowed" });
  }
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