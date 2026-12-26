import { rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

// Rate limiters
export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 min
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many authentication attempts. Please try again later." },
});

export const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 min
    max: 240,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many requests. Please slow down." },
});

export const uploadLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Upload limit reached. Please wait a moment." },
});

// Middleware to protect routes (accepts `token` header or `Authorization: Bearer`)
export const protectRoute = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        const token =
            req.headers.token ||
            (authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null);

        if (!token) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.userId).select("-password");

        if (!user) {
            return res.status(401).json({ success: false, message: "User not found" });
        }
        if (user.isSuspended) {
            return res.status(403).json({
                success: false,
                message: user.suspendedReason
                    ? `Account suspended: ${user.suspendedReason}`
                    : "Your account has been suspended",
            });
        }
        if (typeof decoded.tv === "number" && decoded.tv !== (user.tokenVersion || 0)) {
            return res.status(401).json({ success: false, message: "Session expired. Please login again." });
        }
        if (
            decoded.sid &&
            Array.isArray(user.sessions) &&
            user.sessions.length > 0 &&
            !user.sessions.some((s) => s.sessionId === decoded.sid)
        ) {
            return res.status(401).json({ success: false, message: "Session revoked. Please login again." });
        }

        // Touch session lastActive occasionally (at most once every 5 min)
        if (decoded.sid) {
            const session = user.sessions.find((s) => s.sessionId === decoded.sid);
            if (session && Date.now() - new Date(session.lastActive).getTime() > 5 * 60 * 1000) {
                session.lastActive = new Date();
                User.updateOne(
                    { _id: user._id, "sessions.sessionId": decoded.sid },
                    { $set: { "sessions.$.lastActive": new Date() } }
                ).catch(() => {});
            }
        }

        req.user = user;
        req.sessionId = decoded.sid || null;
        next();
    } catch (error) {
        const message =
            error.name === "TokenExpiredError" ? "Session expired. Please login again." : "Invalid token";
        return res.status(401).json({ success: false, message });
    }
};

// Strict server-side RBAC for admin routes
export const requireAdmin = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({ success: false, message: "Admin access required" });
    }
    next();
};
