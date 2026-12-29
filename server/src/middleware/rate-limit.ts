import type { NextFunction, Request, Response } from "express";
import { createFixedWindowRateLimiter } from "../../../client/src/lib/rate-limit";

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  scope?: string;
  message?: string;
}

function readPositiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function createRateLimitMiddleware(options: RateLimitOptions) {
  const limiter = createFixedWindowRateLimiter(options.limit, options.windowMs);
  const scope = options.scope ?? "default";
  const message = options.message ?? "Too many requests. Please try again later.";

  return (request: Request, response: Response, next: NextFunction) => {
    const clientKey = request.ip || request.socket.remoteAddress || "unknown";
    const decision = limiter(`${scope}:${clientKey}`);

    response.setHeader("X-RateLimit-Limit", String(options.limit));
    response.setHeader("X-RateLimit-Remaining", String(decision.remaining));
    response.setHeader(
      "X-RateLimit-Reset",
      String(Math.ceil(Date.now() / 1000) + decision.retryAfterSeconds),
    );

    if (!decision.allowed) {
      response.setHeader("Retry-After", String(decision.retryAfterSeconds));
      response.status(429).json({
        code: "RATE_LIMITED",
        message,
      });
      return;
    }

    next();
  };
}

export function createApiRateLimitMiddleware() {
  return createRateLimitMiddleware({
    limit: readPositiveInteger(process.env.API_RATE_LIMIT_MAX, 120),
    windowMs: readPositiveInteger(process.env.API_RATE_LIMIT_WINDOW_MS, 60_000),
    scope: "api",
  });
}
