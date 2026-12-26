import mongoose from "mongoose";
import Message from "../models/Message.js";
import User from "../models/User.js";
import Group from "../models/Group.js";
import { uploadMedia } from "../lib/cloudinary.js";
import { emitToGroup, emitToUser, isUserOnline } from "../lib/socket.js";
import { makeChatKey, sanitizePublicUser } from "../lib/utils.js";
import { cleanString, escapeRegex, isValidObjectId, validateDataUrl } from "../lib/validate.js";

const buildMessagePreview = (msg) => {
    if (!msg) return "";
    if (msg.deletedForEveryone) return "🚫 Message deleted";
    if (msg.type === "image" || (msg.image && !msg.text)) return "📷 Photo";
    if (msg.type === "audio") return "🎤 Voice message";
    if (msg.type === "file") return `📎 ${msg.fileName || "Document"}`;
    return msg.text || "";
};

const POPULATE_REPLY = {
    path: "replyTo",
    select: "text image mediaUrl type fileName senderId deletedForEveryone",
    populate: { path: "senderId", select: "fullName profilePic" },
};

// Get all users + last message + unread counts (eliminates N+1!)
export const getUsersForSidebar = async (req, res) => {
    try {
        const myId = req.user._id;
        const myObjectId = new mongoose.Types.ObjectId(myId);

        const [users, unreadAgg, lastMsgAgg] = await Promise.all([
            User.find({ _id: { $ne: myId }, isSuspended: { $ne: true } })
                .select("-password -sessions -tokenVersion")
                .lean(),
            Message.aggregate([
                {
                    $match: {
                        receiverId: myObjectId,
                        groupId: null,
                        seen: false,
                        deletedFor: { $ne: myObjectId },
                        deletedForEveryone: { $ne: true },
                    },
                },
                { $group: { _id: "$senderId", count: { $sum: 1 } } },
            ]),
            Message.aggregate([
                {
                    $match: {
                        groupId: null,
                        deletedFor: { $ne: myObjectId },
                        $or: [{ senderId: myObjectId }, { receiverId: myObjectId }],
                    },
                },
                { $sort: { createdAt: -1 } },
                {
                    $group: {
                        _id: {
                            $cond: [{ $eq: ["$senderId", myObjectId] }, "$receiverId", "$senderId"],
                        },
                        lastMessage: { $first: "$$ROOT" },
                    },
                },
            ]),
        ]);

        const unseenMessages = {};
        for (const row of unreadAgg) {
            unseenMessages[String(row._id)] = row.count;
        }

        const lastMessageMap = {};
        for (const row of lastMsgAgg) {
            const m = row.lastMessage;
            lastMessageMap[String(row._id)] = {
                _id: m._id,
                text: buildMessagePreview(m),
                type: m.type || (m.image ? "image" : "text"),
                senderId: m.senderId,
                seen: m.seen,
                deliveredTo: m.deliveredTo || [],
                createdAt: m.createdAt,
            };
        }

        const sanitizedUsers = users.map((u) => {
            const uid = String(u._id);
            const pub = sanitizePublicUser(u, { isOnline: isUserOnline(uid) });
            return {
                ...pub,
                lastMessage: lastMessageMap[uid] || null,
                unseenCount: unseenMessages[uid] || 0,
                chatKey: makeChatKey("dm", uid),
            };
        });

        // Sort: pinned first, then most recent message, then name
        const pinned = new Set(req.user.pinnedChats || []);
        sanitizedUsers.sort((a, b) => {
            const ap = pinned.has(a.chatKey) ? 1 : 0;
            const bp = pinned.has(b.chatKey) ? 1 : 0;
            if (ap !== bp) return bp - ap;
            const at = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0;
            const bt = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0;
            if (at !== bt) return bt - at;
            return a.fullName.localeCompare(b.fullName);
        });

        res.json({ success: true, users: sanitizedUsers, unseenMessages });
    } catch (error) {
        console.error("getUsersForSidebar error:", error.message);
        res.status(500).json({ success: false, message: "Failed to load users" });
    }
};

