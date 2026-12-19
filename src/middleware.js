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
      // jwtVerify enforces signature, exp, nbf, issuer and audience.
      const { payload } = await joseModule.jwtVerify(token, jwksByIssuer.get(issuer), { issuer, audience: issuer, algorithms: ["EdDSA"] });
      return payload;
    } catch (e) { lastError = e; }
  }
  throw lastError;
}

// Resolve a BetterAuth JWT into the trusted database user. Role/status are
// ALWAYS read from MongoDB — never from the client or JWT claims.
async function authenticate(req, { allowBlocked = false } = {}) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    const err = new Error("JWT token is required. Please login."); err.status = 401; throw err;
  }
  const token = authHeader.substring(7).trim();
  if (!token) { const err = new Error("JWT token is missing."); err.status = 401; throw err; }
  let payload;
  try { payload = await verifyJwtForIssuers(token); }
  catch (e) { const err = new Error("Invalid or expired JWT token. Please login again."); err.status = 401; throw err; }
  const email = typeof payload.email === "string" ? payload.email : null;
  if (!email) { const err = new Error("JWT does not contain a valid user email."); err.status = 401; throw err; }
  const baUser = await db.baUsers.findOne({ email });
  if (!baUser) { const err = new Error("User account not found. Please login again."); err.status = 401; throw err; }
  const appUser = await db.syncAppUser(baUser);
  if (!appUser) { const err = new Error("User account not found. Please login again."); err.status = 401; throw err; }
  if (!allowBlocked && (appUser.status === "blocked" || appUser.isDisabled === true)) {
    const err = new Error("This account is blocked. Contact the administrator."); err.status = 403; throw err;
  }
  return appUser;
}

function attachUser(req, appUser) {
  req.user = { id: appUser._id, email: appUser.email, name: appUser.name || "" };
  req.appUser = appUser;
  req.dbUser = appUser;
}

// Strict middleware: valid JWT + existing user + not blocked.
async function verifyToken(req, res, next) {
  try {
    attachUser(req, await authenticate(req));
    next();
  } catch (error) {
    return errorResponse(res, error.status || 401, error.message || "Authentication failed.");
  }
}

// Same JWT verification, but lets a blocked user read their own profile so the
// UI can render an explicit "account blocked" screen. Every other private API
// rejects blocked users through verifyToken above.
async function verifyTokenAllowBlocked(req, res, next) {
  try {
    attachUser(req, await authenticate(req, { allowBlocked: true }));
    next();
  } catch (error) {
    return errorResponse(res, error.status || 401, error.message || "Authentication failed.");
  }
}

// Public routes that optionally personalise output for signed-in users.
// Missing token = anonymous; a supplied but invalid/blocked token is rejected.
async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) { req.appUser = null; return next(); }
  return verifyToken(req, res, next);
}

const requireRole = (...roles) => (req, res, next) => {
  if (!req.appUser || !roles.includes(req.appUser.role)) return errorResponse(res, 403, `Access denied. ${roles.join(" or ")} role required.`);
  next();
};

// Defence in depth for any route reached without the strict verifyToken guard.
const requireActive = (req, res, next) => {
  if (req.appUser?.status === "blocked" || req.appUser?.isDisabled === true) return errorResponse(res, 403, "This account is blocked. Contact the administrator.");
  next();
};

const verifyAdmin = [verifyToken, requireRole("admin")];
const verifyVolunteerOrAdmin = [verifyToken, requireRole("volunteer", "admin")];
const verifyActive = [verifyToken, requireActive];

module.exports = {
  verifyToken, verifyJWT: verifyToken, verifyTokenAllowBlocked, optionalAuth,
  requireRole, requireActive, verifyAdmin, verifyVolunteerOrAdmin, verifyActive,
};
