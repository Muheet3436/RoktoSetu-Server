const {
  RATE_LIMIT_WINDOW_MS,
  RATE_LIMIT_MAX_REQUESTS,
  MAX_CONCURRENT_CHAT_REQUESTS,
} = require("../constants/chatbot");

// Per-user sliding-window rate limit + simultaneous-request cap for the AI
// chatbot. Kept in memory (single Node instance); responses are also bounded
// server-side so one user cannot exhaust the provider quota or event loop.
const buckets = new Map();

function pruneStaleBuckets(now) {
  if (buckets.size < 200) return;
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  for (const [key, bucket] of buckets) {
    if (bucket.active === 0 && (!bucket.timestamps.length || bucket.timestamps[bucket.timestamps.length - 1] <= windowStart)) {
      buckets.delete(key);
    }
  }
}

function chatRateLimit(req, res, next) {
  const key = String(req.user?.id || "anonymous");
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { timestamps: [], active: 0 };
    buckets.set(key, bucket);
  }
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > windowStart);

  if (bucket.timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfter = Math.max(1, Math.ceil((bucket.timestamps[0] + RATE_LIMIT_WINDOW_MS - now) / 1000));
    res.set("Retry-After", String(retryAfter));
    return res.status(429).json({
      success: false,
      message: "Too many chatbot requests. Please wait a moment and try again.",
      retryAfter,
    });
  }

  if (bucket.active >= MAX_CONCURRENT_CHAT_REQUESTS) {
    res.set("Retry-After", "5");
    return res.status(429).json({
      success: false,
      message: "Too many chatbot requests in progress. Please wait for the current response to finish.",
      retryAfter: 5,
    });
  }

  bucket.timestamps.push(now);
  bucket.active += 1;
  pruneStaleBuckets(now);

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    bucket.active = Math.max(0, bucket.active - 1);
    if (bucket.active === 0 && bucket.timestamps.length === 0) buckets.delete(key);
  };
  res.on("finish", release);
  res.on("close", release);

  return next();
}

module.exports = { chatRateLimit };
