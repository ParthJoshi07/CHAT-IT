import mongoose from "mongoose";
import Group from "../models/Group.js";
import Message from "../models/Message.js";
import { uploadMedia } from "../lib/cloudinary.js";
import { emitToGroup, emitToUser } from "../lib/socket.js";
import { makeChatKey } from "../lib/utils.js";
import { cleanString, isValidObjectId, validateDataUrl } from "../lib/validate.js";

const isAdminOf = (group, userId) => group.admins.some((a) => String(a) === String(userId));
const isMemberOf = (group, userId) => group.members.some((m) => String(m) === String(userId));

const POPULATE_GROUP = [
    { path: "members", select: "fullName username profilePic bio isOnline lastSeen privacy" },
    { path: "admins", select: "_id fullName" },
    { path: "creator", select: "_id fullName" },
];

const POPULATE_REPLY = {
    path: "replyTo",
    select: "text image mediaUrl type fileName senderId deletedForEveryone",
    populate: { path: "senderId", select: "fullName profilePic" },
};

const createSystemMessage = async (groupId, senderId, text) => {
    const sys = await Message.create({
        senderId,
        groupId,
        type: "system",
        text,
    });
    const populated = await Message.findById(sys._id)
        .populate("senderId", "fullName profilePic username")
        .lean();
    emitToGroup(groupId, "newGroupMessage", populated);
    return populated;
};

// Create a group
export const createGroup = async (req, res) => {
    try {
        const name = cleanString(req.body?.name, 80);
        const description = cleanString(req.body?.description, 500);
        const rawMembers = Array.isArray(req.body?.members) ? req.body.members : [];
        const validMemberIds = [...new Set(rawMembers.filter(isValidObjectId).map(String))];

        if (!name) {
            return res.status(400).json({ success: false, message: "Group name is required" });
        }

        const myId = String(req.user._id);
        if (!validMemberIds.includes(myId)) validMemberIds.push(myId);

        let avatar = "";
        if (req.body?.avatar) {
            const check = validateDataUrl(req.body.avatar, "image");
            if (!check.valid) return res.status(400).json({ success: false, message: check.error });
            const upload = await uploadMedia(req.body.avatar, {
                folder: "chat-it/groups",
                resourceType: "image",
            });
            avatar = upload.secure_url;
        }

        const permissions = {
            onlyAdminsCanSend: Boolean(req.body?.permissions?.onlyAdminsCanSend),
            onlyAdminsCanEditInfo:
                req.body?.permissions?.onlyAdminsCanEditInfo === undefined
                    ? true
                    : Boolean(req.body.permissions.onlyAdminsCanEditInfo),
            onlyAdminsCanAddMembers: Boolean(req.body?.permissions?.onlyAdminsCanAddMembers),
        };

        const group = await Group.create({
            name,
            description,
            avatar,
            creator: req.user._id,
            admins: [req.user._id],
            members: validMemberIds,
            permissions,
        });

        await createSystemMessage(group._id, req.user._id, `${req.user.fullName} created "${name}"`);

        const populated = await Group.findById(group._id).populate(POPULATE_GROUP).lean();
        for (const memberId of validMemberIds) {
            emitToUser(memberId, "groupCreated", { ...populated, chatKey: makeChatKey("group", populated._id) });
        }

        res.status(201).json({ success: true, group: { ...populated, chatKey: makeChatKey("group", populated._id) } });
    } catch (error) {
        console.error("createGroup error:", error.message);
        res.status(500).json({ success: false, message: "Failed to create group" });
    }
};

