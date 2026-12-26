import mongoose from "mongoose";

const groupSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 80 },
        description: { type: String, default: "", trim: true, maxlength: 500 },
        avatar: { type: String, default: "" },
        creator: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        admins: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        permissions: {
            onlyAdminsCanSend: { type: Boolean, default: false },
            onlyAdminsCanEditInfo: { type: Boolean, default: true },
            onlyAdminsCanAddMembers: { type: Boolean, default: false },
        },
        disappearingSeconds: { type: Number, default: 0 },
    },
    { timestamps: true }
);

groupSchema.index({ members: 1 });

const Group = mongoose.model("Group", groupSchema);

export default Group;
