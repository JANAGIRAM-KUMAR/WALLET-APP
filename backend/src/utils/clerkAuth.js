import crypto from "crypto";
import { verifyToken } from "@clerk/backend";

const JWKS_CACHE_TTL_MS = 10 * 60 * 1000;
const JWKS_TIMEOUT_MS = 5000;
const CLOCK_SKEW_SECONDS = 5;

const jwksCache = new Map();

export class AuthConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = "AuthConfigurationError";
  }
}

/**
 * Decode the Clerk Frontend API HTTPS issuer URL from a publishable key (pk_test_... / pk_live_...).
 */
export function decodeClerkFrontendApi(publishableKey) {
  if (typeof publishableKey !== "string") return null;
  const parts = publishableKey.trim().split("_");
  if (parts.length < 3 || parts[0] !== "pk" || (parts[1] !== "test" && parts[1] !== "live")) {
    return null;
  }
  try {
    const raw = Buffer.from(parts.slice(2).join("_"), "base64").toString("utf8").replace(/\$+$/, "");
    if (!/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(raw)) {
      return null;
    }
    return `https://${raw}`;
  } catch {
    return null;
  }
}

function decodeBase64UrlJson(segment) {
  const json = Buffer.from(segment, "base64url").toString("utf8");
  return JSON.parse(json);
}

/**
 * Verify an RS256 JWT offline against a trusted JWK and pinned expected issuer.
 */
export function verifyRs256JwtWithJwk(
  token,
  { jwk, expectedIssuer, nowSec = Math.floor(Date.now() / 1000) }
) {
  if (typeof token !== "string") {
    throw new Error("Token must be a string");
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed JWT");
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson(headerB64);
  if (header?.alg !== "RS256" || !jwk) {
    throw new Error("Unsupported JWT algorithm or missing verification key");
  }

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf8");
  const signature = Buffer.from(signatureB64, "base64url");
  const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
  const validSignature = crypto.verify("RSA-SHA256", signingInput, publicKey, signature);
  if (!validSignature) {
    throw new Error("Invalid JWT signature");
  }

  const payload = decodeBase64UrlJson(payloadB64);
  if (!payload || typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("Missing JWT subject");
  }
  if (expectedIssuer && payload.iss !== expectedIssuer) {
    throw new Error("JWT issuer mismatch");
  }
  if (typeof payload.exp !== "number" || nowSec >= payload.exp + CLOCK_SKEW_SECONDS) {
    throw new Error("JWT expired");
  }
  if (typeof payload.nbf === "number" && nowSec + CLOCK_SKEW_SECONDS < payload.nbf) {
    throw new Error("JWT not yet valid");
  }

  return payload;
}

async function fetchJwksForIssuer(issuer, forceRefresh = false) {
  const cached = jwksCache.get(issuer);
  if (!forceRefresh && cached && Date.now() < cached.expiresAt) {
    return cached.keys;
  }

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), JWKS_TIMEOUT_MS);
  try {
    const response = await fetch(`${issuer}/.well-known/jwks.json`, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`JWKS endpoint returned ${response.status}`);
    }
    const body = await response.json();
    if (!Array.isArray(body?.keys) || body.keys.length === 0) {
      throw new Error("JWKS response contained no keys");
    }
    jwksCache.set(issuer, {
      keys: body.keys,
      expiresAt: Date.now() + JWKS_CACHE_TTL_MS,
    });
    return body.keys;
  } finally {
    clearTimeout(timerId);
  }
}

function getAuthorizedParties() {
  const raw = process.env.CLERK_AUTHORIZED_PARTIES;
  if (!raw) return undefined;
  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length > 0 ? list : undefined;
}

/**
 * Verify a Clerk session JWT using CLERK_SECRET_KEY / CLERK_JWT_KEY, or a pinned JWKS issuer.
 */
export async function verifyClerkSessionToken(token) {
  const secretKey = process.env.CLERK_SECRET_KEY?.trim();
  const jwtKey = process.env.CLERK_JWT_KEY?.trim();
  const authorizedParties = getAuthorizedParties();

  if (secretKey || jwtKey) {
    const payload = await verifyToken(token, {
      ...(jwtKey ? { jwtKey } : { secretKey }),
      ...(authorizedParties ? { authorizedParties } : {}),
    });
    if (!payload?.sub) {
      throw new Error("Token missing subject");
    }
    return payload;
  }

  const configuredIssuer =
    process.env.CLERK_ISSUER?.trim().replace(/\/+$/, "") ||
    decodeClerkFrontendApi(process.env.CLERK_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY);

  if (!configuredIssuer) {
    throw new AuthConfigurationError(
      "Set CLERK_SECRET_KEY, CLERK_JWT_KEY, or CLERK_PUBLISHABLE_KEY to verify session tokens"
    );
  }

  const [headerB64] = token.split(".");
  if (!headerB64) throw new Error("Malformed JWT");
  const header = decodeBase64UrlJson(headerB64);

  let keys = await fetchJwksForIssuer(configuredIssuer, false);
  let jwk = header?.kid ? keys.find((k) => k.kid === header.kid) : keys[0];
  if (!jwk && header?.kid) {
    keys = await fetchJwksForIssuer(configuredIssuer, true);
    jwk = keys.find((k) => k.kid === header.kid);
  }

  return verifyRs256JwtWithJwk(token, { jwk, expectedIssuer: configuredIssuer });
}
