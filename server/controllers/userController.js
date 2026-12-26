import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Message from "../models/Message.js";
import Group from "../models/Group.js";
import { uploadMedia } from "../lib/cloudinary.js";
import { createSessionId, generateToken, sanitizePublicUser, sanitizeSelf } from "../lib/utils.js";
import {
    cleanString,
    escapeRegex,
    isValidEmail,
    isValidObjectId,
    isValidUsername,
    parseDeviceName,
    validateDataUrl,
} from "../lib/validate.js";
import { broadcastPresenceRefresh, isUserOnline } from "../lib/socket.js";

const buildSessionEntry = (req, sessionId) => {
    const ua = req.headers["user-agent"] || "";
    const ip =
        (req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
        req.socket?.remoteAddress ||
        "";
    return {
        sessionId,
        device: parseDeviceName(ua),
        userAgent: ua.slice(0, 200),
        ip: ip.slice(0, 64),
        lastActive: new Date(),
        createdAt: new Date(),
    };
};

// Signup a new user
export const signup = async (req, res) => {
    try {
        const fullName = cleanString(req.body?.fullName, 80);
        const email = cleanString(req.body?.email, 120).toLowerCase();
        const password = typeof req.body?.password === "string" ? req.body.password : "";
        const bio = cleanString(req.body?.bio, 280) || "Hey there! I am using Chat It.";
        const rawUsername = cleanString(req.body?.username, 30).toLowerCase();

        if (!fullName || !email || !password) {
            return res.status(400).json({ success: false, message: "Full name, email, and password are required" });
        }
        if (!isValidEmail(email)) {
            return res.status(400).json({ success: false, message: "Please provide a valid email address" });
        }
        if (password.length < 6) {
            return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
        }
        if (rawUsername && !isValidUsername(rawUsername)) {
            return res.status(400).json({
                success: false,
                message: "Username must be 3-30 chars (letters, numbers, ., _, -)",
            });
        }

        const existing = await User.findOne({ email });
        if (existing) {
            return res.status(409).json({ success: false, message: "An account with this email already exists" });
        }

        let username;
        if (rawUsername) {
            const taken = await User.findOne({ username: rawUsername });
            if (taken) {
                return res.status(409).json({ success: false, message: "Username is already taken" });
            }
            username = rawUsername;
        } else {
            const base = email.split("@")[0].replace(/[^a-z0-9_.-]/g, "").slice(0, 20) || "user";
            const candidate = `${base}_${Math.floor(1000 + Math.random() * 9000)}`;
            const taken = await User.findOne({ username: candidate });
            username = taken ? `${base}_${Date.now().toString().slice(-6)}` : candidate;
        }

        const salt = await bcrypt.genSalt(12);
        const hashedPassword = await bcrypt.hash(password, salt);

        const sessionId = createSessionId();
        const session = buildSessionEntry(req, sessionId);

        const newUser = await User.create({
            fullName,
            email,
            username,
            password: hashedPassword,
            bio,
            sessions: [session],
        });

        const token = generateToken(newUser._id, sessionId, newUser.tokenVersion);

        res.status(201).json({
            success: true,
            userData: sanitizeSelf(newUser),
            token,
            sessionId,
            message: "Account created successfully",
        });
    } catch (error) {
        console.error("Signup error:", error.message);
        res.status(500).json({ success: false, message: "Could not create account" });
    }
};

// Login a user
export const login = async (req, res) => {
    try {
        const email = cleanString(req.body?.email, 120).toLowerCase();
        const password = typeof req.body?.password === "string" ? req.body.password : "";

        if (!email || !password) {
            return res.status(400).json({ success: false, message: "Email and password are required" });
        }

        const userData = await User.findOne({ email });
        if (!userData) {
            return res.status(401).json({ success: false, message: "Invalid email or password" });
        }
        if (userData.isSuspended) {
            return res.status(403).json({
                success: false,
                message: userData.suspendedReason
                    ? `Account suspended: ${userData.suspendedReason}`
                    : "Your account has been suspended",
            });
        }

        const isPasswordCorrect = await bcrypt.compare(password, userData.password);
        if (!isPasswordCorrect) {
            return res.status(401).json({ success: false, message: "Invalid email or password" });
        }

        const sessionId = createSessionId();
        const session = buildSessionEntry(req, sessionId);
        // Keep last 10 sessions
        userData.sessions = [...(userData.sessions || []).slice(-9), session];
        await userData.save();

        const token = generateToken(userData._id, sessionId, userData.tokenVersion || 0);

        res.json({
            success: true,
            userData: sanitizeSelf(userData),
            token,
            sessionId,
            message: "Login successful",
        });
    } catch (error) {
        console.error("Login error:", error.message);
        res.status(500).json({ success: false, message: "Login failed. Please try again." });
    }
};

// Logout current session
export const logout = async (req, res) => {
    try {
        if (req.sessionId) {
            await User.updateOne(
                { _id: req.user._id },
                { $pull: { sessions: { sessionId: req.sessionId } } }
            );
        }
        res.json({ success: true, message: "Logged out successfully" });
    } catch {
        res.json({ success: true, message: "Logged out" });
    }
};

// Check auth
export const checkAuth = (req, res) => {
    res.json({
        success: true,
        user: sanitizeSelf(req.user),
        sessionId: req.sessionId || null,
    });
};

// Update user profile details
export const updateProfile = async (req, res) => {
    try {
        const userId = req.user._id;
        const updates = {};

        if (req.body.fullName !== undefined) {
            const fullName = cleanString(req.body.fullName, 80);
            if (!fullName) {
                return res.status(400).json({ success: false, message: "Full name cannot be empty" });
            }
            updates.fullName = fullName;
        }
        if (req.body.bio !== undefined) {
            updates.bio = cleanString(req.body.bio, 280);
        }
        if (req.body.username !== undefined) {
            const username = cleanString(req.body.username, 30).toLowerCase();
            if (username && !isValidUsername(username)) {
                return res.status(400).json({
                    success: false,
                    message: "Username must be 3-30 chars (letters, numbers, ., _, -)",
                });
            }
            if (username && username !== req.user.username) {
                const taken = await User.findOne({ username, _id: { $ne: userId } });
                if (taken) {
                    return res.status(409).json({ success: false, message: "Username is already taken" });
                }
                updates.username = username;
            }
        }
        if (req.body.email !== undefined) {
            const email = cleanString(req.body.email, 120).toLowerCase();
            if (!isValidEmail(email)) {
                return res.status(400).json({ success: false, message: "Invalid email address" });
            }
            if (email !== req.user.email) {
                const taken = await User.findOne({ email, _id: { $ne: userId } });
                if (taken) {
                    return res.status(409).json({ success: false, message: "Email is already in use" });
                }
                updates.email = email;
            }
        }
        if (req.body.profilePic) {
            const check = validateDataUrl(req.body.profilePic, "image");
            if (!check.valid) {
                return res.status(400).json({ success: false, message: check.error });
            }
            const upload = await uploadMedia(req.body.profilePic, {
                folder: "chat-it/avatars",
                resourceType: "image",
            });
            updates.profilePic = upload.secure_url;
        } else if (req.body.removeProfilePic) {
            updates.profilePic = "";
        }

        const updatedUser = await User.findByIdAndUpdate(userId, updates, { new: true }).select("-password");
        res.json({ success: true, user: sanitizeSelf(updatedUser), message: "Profile updated" });
    } catch (error) {
        console.error("Update profile error:", error.message);
        res.status(500).json({ success: false, message: "Failed to update profile" });
    }
};

// Update theme, wallpaper, privacy, notification preferences
export const updatePreferences = async (req, res) => {
    try {
        const userId = req.user._id;
        const setOps = {};

        if (req.body.theme && ["dark", "light", "system"].includes(req.body.theme)) {
            setOps.theme = req.body.theme;
        }
        if (typeof req.body.wallpaper === "string") {
            setOps.wallpaper = cleanString(req.body.wallpaper, 40);
        }
        if (req.body.privacy && typeof req.body.privacy === "object") {
            const { showOnline, showLastSeen, showProfilePic, showBio } = req.body.privacy;
            if (["everyone", "nobody"].includes(showOnline)) setOps["privacy.showOnline"] = showOnline;
            if (["everyone", "nobody"].includes(showLastSeen)) setOps["privacy.showLastSeen"] = showLastSeen;
            if (["everyone", "nobody"].includes(showProfilePic)) setOps["privacy.showProfilePic"] = showProfilePic;
            if (["everyone", "nobody"].includes(showBio)) setOps["privacy.showBio"] = showBio;
        }
        if (req.body.notifications && typeof req.body.notifications === "object") {
            const { sound, browser, preview } = req.body.notifications;
            if (typeof sound === "boolean") setOps["notifications.sound"] = sound;
            if (typeof browser === "boolean") setOps["notifications.browser"] = browser;
            if (typeof preview === "boolean") setOps["notifications.preview"] = preview;
        }

        const updatedUser = await User.findByIdAndUpdate(userId, { $set: setOps }, { new: true }).select("-password");

        if (setOps["privacy.showOnline"] !== undefined) {
            broadcastPresenceRefresh();
        }

        res.json({ success: true, user: sanitizeSelf(updatedUser), message: "Preferences saved" });
    } catch (error) {
        console.error("Update preferences error:", error.message);
        res.status(500).json({ success: false, message: "Failed to save preferences" });
    }
};

// Change password (invalidates all OTHER sessions)
export const changePassword = async (req, res) => {
    try {
        const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
        const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";

        if (!currentPassword || !newPassword) {
            return res.status(400).json({ success: false, message: "Current and new password are required" });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ success: false, message: "New password must be at least 6 characters" });
        }

        const user = await User.findById(req.user._id);
        const ok = await bcrypt.compare(currentPassword, user.password);
        if (!ok) {
            return res.status(401).json({ success: false, message: "Current password is incorrect" });
        }

        const salt = await bcrypt.genSalt(12);
        user.password = await bcrypt.hash(newPassword, salt);
        user.tokenVersion = (user.tokenVersion || 0) + 1;
        const newSessionId = createSessionId();
        user.sessions = [buildSessionEntry(req, newSessionId)];
        await user.save();

        const token = generateToken(user._id, newSessionId, user.tokenVersion);
        res.json({
            success: true,
            token,
            sessionId: newSessionId,
            message: "Password changed. Other devices have been signed out.",
        });
    } catch (error) {
        console.error("Change password error:", error.message);
        res.status(500).json({ success: false, message: "Failed to change password" });
    }
};

