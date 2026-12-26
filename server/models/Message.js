import mongoose from "mongoose";

const reactionSchema = new mongoose.Schema(
    {
        emoji: { type: String, required: true, maxlength: 16 },
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    },
    { _id: false }
);

const messageSchema = new mongoose.Schema(
    {
        senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        receiverId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        groupId: { type: mongoose.Schema.Types.ObjectId, ref: "Group", default: null },
        type: {
            type: String,
            enum: ["text", "image", "file", "audio", "system"],
            default: "text",
        },
        text: { type: String, default: "", maxlength: 4000 },
        image: { type: String, default: "" },
        mediaUrl: { type: String, default: "" },
        fileName: { type: String, default: "", maxlength: 255 },
        fileSize: { type: Number, default: 0 },
        fileMime: { type: String, default: "" },
        audioDuration: { type: Number, default: 0 },
        seen: { type: Boolean, default: false },
        deliveredTo: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        seenBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        replyTo: { type: mongoose.Schema.Types.ObjectId, ref: "Message", default: null },
        forwardedFrom: {
            senderName: { type: String, default: "" },
            messageId: { type: mongoose.Schema.Types.ObjectId, ref: "Message", default: null },
        },
        reactions: [reactionSchema],
        edited: { type: Boolean, default: false },
        editedAt: { type: Date, default: null },
        deletedForEveryone: { type: Boolean, default: false },
        deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        clientTempId: { type: String, default: "", index: true },
        expiresAt: { type: Date, default: null },
    },
    { timestamps: true }
);

messageSchema.index({ senderId: 1, receiverId: 1, createdAt: -1 });
messageSchema.index({ groupId: 1, createdAt: -1 });
messageSchema.index({ receiverId: 1, seen: 1 });
messageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, sparse: true });

const Message = mongoose.model("Message", messageSchema);

export default Message;
