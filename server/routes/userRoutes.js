import express from "express";
import {
    blockUser,
    changePassword,
    checkAuth,
    deleteAccount,
    getBlockedUsers,
    getSessions,
    login,
    logout,
    logoutAllSessions,
    revokeSession,
    searchUsers,
    setDisappearingTimer,
    signup,
    toggleArchiveChat,
    toggleMuteChat,
    togglePinChat,
    unblockUser,
    updatePreferences,
    updateProfile,
} from "../controllers/userController.js";
import { authLimiter, protectRoute } from "../middleware/auth.js";

const userRouter = express.Router();

// Existing endpoints (preserved)
userRouter.post("/signup", authLimiter, signup);
userRouter.post("/login", authLimiter, login);
userRouter.put("/update-profile", protectRoute, updateProfile);
userRouter.get("/check", protectRoute, checkAuth);

// Upgraded account, privacy, session, and chat-organization endpoints
userRouter.post("/logout", protectRoute, logout);
userRouter.put("/preferences", protectRoute, updatePreferences);
userRouter.put("/change-password", protectRoute, authLimiter, changePassword);
userRouter.delete("/account", protectRoute, authLimiter, deleteAccount);
userRouter.get("/sessions", protectRoute, getSessions);
userRouter.delete("/sessions/:sessionId", protectRoute, revokeSession);
userRouter.post("/logout-all", protectRoute, logoutAllSessions);
userRouter.get("/blocked", protectRoute, getBlockedUsers);
userRouter.post("/block/:id", protectRoute, blockUser);
userRouter.delete("/block/:id", protectRoute, unblockUser);
userRouter.post("/pin", protectRoute, togglePinChat);
userRouter.post("/archive", protectRoute, toggleArchiveChat);
userRouter.post("/mute", protectRoute, toggleMuteChat);
userRouter.put("/disappearing", protectRoute, setDisappearingTimer);
userRouter.get("/search", protectRoute, searchUsers);

export default userRouter;
