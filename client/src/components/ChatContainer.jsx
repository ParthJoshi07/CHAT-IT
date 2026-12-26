import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import {
    AlertCircle,
    ArrowLeft,
    Check,
    CheckCheck,
    Clock,
    Copy,
    Download,
    FileText,
    Flag,
    Forward,
    Image as ImageIcon,
    Info,
    Loader2,
    Mic,
    Paperclip,
    Pencil,
    Phone,
    RefreshCw,
    Reply,
    Search,
    Send,
    Smile,
    Sparkles,
    Trash2,
    Video,
    WifiOff,
    X,
} from "lucide-react";
import toast from "react-hot-toast";
import Avatar from "./Avatar";
import AudioPlayer from "./AudioPlayer";
import { MessageSkeleton } from "./SkeletonLoader";
import EmojiPicker, { QUICK_REACTIONS } from "./modals/EmojiPicker";
import LightboxModal from "./modals/LightboxModal";
import ForwardModal from "./modals/ForwardModal";
import ReportModal from "./modals/ReportModal";
import ConfirmModal from "./modals/ConfirmModal";
import { AuthContext } from "../../context/AuthContext";
import { ChatContext } from "../../context/ChatContext";
import { useTheme } from "../../context/ThemeContext";
import {
    compressImageToDataUrl,
    formatDateDivider,
    formatDuration,
    formatFileSize,
    formatLastSeen,
    formatMessageTime,
    isSameDay,
} from "../lib/utils";