// Get all groups the current user belongs to (with last message + unread count)
export const getMyGroups = async (req, res) => {
    try {
        const myId = req.user._id;
        const myObjId = new mongoose.Types.ObjectId(myId);

        const groups = await Group.find({ members: myId }).populate(POPULATE_GROUP).lean();
        if (groups.length === 0) return res.json({ success: true, groups: [] });

        const groupIds = groups.map((g) => g._id);

        const [lastMsgs, unreadCounts] = await Promise.all([
            Message.aggregate([
                { $match: { groupId: { $in: groupIds }, deletedFor: { $ne: myObjId } } },
                { $sort: { createdAt: -1 } },
                { $group: { _id: "$groupId", lastMessage: { $first: "$$ROOT" } } },
            ]),
            Message.aggregate([
                {
                    $match: {
                        groupId: { $in: groupIds },
                        senderId: { $ne: myObjId },
                        seenBy: { $ne: myObjId },
                        type: { $ne: "system" },
                        deletedForEveryone: { $ne: true },
                    },
                },
                { $group: { _id: "$groupId", count: { $sum: 1 } } },
            ]),
        ]);

        const lastMap = new Map(lastMsgs.map((r) => [String(r._id), r.lastMessage]));
        const unreadMap = new Map(unreadCounts.map((r) => [String(r._id), r.count]));

        const enriched = groups.map((g) => {
            const gid = String(g._id);
            const m = lastMap.get(gid);
            let preview = "";
            if (m) {
                if (m.deletedForEveryone) preview = "🚫 Message deleted";
                else if (m.type === "image" || (m.image && !m.text)) preview = "📷 Photo";
                else if (m.type === "audio") preview = "🎤 Voice message";
                else if (m.type === "file") preview = `📎 ${m.fileName || "Document"}`;
                else preview = m.text || "";
            }
            return {
                ...g,
                chatKey: makeChatKey("group", gid),
                unseenCount: unreadMap.get(gid) || 0,
                lastMessage: m
                    ? {
                          _id: m._id,
                          text: preview,
                          type: m.type,
                          senderId: m.senderId,
                          createdAt: m.createdAt,
                      }
                    : null,
            };
        });

        enriched.sort((a, b) => {
            const at = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : new Date(a.createdAt).getTime();
            const bt = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : new Date(b.createdAt).getTime();
            return bt - at;
        });

        res.json({ success: true, groups: enriched });
    } catch (error) {
        console.error("getMyGroups error:", error.message);
        res.status(500).json({ success: false, message: "Failed to load groups" });
    }
};

// Update group info / avatar / permissions (server-side permission check!)
export const updateGroup = async (req, res) => {
    try {
        const { groupId } = req.params;
        if (!isValidObjectId(groupId)) return res.status(400).json({ success: false, message: "Invalid group ID" });

        const group = await Group.findById(groupId);
        if (!group || !isMemberOf(group, req.user._id)) {
            return res.status(404).json({ success: false, message: "Group not found" });
        }
        if (group.permissions?.onlyAdminsCanEditInfo && !isAdminOf(group, req.user._id)) {
            return res.status(403).json({ success: false, message: "Only admins can edit group info" });
        }

        if (req.body.name !== undefined) {
            const name = cleanString(req.body.name, 80);
            if (!name) return res.status(400).json({ success: false, message: "Group name cannot be empty" });
            group.name = name;
        }
        if (req.body.description !== undefined) {
            group.description = cleanString(req.body.description, 500);
        }
        if (req.body.avatar) {
            const check = validateDataUrl(req.body.avatar, "image");
            if (!check.valid) return res.status(400).json({ success: false, message: check.error });
            const upload = await uploadMedia(req.body.avatar, {
                folder: "chat-it/groups",
                resourceType: "image",
            });
            group.avatar = upload.secure_url;
        }
        if (req.body.permissions && isAdminOf(group, req.user._id)) {
            const p = req.body.permissions;
            if (typeof p.onlyAdminsCanSend === "boolean") group.permissions.onlyAdminsCanSend = p.onlyAdminsCanSend;
            if (typeof p.onlyAdminsCanEditInfo === "boolean") group.permissions.onlyAdminsCanEditInfo = p.onlyAdminsCanEditInfo;
            if (typeof p.onlyAdminsCanAddMembers === "boolean") group.permissions.onlyAdminsCanAddMembers = p.onlyAdminsCanAddMembers;
        }
        if (req.body.disappearingSeconds !== undefined && isAdminOf(group, req.user._id)) {
            const sec = Number(req.body.disappearingSeconds) || 0;
            if ([0, 3600, 86400, 604800, 2592000].includes(sec)) {
                group.disappearingSeconds = sec;
            }
        }

        await group.save();
        const populated = await Group.findById(group._id).populate(POPULATE_GROUP).lean();
        emitToGroup(groupId, "groupUpdated", { ...populated, chatKey: makeChatKey("group", groupId) });
        res.json({ success: true, group: { ...populated, chatKey: makeChatKey("group", groupId) } });
    } catch (error) {
        console.error("updateGroup error:", error.message);
        res.status(500).json({ success: false, message: "Failed to update group" });
    }
};