// Get messages for selected DM user (with cursor pagination)
export const getMessages = async (req, res) => {
    try {
        const selectedUserId = req.params.id;
        if (!isValidObjectId(selectedUserId)) {
            return res.status(400).json({ success: false, message: "Invalid user ID" });
        }

        const myId = req.user._id;
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);
        const before = req.query.before;

        const filter = {
            groupId: null,
            deletedFor: { $ne: myId },
            $or: [
                { senderId: myId, receiverId: selectedUserId },
                { senderId: selectedUserId, receiverId: myId },
            ],
        };
        if (before && isValidObjectId(before)) {
            const cursorMsg = await Message.findById(before).select("createdAt").lean();
            if (cursorMsg) {
                filter.createdAt = { $lt: cursorMsg.createdAt };
            }
        }

        const raw = await Message.find(filter)
            .sort({ createdAt: -1 })
            .limit(limit + 1)
            .populate(POPULATE_REPLY)
            .lean();

        const hasMore = raw.length > limit;
        const page = hasMore ? raw.slice(0, limit) : raw;
        const messages = page.reverse();

        // Mark incoming unread messages as seen + notify sender
        if (!before) {
            const unseen = await Message.find({
                senderId: selectedUserId,
                receiverId: myId,
                groupId: null,
                seen: false,
            })
                .select("_id")
                .lean();

            if (unseen.length > 0) {
                const unseenIds = unseen.map((m) => m._id);
                await Message.updateMany(
                    { _id: { $in: unseenIds } },
                    { $set: { seen: true }, $addToSet: { seenBy: myId, deliveredTo: myId } }
                );
                emitToUser(selectedUserId, "messagesRead", {
                    byUserId: String(myId),
                    messageIds: unseenIds.map(String),
                });
            }
        }

        res.json({ success: true, messages, hasMore });
    } catch (error) {
        console.error("getMessages error:", error.message);
        res.status(500).json({ success: false, message: "Failed to load messages" });
    }
};

// Mark a specific message as seen (with ownership check!)
export const markMessageAsSeen = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ success: false, message: "Invalid message ID" });
        }

        const msg = await Message.findById(id);
        if (!msg) {
            return res.status(404).json({ success: false, message: "Message not found" });
        }

        const myId = String(req.user._id);
        if (msg.groupId) {
            const isMember = await Group.exists({ _id: msg.groupId, members: req.user._id });
            if (!isMember) return res.status(403).json({ success: false, message: "Forbidden" });
            await Message.updateOne({ _id: id }, { $addToSet: { seenBy: req.user._id } });
            return res.json({ success: true });
        }

        if (String(msg.receiverId) !== myId) {
            return res.status(403).json({ success: false, message: "Not authorized to mark this message" });
        }

        msg.seen = true;
        if (!msg.seenBy.some((u) => String(u) === myId)) msg.seenBy.push(req.user._id);
        if (!msg.deliveredTo.some((u) => String(u) === myId)) msg.deliveredTo.push(req.user._id);
        await msg.save();

        emitToUser(String(msg.senderId), "messagesRead", {
            byUserId: myId,
            messageIds: [String(msg._id)],
        });

        res.json({ success: true });
    } catch (error) {
        console.error("markMessageAsSeen error:", error.message);
        res.status(500).json({ success: false, message: "Failed to mark message as seen" });
    }
};

