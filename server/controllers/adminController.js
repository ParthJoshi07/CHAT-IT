import mongoose from "mongoose";
import User from "../models/User.js";
import Message from "../models/Message.js";
import Group from "../models/Group.js";
import Report from "../models/Report.js";
import { getOnlineUserIds } from "../lib/socket.js";
import { cleanString, escapeRegex, isValidObjectId } from "../lib/validate.js";

// User-facing: submit abuse/spam report
export const submitReport = async (req, res) => {
    try {
        const reason = cleanString(req.body?.reason, 40);
        const validReasons = ["spam", "harassment", "inappropriate", "impersonation", "scam", "other"];
        if (!validReasons.includes(reason)) {
            return res.status(400).json({ success: false, message: "Please select a valid reason" });
        }

        const reportedUserId = isValidObjectId(req.body?.reportedUserId) ? req.body.reportedUserId : null;
        const reportedMessageId = isValidObjectId(req.body?.reportedMessageId) ? req.body.reportedMessageId : null;
        const reportedGroupId = isValidObjectId(req.body?.reportedGroupId) ? req.body.reportedGroupId : null;
        const details = cleanString(req.body?.details, 1000);

        if (!reportedUserId && !reportedMessageId && !reportedGroupId) {
            return res.status(400).json({ success: false, message: "Nothing specified to report" });
        }

        const report = await Report.create({
            reporterId: req.user._id,
            reportedUserId,
            reportedMessageId,
            reportedGroupId,
            reason,
            details,
        });

        res.status(201).json({ success: true, report, message: "Report submitted. Thank you." });
    } catch {
        res.status(500).json({ success: false, message: "Failed to submit report" });
    }
};

// Admin: overview stats
export const getAdminStats = async (req, res) => {
    try {
        const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

        const [
            totalUsers,
            newUsers24h,
            suspendedUsers,
            totalMessages,
            messages24h,
            messages7d,
            totalGroups,
            pendingReports,
        ] = await Promise.all([
            User.countDocuments(),
            User.countDocuments({ createdAt: { $gte: dayAgo } }),
            User.countDocuments({ isSuspended: true }),
            Message.countDocuments({ type: { $ne: "system" } }),
            Message.countDocuments({ createdAt: { $gte: dayAgo }, type: { $ne: "system" } }),
            Message.countDocuments({ createdAt: { $gte: weekAgo }, type: { $ne: "system" } }),
            Group.countDocuments(),
            Report.countDocuments({ status: "pending" }),
        ]);

        res.json({
            success: true,
            stats: {
                totalUsers,
                newUsers24h,
                onlineNow: getOnlineUserIds().length,
                suspendedUsers,
                totalMessages,
                messages24h,
                messages7d,
                totalGroups,
                pendingReports,
            },
        });
    } catch {
        res.status(500).json({ success: false, message: "Failed to load stats" });
    }
};

// Admin: list users
export const getAdminUsers = async (req, res) => {
    try {
        const q = cleanString(req.query?.q, 80);
        const filter = q
            ? {
                  $or: [
                      { fullName: new RegExp(escapeRegex(q), "i") },
                      { email: new RegExp(escapeRegex(q), "i") },
                      { username: new RegExp(escapeRegex(q), "i") },
                  ],
              }
            : {};

        const users = await User.find(filter)
            .select("-password -tokenVersion -sessions")
            .sort({ createdAt: -1 })
            .limit(100)
            .lean();

        const online = new Set(getOnlineUserIds());
        res.json({
            success: true,
            users: users.map((u) => ({ ...u, isOnline: online.has(String(u._id)) })),
        });
    } catch {
        res.status(500).json({ success: false, message: "Failed to fetch users" });
    }
};

// Admin: suspend / unsuspend user
export const toggleSuspendUser = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: "Invalid user ID" });
        if (id === String(req.user._id)) {
            return res.status(400).json({ success: false, message: "Cannot suspend yourself" });
        }

        const user = await User.findById(id);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        user.isSuspended = Boolean(req.body?.suspend);
        user.suspendedReason = user.isSuspended ? cleanString(req.body?.reason, 200) : "";
        if (user.isSuspended) {
            user.tokenVersion = (user.tokenVersion || 0) + 1;
            user.sessions = [];
        }
        await user.save();

        res.json({
            success: true,
            user: {
                _id: user._id,
                fullName: user.fullName,
                email: user.email,
                isSuspended: user.isSuspended,
                suspendedReason: user.suspendedReason,
            },
            message: user.isSuspended ? "User suspended" : "User reinstated",
        });
    } catch {
        res.status(500).json({ success: false, message: "Failed to update user status" });
    }
};

// Admin: list reports
export const getAdminReports = async (req, res) => {
    try {
        const status = cleanString(req.query?.status, 30);
        const filter = status && status !== "all" ? { status } : {};

        const reports = await Report.find(filter)
            .sort({ createdAt: -1 })
            .limit(100)
            .populate("reporterId", "fullName email profilePic")
            .populate("reportedUserId", "fullName email profilePic isSuspended")
            .populate("reportedMessageId", "text type mediaUrl image deletedForEveryone")
            .populate("reportedGroupId", "name")
            .lean();

        res.json({ success: true, reports });
    } catch {
        res.status(500).json({ success: false, message: "Failed to fetch reports" });
    }
};

// Admin: update report status
export const resolveReport = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, adminNote } = req.body;
        if (!isValidObjectId(id) || !["pending", "reviewed", "dismissed", "action_taken"].includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid status" });
        }

        const report = await Report.findByIdAndUpdate(
            id,
            {
                status,
                adminNote: cleanString(adminNote, 500),
                resolvedBy: req.user._id,
                resolvedAt: new Date(),
            },
            { new: true }
        );
        if (!report) return res.status(404).json({ success: false, message: "Report not found" });

        res.json({ success: true, report, message: "Report updated" });
    } catch {
        res.status(500).json({ success: false, message: "Failed to update report" });
    }
};

// Admin: health monitoring
export const getAdminHealth = async (req, res) => {
    const dbStateMap = { 0: "disconnected", 1: "connected", 2: "connecting", 3: "disconnecting" };
    const mem = process.memoryUsage();
    res.json({
        success: true,
        health: {
            status: "ok",
            db: dbStateMap[mongoose.connection.readyState] || "unknown",
            uptimeSeconds: Math.floor(process.uptime()),
            memoryMB: Math.round(mem.rss / 1024 / 1024),
            heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
            nodeVersion: process.version,
            onlineSocketsUsers: getOnlineUserIds().length,
            timestamp: new Date().toISOString(),
        },
    });
};
