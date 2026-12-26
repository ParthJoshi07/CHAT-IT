import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Group from "../models/Group.js";
import Message from "../models/Message.js";
import { isValidObjectId } from "./validate.js";

let ioInstance = null;

// Multi-device map: userId (string) -> Set<socketId>
const userSocketsMap = new Map();

export const getIO = () => ioInstance;

export const isUserOnline = (userId) => {
    const set = userSocketsMap.get(String(userId));
    return Boolean(set && set.size > 0);
};

export const getOnlineUserIds = () => Array.from(userSocketsMap.keys());

export const getVisibleOnlineUserIds = async () => {
    const rawIds = getOnlineUserIds();
    if (rawIds.length === 0) return [];
    const users = await User.find({
        _id: { $in: rawIds },
        "privacy.showOnline": { $ne: "nobody" },
    })
        .select("_id")
        .lean();
    return users.map((u) => String(u._id));
};

export const emitToUser = (userId, event, payload) => {
    if (!ioInstance) return;
    const sockets = userSocketsMap.get(String(userId));
    if (!sockets) return;
    for (const sid of sockets) {
        ioInstance.to(sid).emit(event, payload);
    }
};

export const emitToGroup = (groupId, event, payload) => {
    if (!ioInstance) return;
    ioInstance.to(`group:${String(groupId)}`).emit(event, payload);
};

const broadcastOnlineUsers = async () => {
    if (!ioInstance) return;
    try {
        const visibleIds = await getVisibleOnlineUserIds();
        ioInstance.emit("getOnlineUsers", visibleIds);
    } catch {
        ioInstance.emit("getOnlineUsers", getOnlineUserIds());
    }
};

export const broadcastPresenceRefresh = broadcastOnlineUsers;