// Send message to selected DM user (supports text, image, file, audio, reply, dedup, disappearing)
export const sendMessage = async (req, res) => {
    try {
        const receiverId = req.params.id;
        if (!isValidObjectId(receiverId)) {
            return res.status(400).json({ success: false, message: "Invalid recipient" });
        }

        const senderId = req.user._id;
        const receiver = await User.findById(receiverId).select("_id blockedUsers isSuspended").lean();
        if (!receiver || receiver.isSuspended) {
            return res.status(404).json({ success: false, message: "Recipient not found" });
        }

        // Block check (either direction)
        const myBlocked = (req.user.blockedUsers || []).map(String);
        const theirBlocked = (receiver.blockedUsers || []).map(String);
        if (myBlocked.includes(receiverId)) {
            return res.status(403).json({ success: false, message: "Unblock this user to send messages" });
        }
        if (theirBlocked.includes(String(senderId))) {
            return res.status(403).json({ success: false, message: "You cannot send messages to this user" });
        }

        const text = cleanString(req.body?.text, 4000);
        const image = req.body?.image;
        const file = req.body?.file;
        const audio = req.body?.audio;
        const fileName = cleanString(req.body?.fileName, 255);
        const audioDuration = Number(req.body?.audioDuration) || 0;
        const replyTo = isValidObjectId(req.body?.replyTo) ? req.body.replyTo : null;
        const clientTempId = cleanString(req.body?.clientTempId, 80);

        if (!text && !image && !file && !audio) {
            return res.status(400).json({ success: false, message: "Message cannot be empty" });
        }

        // Prevent duplicate sends on flaky network retries
        if (clientTempId) {
            const existing = await Message.findOne({ senderId, clientTempId }).populate(POPULATE_REPLY).lean();
            if (existing) {
                return res.json({ success: true, newMessage: existing, duplicate: true });
            }
        }

        let type = "text";
        let imageUrl = "";
        let mediaUrl = "";
        let fileSize = 0;
        let fileMime = "";

        if (image) {
            const check = validateDataUrl(image, "image");
            if (!check.valid) return res.status(400).json({ success: false, message: check.error });
            const uploadResponse = await uploadMedia(image, {
                folder: "chat-it/messages",
                resourceType: "image",
            });
            type = "image";
            imageUrl = uploadResponse.secure_url;
            mediaUrl = uploadResponse.secure_url;
            fileSize = check.estimatedBytes;
            fileMime = check.mime;
        } else if (audio) {
            const check = validateDataUrl(audio, "audio");
            if (!check.valid) return res.status(400).json({ success: false, message: check.error });
            const uploadResponse = await uploadMedia(audio, {
                folder: "chat-it/audio",
                resourceType: "video", // Cloudinary handles audio under video resource_type
            });
            type = "audio";
            mediaUrl = uploadResponse.secure_url;
            fileSize = check.estimatedBytes;
            fileMime = check.mime;
        } else if (file) {
            const check = validateDataUrl(file, "file", fileName);
            if (!check.valid) return res.status(400).json({ success: false, message: check.error });
            const uploadResponse = await uploadMedia(file, {
                folder: "chat-it/files",
                resourceType: "raw",
                fileName: fileName || "document",
            });
            type = "file";
            mediaUrl = uploadResponse.secure_url;
            fileSize = check.estimatedBytes;
            fileMime = check.mime;
        }

        // Disappearing timer check
        const chatKey = makeChatKey("dm", receiverId);
        const timerSec = req.user.disappearingSettings?.get?.(chatKey) || 0;
        const expiresAt = timerSec > 0 ? new Date(Date.now() + timerSec * 1000) : null;

        const isRecipientOnline = isUserOnline(receiverId);

        const created = await Message.create({
            senderId,
            receiverId,
            type,
            text,
            image: imageUrl,
            mediaUrl,
            fileName: file ? fileName || "document" : "",
            fileSize,
            fileMime,
            audioDuration: audio ? Math.max(0, Math.round(audioDuration)) : 0,
            replyTo,
            clientTempId,
            deliveredTo: isRecipientOnline ? [receiverId] : [],
            expiresAt,
        });

        const newMessage = await Message.findById(created._id).populate(POPULATE_REPLY).lean();

        emitToUser(receiverId, "newMessage", {
            ...newMessage,
            senderName: req.user.fullName,
            senderAvatar: req.user.profilePic || "",
        });
        // Sync sender's other open tabs/devices
        emitToUser(String(senderId), "messageSynced", newMessage);

        res.status(201).json({ success: true, newMessage });
    } catch (error) {
        console.error("sendMessage error:", error.message);
        res.status(500).json({ success: false, message: "Failed to send message" });
    }
};

// Edit a sent message (only sender!)
export const editMessage = async (req, res) => {
    try {
        const { messageId } = req.params;
        if (!isValidObjectId(messageId)) {
            return res.status(400).json({ success: false, message: "Invalid message ID" });
        }
        const text = cleanString(req.body?.text, 4000);
        if (!text) {
            return res.status(400).json({ success: false, message: "Message text cannot be empty" });
        }

        const msg = await Message.findById(messageId);
        if (!msg) return res.status(404).json({ success: false, message: "Message not found" });
        if (String(msg.senderId) !== String(req.user._id)) {
            return res.status(403).json({ success: false, message: "You can only edit your own messages" });
        }
        if (msg.deletedForEveryone) {
            return res.status(400).json({ success: false, message: "Cannot edit a deleted message" });
        }

        msg.text = text;
        msg.edited = true;
        msg.editedAt = new Date();
        await msg.save();

        const payload = {
            messageId: String(msg._id),
            text: msg.text,
            edited: true,
            editedAt: msg.editedAt,
            groupId: msg.groupId ? String(msg.groupId) : null,
            senderId: String(msg.senderId),
            receiverId: msg.receiverId ? String(msg.receiverId) : null,
        };

        if (msg.groupId) {
            emitToGroup(msg.groupId, "messageEdited", payload);
        } else {
            emitToUser(msg.receiverId, "messageEdited", payload);
            emitToUser(msg.senderId, "messageEdited", payload);
        }

        res.json({ success: true, message: payload });
    } catch (error) {
        console.error("editMessage error:", error.message);
        res.status(500).json({ success: false, message: "Failed to edit message" });
    }
};

