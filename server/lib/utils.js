import jwt from "jsonwebtoken";
import crypto from "crypto";

export const createSessionId = () => crypto.randomBytes(16).toString("hex");

export const generateToken = (userId, sessionId = null, tokenVersion = 0) => {
    const payload = { userId: String(userId), tv: tokenVersion };
    if (sessionId) payload.sid = sessionId;
    return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "7d" });
};

// Always strips sensitive fields for any user returned to the frontend
export const sanitizeSelf = (userDoc) => {
    if (!userDoc) return null;
    const u = typeof userDoc.toObject === "function" ? userDoc.toObject() : { ...userDoc };
    delete u.password;
    delete u.tokenVersion;
    if (u.disappearingSettings instanceof Map) {
        u.disappearingSettings = Object.fromEntries(u.disappearingSettings);
    }
    return u;
};

// Respects privacy settings when returning another user's public profile
export const sanitizePublicUser = (userDoc, { isOnline = false, isAdmin = false } = {}) => {
    if (!userDoc) return null;
    const u = typeof userDoc.toObject === "function" ? userDoc.toObject() : { ...userDoc };
    const privacy = u.privacy || {};
    const showPic = isAdmin || privacy.showProfilePic !== "nobody";
    const showBio = isAdmin || privacy.showBio !== "nobody";
    const showOnline = isAdmin || privacy.showOnline !== "nobody";
    const showLastSeen = isAdmin || privacy.showLastSeen !== "nobody";

    return {
        _id: u._id,
        fullName: u.fullName,
        username: u.username || "",
        profilePic: showPic ? u.profilePic || "" : "",
        bio: showBio ? u.bio || "" : "",
        role: u.role || "user",
        isSuspended: Boolean(u.isSuspended),
        isOnline: showOnline ? Boolean(isOnline) : false,
        lastSeen: showLastSeen ? u.lastSeen || u.updatedAt : null,
        email: isAdmin ? u.email : undefined,
        createdAt: u.createdAt,
    };
};

export const makeChatKey = (type, id) => `${type}:${String(id)}`;
