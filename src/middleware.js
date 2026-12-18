const db = require("./db");
const { errorResponse } = require("./utils");

const AUTH_BASE_URL = (process.env.BETTER_AUTH_URL || "http://localhost:3000").trim().replace(/\/+$/, "").replace(/\/api\/auth$/, "");
// Trusted issuers: configured auth origin (+ localhost in dev). Tokens are minted
// only by these origins; JWKS fetched from their own /api/auth/jwks.
const TRUSTED_ISSUERS = [...new Set([AUTH_BASE_URL, "http://localhost:3000"])];
let joseModule;
const jwksByIssuer = new Map();

async function verifyJwtForIssuers(token) {
  if (!joseModule) joseModule = await import("jose");
  let lastError;
  for (const issuer of TRUSTED_ISSUERS) {
    if (!jwksByIssuer.has(issuer)) jwksByIssuer.set(issuer, joseModule.createRemoteJWKSet(new URL(`${issuer}/api/auth/jwks`)));
    try {
      const { payload } = await joseModule.jwtVerify(token, jwksByIssuer.get(issuer), { issuer, audience: issuer, algorithms: ["EdDSA"] });
      return payload;
    } catch (e) { lastError = e; }
  }
  throw lastError;
}

async function verifyToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) return errorResponse(res, 401, "JWT token is required. Please login.");
    const token = authHeader.substring(7).trim();
    if (!token) return errorResponse(res, 401, "JWT token is missing.");
    const payload = await verifyJwtForIssuers(token);
    const email = typeof payload.email === "string" ? payload.email : null;
    if (!email) return errorResponse(res, 401, "JWT does not contain a valid user email.");
    const baUser = await db.baUsers.findOne({ email });
    if (!baUser) return errorResponse(res, 401, "User account not found. Please login again.");
    const appUser = await db.syncAppUser(baUser);
    if (!appUser) return errorResponse(res, 401, "User account not found. Please login again.");
    req.user = { id: appUser._id, email, name: appUser.name || payload.name || "" };
    req.appUser = appUser;
    req.dbUser = appUser;
    next();
  } catch (error) {
    console.error("JWT verification failed:", error.message);
    return errorResponse(res, 401, "Invalid or expired JWT token. Please login again.");
  }
}

const requireRole = (...roles) => (req, res, next) => {
  if (!req.appUser || !roles.includes(req.appUser.role)) return errorResponse(res, 403, `Access denied. ${roles.join(" or ")} role required.`);
  next();
};

// Blocked users: authenticated but barred from restricted operations.
const requireActive = (req, res, next) => {
  if (req.appUser?.status === "blocked" || req.appUser?.isDisabled === true) return errorResponse(res, 403, "This account is blocked. Contact the administrator.");
  next();
};

const verifyAdmin = [verifyToken, requireRole("admin")];
const verifyVolunteerOrAdmin = [verifyToken, requireRole("volunteer", "admin")];
const verifyActive = [verifyToken, requireActive];

module.exports = { verifyToken, verifyJWT: verifyToken, requireRole, requireActive, verifyAdmin, verifyVolunteerOrAdmin, verifyActive };
