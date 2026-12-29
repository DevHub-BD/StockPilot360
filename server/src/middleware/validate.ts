import type { RequestHandler } from "express";
import type { ZodType } from "zod";

export function validateBody(schema: ZodType): RequestHandler {
  return (request, response, next) => {
    const result = schema.safeParse(request.body);

    if (!result.success) {
      response.status(400).json({
        success: false,
        message: "Request validation failed.",
        issues: result.error.issues.map(({ path, message }) => ({
          path,
          message,
        })),
      });
      return;
    }

    request.body = result.data;
    next();
  };
}

export function validateQuery(schema: ZodType): RequestHandler {
  return (request, response, next) => {
    const result = schema.safeParse(request.query);

    if (!result.success) {
      response.status(400).json({
        success: false,
        message: "Query validation failed.",
        issues: result.error.issues.map(({ path, message }) => ({
          path,
          message,
        })),
      });
      return;
    }

    Object.defineProperty(request, "query", {
      configurable: true,
      enumerable: true,
      value: result.data,
      writable: true,
    });
    next();
  };
}