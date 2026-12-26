import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
    {
        sessionId: { type: String, required: true },
        device: { type: String, default: "Web Browser" },
        userAgent: { type: String, default: "" },
        ip: { type: String, default: "" },
        lastActive: { type: Date, default: Date.now },
        createdAt: { type: Date, default: Date.now },
    },
    { _id: false }
);

const userSchema = new mongoose.Schema(
    {
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        username: {
            type: String,
            unique: true,
            sparse: true,
            lowercase: true,
            trim: true,
            minlength: 3,
            maxlength: 30,
        },
        fullName: { type: String, required: true, trim: true, maxlength: 80 },
        password: { type: String, required: true, minlength: 6 },
        profilePic: { type: String, default: "" },
        bio: { type: String, default: "Hey there! I am using Chat It.", maxlength: 280 },
        role: { type: String, enum: ["user", "admin"], default: "user" },
        isSuspended: { type: Boolean, default: false },
        suspendedReason: { type: String, default: "" },
        isOnline: { type: Boolean, default: false },
        lastSeen: { type: Date, default: Date.now },
        privacy: {
            showOnline: { type: String, enum: ["everyone", "nobody"], default: "everyone" },
            showLastSeen: { type: String, enum: ["everyone", "nobody"], default: "everyone" },
            showProfilePic: { type: String, enum: ["everyone", "nobody"], default: "everyone" },
            showBio: { type: String, enum: ["everyone", "nobody"], default: "everyone" },
        },
        notifications: {
            sound: { type: Boolean, default: true },
            browser: { type: Boolean, default: false },
            preview: { type: Boolean, default: true },
        },
        theme: { type: String, enum: ["dark", "light", "system"], default: "dark" },
        wallpaper: { type: String, default: "default" },
        pinnedChats: [{ type: String }],
        archivedChats: [{ type: String }],
        mutedChats: [{ type: String }],
        blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        sessions: [sessionSchema],
        tokenVersion: { type: Number, default: 0 },
        disappearingSettings: {
            type: Map,
            of: Number,
            default: {},
        },
    },
    { timestamps: true }
);

userSchema.index({ fullName: "text", username: "text", email: "text" });

const User = mongoose.model("User", userSchema);

export default User;
