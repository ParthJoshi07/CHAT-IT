import express from "express";
import { protectRoute, requireAdmin } from "../middleware/auth.js";
import {
    getAdminHealth,
    getAdminReports,
    getAdminStats,
    getAdminUsers,
    resolveReport,
    submitReport,
    toggleSuspendUser,
} from "../controllers/adminController.js";

export const reportRouter = express.Router();
reportRouter.post("/", protectRoute, submitReport);

export const adminRouter = express.Router();
adminRouter.use(protectRoute, requireAdmin);
adminRouter.get("/stats", getAdminStats);
adminRouter.get("/users", getAdminUsers);
adminRouter.put("/users/:id/suspend", toggleSuspendUser);
adminRouter.get("/reports", getAdminReports);
adminRouter.put("/reports/:id", resolveReport);
adminRouter.get("/health", getAdminHealth);