const ChatContainer = ({ onToggleInfo, showInfo }) => {
    const { authUser, onlineUsers, socket, socketStatus, axios } = useContext(AuthContext);
    const {
        selectedChat,
        selectChat,
        messages,
        hasMoreMessages,
        loadingMessages,
        loadingOlder,
        getMessages,
        loadOlderMessages,
        sendMessage,
        editMessage,
        deleteMessage,
        reactToMessage,
        typingMap,
        replyingTo,
        setReplyingTo,
        editingMessage,
        setEditingMessage,
        setActiveCall,
    } = useContext(ChatContext);
    const { wallpaper } = useTheme();

    const [input, setInput] = useState("");
    const [showEmoji, setShowEmoji] = useState(false);
    const [showAttach, setShowAttach] = useState(false);
    const [reactMenuId, setReactMenuId] = useState(null);
    const [lightboxSrc, setLightboxSrc] = useState(null);
    const [forwardTarget, setForwardTarget] = useState(null);
    const [reportTarget, setReportTarget] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [highlightedId, setHighlightedId] = useState(null);

    // Search inside chat
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [searchResults, setSearchResults] = useState([]);
    const [searching, setSearching] = useState(false);

    // Voice recording
    const [recording, setRecording] = useState(false);
    const [recordSeconds, setRecordSeconds] = useState(0);
    const mediaRecorderRef = useRef(null);
    const audioChunksRef = useRef([]);
    const recordTimerRef = useRef(null);

    const scrollEndRef = useRef(null);
    const messageListRef = useRef(null);
    const typingTimeoutRef = useRef(null);
    const isTypingSentRef = useRef(false);
    const imageInputRef = useRef(null);
    const fileInputRef = useRef(null);
    const textareaRef = useRef(null);
    const prevMsgCountRef = useRef(0);

    const isGroup = selectedChat?.type === "group";
    const chatKey = selectedChat ? `${selectedChat.type}:${selectedChat._id}` : null;
    const isOnline = !isGroup && selectedChat && onlineUsers.includes(selectedChat._id);
    const activeTypers = chatKey ? Object.values(typingMap[chatKey] || {}) : [];
    const isBlockedByMe = !isGroup && selectedChat && (authUser?.blockedUsers || []).includes(selectedChat._id);

    const myIsGroupAdmin = useMemo(() => {
        if (!isGroup || !selectedChat?.data?.admins) return false;
        return selectedChat.data.admins.some((a) => String(a._id || a) === String(authUser?._id));
    }, [isGroup, selectedChat, authUser]);

    const groupSendRestricted = isGroup && selectedChat?.data?.permissions?.onlyAdminsCanSend && !myIsGroupAdmin;

    useEffect(() => {
        if (selectedChat) {
            getMessages(selectedChat);
            setSearchOpen(false);
            setSearchQuery("");
            setSearchResults([]);
            setShowEmoji(false);
            setShowAttach(false);
            setReactMenuId(null);
            prevMsgCountRef.current = 0;
        }
    }, [selectedChat?._id, selectedChat?.type]);

    // Auto-scroll when new message arrives (not when loading older)
    useEffect(() => {
        if (messages.length > prevMsgCountRef.current && !loadingOlder) {
            scrollEndRef.current?.scrollIntoView({ behavior: prevMsgCountRef.current === 0 ? "auto" : "smooth" });
        }
        prevMsgCountRef.current = messages.length;
    }, [messages.length, loadingOlder]);

    useEffect(() => {
        if (editingMessage) {
            setInput(editingMessage.text || "");
            textareaRef.current?.focus();
        }
    }, [editingMessage]);

    const emitTyping = (text) => {
        if (!socket || !selectedChat) return;
        if (text.trim().length > 0 && !isTypingSentRef.current) {
            isTypingSentRef.current = true;
            socket.emit("typing", { chatType: selectedChat.type, targetId: selectedChat._id });
        }
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
            if (isTypingSentRef.current) {
                isTypingSentRef.current = false;
                socket.emit("stopTyping", { chatType: selectedChat.type, targetId: selectedChat._id });
            }
        }, 1600);
    };

    const stopTypingNow = () => {
        clearTimeout(typingTimeoutRef.current);
        if (isTypingSentRef.current && socket && selectedChat) {
            isTypingSentRef.current = false;
            socket.emit("stopTyping", { chatType: selectedChat.type, targetId: selectedChat._id });
        }
    };

    const handleSend = async (e) => {
        if (e) e.preventDefault();
        const trimmed = input.trim();
        if (!trimmed) return;
        stopTypingNow();

        if (editingMessage) {
            const ok = await editMessage(editingMessage._id, trimmed);
            if (ok) setInput("");
            return;
        }

        setInput("");
        if (textareaRef.current) textareaRef.current.style.height = "auto";
        await sendMessage({ text: trimmed });
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        } else if (e.key === "Escape") {
            setEditingMessage(null);
            setReplyingTo(null);
        }
    };

    const handleImageSelect = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        setShowAttach(false);
        if (!file) return;
        if (!file.type.startsWith("image/")) return toast.error("Please select an image file");
        if (file.size > 10 * 1024 * 1024) return toast.error("Image must be under 10 MB");
        try {
            const compressed = await compressImageToDataUrl(file, 1400, 0.82);
            await sendMessage({ image: compressed });
        } catch {
            toast.error("Failed to process image");
        }
    };

    const handleFileSelect = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        setShowAttach(false);
        if (!file) return;
        if (file.size > 8 * 1024 * 1024) return toast.error("File must be smaller than 8 MB");
        const reader = new FileReader();
        reader.onloadend = async () => {
            await sendMessage({ file: reader.result, fileName: file.name, fileSize: file.size });
        };
        reader.readAsDataURL(file);
    };

    // Voice message recording
    const startRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const recorder = new MediaRecorder(stream);
            audioChunksRef.current = [];
            recorder.ondataavailable = (e) => {
                if (e.data.size > 0) audioChunksRef.current.push(e.data);
            };
            recorder.onstop = () => {
                stream.getTracks().forEach((t) => t.stop());
            };
            recorder.start();
            mediaRecorderRef.current = recorder;
            setRecording(true);
            setRecordSeconds(0);
            recordTimerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
        } catch {
            toast.error("Microphone permission denied");
        }
    };

    const cancelRecording = () => {
        clearInterval(recordTimerRef.current);
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
            mediaRecorderRef.current.onstop = () => {
                mediaRecorderRef.current?.stream?.getTracks?.().forEach((t) => t.stop());
            };
            mediaRecorderRef.current.stop();
        }
        setRecording(false);
        setRecordSeconds(0);
    };

    const stopAndSendRecording = () => {
        clearInterval(recordTimerRef.current);
        const recorder = mediaRecorderRef.current;
        if (!recorder || recorder.state === "inactive") return;
        const duration = recordSeconds;
        recorder.onstop = () => {
            const baseMime = (recorder.mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";
            const blob = new Blob(audioChunksRef.current, { type: baseMime });
            recorder.stream.getTracks().forEach((t) => t.stop());
            const reader = new FileReader();
            reader.onloadend = async () => {
                await sendMessage({ audio: reader.result, audioDuration: Math.max(1, duration) });
            };
            reader.readAsDataURL(blob);
        };
        recorder.stop();
        setRecording(false);
        setRecordSeconds(0);
    };

    // In-chat search
    useEffect(() => {
        if (!searchOpen || !searchQuery.trim() || !selectedChat) {
            setSearchResults([]);
            return;
        }
        const t = setTimeout(async () => {
            setSearching(true);
            try {
                const { data } = await axios.get(
                    `/api/messages/search/${selectedChat.type}/${selectedChat._id}?q=${encodeURIComponent(searchQuery.trim())}`
                );
                if (data.success) setSearchResults(data.messages || []);
            } catch {
                // ignore
            } finally {
                setSearching(false);
            }
        }, 300);
        return () => clearTimeout(t);
    }, [searchOpen, searchQuery, selectedChat, axios]);

    const jumpToMessage = (id) => {
        const el = document.getElementById(`msg-${id}`);
        if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
            setHighlightedId(id);
            setTimeout(() => setHighlightedId(null), 1500);
        }
    };

    const startCall = (callType) => {
        if (isGroup || !selectedChat) return;
        setActiveCall({
            peerId: selectedChat._id,
            peerName: selectedChat.data.fullName,
            peerAvatar: selectedChat.data.profilePic,
            callType,
            direction: "outgoing",
        });
    };

    const groupReactions = (reactions = []) => {
        const map = new Map();
        for (const r of reactions) {
            const list = map.get(r.emoji) || [];
            list.push(String(r.userId));
            map.set(r.emoji, list);
        }
        return Array.from(map.entries());
    };

    const wallpaperClass = `wallpaper-${wallpaper || "default"}`;

    // Empty state
    if (!selectedChat) {
        return (
            <main className={`hidden md:flex flex-col items-center justify-center h-full ${wallpaperClass} p-8 text-center`}>
                <div className="max-w-sm flex flex-col items-center gap-4 animate-pop">
                    <div className="w-20 h-20 rounded-3xl bg-white flex items-center justify-center shadow-xl p-3">
                        <img src="/logo.png" alt="Chat It" className="w-full h-full object-contain" />
                    </div>
                    <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                        Welcome to Chat It
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                        Select a conversation on the left or create a group to start real-time messaging with voice notes, media sharing, reactions, and calls.
                    </p>
                    <div className="flex items-center gap-4 mt-2 text-[11px] text-[var(--text-muted)]">
                        <span className="flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 text-indigo-400" /> Real-time sync</span>
                        <span className="flex items-center gap-1"><CheckCheck className="w-3.5 h-3.5 text-emerald-400" /> Read receipts</span>
                        <span className="flex items-center gap-1"><Mic className="w-3.5 h-3.5 text-violet-400" /> Voice notes</span>
                    </div>
                </div>
            </main>
        );
    }

    const headerName = isGroup ? selectedChat.data.name : selectedChat.data.fullName;
    const headerAvatar = isGroup ? selectedChat.data.avatar : selectedChat.data.profilePic;
    const headerSub =
        activeTypers.length > 0
            ? isGroup
                ? `${activeTypers.slice(0, 2).join(", ")} typing...`
                : "typing..."
            : isGroup
            ? `${selectedChat.data.members?.length || 0} members`
            : isOnline
            ? "Online"
            : selectedChat.data.lastSeen
            ? formatLastSeen(selectedChat.data.lastSeen)
            : "Offline";

    return (
        <main
            className="flex flex-col h-full relative min-w-0"
            style={{ backgroundColor: "var(--bg-panel)" }}
            onClick={() => {
                setShowEmoji(false);
                setShowAttach(false);
                setReactMenuId(null);
            }}
        >
            {/* Header */}
            <header
                className="h-16 px-3.5 sm:px-5 border-b surface-border flex items-center gap-3 shrink-0 z-20 glass-surface"
                style={{ backgroundColor: "var(--bg-sidebar)" }}
            >
                <button
                    type="button"
                    onClick={() => selectChat(null, null)}
                    className="md:hidden p-2 -ml-1 rounded-xl hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                    aria-label="Back"
                >
                    <ArrowLeft className="w-5 h-5" />
                </button>

                <div className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer" onClick={onToggleInfo}>
                    <Avatar src={headerAvatar} name={headerName} size="sm" online={isOnline} isGroup={isGroup} />
                    <div className="min-w-0">
                        <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">{headerName}</h2>
                        <p
                            className={`text-[11.5px] truncate ${
                                activeTypers.length > 0 || isOnline
                                    ? "text-emerald-500 font-medium"
                                    : "text-[var(--text-muted)]"
                            }`}
                        >
                            {headerSub}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={() => setSearchOpen((v) => !v)}
                        className={`p-2 rounded-xl transition cursor-pointer ${
                            searchOpen ? "bg-indigo-500/15 text-indigo-400" : "hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                        }`}
                        title="Search in conversation"
                    >
                        <Search className="w-4.5 h-4.5" />
                    </button>
                    {!isGroup && !isBlockedByMe && (
                        <>
                            <button
                                type="button"
                                onClick={() => startCall("audio")}
                                className="p-2 rounded-xl hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-emerald-400 transition cursor-pointer"
                                title="Voice call"
                            >
                                <Phone className="w-4.5 h-4.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => startCall("video")}
                                className="p-2 rounded-xl hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-indigo-400 transition cursor-pointer"
                                title="Video call"
                            >
                                <Video className="w-4.5 h-4.5" />
                            </button>
                        </>
                    )}
                    <button
                        type="button"
                        onClick={onToggleInfo}
                        className={`p-2 rounded-xl transition cursor-pointer ${
                            showInfo ? "bg-indigo-500/15 text-indigo-400" : "hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                        }`}
                        title="Conversation info"
                    >
                        <Info className="w-4.5 h-4.5" />
                    </button>
                </div>
            </header>

            {/* Socket reconnection banner */}
            {socketStatus !== "connected" && (
                <div className="px-4 py-1.5 bg-amber-500/15 border-b border-amber-500/25 text-amber-400 text-[11px] flex items-center justify-center gap-2 shrink-0">
                    <WifiOff className="w-3.5 h-3.5" />
                    {socketStatus === "connecting" ? "Reconnecting to real-time server..." : "Connection interrupted. Retrying..."}
                </div>
            )}

            {/* In-chat Search Panel */}
            {searchOpen && (
                <div className="px-4 py-2.5 border-b surface-border z-10 shrink-0" style={{ backgroundColor: "var(--bg-elevated)" }}>
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl" style={{ backgroundColor: "var(--bg-input)" }}>
                        <Search className="w-4 h-4 text-[var(--text-muted)]" />
                        <input
                            autoFocus
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search messages..."
                            className="bg-transparent outline-none text-xs flex-1 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        />
                        {searching && <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />}
                        <button onClick={() => { setSearchOpen(false); setSearchQuery(""); }} className="text-[var(--text-muted)] cursor-pointer">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                    {searchResults.length > 0 && (
                        <div className="mt-2 max-h-40 overflow-y-auto custom-scroll flex flex-col gap-1">
                            {searchResults.map((r) => (
                                <button
                                    key={r._id}
                                    onClick={() => jumpToMessage(r._id)}
                                    className="text-left px-3 py-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-xs cursor-pointer"
                                >
                                    <span className="font-semibold text-indigo-400">{r.senderId?.fullName}: </span>
                                    <span className="text-[var(--text-primary)]">{r.text || r.fileName}</span>
                                    <span className="ml-2 text-[10px] text-[var(--text-muted)]">{formatMessageTime(r.createdAt)}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Message Feed */}
            <div ref={messageListRef} className={`flex-1 overflow-y-auto custom-scroll px-3 sm:px-6 py-4 ${wallpaperClass}`}>
                {hasMoreMessages && (
                    <div className="flex justify-center mb-4">
                        <button
                            onClick={loadOlderMessages}
                            disabled={loadingOlder}
                            className="px-3.5 py-1.5 rounded-full text-[11px] font-medium border surface-border text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer flex items-center gap-1.5"
                            style={{ backgroundColor: "var(--bg-elevated)" }}
                        >
                            {loadingOlder && <Loader2 className="w-3 h-3 animate-spin" />}
                            Load earlier messages
                        </button>
                    </div>
                )}

                {loadingMessages ? (
                    <MessageSkeleton />
                ) : messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-16 gap-2">
                        <div className="text-3xl">👋</div>
                        <p className="text-sm font-medium text-[var(--text-primary)]">No messages yet</p>
                        <p className="text-xs text-[var(--text-muted)]">Say hello to start the conversation!</p>
                    </div>
                ) : (
                    <div className="flex flex-col gap-1">
                        {messages.map((msg, idx) => {
                            const prev = messages[idx - 1];
                            const showDate = !prev || !isSameDay(prev.createdAt, msg.createdAt);

                            if (msg.type === "system") {
                                return (
                                    <React.Fragment key={msg.clientTempId || msg._id}>
                                        {showDate && (
                                            <div className="flex justify-center my-4">
                                                <span
                                                    className="px-3 py-1 rounded-full text-[10.5px] font-medium text-[var(--text-muted)] border surface-border"
                                                    style={{ backgroundColor: "var(--bg-elevated)" }}
                                                >
                                                    {formatDateDivider(msg.createdAt)}
                                                </span>
                                            </div>
                                        )}
                                        <div className="flex justify-center my-2">
                                            <span className="px-3 py-1 rounded-full text-[11px] text-[var(--text-secondary)] bg-indigo-500/10">
                                                {msg.text}
                                            </span>
                                        </div>
                                    </React.Fragment>
                                );
                            }

                            const senderObj = typeof msg.senderId === "object" ? msg.senderId : null;
                            const senderIdStr = String(senderObj?._id || msg.senderId);
                            const isMine = senderIdStr === String(authUser?._id);
                            const prevSenderId = prev && prev.type !== "system"
                                ? String(typeof prev.senderId === "object" ? prev.senderId._id : prev.senderId)
                                : null;
                            const isGrouped = !showDate && prevSenderId === senderIdStr;
                            const groupedReactions = groupReactions(msg.reactions);
                            const isDelivered = (msg.deliveredTo || []).length > 0;
                            const isRead = msg.seen || (isGroup && (msg.seenBy || []).length > 1);

                            return (
                                <React.Fragment key={msg.clientTempId || msg._id}>
                                    {showDate && (
                                        <div className="flex justify-center my-4">
                                            <span
                                                className="px-3 py-1 rounded-full text-[10.5px] font-medium text-[var(--text-muted)] border surface-border shadow-xs"
                                                style={{ backgroundColor: "var(--bg-elevated)" }}
                                            >
                                                {formatDateDivider(msg.createdAt)}
                                            </span>
                                        </div>
                                    )}

                                    <div
                                        id={`msg-${msg._id}`}
                                        className={`group/msg relative flex items-end gap-2 animate-msg ${
                                            isMine ? "justify-end" : "justify-start"
                                        } ${isGrouped ? "mt-0.5" : "mt-3"} ${
                                            highlightedId === msg._id ? "animate-highlight" : ""
                                        }`}
                                    >
                                        {!isMine && (
                                            <div className="w-7 shrink-0">
                                                {!isGrouped && (
                                                    <Avatar
                                                        src={senderObj?.profilePic || (!isGroup ? selectedChat.data.profilePic : "")}
                                                        name={senderObj?.fullName || headerName}
                                                        size="xs"
                                                    />
                                                )}
                                            </div>
                                        )}

                                        <div className={`relative max-w-[78%] sm:max-w-[66%] flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                                            {/* Hover floating action toolbar */}
                                            {!msg.deletedForEveryone && !msg._status && (
                                                <div
                                                    onClick={(e) => e.stopPropagation()}
                                                    className={`hidden group-hover/msg:flex items-center gap-0.5 px-1 py-0.5 rounded-xl border surface-border shadow-lg z-20 absolute -top-8 ${
                                                        isMine ? "right-0" : "left-0"
                                                    }`}
                                                    style={{ backgroundColor: "var(--bg-elevated)" }}
                                                >
                                                    <button
                                                        onClick={() => setReactMenuId(reactMenuId === msg._id ? null : msg._id)}
                                                        className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                                                        title="React"
                                                    >
                                                        <Smile className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        onClick={() => setReplyingTo(msg)}
                                                        className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                                                        title="Reply"
                                                    >
                                                        <Reply className="w-3.5 h-3.5" />
                                                    </button>
                                                    {msg.text && (
                                                        <button
                                                            onClick={() => {
                                                                navigator.clipboard.writeText(msg.text);
                                                                toast.success("Copied");
                                                            }}
                                                            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                                                            title="Copy"
                                                        >
                                                            <Copy className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => setForwardTarget(msg)}
                                                        className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                                                        title="Forward"
                                                    >
                                                        <Forward className="w-3.5 h-3.5" />
                                                    </button>
                                                    {isMine && msg.type === "text" && (
                                                        <button
                                                            onClick={() => {
                                                                setEditingMessage(msg);
                                                                setReplyingTo(null);
                                                            }}
                                                            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                                                            title="Edit"
                                                        >
                                                            <Pencil className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => setDeleteTarget({ msg, canEveryone: isMine || myIsGroupAdmin })}
                                                        className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-400 cursor-pointer"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                    {!isMine && (
                                                        <button
                                                            onClick={() =>
                                                                setReportTarget({
                                                                    messageId: msg._id,
                                                                    userId: senderIdStr,
                                                                    label: "message",
                                                                })
                                                            }
                                                            className="p-1.5 rounded-lg hover:bg-amber-500/15 text-amber-400 cursor-pointer"
                                                            title="Report"
                                                        >
                                                            <Flag className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            )}

                                            {/* Quick reaction popover */}
                                            {reactMenuId === msg._id && (
                                                <div
                                                    onClick={(e) => e.stopPropagation()}
                                                    className={`flex items-center gap-1 px-2 py-1.5 rounded-full border surface-border shadow-xl z-30 absolute -top-12 animate-pop ${
                                                        isMine ? "right-0" : "left-0"
                                                    }`}
                                                    style={{ backgroundColor: "var(--bg-elevated)" }}
                                                >
                                                    {QUICK_REACTIONS.map((em) => (
                                                        <button
                                                            key={em}
                                                            onClick={() => {
                                                                reactToMessage(msg._id, em);
                                                                setReactMenuId(null);
                                                            }}
                                                            className="text-lg hover:scale-125 transition cursor-pointer px-0.5"
                                                        >
                                                            {em}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}

                                            {/* Bubble */}
                                            <div
                                                className={`rounded-2xl px-3.5 py-2 shadow-sm break-words ${
                                                    isMine
                                                        ? "rounded-br-md"
                                                        : "rounded-bl-md border surface-border"
                                                } ${msg.deletedForEveryone ? "opacity-65 italic" : ""}`}
                                                style={
                                                    isMine
                                                        ? { background: "var(--bubble-out)", color: "var(--bubble-out-text)" }
                                                        : { backgroundColor: "var(--bubble-in)", color: "var(--bubble-in-text)" }
                                                }
                                            >
                                                {/* Sender name inside group */}
                                                {isGroup && !isMine && !isGrouped && (
                                                    <p className="text-[11px] font-semibold text-indigo-400 mb-0.5">
                                                        {senderObj?.fullName || "Member"}
                                                    </p>
                                                )}

                                                {/* Forwarded label */}
                                                {msg.forwardedFrom?.senderName && !msg.deletedForEveryone && (
                                                    <p className={`text-[10.5px] italic flex items-center gap-1 mb-1 ${isMine ? "text-white/75" : "text-[var(--text-muted)]"}`}>
                                                        <Forward className="w-3 h-3" /> Forwarded from {msg.forwardedFrom.senderName}
                                                    </p>
                                                )}

                                                {/* Reply quote */}
                                                {msg.replyTo && !msg.deletedForEveryone && (
                                                    <div
                                                        onClick={() => jumpToMessage(msg.replyTo._id)}
                                                        className={`mb-1.5 pl-2.5 pr-2 py-1 rounded-lg border-l-2 text-[11px] cursor-pointer ${
                                                            isMine
                                                                ? "bg-white/15 border-white/70 text-white/90"
                                                                : "bg-indigo-500/10 border-indigo-500 text-[var(--text-secondary)]"
                                                        }`}
                                                    >
                                                        <p className="font-semibold truncate">
                                                            {msg.replyTo.senderId?.fullName || "Message"}
                                                        </p>
                                                        <p className="truncate opacity-85">
                                                            {msg.replyTo.deletedForEveryone
                                                                ? "Deleted message"
                                                                : msg.replyTo.text ||
                                                                  (msg.replyTo.type === "image"
                                                                      ? "📷 Photo"
                                                                      : msg.replyTo.type === "audio"
                                                                      ? "🎤 Voice message"
                                                                      : `📎 ${msg.replyTo.fileName || "File"}`)}
                                                        </p>
                                                    </div>
                                                )}

                                                {/* Content */}
                                                {msg.deletedForEveryone ? (
                                                    <p className="text-xs">This message was deleted</p>
                                                ) : (
                                                    <>
                                                        {msg.image && (
                                                            <div className="relative mb-1 rounded-xl overflow-hidden bg-black/15">
                                                                <img
                                                                    src={msg.image}
                                                                    alt="attachment"
                                                                    onLoad={() => {
                                                                        const el = messageListRef.current;
                                                                        if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 420) {
                                                                            scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
                                                                        }
                                                                    }}
                                                                    onClick={() => msg._status !== "sending" && setLightboxSrc(msg.image)}
                                                                    className={`max-w-[260px] max-h-[300px] min-h-[120px] rounded-xl object-cover cursor-zoom-in transition block ${
                                                                        msg._status === "sending" ? "opacity-70" : "hover:opacity-95"
                                                                    }`}
                                                                />
                                                                {msg._status === "sending" && (
                                                                    <div className="absolute inset-0 bg-black/35 flex flex-col items-center justify-center gap-1.5 text-white text-[11px] font-medium">
                                                                        <Loader2 className="w-5 h-5 animate-spin" />
                                                                        <span>Uploading...</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}

                                                        {msg.type === "audio" && (
                                                            msg.mediaUrl ? (
                                                                <AudioPlayer src={msg.mediaUrl} duration={msg.audioDuration} isMine={isMine} />
                                                            ) : (
                                                                <div className="flex items-center gap-2.5 px-2 py-1.5 text-xs opacity-90">
                                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                                    <span>Sending voice note...</span>
                                                                </div>
                                                            )
                                                        )}

                                                        {msg.type === "file" && (
                                                            msg.mediaUrl ? (
                                                                <a
                                                                    href={msg.mediaUrl}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    download={msg.fileName || "document"}
                                                                    className={`flex items-center gap-3 p-2.5 rounded-xl mb-1 transition ${
                                                                        isMine ? "bg-white/15 hover:bg-white/25" : "bg-[var(--bg-hover)]"
                                                                    }`}
                                                                >
                                                                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${isMine ? "bg-white/20" : "bg-indigo-500/15 text-indigo-400"}`}>
                                                                        <FileText className="w-4.5 h-4.5" />
                                                                    </div>
                                                                    <div className="min-w-0 flex-1">
                                                                        <p className="text-xs font-medium truncate">{msg.fileName || "Document"}</p>
                                                                        <p className={`text-[10px] ${isMine ? "text-white/75" : "text-[var(--text-muted)]"}`}>
                                                                            {formatFileSize(msg.fileSize)}
                                                                        </p>
                                                                    </div>
                                                                    <Download className="w-4 h-4 shrink-0 opacity-80" />
                                                                </a>
                                                            ) : (
                                                                <div
                                                                    className={`flex items-center gap-3 p-2.5 rounded-xl mb-1 ${
                                                                        isMine ? "bg-white/15" : "bg-[var(--bg-hover)]"
                                                                    }`}
                                                                >
                                                                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${isMine ? "bg-white/20" : "bg-indigo-500/15 text-indigo-400"}`}>
                                                                        <Loader2 className="w-4.5 h-4.5 animate-spin" />
                                                                    </div>
                                                                    <div className="min-w-0 flex-1">
                                                                        <p className="text-xs font-medium truncate">{msg.fileName || "Document"}</p>
                                                                        <p className={`text-[10px] ${isMine ? "text-white/75" : "text-[var(--text-muted)]"}`}>
                                                                            {msg._status === "failed" ? "Upload failed" : `Uploading... ${formatFileSize(msg.fileSize)}`}
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                            )
                                                        )}

                                                        {msg.text && (
                                                            <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
                                                                {msg.text}
                                                            </p>
                                                        )}
                                                    </>
                                                )}

                                                {/* Metadata row */}
                                                <div
                                                    className={`flex items-center justify-end gap-1 mt-1 text-[10px] tabular-nums ${
                                                        isMine ? "text-white/75" : "text-[var(--text-muted)]"
                                                    }`}
                                                >
                                                    {msg.expiresAt && <Clock className="w-2.5 h-2.5" title="Disappearing message" />}
                                                    {msg.edited && <span>edited</span>}
                                                    <span>{formatMessageTime(msg.createdAt)}</span>
                                                    {isMine && !msg.deletedForEveryone && (
                                                        msg._status === "sending" ? (
                                                            <Clock className="w-3 h-3 animate-pulse" />
                                                        ) : msg._status === "failed" ? (
                                                            <AlertCircle className="w-3 h-3 text-rose-300" />
                                                        ) : isRead ? (
                                                            <CheckCheck className="w-3.5 h-3.5 text-sky-300" />
                                                        ) : isDelivered ? (
                                                            <CheckCheck className="w-3.5 h-3.5 text-white/75" />
                                                        ) : (
                                                            <Check className="w-3.5 h-3.5 text-white/75" />
                                                        )
                                                    )}
                                                </div>
                                            </div>

                                            {/* Failed retry button */}
                                            {msg._status === "failed" && (
                                                <button
                                                    onClick={() => sendMessage(msg._payload, msg._id)}
                                                    className="mt-1 text-[11px] text-rose-400 hover:underline flex items-center gap-1 cursor-pointer"
                                                >
                                                    <RefreshCw className="w-3 h-3" /> Failed to send · Retry
                                                </button>
                                            )}

                                            {/* Reactions row */}
                                            {groupedReactions.length > 0 && (
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {groupedReactions.map(([emoji, userIds]) => {
                                                        const mine = userIds.includes(String(authUser?._id));
                                                        return (
                                                            <button
                                                                key={emoji}
                                                                onClick={() => reactToMessage(msg._id, emoji)}
                                                                className={`px-2 py-0.5 rounded-full text-xs flex items-center gap-1 border transition cursor-pointer ${
                                                                    mine
                                                                        ? "bg-indigo-500/20 border-indigo-500/50 text-[var(--text-primary)]"
                                                                        : "surface-border text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                                                                }`}
                                                                style={{ backgroundColor: mine ? undefined : "var(--bg-elevated)" }}
                                                            >
                                                                <span>{emoji}</span>
                                                                <span className="text-[10.5px] font-medium tabular-nums">{userIds.length}</span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </React.Fragment>
                            );
                        })}

                        {/* Animated typing bubble */}
                        {activeTypers.length > 0 && (
                            <div className="flex items-center gap-2 mt-3 animate-msg">
                                <div
                                    className="px-4 py-3 rounded-2xl rounded-bl-md border surface-border flex items-center gap-1"
                                    style={{ backgroundColor: "var(--bubble-in)" }}
                                >
                                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 typing-dot" />
                                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 typing-dot" />
                                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 typing-dot" />
                                </div>
                            </div>
                        )}
                        <div ref={scrollEndRef} />
                    </div>
                )}
            </div>

            {/* Reply / Edit preview strip */}
            {(replyingTo || editingMessage) && (
                <div
                    className="px-4 py-2 border-t surface-border flex items-center justify-between gap-3 shrink-0"
                    style={{ backgroundColor: "var(--bg-elevated)" }}
                >
                    <div className="flex items-center gap-2.5 min-w-0 border-l-2 border-indigo-500 pl-3">
                        {editingMessage ? (
                            <Pencil className="w-4 h-4 text-indigo-400 shrink-0" />
                        ) : (
                            <Reply className="w-4 h-4 text-indigo-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-indigo-400">
                                {editingMessage ? "Editing message" : "Replying to message"}
                            </p>
                            <p className="text-xs text-[var(--text-secondary)] truncate">
                                {(editingMessage || replyingTo)?.text ||
                                    ((editingMessage || replyingTo)?.image ? "📷 Photo" : "Attachment")}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={() => {
                            setReplyingTo(null);
                            setEditingMessage(null);
                            setInput("");
                        }}
                        className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* Composer */}
            <footer
                className="px-3 sm:px-4 py-3 border-t surface-border shrink-0 relative z-20"
                style={{ backgroundColor: "var(--bg-sidebar)" }}
            >
                {isBlockedByMe ? (
                    <p className="text-center text-xs text-[var(--text-muted)] py-2">
                        You blocked this user. Unblock from chat info to send messages.
                    </p>
                ) : groupSendRestricted ? (
                    <p className="text-center text-xs text-[var(--text-muted)] py-2">
                        Only group admins can send messages in this group.
                    </p>
                ) : recording ? (
                    <div className="flex items-center gap-3 px-4 py-2 rounded-2xl border border-rose-500/40 bg-rose-500/10">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                        <span className="text-sm font-medium text-rose-400 tabular-nums flex-1">
                            Recording... {formatDuration(recordSeconds)}
                        </span>
                        <button
                            type="button"
                            onClick={cancelRecording}
                            className="px-3 py-1.5 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={stopAndSendRecording}
                            className="px-4 py-1.5 rounded-xl text-xs font-semibold text-white bg-indigo-500 hover:bg-indigo-600 cursor-pointer flex items-center gap-1.5"
                        >
                            <Send className="w-3.5 h-3.5" /> Send
                        </button>
                    </div>
                ) : (
                    <form onSubmit={handleSend} className="flex items-end gap-2">
                        {/* Hidden file inputs */}
                        <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={handleImageSelect} />
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.json"
                            hidden
                            onChange={handleFileSelect}
                        />

                        {/* Attach menu */}
                        <div className="relative" onClick={(e) => e.stopPropagation()}>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowAttach((v) => !v);
                                    setShowEmoji(false);
                                }}
                                className="p-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-indigo-400 transition cursor-pointer"
                                title="Attach"
                            >
                                <Paperclip className="w-5 h-5" />
                            </button>
                            {showAttach && (
                                <div
                                    className="absolute bottom-full left-0 mb-2 w-44 rounded-2xl border surface-border py-1.5 animate-pop"
                                    style={{ backgroundColor: "var(--bg-elevated)", boxShadow: "var(--shadow-lg)" }}
                                >
                                    <button
                                        type="button"
                                        onClick={() => imageInputRef.current?.click()}
                                        className="w-full px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                                    >
                                        <ImageIcon className="w-4 h-4 text-emerald-400" /> Photo / Image
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="w-full px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                                    >
                                        <FileText className="w-4 h-4 text-indigo-400" /> Document / File
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Input box */}
                        <div
                            className="flex-1 flex items-end gap-2 px-3 py-1.5 rounded-2xl border surface-border focus-within:border-indigo-500/60 transition relative"
                            style={{ backgroundColor: "var(--bg-input)" }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <textarea
                                ref={textareaRef}
                                rows={1}
                                value={input}
                                onChange={(e) => {
                                    setInput(e.target.value);
                                    emitTyping(e.target.value);
                                    e.target.style.height = "auto";
                                    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                                }}
                                onKeyDown={handleKeyDown}
                                placeholder={editingMessage ? "Edit your message..." : "Write a message..."}
                                className="flex-1 bg-transparent outline-none text-sm py-1.5 resize-none max-h-[120px] custom-scroll text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                            />
                            <button
                                type="button"
                                onClick={() => {
                                    setShowEmoji((v) => !v);
                                    setShowAttach(false);
                                }}
                                className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-amber-400 transition cursor-pointer shrink-0"
                                title="Emoji"
                            >
                                <Smile className="w-5 h-5" />
                            </button>
                            {showEmoji && (
                                <div className="absolute bottom-full right-0 mb-3 z-40">
                                    <EmojiPicker
                                        onSelect={(emoji) => {
                                            setInput((prev) => prev + emoji);
                                            textareaRef.current?.focus();
                                        }}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Send or Mic */}
                        {input.trim() ? (
                            <button
                                type="submit"
                                className="w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 transition hover:brightness-110 active:scale-95 cursor-pointer shadow-md"
                                style={{ background: "var(--accent-gradient)" }}
                                title="Send message"
                            >
                                <Send className="w-4.5 h-4.5" />
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={startRecording}
                                className="w-10 h-10 rounded-xl hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-indigo-400 flex items-center justify-center shrink-0 transition cursor-pointer"
                                title="Record voice message"
                            >
                                <Mic className="w-5 h-5" />
                            </button>
                        )}
                    </form>
                )}
            </footer>

            {/* Modals */}
            <LightboxModal src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
            <ForwardModal message={forwardTarget} onClose={() => setForwardTarget(null)} />
            <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
            <ConfirmModal
                open={Boolean(deleteTarget)}
                title="Delete message?"
                description={
                    deleteTarget?.canEveryone
                        ? "You can delete this message just for yourself or permanently for everyone."
                        : "This will remove the message from your view."
                }
                confirmLabel={deleteTarget?.canEveryone ? "Delete for everyone" : "Delete for me"}
                danger
                onConfirm={() => {
                    deleteMessage(deleteTarget.msg._id, deleteTarget.canEveryone);
                    setDeleteTarget(null);
                }}
                onCancel={() => setDeleteTarget(null)}
            />
        </main>
    );
};

export default ChatContainer;
