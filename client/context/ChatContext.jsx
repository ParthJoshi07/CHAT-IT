import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AuthContext } from "./AuthContext";
import { playNotificationSound, showBrowserNotification } from "../src/lib/utils";
import toast from "react-hot-toast";

export const ChatContext = createContext();

export const ChatProvider = ({ children }) => {
    const { socket, axios, authUser } = useContext(AuthContext);

    const [users, setUsers] = useState([]);
    const [groups, setGroups] = useState([]);
    const [messages, setMessages] = useState([]);
    const [hasMoreMessages, setHasMoreMessages] = useState(false);
    const [loadingSidebar, setLoadingSidebar] = useState(false);
    const [loadingMessages, setLoadingMessages] = useState(false);
    const [loadingOlder, setLoadingOlder] = useState(false);

    // Selected chat can be a DM or Group
    // shape: { type: "dm" | "group", _id, data }
    const [selectedChat, setSelectedChat] = useState(null);
    const [unseenMessages, setUnseenMessages] = useState({});
    const [unseenGroups, setUnseenGroups] = useState({});
    const [typingMap, setTypingMap] = useState({}); // chatKey -> { userId: userName }
    const [replyingTo, setReplyingTo] = useState(null);
    const [editingMessage, setEditingMessage] = useState(null);
    const [incomingCall, setIncomingCall] = useState(null);
    const [activeCall, setActiveCall] = useState(null); // { peerId, peerName, peerAvatar, callType, direction, offer? }

    const selectedChatRef = useRef(selectedChat);
    selectedChatRef.current = selectedChat;
    const authUserRef = useRef(authUser);
    authUserRef.current = authUser;

    // Fetch users + groups
    const getUsers = useCallback(async () => {
        if (!authUserRef.current) return;
        setLoadingSidebar(true);
        try {
            const [uRes, gRes] = await Promise.all([
                axios.get("/api/messages/users"),
                axios.get("/api/groups"),
            ]);
            if (uRes.data.success) {
                setUsers(uRes.data.users || []);
                setUnseenMessages(uRes.data.unseenMessages || {});
            }
            if (gRes.data.success) {
                const gList = gRes.data.groups || [];
                setGroups(gList);
                const gUnseen = {};
                gList.forEach((g) => {
                    if (g.unseenCount > 0) gUnseen[g._id] = g.unseenCount;
                });
                setUnseenGroups(gUnseen);
            }
        } catch (error) {
            if (error?.response?.status !== 401) {
                toast.error(error?.response?.data?.message || "Failed to load chats");
            }
        } finally {
            setLoadingSidebar(false);
        }
    }, [axios]);

    const selectChat = useCallback((type, item) => {
        setReplyingTo(null);
        setEditingMessage(null);
        if (!item) {
            setSelectedChat(null);
            setMessages([]);
            return;
        }
        setSelectedChat({ type, _id: item._id, data: item });
        if (type === "dm") {
            setUnseenMessages((prev) => ({ ...prev, [item._id]: 0 }));
        } else {
            setUnseenGroups((prev) => ({ ...prev, [item._id]: 0 }));
        }
    }, []);

    // Fetch messages for active chat
    const getMessages = useCallback(
        async (chat = selectedChatRef.current) => {
            if (!chat) return;
            setLoadingMessages(true);
            try {
                const url =
                    chat.type === "group"
                        ? `/api/groups/${chat._id}/messages?limit=40`
                        : `/api/messages/${chat._id}?limit=40`;
                const { data } = await axios.get(url);
                if (data.success && selectedChatRef.current?._id === chat._id) {
                    setMessages(data.messages || []);
                    setHasMoreMessages(Boolean(data.hasMore));
                }
            } catch (error) {
                toast.error(error?.response?.data?.message || "Failed to load messages");
            } finally {
                setLoadingMessages(false);
            }
        },
        [axios]
    );

    const loadOlderMessages = useCallback(async () => {
        const chat = selectedChatRef.current;
        if (!chat || loadingOlder || !hasMoreMessages || messages.length === 0) return;
        const oldestId = messages[0]._id;
        setLoadingOlder(true);
        try {
            const url =
                chat.type === "group"
                    ? `/api/groups/${chat._id}/messages?limit=40&before=${oldestId}`
                    : `/api/messages/${chat._id}?limit=40&before=${oldestId}`;
            const { data } = await axios.get(url);
            if (data.success) {
                setMessages((prev) => [...(data.messages || []), ...prev]);
                setHasMoreMessages(Boolean(data.hasMore));
            }
        } catch {
            toast.error("Could not load older messages");
        } finally {
            setLoadingOlder(false);
        }
    }, [axios, hasMoreMessages, loadingOlder, messages]);

    const updateSidebarPreview = useCallback((type, targetId, msg, incrementUnread = false) => {
        const previewText = msg.deletedForEveryone
            ? "🚫 Message deleted"
            : msg.type === "image" || (msg.image && !msg.text)
            ? "📷 Photo"
            : msg.type === "audio"
            ? "🎤 Voice message"
            : msg.type === "file"
            ? `📎 ${msg.fileName || "Document"}`
            : msg.text || "";

        const previewObj = {
            _id: msg._id,
            text: previewText,
            type: msg.type || "text",
            senderId: typeof msg.senderId === "object" ? msg.senderId._id : msg.senderId,
            createdAt: msg.createdAt || new Date().toISOString(),
            seen: msg.seen,
            deliveredTo: msg.deliveredTo || [],
        };

        if (type === "dm") {
            setUsers((prev) =>
                prev.map((u) => (u._id === targetId ? { ...u, lastMessage: previewObj } : u))
            );
            if (incrementUnread) {
                setUnseenMessages((prev) => ({ ...prev, [targetId]: (prev[targetId] || 0) + 1 }));
            }
        } else {
            setGroups((prev) =>
                prev.map((g) => (g._id === targetId ? { ...g, lastMessage: previewObj } : g))
            );
            if (incrementUnread) {
                setUnseenGroups((prev) => ({ ...prev, [targetId]: (prev[targetId] || 0) + 1 }));
            }
        }
    }, []);

    // Send message with optimistic UI + retry on failure
    const sendMessage = useCallback(
        async (messageData, retryTempId = null) => {
            const chat = selectedChatRef.current;
            const me = authUserRef.current;
            if (!chat || !me) return;

            const clientTempId = retryTempId || `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            const replyObj = replyingTo;

            const optimistic = {
                _id: clientTempId,
                clientTempId,
                senderId: chat.type === "group" ? { _id: me._id, fullName: me.fullName, profilePic: me.profilePic } : me._id,
                receiverId: chat.type === "dm" ? chat._id : null,
                groupId: chat.type === "group" ? chat._id : null,
                type: messageData.image
                    ? "image"
                    : messageData.audio
                    ? "audio"
                    : messageData.file
                    ? "file"
                    : "text",
                text: messageData.text || "",
                image: messageData.image || "",
                mediaUrl: messageData.image || messageData.audio || "",
                fileName: messageData.fileName || "",
                fileSize: messageData.fileSize || 0,
                audioDuration: messageData.audioDuration || 0,
                replyTo: replyObj || null,
                reactions: [],
                deliveredTo: [],
                seenBy: [],
                seen: false,
                createdAt: new Date().toISOString(),
                _status: "sending",
            };

            if (!retryTempId) {
                setMessages((prev) => [...prev, optimistic]);
                setReplyingTo(null);
            } else {
                setMessages((prev) =>
                    prev.map((m) => (m._id === retryTempId ? { ...m, _status: "sending" } : m))
                );
            }

            try {
                const payload = {
                    ...messageData,
                    replyTo: replyObj?._id || messageData.replyTo || undefined,
                    clientTempId,
                };
                const url =
                    chat.type === "group"
                        ? `/api/groups/${chat._id}/messages`
                        : `/api/messages/send/${chat._id}`;
                const { data } = await axios.post(url, payload);

                if (data.success && data.newMessage) {
                    setMessages((prev) =>
                        prev.map((m) => (m.clientTempId === clientTempId || m._id === clientTempId ? data.newMessage : m))
                    );
                    updateSidebarPreview(chat.type, chat._id, data.newMessage, false);
                    return { success: true };
                }
                throw new Error(data.message || "Send failed");
            } catch (error) {
                const errMsg = error?.response?.data?.message || error.message || "Failed to send";
                toast.error(errMsg);
                setMessages((prev) =>
                    prev.map((m) =>
                        m._id === clientTempId ? { ...m, _status: "failed", _payload: messageData } : m
                    )
                );
                return { success: false, message: errMsg };
            }
        },
        [axios, replyingTo, updateSidebarPreview]
    );

    const editMessage = useCallback(
        async (messageId, text) => {
            try {
                const { data } = await axios.put(`/api/messages/edit/${messageId}`, { text });
                if (data.success) {
                    setMessages((prev) =>
                        prev.map((m) =>
                            m._id === messageId
                                ? { ...m, text: data.message.text, edited: true, editedAt: data.message.editedAt }
                                : m
                        )
                    );
                    setEditingMessage(null);
                    toast.success("Message edited");
                    return true;
                }
            } catch (error) {
                toast.error(error?.response?.data?.message || "Failed to edit");
            }
            return false;
        },
        [axios]
    );

    const deleteMessage = useCallback(
        async (messageId, forEveryone = false) => {
            try {
                const { data } = await axios.delete(
                    `/api/messages/${messageId}?forEveryone=${forEveryone ? "true" : "false"}`
                );
                if (data.success) {
                    if (forEveryone) {
                        setMessages((prev) =>
                            prev.map((m) =>
                                m._id === messageId
                                    ? { ...m, deletedForEveryone: true, text: "", image: "", mediaUrl: "", reactions: [] }
                                    : m
                            )
                        );
                    } else {
                        setMessages((prev) => prev.filter((m) => m._id !== messageId));
                    }
                    toast.success(forEveryone ? "Deleted for everyone" : "Deleted for you");
                    return true;
                }
            } catch (error) {
                toast.error(error?.response?.data?.message || "Delete failed");
            }
            return false;
        },
        [axios]
    );

    const reactToMessage = useCallback(
        async (messageId, emoji) => {
            try {
                const { data } = await axios.post(`/api/messages/react/${messageId}`, { emoji });
                if (data.success) {
                    setMessages((prev) =>
                        prev.map((m) => (m._id === messageId ? { ...m, reactions: data.reactions } : m))
                    );
                }
            } catch (error) {
                toast.error(error?.response?.data?.message || "Could not react");
            }
        },
        [axios]
    );

    const forwardMessage = useCallback(
        async (messageId, targetType, targetId) => {
            try {
                const { data } = await axios.post("/api/messages/forward", {
                    messageId,
                    targetType,
                    targetId,
                });
                if (data.success) {
                    toast.success("Message forwarded");
                    if (selectedChatRef.current?._id === targetId && selectedChatRef.current?.type === targetType) {
                        setMessages((prev) => [...prev, data.newMessage]);
                    }
                    updateSidebarPreview(targetType, targetId, data.newMessage, false);
                    return true;
                }
            } catch (error) {
                toast.error(error?.response?.data?.message || "Forward failed");
            }
            return false;
        },
        [axios, updateSidebarPreview]
    );

    const maybeNotify = useCallback((chatKey, senderName, body, avatar) => {
        const me = authUserRef.current;
        if (!me) return;
        const muted = (me.mutedChats || []).includes(chatKey);
        if (muted) return;
        const prefs = me.notifications || {};
        if (prefs.sound !== false) playNotificationSound();
        if (prefs.browser && document.hidden) {
            showBrowserNotification(
                senderName || "New message",
                prefs.preview === false ? "Sent you a message" : body || "New message",
                avatar
            );
        }
    }, []);

    // Real-time socket subscriptions
    useEffect(() => {
        if (!socket) return;

        const onNewMessage = (newMessage) => {
            const active = selectedChatRef.current;
            const senderId = String(newMessage.senderId);
            const isOpen = active?.type === "dm" && String(active._id) === senderId;

            if (isOpen) {
                setMessages((prev) => {
                    if (prev.some((m) => m._id === newMessage._id)) return prev;
                    return [...prev, { ...newMessage, seen: true }];
                });
                axios.put(`/api/messages/mark/${newMessage._id}`).catch(() => {});
                updateSidebarPreview("dm", senderId, newMessage, false);
            } else {
                updateSidebarPreview("dm", senderId, newMessage, true);
                const body =
                    newMessage.type === "image"
                        ? "📷 Photo"
                        : newMessage.type === "audio"
                        ? "🎤 Voice message"
                        : newMessage.type === "file"
                        ? `📎 ${newMessage.fileName || "File"}`
                        : newMessage.text;
                maybeNotify(`dm:${senderId}`, newMessage.senderName, body, newMessage.senderAvatar);
            }
        };

        const onMessageSynced = (msg) => {
            const active = selectedChatRef.current;
            if (active?.type === "dm" && String(active._id) === String(msg.receiverId)) {
                setMessages((prev) => {
                    if (prev.some((m) => m._id === msg._id || (msg.clientTempId && m.clientTempId === msg.clientTempId))) {
                        return prev.map((m) =>
                            msg.clientTempId && m.clientTempId === msg.clientTempId ? msg : m
                        );
                    }
                    return [...prev, msg];
                });
            }
            updateSidebarPreview("dm", String(msg.receiverId), msg, false);
        };

        const onNewGroupMessage = (msg) => {
            const me = authUserRef.current;
            const active = selectedChatRef.current;
            const gid = String(msg.groupId);
            const senderId = String(typeof msg.senderId === "object" ? msg.senderId._id : msg.senderId);
            const isMine = me && senderId === String(me._id);
            const isOpen = active?.type === "group" && String(active._id) === gid;

            if (isOpen) {
                setMessages((prev) => {
                    if (prev.some((m) => m._id === msg._id || (msg.clientTempId && m.clientTempId === msg.clientTempId))) {
                        return prev.map((m) =>
                            msg.clientTempId && m.clientTempId === msg.clientTempId ? msg : m
                        );
                    }
                    return [...prev, msg];
                });
                if (!isMine) axios.put(`/api/groups/${gid}/read`).catch(() => {});
                updateSidebarPreview("group", gid, msg, false);
            } else {
                updateSidebarPreview("group", gid, msg, !isMine && msg.type !== "system");
                if (!isMine && msg.type !== "system") {
                    const sName = typeof msg.senderId === "object" ? msg.senderId.fullName : "";
                    maybeNotify(
                        `group:${gid}`,
                        `${msg.groupName || "Group"}${sName ? ` · ${sName}` : ""}`,
                        msg.text || "Sent an attachment"
                    );
                }
            }
        };

        const onMessagesDelivered = ({ toUserId, messageIds }) => {
            const idSet = new Set(messageIds);
            setMessages((prev) =>
                prev.map((m) =>
                    idSet.has(String(m._id))
                        ? { ...m, deliveredTo: [...new Set([...(m.deliveredTo || []), toUserId])] }
                        : m
                )
            );
        };

        const onMessagesRead = ({ byUserId, messageIds }) => {
            const idSet = new Set(messageIds);
            setMessages((prev) =>
                prev.map((m) =>
                    idSet.has(String(m._id))
                        ? { ...m, seen: true, seenBy: [...new Set([...(m.seenBy || []), byUserId])] }
                        : m
                )
            );
        };

        const onMessageEdited = (payload) => {
            setMessages((prev) =>
                prev.map((m) =>
                    m._id === payload.messageId
                        ? { ...m, text: payload.text, edited: true, editedAt: payload.editedAt }
                        : m
                )
            );
        };

        const onMessageDeleted = (payload) => {
            if (payload.forEveryone) {
                setMessages((prev) =>
                    prev.map((m) =>
                        m._id === payload.messageId
                            ? { ...m, deletedForEveryone: true, text: "", image: "", mediaUrl: "", reactions: [] }
                            : m
                    )
                );
            }
        };

        const onMessageReaction = (payload) => {
            setMessages((prev) =>
                prev.map((m) => (m._id === payload.messageId ? { ...m, reactions: payload.reactions } : m))
            );
        };

        const onTyping = (payload) => {
            const key = payload.chatType === "group" ? `group:${payload.groupId}` : `dm:${payload.userId}`;
            setTypingMap((prev) => ({
                ...prev,
                [key]: { ...(prev[key] || {}), [payload.userId]: payload.userName || "Someone" },
            }));
        };

        const onStopTyping = (payload) => {
            const key = payload.chatType === "group" ? `group:${payload.groupId}` : `dm:${payload.userId}`;
            setTypingMap((prev) => {
                const next = { ...(prev[key] || {}) };
                delete next[payload.userId];
                return { ...prev, [key]: next };
            });
        };

        const onUserLastSeen = ({ userId, lastSeen }) => {
            setUsers((prev) => prev.map((u) => (u._id === userId ? { ...u, lastSeen, isOnline: false } : u)));
            setSelectedChat((prev) =>
                prev?.type === "dm" && prev._id === userId
                    ? { ...prev, data: { ...prev.data, lastSeen, isOnline: false } }
                    : prev
            );
        };

        const onGroupCreated = (group) => {
            setGroups((prev) => (prev.some((g) => g._id === group._id) ? prev : [group, ...prev]));
            socket.emit("joinGroup", { groupId: group._id });
        };

        const onGroupUpdated = (group) => {
            setGroups((prev) => prev.map((g) => (g._id === group._id ? { ...g, ...group } : g)));
            setSelectedChat((prev) =>
                prev?.type === "group" && prev._id === group._id ? { ...prev, data: group } : prev
            );
        };

        const onGroupRemoved = ({ groupId }) => {
            setGroups((prev) => prev.filter((g) => g._id !== groupId));
            socket.emit("leaveGroupRoom", { groupId });
            if (selectedChatRef.current?.type === "group" && selectedChatRef.current._id === groupId) {
                setSelectedChat(null);
                setMessages([]);
            }
        };

        const onIncomingCall = (payload) => {
            setIncomingCall(payload);
        };

        socket.on("newMessage", onNewMessage);
        socket.on("messageSynced", onMessageSynced);
        socket.on("newGroupMessage", onNewGroupMessage);
        socket.on("messagesDelivered", onMessagesDelivered);
        socket.on("messagesRead", onMessagesRead);
        socket.on("messageEdited", onMessageEdited);
        socket.on("messageDeleted", onMessageDeleted);
        socket.on("messageReaction", onMessageReaction);
        socket.on("typing", onTyping);
        socket.on("stopTyping", onStopTyping);
        socket.on("userLastSeen", onUserLastSeen);
        socket.on("groupCreated", onGroupCreated);
        socket.on("groupUpdated", onGroupUpdated);
        socket.on("groupRemoved", onGroupRemoved);
        socket.on("call:incoming", onIncomingCall);

        return () => {
            socket.off("newMessage", onNewMessage);
            socket.off("messageSynced", onMessageSynced);
            socket.off("newGroupMessage", onNewGroupMessage);
            socket.off("messagesDelivered", onMessagesDelivered);
            socket.off("messagesRead", onMessagesRead);
            socket.off("messageEdited", onMessageEdited);
            socket.off("messageDeleted", onMessageDeleted);
            socket.off("messageReaction", onMessageReaction);
            socket.off("typing", onTyping);
            socket.off("stopTyping", onStopTyping);
            socket.off("userLastSeen", onUserLastSeen);
            socket.off("groupCreated", onGroupCreated);
            socket.off("groupUpdated", onGroupUpdated);
            socket.off("groupRemoved", onGroupRemoved);
            socket.off("call:incoming", onIncomingCall);
        };
    }, [socket, axios, updateSidebarPreview, maybeNotify]);

    // Clear chat state on logout
    useEffect(() => {
        if (!authUser) {
            setUsers([]);
            setGroups([]);
            setMessages([]);
            setSelectedChat(null);
            setUnseenMessages({});
            setUnseenGroups({});
            setTypingMap({});
        } else {
            getUsers();
        }
    }, [authUser?._id]);

    return (
        <ChatContext.Provider
            value={{
                users,
                setUsers,
                groups,
                setGroups,
                messages,
                setMessages,
                hasMoreMessages,
                loadingSidebar,
                loadingMessages,
                loadingOlder,
                selectedChat,
                selectedUser: selectedChat?.type === "dm" ? selectedChat.data : null,
                selectChat,
                setSelectedUser: (u) => selectChat("dm", u),
                unseenMessages,
                setUnseenMessages,
                unseenGroups,
                typingMap,
                replyingTo,
                setReplyingTo,
                editingMessage,
                setEditingMessage,
                incomingCall,
                setIncomingCall,
                activeCall,
                setActiveCall,
                getUsers,
                getMessages,
                loadOlderMessages,
                sendMessage,
                editMessage,
                deleteMessage,
                reactToMessage,
                forwardMessage,
            }}
        >
            {children}
        </ChatContext.Provider>
    );
};