export const initSocket = (server, allowedOrigins) => {
    const io = new Server(server, {
        cors: {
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
                return callback(new Error("CORS origin not allowed"));
            },
            credentials: true,
        },
        pingTimeout: 25000,
        pingInterval: 20000,
        maxHttpBufferSize: 1e6, // 1 MB for signaling/text events; uploads go over REST
    });

    ioInstance = io;

    // Authenticate every socket handshake via JWT
    io.use(async (socket, next) => {
        try {
            const authToken =
                socket.handshake.auth?.token ||
                socket.handshake.headers?.token ||
                (socket.handshake.headers?.authorization?.startsWith("Bearer ")
                    ? socket.handshake.headers.authorization.slice(7)
                    : null);

            if (!authToken) {
                return next(new Error("Authentication required"));
            }

            const decoded = jwt.verify(authToken, process.env.JWT_SECRET);
            const user = await User.findById(decoded.userId)
                .select("_id fullName profilePic isSuspended tokenVersion sessions privacy")
                .lean();

            if (!user) return next(new Error("User not found"));
            if (user.isSuspended) return next(new Error("Account suspended"));
            if (typeof decoded.tv === "number" && decoded.tv !== (user.tokenVersion || 0)) {
                return next(new Error("Session invalidated"));
            }
            if (
                decoded.sid &&
                Array.isArray(user.sessions) &&
                user.sessions.length > 0 &&
                !user.sessions.some((s) => s.sessionId === decoded.sid)
            ) {
                return next(new Error("Session revoked"));
            }

            socket.userId = String(user._id);
            socket.userName = user.fullName;
            socket.userAvatar = user.profilePic || "";
            socket.sessionId = decoded.sid || null;
            next();
        } catch {
            next(new Error("Invalid authentication token"));
        }
    });

    io.on("connection", async (socket) => {
        const userId = socket.userId;

        if (!userSocketsMap.has(userId)) {
            userSocketsMap.set(userId, new Set());
        }
        const wasOffline = userSocketsMap.get(userId).size === 0;
        userSocketsMap.get(userId).add(socket.id);

        if (wasOffline) {
            await User.findByIdAndUpdate(userId, { isOnline: true, lastSeen: new Date() }).catch(() => {});
        }

        // Join all groups this user is a member of
        try {
            const groups = await Group.find({ members: userId }).select("_id").lean();
            for (const g of groups) {
                socket.join(`group:${String(g._id)}`);
            }
        } catch {
            // non-fatal
        }

        // Mark pending messages addressed to this user as delivered
        try {
            const pending = await Message.find({
                receiverId: userId,
                deliveredTo: { $ne: userId },
            })
                .select("_id senderId")
                .limit(200)
                .lean();
            if (pending.length > 0) {
                const ids = pending.map((m) => m._id);
                await Message.updateMany({ _id: { $in: ids } }, { $addToSet: { deliveredTo: userId } });
                const bySender = new Map();
                for (const m of pending) {
                    const s = String(m.senderId);
                    if (!bySender.has(s)) bySender.set(s, []);
                    bySender.get(s).push(String(m._id));
                }
                for (const [senderId, messageIds] of bySender.entries()) {
                    emitToUser(senderId, "messagesDelivered", { toUserId: userId, messageIds });
                }
            }
        } catch {
            // non-fatal
        }

        broadcastOnlineUsers();

        // Group room management (membership verified on server!)
        socket.on("joinGroup", async ({ groupId }) => {
            if (!isValidObjectId(groupId)) return;
            const group = await Group.findOne({ _id: groupId, members: userId }).select("_id").lean();
            if (group) {
                socket.join(`group:${groupId}`);
            }
        });

        socket.on("leaveGroupRoom", ({ groupId }) => {
            if (!isValidObjectId(groupId)) return;
            socket.leave(`group:${groupId}`);
        });

        // Typing indicators
        socket.on("typing", async ({ chatType = "dm", targetId }) => {
            if (!isValidObjectId(targetId)) return;
            if (chatType === "group") {
                const member = await Group.exists({ _id: targetId, members: userId });
                if (!member) return;
                socket.to(`group:${targetId}`).emit("typing", {
                    chatType: "group",
                    groupId: targetId,
                    userId,
                    userName: socket.userName,
                });
            } else {
                emitToUser(targetId, "typing", {
                    chatType: "dm",
                    userId,
                    userName: socket.userName,
                });
            }
        });

        socket.on("stopTyping", async ({ chatType = "dm", targetId }) => {
            if (!isValidObjectId(targetId)) return;
            if (chatType === "group") {
                socket.to(`group:${targetId}`).emit("stopTyping", {
                    chatType: "group",
                    groupId: targetId,
                    userId,
                });
            } else {
                emitToUser(targetId, "stopTyping", {
                    chatType: "dm",
                    userId,
                });
            }
        });

        // WebRTC 1-to-1 Call Signaling (authenticated relay only)
        socket.on("call:offer", ({ toUserId, offer, callType = "audio" }) => {
            if (!isValidObjectId(toUserId) || !offer) return;
            emitToUser(toUserId, "call:incoming", {
                fromUserId: userId,
                fromName: socket.userName,
                fromAvatar: socket.userAvatar,
                callType: callType === "video" ? "video" : "audio",
                offer,
            });
        });

        socket.on("call:answer", ({ toUserId, answer }) => {
            if (!isValidObjectId(toUserId) || !answer) return;
            emitToUser(toUserId, "call:answered", { fromUserId: userId, answer });
        });

        socket.on("call:ice-candidate", ({ toUserId, candidate }) => {
            if (!isValidObjectId(toUserId) || !candidate) return;
            emitToUser(toUserId, "call:ice-candidate", { fromUserId: userId, candidate });
        });

        socket.on("call:reject", ({ toUserId, reason = "declined" }) => {
            if (!isValidObjectId(toUserId)) return;
            emitToUser(toUserId, "call:rejected", { fromUserId: userId, reason });
        });

        socket.on("call:end", ({ toUserId }) => {
            if (!isValidObjectId(toUserId)) return;
            emitToUser(toUserId, "call:ended", { fromUserId: userId });
        });

        socket.on("disconnect", async () => {
            const set = userSocketsMap.get(userId);
            if (set) {
                set.delete(socket.id);
                if (set.size === 0) {
                    userSocketsMap.delete(userId);
                    const now = new Date();
                    await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen: now }).catch(() => {});
                    io.emit("userLastSeen", { userId, lastSeen: now.toISOString() });
                    broadcastOnlineUsers();
                }
            }
        });
    });

    return io;
};
