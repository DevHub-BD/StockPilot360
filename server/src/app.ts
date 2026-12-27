import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import type { NextFunction, Request, Response } from "express";
import { authenticate, type AuthenticatedRequest } from "./middleware/authenticate";

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(cookieParser());

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "StockPilot 360 API is running",
  });
});

app.get("/api/test/profile", authenticate, (req: AuthenticatedRequest, res) => {
  const payload = req.payload;

  if (!payload?.sub) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  return res.status(200).json({
    success: true,
    sub: payload.sub,
    email: typeof payload.email === "string" ? payload.email : null,
    name: typeof payload.name === "string" ? payload.name : null,
  });
});

app.use(
  (
    error: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction,
  ) => {
    console.error(
      "Unhandled API error.",
      error instanceof Error ? error.message : "Unknown error",
    );
    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  },
);

export default app;