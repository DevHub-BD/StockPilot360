"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const helmet_1 = __importDefault(require("helmet"));
const cors_1 = __importDefault(require("cors"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
<<<<<<< HEAD
const authenticate_1 = require("./middleware/authenticate");
=======
>>>>>>> origin/Naimur
const app = (0, express_1.default)();
app.use((0, helmet_1.default)());
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.use((0, cookie_parser_1.default)());
app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "StockPilot 360 API is running",
    });
});
<<<<<<< HEAD
app.get("/api/test/profile", authenticate_1.authenticate, (req, res) => {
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
app.use((error, _req, res, _next) => {
    console.error("Unhandled API error.", error instanceof Error ? error.message : "Unknown error");
    return res.status(500).json({
        success: false,
        message: "Internal server error.",
    });
});
=======
>>>>>>> origin/Naimur
exports.default = app;
//# sourceMappingURL=app.js.map