// List active sessions
export const getSessions = async (req, res) => {
    const user = await User.findById(req.user._id).select("sessions").lean();
    res.json({
        success: true,
        currentSessionId: req.sessionId || null,
        sessions: (user?.sessions || []).sort((a, b) => new Date(b.lastActive) - new Date(a.lastActive)),
    });
};

// Revoke a specific session
export const revokeSession = async (req, res) => {
    try {
        const { sessionId } = req.params;
        await User.updateOne({ _id: req.user._id }, { $pull: { sessions: { sessionId } } });
        res.json({ success: true, message: "Session revoked" });
    } catch {
        res.status(500).json({ success: false, message: "Failed to revoke session" });
    }
};

// Logout all other devices
export const logoutAllSessions = async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        user.tokenVersion = (user.tokenVersion || 0) + 1;
        const newSessionId = createSessionId();
        user.sessions = [buildSessionEntry(req, newSessionId)];
        await user.save();
        const token = generateToken(user._id, newSessionId, user.tokenVersion);
        res.json({ success: true, token, sessionId: newSessionId, message: "All other sessions signed out" });
    } catch {
        res.status(500).json({ success: false, message: "Failed to sign out other sessions" });
    }
};

// Delete account permanently
export const deleteAccount = async (req, res) => {
    try {
        const password = typeof req.body?.password === "string" ? req.body.password : "";
        if (!password) {
            return res.status(400).json({ success: false, message: "Please confirm your password" });
        }
        const user = await User.findById(req.user._id);
        const ok = await bcrypt.compare(password, user.password);
        if (!ok) {
            return res.status(401).json({ success: false, message: "Incorrect password" });
        }

        const userId = user._id;
        // Remove from groups
        await Group.updateMany({}, { $pull: { members: userId, admins: userId } });
        // Mark sent messages as deleted for everyone rather than breaking others' history
        await Message.updateMany(
            { senderId: userId },
            { $set: { deletedForEveryone: true, text: "This message was deleted", image: "", mediaUrl: "" } }
        );
        await User.findByIdAndDelete(userId);

        res.json({ success: true, message: "Account deleted successfully" });
    } catch (error) {
        console.error("Delete account error:", error.message);
        res.status(500).json({ success: false, message: "Failed to delete account" });
    }
};

