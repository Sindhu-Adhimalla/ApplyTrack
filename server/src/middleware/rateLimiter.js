const stores = new Map();

/**
 * Create an in-memory fixed-window rate limiter middleware for Express routes.
 * @param {{ name: string, windowMs?: number, max?: number, message?: string }} options
 */
export function createRateLimiter({
  name,
  windowMs = 15 * 60 * 1000,
  max = 10,
  message = 'Too many requests. Please try again later.',
}) {
  if (!stores.has(name)) {
    stores.set(name, new Map());
  }

  return function rateLimitMiddleware(req, res, next) {
    const store = stores.get(name);
    const now = Date.now();
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${name}:${clientIp}`;

    let entry = store.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      store.set(key, entry);
    }

    entry.count += 1;

    const remaining = Math.max(0, max - entry.count);
    const resetSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (entry.count > max) {
      res.setHeader('Retry-After', String(resetSeconds));
      return res.status(429).json({ message });
    }

    return next();
  };
}

/**
 * Clear all in-memory rate-limit counters (useful in automated tests).
 */
export function resetRateLimiters() {
  for (const store of stores.values()) {
    store.clear();
  }
}
