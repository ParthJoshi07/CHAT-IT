import mongoose from "mongoose";

const reportSchema = new mongoose.Schema(
    {
        reporterId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        reportedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        reportedMessageId: { type: mongoose.Schema.Types.ObjectId, ref: "Message", default: null },
        reportedGroupId: { type: mongoose.Schema.Types.ObjectId, ref: "Group", default: null },
        reason: {
            type: String,
            enum: ["spam", "harassment", "inappropriate", "impersonation", "scam", "other"],
            required: true,
        },
        details: { type: String, default: "", maxlength: 1000 },
        status: {
            type: String,
            enum: ["pending", "reviewed", "dismissed", "action_taken"],
            default: "pending",
        },
        adminNote: { type: String, default: "", maxlength: 500 },
        resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        resolvedAt: { type: Date, default: null },
    },
    { timestamps: true }
);

reportSchema.index({ status: 1, createdAt: -1 });

const Report = mongoose.model("Report", reportSchema);

export default Report;