// Block / unblock user
export const blockUser = async (req, res) => {
    const targetId = req.params.id;
    if (!isValidObjectId(targetId) || targetId === String(req.user._id)) {
        return res.status(400).json({ success: false, message: "Invalid user" });
    }
    const updated = await User.findByIdAndUpdate(
        req.user._id,
        { $addToSet: { blockedUsers: targetId } },
        { new: true }
    ).select("-password");
    res.json({ success: true, user: sanitizeSelf(updated), message: "User blocked" });
};

export const unblockUser = async (req, res) => {
    const targetId = req.params.id;
    if (!isValidObjectId(targetId)) {
        return res.status(400).json({ success: false, message: "Invalid user" });
    }
    const updated = await User.findByIdAndUpdate(
        req.user._id,
        { $pull: { blockedUsers: targetId } },
        { new: true }
    ).select("-password");
    res.json({ success: true, user: sanitizeSelf(updated), message: "User unblocked" });
};

export const getBlockedUsers = async (req, res) => {
    const user = await User.findById(req.user._id)
        .populate("blockedUsers", "fullName username profilePic bio")
        .lean();
    res.json({
        success: true,
        blockedUsers: (user?.blockedUsers || []).map((u) => sanitizePublicUser(u)),
    });
};

// Toggle pin / archive / mute on a chat key ("dm:<id>" or "group:<id>")
const toggleChatListField = (field, label) => async (req, res) => {
    try {
        const chatKey = cleanString(req.body?.chatKey, 80);
        if (!/^(dm|group):[a-f0-9]{24}$/i.test(chatKey)) {
            return res.status(400).json({ success: false, message: "Invalid conversation identifier" });
        }
        const user = await User.findById(req.user._id);
        const list = user[field] || [];
        const exists = list.includes(chatKey);
        if (exists) {
            user[field] = list.filter((k) => k !== chatKey);
        } else {
            user[field] = [...list, chatKey];
        }
        await user.save();
        res.json({
            success: true,
            active: !exists,
            [field]: user[field],
            message: `${label} ${!exists ? "enabled" : "removed"}`,
        });
    } catch {
        res.status(500).json({ success: false, message: "Action failed" });
    }
};

