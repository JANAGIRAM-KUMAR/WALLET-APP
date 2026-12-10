import ratelimit from "../config/upstash.js";

const UPSTASH_TIMEOUT_MS = 250;
const CIRCUIT_OPEN_MS = 60_000;
const LOCAL_WINDOW_MS = 60_000;
const LOCAL_MAX_REQUESTS = 100;

let circuitOpenUntil = 0;
const localHits = new Map();

function checkLocalRateLimit(key) {
  const now = Date.now();
  const windowStart = now - LOCAL_WINDOW_MS;
  const timestamps = (localHits.get(key) || []).filter((ts) => ts > windowStart);

  if (timestamps.length >= LOCAL_MAX_REQUESTS) {
    localHits.set(key, timestamps);
    return false;
  }

  timestamps.push(now);
  localHits.set(key, timestamps);

  // Prevent unbounded map growth across unique IPs
  if (localHits.size > 5000) {
    for (const [entryKey, list] of localHits.entries()) {
      if (list.length === 0 || list[list.length - 1] <= windowStart) {
        localHits.delete(entryKey);
      }
    }
  }
  return true;
}

async function limitWithTimeout(key) {
  let timerId;
  try {
    return await Promise.race([
      ratelimit.limit(key),
      new Promise((_, reject) => {
        timerId = setTimeout(() => reject(new Error("Upstash rate limit timeout")), UPSTASH_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timerId);
  }
}

const rateLimiter = async (req, res, next) => {
  const identifier = req.ip || "anonymous";
  const key = `wallet-api:${identifier}`;

  if (Date.now() < circuitOpenUntil) {
    if (!checkLocalRateLimit(key)) {
      return res.status(429).json({ message: "Too many requests, Please try again later" });
    }
    return next();
  }

  try {
    const { success } = await limitWithTimeout(key);
    if (!success) {
      return res.status(429).json({
        message: "Too many requests, Please try again later",
      });
    }
    return next();
  } catch (error) {
    // Open circuit briefly so unreachable Redis never adds 6s+ DNS/socket stalls per request
    circuitOpenUntil = Date.now() + CIRCUIT_OPEN_MS;
    console.warn("Rate limiter falling back to local memory for 60s:", error?.message || error);
    if (!checkLocalRateLimit(key)) {
      return res.status(429).json({ message: "Too many requests, Please try again later" });
    }
    return next();
  }
};

export default rateLimiter;