import ratelimit from "../config/upstash.js";

const rateLimiter = async (req, res, next) => {
  try {
    const identifier = req.ip || "anonymous";
    const { success } = await ratelimit.limit(`wallet-api:${identifier}`);

    if (!success) {
      return res.status(429).json({
        message: "Too many requests, Please try again later",
      });
    }
    next();
  } catch (error) {
    console.log("Rate Limit error", error);
    // Fail open if Upstash Redis is unavailable so requests still succeed
    next();
  }
};

export default rateLimiter;