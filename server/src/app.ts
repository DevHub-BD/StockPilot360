import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import userRoutes from "./routes/user.routes";
import organizationRoutes from "./routes/organization.routes";
import adminRoutes from "./routes/admin.routes";

const app = express();

app.use(helmet());
const allowedOrigins = (process.env.CLIENT_ORIGINS ?? "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error("Origin is not allowed by CORS."));
  },
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

app.use("/api", userRoutes);
app.use("/api/organizations", organizationRoutes);
app.use("/api/admin", adminRoutes);

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "StockPilot 360 API is running",
  });
});

app.use((
  error: unknown,
  request: express.Request,
  response: express.Response,
  next: express.NextFunction,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  console.error("API request failed:", error);
  response.status(500).json({
    code: "INTERNAL_SERVER_ERROR",
    message: "The API could not complete this request.",
  });
});

export default app;