// Delete message (for me or for everyone)
export const deleteMessage = async (req, res) => {
    try {
        const { messageId } = req.params;
        const forEveryone = req.query.forEveryone === "true";
        if (!isValidObjectId(messageId)) {
            return res.status(400).json({ success: false, message: "Invalid message ID" });
        }

        const msg = await Message.findById(messageId);
        if (!msg) return res.status(404).json({ success: false, message: "Message not found" });

        const myId = String(req.user._id);
        const isSender = String(msg.senderId) === myId;
        const isReceiver = msg.receiverId && String(msg.receiverId) === myId;
        let isGroupMember = false;
        let isGroupAdmin = false;

        if (msg.groupId) {
            const grp = await Group.findById(msg.groupId).select("members admins").lean();
            if (grp) {
                isGroupMember = grp.members.some((m) => String(m) === myId);
                isGroupAdmin = grp.admins.some((a) => String(a) === myId);
            }
        }

        if (!isSender && !isReceiver && !isGroupMember) {
            return res.status(403).json({ success: false, message: "Not authorized" });
        }

        if (forEveryone) {
            if (!isSender && !isGroupAdmin && req.user.role !== "admin") {
                return res.status(403).json({
                    success: false,
                    message: "Only the sender or group admin can delete for everyone",
                });
            }
            msg.deletedForEveryone = true;
            msg.text = "";
            msg.image = "";
            msg.mediaUrl = "";
            msg.fileName = "";
            msg.reactions = [];
            await msg.save();

            const payload = {
                messageId: String(msg._id),
                forEveryone: true,
                groupId: msg.groupId ? String(msg.groupId) : null,
            };
            if (msg.groupId) {
                emitToGroup(msg.groupId, "messageDeleted", payload);
            } else {
                emitToUser(msg.receiverId, "messageDeleted", payload);
                emitToUser(msg.senderId, "messageDeleted", payload);
            }
        } else {
            await Message.updateOne({ _id: messageId }, { $addToSet: { deletedFor: req.user._id } });
        }

        res.json({ success: true, forEveryone });
    } catch (error) {
        console.error("deleteMessage error:", error.message);
        res.status(500).json({ success: false, message: "Failed to delete message" });
    }
};

// Toggle emoji reaction on a message
export const reactToMessage = async (req, res) => {
    try {
        const { messageId } = req.params;
        const emoji = cleanString(req.body?.emoji, 16);
        if (!isValidObjectId(messageId) || !emoji) {
            return res.status(400).json({ success: false, message: "Invalid reaction" });
        }

        const msg = await Message.findById(messageId);
        if (!msg || msg.deletedForEveryone) {
            return res.status(404).json({ success: false, message: "Message not found" });
        }

        const myId = String(req.user._id);
        if (msg.groupId) {
            const ok = await Group.exists({ _id: msg.groupId, members: req.user._id });
            if (!ok) return res.status(403).json({ success: false, message: "Forbidden" });
        } else if (String(msg.senderId) !== myId && String(msg.receiverId) !== myId) {
            return res.status(403).json({ success: false, message: "Forbidden" });
        }

        const existingIdx = msg.reactions.findIndex(
            (r) => String(r.userId) === myId && r.emoji === emoji
        );
        if (existingIdx >= 0) {
            msg.reactions.splice(existingIdx, 1);
        } else {
            msg.reactions.push({ emoji, userId: req.user._id });
        }
        await msg.save();

        const payload = {
            messageId: String(msg._id),
            reactions: msg.reactions,
            groupId: msg.groupId ? String(msg.groupId) : null,
        };
        if (msg.groupId) {
            emitToGroup(msg.groupId, "messageReaction", payload);
        } else {
            emitToUser(msg.receiverId, "messageReaction", payload);
            emitToUser(msg.senderId, "messageReaction", payload);
        }

        res.json({ success: true, reactions: msg.reactions });
    } catch (error) {
        console.error("reactToMessage error:", error.message);
        res.status(500).json({ success: false, message: "Failed to react" });
    }
};

