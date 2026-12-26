import express from "express";
import "dotenv/config";
import cors from "cors";
import helmet from "helmet";
import http from "http";
import path from "path";
import mongoose from "mongoose";
import { fileURLToPath } from "url";
import { connectDB } from "./lib/db.js";
import { initSocket } from "./lib/socket.js";
import { apiLimiter } from "./middleware/auth.js";
import userRouter from "./routes/userRoutes.js";
import messageRouter from "./routes/messageRoutes.js";
import groupRouter from "./routes/groupRoutes.js";
import { adminRouter, reportRouter } from "./routes/adminRoutes.js";

const app = express();
app.set("trust proxy", 1);

const server = http.createServer(app);

// Build allowed CORS origins from env (supports both CORS_ORIGINS and legacy CLIENT_URL)
const allowedOrigins = [
    ...(process.env.CORS_ORIGINS || "").split(","),
    process.env.CLIENT_URL || "",
]
    .map((s) => s.trim())
    .filter(Boolean);

// Initialize JWT-authenticated Socket.io server
export const io = initSocket(server, allowedOrigins);

// Security headers (allows Cloudinary images/media & Google Fonts)
app.use(
    helmet({
        crossOriginResourcePolicy: { policy: "cross-origin" },
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'", "'unsafe-inline'"],
                styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
                fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
                imgSrc: ["'self'", "data:", "blob:", "https://res.cloudinary.com", "https:"],
                mediaSrc: ["'self'", "data:", "blob:", "https://res.cloudinary.com", "https:"],
                connectSrc: ["'self'", "wss:", "ws:", "https:"],
            },
        },
    })
);

app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin) return callback(null, true);
            if (
                allowedOrigins.length === 0 ||
                allowedOrigins.includes("*") ||
                allowedOrigins.includes(origin) ||
                /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
            ) {
                return callback(null, true);
            }
            return callback(null, false);
        },
        credentials: true,
    })
);

app.use(express.json({ limit: "12mb" }));
app.use("/api", apiLimiter);

// Health & status endpoints
app.use("/api/status", (req, res) => res.send("Server is live"));
app.get("/api/health", (req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    res.status(dbConnected ? 200 : 503).json({
        success: dbConnected,
        status: dbConnected ? "ok" : "degraded",
        db: dbConnected ? "connected" : "disconnected",
        uptimeSeconds: Math.floor(process.uptime()),
    });
});

// Routes
app.use("/api/auth", userRouter);
app.use("/api/messages", messageRouter);
app.use("/api/groups", groupRouter);
app.use("/api/reports", reportRouter);
app.use("/api/admin", adminRouter);

// Global error handler (never leaks stack traces)
app.use((err, req, res, next) => {
    if (err?.type === "entity.too.large") {
        return res.status(413).json({ success: false, message: "Upload is too large" });
    }
    console.error("Unhandled error:", err?.message || err);
    if (res.headersSent) return next(err);
    res.status(500).json({ success: false, message: "Internal server error" });
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Connect to MongoDB
await connectDB();

const PORT = process.env.PORT || 5000;

if (process.env.NODE_ENV === "production") {
    app.use(express.static(path.join(__dirname, "dist")));
    // Express 5 safe SPA catch-all middleware (replaces invalid "*(.*)" pattern!)
    app.use((req, res, next) => {
        if (req.method === "GET" && !req.path.startsWith("/api")) {
            return res.sendFile(path.join(__dirname, "dist", "index.html"));
        }
        next();
    });
}

server.listen(PORT, () => console.log("Server is running on PORT: " + PORT));

export default server;
