import express from "express";
import { protectRoute, uploadLimiter } from "../middleware/auth.js";
import {
    addGroupMembers,
    createGroup,
    getGroupMessages,
    getMyGroups,
    markGroupAsRead,
    removeGroupMember,
    sendGroupMessage,
    toggleGroupAdmin,
    updateGroup,
} from "../controllers/groupController.js";

const groupRouter = express.Router();

groupRouter.post("/", protectRoute, createGroup);
groupRouter.get("/", protectRoute, getMyGroups);
groupRouter.put("/:groupId", protectRoute, updateGroup);
groupRouter.post("/:groupId/members", protectRoute, addGroupMembers);
groupRouter.delete("/:groupId/members/:memberId", protectRoute, removeGroupMember);
groupRouter.put("/:groupId/admins/:memberId", protectRoute, toggleGroupAdmin);
groupRouter.get("/:groupId/messages", protectRoute, getGroupMessages);
groupRouter.post("/:groupId/messages", protectRoute, uploadLimiter, sendGroupMessage);
groupRouter.put("/:groupId/read", protectRoute, markGroupAsRead);

export default groupRouter;