// Add members
export const addGroupMembers = async (req, res) => {
    try {
        const { groupId } = req.params;
        const memberIds = Array.isArray(req.body?.memberIds) ? req.body.memberIds.filter(isValidObjectId) : [];
        if (!isValidObjectId(groupId) || memberIds.length === 0) {
            return res.status(400).json({ success: false, message: "Invalid members" });
        }

        const group = await Group.findById(groupId);
        if (!group || !isMemberOf(group, req.user._id)) {
            return res.status(404).json({ success: false, message: "Group not found" });
        }
        if (group.permissions?.onlyAdminsCanAddMembers && !isAdminOf(group, req.user._id)) {
            return res.status(403).json({ success: false, message: "Only admins can add members" });
        }

        const existing = new Set(group.members.map(String));
        const toAdd = memberIds.filter((id) => !existing.has(String(id)));
        if (toAdd.length === 0) {
            const current = await Group.findById(groupId).populate(POPULATE_GROUP).lean();
            return res.json({ success: true, group: current });
        }

        group.members.push(...toAdd);
        await group.save();

        await createSystemMessage(groupId, req.user._id, `${req.user.fullName} added ${toAdd.length} member(s)`);

        const populated = await Group.findById(groupId).populate(POPULATE_GROUP).lean();
        const enriched = { ...populated, chatKey: makeChatKey("group", groupId) };
        emitToGroup(groupId, "groupUpdated", enriched);
        for (const id of toAdd) emitToUser(id, "groupCreated", enriched);

        res.json({ success: true, group: enriched });
    } catch {
        res.status(500).json({ success: false, message: "Failed to add members" });
    }
};

// Remove member or leave group
export const removeGroupMember = async (req, res) => {
    try {
        const { groupId, memberId } = req.params;
        if (!isValidObjectId(groupId) || !isValidObjectId(memberId)) {
            return res.status(400).json({ success: false, message: "Invalid request" });
        }

        const group = await Group.findById(groupId);
        if (!group || !isMemberOf(group, req.user._id)) {
            return res.status(404).json({ success: false, message: "Group not found" });
        }

        const isSelf = String(memberId) === String(req.user._id);
        if (!isSelf && !isAdminOf(group, req.user._id)) {
            return res.status(403).json({ success: false, message: "Only admins can remove members" });
        }

        group.members = group.members.filter((m) => String(m) !== memberId);
        group.admins = group.admins.filter((a) => String(a) !== memberId);

        // Promote earliest member if no admins remain
        if (group.admins.length === 0 && group.members.length > 0) {
            group.admins.push(group.members[0]);
        }

        await group.save();
        await createSystemMessage(
            groupId,
            req.user._id,
            isSelf ? `${req.user.fullName} left the group` : `${req.user.fullName} removed a member`
        );

        const populated = await Group.findById(groupId).populate(POPULATE_GROUP).lean();
        const enriched = { ...populated, chatKey: makeChatKey("group", groupId) };
        emitToGroup(groupId, "groupUpdated", enriched);
        emitToUser(memberId, "groupRemoved", { groupId });

        res.json({ success: true, group: enriched });
    } catch {
        res.status(500).json({ success: false, message: "Failed to remove member" });
    }
};

// Promote / demote admin
export const toggleGroupAdmin = async (req, res) => {
    try {
        const { groupId, memberId } = req.params;
        if (!isValidObjectId(groupId) || !isValidObjectId(memberId)) {
            return res.status(400).json({ success: false, message: "Invalid request" });
        }

        const group = await Group.findById(groupId);
        if (!group || !isAdminOf(group, req.user._id)) {
            return res.status(403).json({ success: false, message: "Only admins can manage roles" });
        }
        if (!isMemberOf(group, memberId)) {
            return res.status(400).json({ success: false, message: "User is not a group member" });
        }

        const alreadyAdmin = isAdminOf(group, memberId);
        if (alreadyAdmin) {
            if (group.admins.length <= 1) {
                return res.status(400).json({ success: false, message: "Group must have at least one admin" });
            }
            group.admins = group.admins.filter((a) => String(a) !== memberId);
        } else {
            group.admins.push(memberId);
        }
        await group.save();

        const populated = await Group.findById(groupId).populate(POPULATE_GROUP).lean();
        const enriched = { ...populated, chatKey: makeChatKey("group", groupId) };
        emitToGroup(groupId, "groupUpdated", enriched);
        res.json({ success: true, group: enriched });
    } catch {
        res.status(500).json({ success: false, message: "Failed to update admin role" });
    }
};

