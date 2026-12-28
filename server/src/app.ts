import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { authenticate, type AuthenticatedRequest } from "./middleware/authenticate";
import apiRoutes from "./routes";
import { errorHandler } from "./middleware/errorHandler";
import { notFound } from "./middleware/notFound";
import { validateJwtConfiguration } from "./lib/jwt";

validateJwtConfiguration();

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(cookieParser());
app.use("/api", apiRoutes);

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

app.use(notFound);
app.use(errorHandler);

export default app;