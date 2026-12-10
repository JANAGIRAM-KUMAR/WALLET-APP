import { AuthConfigurationError, verifyClerkSessionToken } from "../utils/clerkAuth.js";

/**
 * Require a valid Clerk Bearer JWT on protected API routes and attach verified req.auth.userId.
 */
const requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== "string" || !authHeader.toLowerCase().startsWith("bearer ")) {
    return res.status(401).json({ message: "Unauthorized: Missing bearer token" });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: "Unauthorized: Empty bearer token" });
  }

  try {
    const claims = await verifyClerkSessionToken(token);
    req.auth = {
      userId: claims.sub,
      sessionId: typeof claims.sid === "string" ? claims.sid : null,
    };
    return next();
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      console.error("Auth configuration error:", error.message);
      return res.status(500).json({ message: "Authentication is not configured on the server" });
    }
    return res.status(401).json({ message: "Unauthorized: Invalid or expired token" });
  }
};

export default requireAuth;
