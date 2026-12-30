import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import userRoutes from "./routes/user.routes";
import organizationRoutes from "./routes/organization.routes";
import adminRoutes from "./routes/admin.routes";
import productRoutes from "./routes/product.routes";
import warehouseRoutes from "./routes/warehouse.routes";
import procurementRoutes from "./routes/procurement.routes";
import salesRoutes from "./routes/sales.routes";
import transferRoutes from "./routes/transfer.routes";
import intelligenceRoutes from "./routes/intelligence.routes";
import financeRoutes from "./routes/finance.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import subscriptionRoutes from "./routes/subscription.routes";
import inviteRoutes from "./routes/invite.routes";
import reportsRoutes from "./routes/reports.routes";
import { createApiRateLimitMiddleware } from "./middleware/rate-limit";

const app = express();

app.use(helmet());
const allowedOrigins = (process.env.CLIENT_ORIGINS ?? "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ""))) {
      callback(null, true);
      return;
    }
    const corsError = new Error("Origin is not allowed by CORS.") as Error & {
      status?: number;
      code?: string;
    };
    corsError.status = 403;
    corsError.code = "CORS_FORBIDDEN";
    callback(corsError);
  },
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());
app.use("/api", createApiRateLimitMiddleware());

app.use("/api", userRoutes);
app.use("/api/organizations", organizationRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/products", productRoutes);
app.use("/api/warehouses", warehouseRoutes);
app.use("/api/procurement", procurementRoutes);
app.use("/api/sales", salesRoutes);
app.use("/api/transfers", transferRoutes);
app.use("/api/intelligence", intelligenceRoutes);
app.use("/api/finance", financeRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/subscription", subscriptionRoutes);
app.use("/api/invites", inviteRoutes);

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "StockPilot 360 API is running",
  });
});

app.use((request: express.Request, response: express.Response) => {
  response.status(404).json({
    code: "NOT_FOUND",
    message: `No API route matches ${request.method} ${request.path}.`,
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

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "CORS_FORBIDDEN"
  ) {
    response.status(403).json({
      code: "CORS_FORBIDDEN",
      message: "Origin is not allowed by CORS.",
    });
    return;
  }

  console.error("API request failed:", error);
  response.status(500).json({
    code: "INTERNAL_SERVER_ERROR",
    message: "The API could not complete this request.",
  });
});

export default app;