// Get paginated group messages
export const getGroupMessages = async (req, res) => {
    try {
        const { groupId } = req.params;
        if (!isValidObjectId(groupId)) return res.status(400).json({ success: false, message: "Invalid group ID" });

        const myId = req.user._id;
        const member = await Group.exists({ _id: groupId, members: myId });
        if (!member) return res.status(403).json({ success: false, message: "Not a member of this group" });

        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 1), 100);
        const before = req.query.before;

        const filter = { groupId, deletedFor: { $ne: myId } };
        if (before && isValidObjectId(before)) {
            const cursorMsg = await Message.findById(before).select("createdAt").lean();
            if (cursorMsg) filter.createdAt = { $lt: cursorMsg.createdAt };
        }

        const raw = await Message.find(filter)
            .sort({ createdAt: -1 })
            .limit(limit + 1)
            .populate("senderId", "fullName profilePic username")
            .populate(POPULATE_REPLY)
            .lean();

        const hasMore = raw.length > limit;
        const page = hasMore ? raw.slice(0, limit) : raw;

        if (!before) {
            await Message.updateMany(
                { groupId, seenBy: { $ne: myId } },
                { $addToSet: { seenBy: myId, deliveredTo: myId } }
            );
        }

        res.json({ success: true, messages: page.reverse(), hasMore });
    } catch {
        res.status(500).json({ success: false, message: "Failed to load group messages" });
    }
};

// Send group message
export const sendGroupMessage = async (req, res) => {
    try {
        const { groupId } = req.params;
        if (!isValidObjectId(groupId)) return res.status(400).json({ success: false, message: "Invalid group ID" });

        const group = await Group.findById(groupId).lean();
        if (!group || !group.members.some((m) => String(m) === String(req.user._id))) {
            return res.status(403).json({ success: false, message: "Not a member of this group" });
        }
        if (group.permissions?.onlyAdminsCanSend && !group.admins.some((a) => String(a) === String(req.user._id))) {
            return res.status(403).json({ success: false, message: "Only admins can send messages in this group" });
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

        if (clientTempId) {
            const existing = await Message.findOne({ senderId: req.user._id, clientTempId })
                .populate("senderId", "fullName profilePic username")
                .populate(POPULATE_REPLY)
                .lean();
            if (existing) return res.json({ success: true, newMessage: existing, duplicate: true });
        }

        let type = "text";
        let imageUrl = "";
        let mediaUrl = "";
        let fileSize = 0;
        let fileMime = "";

        if (image) {
            const check = validateDataUrl(image, "image");
            if (!check.valid) return res.status(400).json({ success: false, message: check.error });
            const upload = await uploadMedia(image, { folder: "chat-it/messages", resourceType: "image" });
            type = "image";
            imageUrl = upload.secure_url;
            mediaUrl = upload.secure_url;
            fileSize = check.estimatedBytes;
            fileMime = check.mime;
        } else if (audio) {
            const check = validateDataUrl(audio, "audio");
            if (!check.valid) return res.status(400).json({ success: false, message: check.error });
            const upload = await uploadMedia(audio, { folder: "chat-it/audio", resourceType: "video" });
            type = "audio";
            mediaUrl = upload.secure_url;
            fileSize = check.estimatedBytes;
            fileMime = check.mime;
        } else if (file) {
            const check = validateDataUrl(file, "file", fileName);
            if (!check.valid) return res.status(400).json({ success: false, message: check.error });
            const upload = await uploadMedia(file, {
                folder: "chat-it/files",
                resourceType: "raw",
                fileName: fileName || "document",
            });
            type = "file";
            mediaUrl = upload.secure_url;
            fileSize = check.estimatedBytes;
            fileMime = check.mime;
        }

        const expiresAt =
            group.disappearingSeconds > 0 ? new Date(Date.now() + group.disappearingSeconds * 1000) : null;

        const created = await Message.create({
            senderId: req.user._id,
            groupId,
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
            seenBy: [req.user._id],
            deliveredTo: [req.user._id],
            expiresAt,
        });

        const newMessage = await Message.findById(created._id)
            .populate("senderId", "fullName profilePic username")
            .populate(POPULATE_REPLY)
            .lean();

        emitToGroup(groupId, "newGroupMessage", { ...newMessage, groupName: group.name });
        res.status(201).json({ success: true, newMessage });
    } catch (error) {
        console.error("sendGroupMessage error:", error.message);
        res.status(500).json({ success: false, message: "Failed to send message" });
    }
};

export const markGroupAsRead = async (req, res) => {
    try {
        const { groupId } = req.params;
        if (!isValidObjectId(groupId)) return res.status(400).json({ success: false, message: "Invalid group ID" });
        const member = await Group.exists({ _id: groupId, members: req.user._id });
        if (!member) return res.status(403).json({ success: false, message: "Forbidden" });
        await Message.updateMany(
            { groupId, seenBy: { $ne: req.user._id } },
            { $addToSet: { seenBy: req.user._id } }
        );
        res.json({ success: true });
    } catch {
        res.status(500).json({ success: false, message: "Failed to mark read" });
    }
};
