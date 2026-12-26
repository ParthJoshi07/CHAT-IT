import express from "express";
import { protectRoute, uploadLimiter } from "../middleware/auth.js";
import {
    deleteMessage,
    editMessage,
    forwardMessage,
    getMessages,
    getUsersForSidebar,
    markMessageAsSeen,
    reactToMessage,
    searchMessages,
    sendMessage,
} from "../controllers/messageController.js";

const messageRouter = express.Router();

// Static paths BEFORE param paths (`/:id`)!
messageRouter.get("/users", protectRoute, getUsersForSidebar);
messageRouter.get("/search/:chatType/:id", protectRoute, searchMessages);
messageRouter.post("/forward", protectRoute, forwardMessage);
messageRouter.post("/react/:messageId", protectRoute, reactToMessage);
messageRouter.put("/edit/:messageId", protectRoute, editMessage);
messageRouter.put("/mark/:id", protectRoute, markMessageAsSeen);
messageRouter.post("/send/:id", protectRoute, uploadLimiter, sendMessage);
messageRouter.delete("/:messageId", protectRoute, deleteMessage);
messageRouter.get("/:id", protectRoute, getMessages);

export default messageRouter;
