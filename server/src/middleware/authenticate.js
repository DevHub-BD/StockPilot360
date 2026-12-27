"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = void 0;
exports.createAuthenticate = createAuthenticate;
const jose_1 = require("jose");
const prisma_1 = require("../lib/prisma");
const jwt_1 = require("../lib/jwt");
const findUser = async (userId) => (0, prisma_1.getPrismaClient)().user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true },
});
const hasActiveSession = async (sessionId, userId) => (await (0, prisma_1.getPrismaClient)().session.findFirst({
    where: {
        id: sessionId,
        userId,
        expiresAt: { gt: new Date() },
    },
    select: { id: true },
})) !== null;
function createAuthenticate(verifier = jwt_1.verifyJWT, userLookup = findUser, sessionLookup = hasActiveSession) {
    return async (req, res, next) => {
        try {
            const authHeader = req.headers.authorization;
            if (!authHeader?.startsWith("Bearer ")) {
                return res.status(401).json({
                    success: false,
                    message: "Authentication token required",
                });
            }
            const token = authHeader.slice("Bearer ".length).trim();
            if (!token) {
                return res.status(401).json({
                    success: false,
                    message: "Authentication token required",
                });
            }
            const payload = await verifier(token);
            const user = await userLookup(payload.sub);
            if (!user) {
                return res.status(401).json({
                    success: false,
                    message: "Invalid or expired token",
                });
            }
            if (!(await sessionLookup(payload.sid, payload.sub))) {
                return res.status(401).json({
                    success: false,
                    message: "Invalid or expired token",
                });
            }
            req.payload = payload;
            req.user = user;
            next();
        }
        catch (error) {
            if (error instanceof jwt_1.JwtVerificationError ||
                error instanceof jose_1.errors.JOSEError) {
                return res.status(401).json({
                    success: false,
                    message: "Invalid or expired token",
                });
            }
            next(error);
        }
    };
}
exports.authenticate = createAuthenticate();
//# sourceMappingURL=authenticate.js.map