export const togglePinChat = toggleChatListField("pinnedChats", "Pin");
export const toggleArchiveChat = toggleChatListField("archivedChats", "Archive");
export const toggleMuteChat = toggleChatListField("mutedChats", "Mute");

// Set disappearing messages timer for a DM conversation
export const setDisappearingTimer = async (req, res) => {
    try {
        const chatKey = cleanString(req.body?.chatKey, 80);
        const seconds = Number(req.body?.seconds) || 0;
        const allowed = [0, 3600, 86400, 604800, 2592000]; // off, 1h, 24h, 7d, 30d
        if (!/^(dm|group):[a-f0-9]{24}$/i.test(chatKey) || !allowed.includes(seconds)) {
            return res.status(400).json({ success: false, message: "Invalid timer setting" });
        }

        const user = await User.findById(req.user._id);
        if (!user.disappearingSettings) user.disappearingSettings = new Map();
        if (seconds === 0) {
            user.disappearingSettings.delete(chatKey);
        } else {
            user.disappearingSettings.set(chatKey, seconds);
        }
        await user.save();
        res.json({ success: true, user: sanitizeSelf(user), message: "Disappearing messages updated" });
    } catch {
        res.status(500).json({ success: false, message: "Failed to update timer" });
    }
};

// Search registered users
export const searchUsers = async (req, res) => {
    try {
        const q = cleanString(req.query?.q, 60);
        if (!q) {
            return res.json({ success: true, users: [] });
        }
        const regex = new RegExp(escapeRegex(q), "i");
        const users = await User.find({
            _id: { $ne: req.user._id },
            isSuspended: { $ne: true },
            $or: [{ fullName: regex }, { username: regex }, { email: regex }],
        })
            .select("-password -sessions -tokenVersion")
            .limit(25)
            .lean();

        res.json({
            success: true,
            users: users.map((u) => sanitizePublicUser(u, { isOnline: isUserOnline(u._id) })),
        });
    } catch {
        res.status(500).json({ success: false, message: "Search failed" });
    }
};