// Forward message to user or group
export const forwardMessage = async (req, res) => {
    try {
        const { messageId, targetType, targetId } = req.body;
        if (!isValidObjectId(messageId) || !isValidObjectId(targetId) || !["dm", "group"].includes(targetType)) {
            return res.status(400).json({ success: false, message: "Invalid forward request" });
        }

        const original = await Message.findById(messageId).populate("senderId", "fullName").lean();
        if (!original || original.deletedForEveryone) {
            return res.status(404).json({ success: false, message: "Message not found" });
        }

        // Verify caller can read the original message
        const myId = String(req.user._id);
        if (original.groupId) {
            const member = await Group.exists({ _id: original.groupId, members: req.user._id });
            if (!member) return res.status(403).json({ success: false, message: "Forbidden" });
        } else if (String(original.senderId._id || original.senderId) !== myId && String(original.receiverId) !== myId) {
            return res.status(403).json({ success: false, message: "Forbidden" });
        }

        const forwardedFrom = {
            senderName: original.senderId?.fullName || "Unknown",
            messageId: original._id,
        };

        if (targetType === "group") {
            const grp = await Group.findById(targetId).lean();
            if (!grp || !grp.members.some((m) => String(m) === myId)) {
                return res.status(403).json({ success: false, message: "Not a group member" });
            }
            if (grp.permissions?.onlyAdminsCanSend && !grp.admins.some((a) => String(a) === myId)) {
                return res.status(403).json({ success: false, message: "Only admins can send messages in this group" });
            }
            const created = await Message.create({
                senderId: req.user._id,
                groupId: targetId,
                type: original.type,
                text: original.text,
                image: original.image,
                mediaUrl: original.mediaUrl,
                fileName: original.fileName,
                fileSize: original.fileSize,
                fileMime: original.fileMime,
                audioDuration: original.audioDuration,
                forwardedFrom,
            });
            const populated = await Message.findById(created._id)
                .populate("senderId", "fullName profilePic username")
                .lean();
            emitToGroup(targetId, "newGroupMessage", populated);
            return res.status(201).json({ success: true, newMessage: populated });
        }

        const created = await Message.create({
            senderId: req.user._id,
            receiverId: targetId,
            type: original.type,
            text: original.text,
            image: original.image,
            mediaUrl: original.mediaUrl,
            fileName: original.fileName,
            fileSize: original.fileSize,
            fileMime: original.fileMime,
            audioDuration: original.audioDuration,
            forwardedFrom,
            deliveredTo: isUserOnline(targetId) ? [targetId] : [],
        });
        emitToUser(targetId, "newMessage", {
            ...created.toObject(),
            senderName: req.user.fullName,
            senderAvatar: req.user.profilePic || "",
        });
        res.status(201).json({ success: true, newMessage: created });
    } catch (error) {
        console.error("forwardMessage error:", error.message);
        res.status(500).json({ success: false, message: "Failed to forward message" });
    }
};

// Search messages inside a conversation
export const searchMessages = async (req, res) => {
    try {
        const { chatType, id } = req.params;
        const q = cleanString(req.query?.q, 100);
        if (!q || !isValidObjectId(id) || !["dm", "group"].includes(chatType)) {
            return res.json({ success: true, messages: [] });
        }

        const myId = req.user._id;
        const regex = new RegExp(escapeRegex(q), "i");
        let filter;

        if (chatType === "group") {
            const member = await Group.exists({ _id: id, members: myId });
            if (!member) return res.status(403).json({ success: false, message: "Forbidden" });
            filter = {
                groupId: id,
                deletedForEveryone: { $ne: true },
                deletedFor: { $ne: myId },
                $or: [{ text: regex }, { fileName: regex }],
            };
        } else {
            filter = {
                groupId: null,
                deletedForEveryone: { $ne: true },
                deletedFor: { $ne: myId },
                $and: [
                    { $or: [{ senderId: myId, receiverId: id }, { senderId: id, receiverId: myId }] },
                    { $or: [{ text: regex }, { fileName: regex }] },
                ],
            };
        }

        const messages = await Message.find(filter)
            .sort({ createdAt: -1 })
            .limit(40)
            .populate("senderId", "fullName profilePic")
            .lean();

        res.json({ success: true, messages });
    } catch {
        res.status(500).json({ success: false, message: "Search failed" });
    }
};
