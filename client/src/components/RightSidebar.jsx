import React, { useContext, useMemo, useState } from "react";
import {
    Archive,
    Ban,
    Bell,
    BellOff,
    Clock,
    Crown,
    Download,
    ExternalLink,
    FileText,
    Flag,
    Link2,
    LogOut,
    Pin,
    ShieldCheck,
    UserMinus,
    UserPlus,
    X,
} from "lucide-react";
import toast from "react-hot-toast";
import Avatar from "./Avatar";
import LightboxModal from "./modals/LightboxModal";
import ReportModal from "./modals/ReportModal";
import ConfirmModal from "./modals/ConfirmModal";
import { AuthContext } from "../../context/AuthContext";
import { ChatContext } from "../../context/ChatContext";
import { extractUrls, formatFileSize, formatLastSeen } from "../lib/utils";

const DISAPPEARING_OPTIONS = [
    { value: 0, label: "Off" },
    { value: 3600, label: "1 hour" },
    { value: 86400, label: "24 hours" },
    { value: 604800, label: "7 days" },
    { value: 2592000, label: "30 days" },
];

const RightSidebar = ({ open, onClose }) => {
    const { authUser, onlineUsers, axios, toggleChatFlag, setDisappearing, blockUser, unblockUser } =
        useContext(AuthContext);
    const { selectedChat, messages, users, setGroups, selectChat } = useContext(ChatContext);

    const [tab, setTab] = useState("media");
    const [lightboxSrc, setLightboxSrc] = useState(null);
    const [reportTarget, setReportTarget] = useState(null);
    const [showAddMembers, setShowAddMembers] = useState(false);
    const [leaveConfirm, setLeaveConfirm] = useState(false);

    const isGroup = selectedChat?.type === "group";
    const chatKey = selectedChat ? `${selectedChat.type}:${selectedChat._id}` : null;

    const isPinned = chatKey && (authUser?.pinnedChats || []).includes(chatKey);
    const isMuted = chatKey && (authUser?.mutedChats || []).includes(chatKey);
    const isArchived = chatKey && (authUser?.archivedChats || []).includes(chatKey);
    const isBlocked = !isGroup && selectedChat && (authUser?.blockedUsers || []).includes(selectedChat._id);
    const isOnline = !isGroup && selectedChat && onlineUsers.includes(selectedChat._id);

    const myIsGroupAdmin = useMemo(() => {
        if (!isGroup) return false;
        return (selectedChat?.data?.admins || []).some((a) => String(a._id || a) === String(authUser?._id));
    }, [isGroup, selectedChat, authUser]);

    const currentTimer = isGroup
        ? selectedChat?.data?.disappearingSeconds || 0
        : authUser?.disappearingSettings?.[chatKey] || 0;

    const sharedMedia = useMemo(
        () => messages.filter((m) => !m.deletedForEveryone && m.image).map((m) => m.image),
        [messages]
    );
    const sharedFiles = useMemo(
        () => messages.filter((m) => !m.deletedForEveryone && m.type === "file" && m.mediaUrl),
        [messages]
    );
    const sharedLinks = useMemo(() => {
        const urls = [];
        for (const m of messages) {
            if (!m.deletedForEveryone && m.text) {
                for (const u of extractUrls(m.text)) urls.push({ url: u, id: m._id });
            }
        }
        return urls;
    }, [messages]);

    if (!open || !selectedChat) return null;

    const addableUsers = isGroup
        ? users.filter(
              (u) => !(selectedChat.data.members || []).some((m) => String(m._id || m) === String(u._id))
          )
        : [];

    const handleAddMember = async (memberId) => {
        try {
            const { data } = await axios.post(`/api/groups/${selectedChat._id}/members`, {
                memberIds: [memberId],
            });
            if (data.success && data.group) {
                setGroups((prev) => prev.map((g) => (g._id === data.group._id ? data.group : g)));
                selectChat("group", data.group);
                toast.success("Member added");
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || "Failed to add member");
        }
    };

    const handleRemoveMember = async (memberId) => {
        try {
            const { data } = await axios.delete(`/api/groups/${selectedChat._id}/members/${memberId}`);
            if (data.success) {
                if (String(memberId) === String(authUser._id)) {
                    setGroups((prev) => prev.filter((g) => g._id !== selectedChat._id));
                    selectChat(null, null);
                    toast.success("Left group");
                } else if (data.group) {
                    setGroups((prev) => prev.map((g) => (g._id === data.group._id ? data.group : g)));
                    selectChat("group", data.group);
                    toast.success("Member removed");
                }
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || "Action failed");
        }
    };

    const handleToggleAdmin = async (memberId) => {
        try {
            const { data } = await axios.put(`/api/groups/${selectedChat._id}/admins/${memberId}`);
            if (data.success && data.group) {
                setGroups((prev) => prev.map((g) => (g._id === data.group._id ? data.group : g)));
                selectChat("group", data.group);
                toast.success("Role updated");
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || "Failed to update role");
        }
    };

    const handleTogglePermission = async (field, val) => {
        try {
            const { data } = await axios.put(`/api/groups/${selectedChat._id}`, {
                permissions: { ...selectedChat.data.permissions, [field]: val },
            });
            if (data.success && data.group) {
                setGroups((prev) => prev.map((g) => (g._id === data.group._id ? data.group : g)));
                selectChat("group", data.group);
                toast.success("Permission updated");
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || "Failed to update");
        }
    };

    const handleTimerChange = async (seconds) => {
        if (isGroup) {
            try {
                const { data } = await axios.put(`/api/groups/${selectedChat._id}`, {
                    disappearingSeconds: seconds,
                });
                if (data.success && data.group) {
                    selectChat("group", data.group);
                    toast.success("Group disappearing timer updated");
                }
            } catch (err) {
                toast.error(err?.response?.data?.message || "Only admins can update timer");
            }
        } else {
            await setDisappearing(chatKey, seconds);
        }
    };

    return (
        <aside
            className="h-full border-l surface-border flex flex-col overflow-hidden max-lg:absolute max-lg:right-0 max-lg:top-0 max-lg:bottom-0 max-lg:w-[320px] max-lg:z-30 shadow-2xl lg:shadow-none animate-pop"
            style={{ backgroundColor: "var(--bg-sidebar)" }}
        >
            {/* Header */}
            <div className="h-16 px-4 border-b surface-border flex items-center justify-between shrink-0">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {isGroup ? "Group Info" : "Contact Info"}
                </h3>
                <button
                    onClick={onClose}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scroll p-4 flex flex-col gap-5">
                {/* Profile Hero */}
                <div className="flex flex-col items-center text-center gap-2 pt-2">
                    <Avatar
                        src={isGroup ? selectedChat.data.avatar : selectedChat.data.profilePic}
                        name={isGroup ? selectedChat.data.name : selectedChat.data.fullName}
                        size="2xl"
                        online={isOnline}
                        isGroup={isGroup}
                    />
                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)] mt-1">
                        {isGroup ? selectedChat.data.name : selectedChat.data.fullName}
                    </h2>
                    {!isGroup && selectedChat.data.username && (
                        <p className="text-xs text-indigo-400">@{selectedChat.data.username}</p>
                    )}
                    <p className="text-xs text-[var(--text-secondary)] px-3 leading-relaxed">
                        {isGroup
                            ? selectedChat.data.description || `${selectedChat.data.members?.length || 0} members`
                            : selectedChat.data.bio || "No bio provided."}
                    </p>
                    {!isGroup && (
                        <span className={`text-[11px] font-medium ${isOnline ? "text-emerald-500" : "text-[var(--text-muted)]"}`}>
                            {isOnline ? "● Online now" : formatLastSeen(selectedChat.data.lastSeen)}
                        </span>
                    )}
                </div>

                {/* Quick actions */}
                <div className="grid grid-cols-3 gap-2">
                    <button
                        onClick={() => toggleChatFlag("mute", chatKey)}
                        className={`flex flex-col items-center gap-1.5 py-2.5 rounded-xl border surface-border text-[11px] font-medium transition cursor-pointer ${
                            isMuted ? "bg-amber-500/10 text-amber-400" : "hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                        }`}
                    >
                        {isMuted ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                        {isMuted ? "Muted" : "Mute"}
                    </button>
                    <button
                        onClick={() => toggleChatFlag("pin", chatKey)}
                        className={`flex flex-col items-center gap-1.5 py-2.5 rounded-xl border surface-border text-[11px] font-medium transition cursor-pointer ${
                            isPinned ? "bg-indigo-500/10 text-indigo-400" : "hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                        }`}
                    >
                        <Pin className="w-4 h-4" />
                        {isPinned ? "Pinned" : "Pin"}
                    </button>
                    <button
                        onClick={() => toggleChatFlag("archive", chatKey)}
                        className={`flex flex-col items-center gap-1.5 py-2.5 rounded-xl border surface-border text-[11px] font-medium transition cursor-pointer ${
                            isArchived ? "bg-emerald-500/10 text-emerald-400" : "hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                        }`}
                    >
                        <Archive className="w-4 h-4" />
                        {isArchived ? "Archived" : "Archive"}
                    </button>
                </div>

                {/* Disappearing messages */}
                <div className="p-3 rounded-xl border surface-border flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                        <Clock className="w-4 h-4 text-indigo-400" />
                        <span>Disappearing</span>
                    </div>
                    <select
                        value={currentTimer}
                        disabled={isGroup && !myIsGroupAdmin}
                        onChange={(e) => handleTimerChange(Number(e.target.value))}
                        className="text-xs rounded-lg px-2 py-1 border surface-border outline-none text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                        style={{ backgroundColor: "var(--bg-input)" }}
                    >
                        {DISAPPEARING_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Group Members & Admin Permissions */}
                {isGroup && (
                    <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-[var(--text-secondary)]">
                                Members ({selectedChat.data.members?.length || 0})
                            </p>
                            {(myIsGroupAdmin || !selectedChat.data.permissions?.onlyAdminsCanAddMembers) && (
                                <button
                                    onClick={() => setShowAddMembers((v) => !v)}
                                    className="text-[11px] font-medium text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                    <UserPlus className="w-3.5 h-3.5" /> Add
                                </button>
                            )}
                        </div>

                        {showAddMembers && (
                            <div className="p-2 rounded-xl border surface-border flex flex-col gap-1 max-h-40 overflow-y-auto custom-scroll" style={{ backgroundColor: "var(--bg-input)" }}>
                                {addableUsers.length === 0 ? (
                                    <p className="text-[11px] text-[var(--text-muted)] text-center py-2">All users already added</p>
                                ) : (
                                    addableUsers.map((u) => (
                                        <button
                                            key={u._id}
                                            onClick={() => handleAddMember(u._id)}
                                            className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-left cursor-pointer"
                                        >
                                            <Avatar src={u.profilePic} name={u.fullName} size="xs" />
                                            <span className="text-xs text-[var(--text-primary)] flex-1 truncate">{u.fullName}</span>
                                            <UserPlus className="w-3.5 h-3.5 text-indigo-400" />
                                        </button>
                                    ))
                                )}
                            </div>
                        )}

                        <div className="flex flex-col gap-1 max-h-52 overflow-y-auto custom-scroll">
                            {(selectedChat.data.members || []).map((m) => {
                                const mid = String(m._id || m);
                                const isAdmin = (selectedChat.data.admins || []).some((a) => String(a._id || a) === mid);
                                const isMe = mid === String(authUser?._id);
                                return (
                                    <div key={mid} className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-[var(--bg-hover)] group">
                                        <Avatar src={m.profilePic} name={m.fullName || "User"} size="xs" online={onlineUsers.includes(mid)} />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-medium text-[var(--text-primary)] truncate flex items-center gap-1">
                                                {m.fullName || "Member"} {isMe && <span className="text-[10px] text-[var(--text-muted)]">(You)</span>}
                                                {isAdmin && <Crown className="w-3 h-3 text-amber-400 shrink-0" title="Admin" />}
                                            </p>
                                        </div>
                                        {myIsGroupAdmin && !isMe && (
                                            <div className="hidden group-hover:flex items-center gap-1">
                                                <button
                                                    onClick={() => handleToggleAdmin(mid)}
                                                    className="p-1 rounded hover:bg-[var(--bg-active)] text-amber-400 cursor-pointer"
                                                    title={isAdmin ? "Remove admin" : "Make admin"}
                                                >
                                                    <ShieldCheck className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    onClick={() => handleRemoveMember(mid)}
                                                    className="p-1 rounded hover:bg-rose-500/15 text-rose-400 cursor-pointer"
                                                    title="Remove member"
                                                >
                                                    <UserMinus className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {myIsGroupAdmin && (
                            <div className="p-3 rounded-xl border surface-border flex flex-col gap-2">
                                <p className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wide">Permissions</p>
                                <label className="flex items-center justify-between text-xs text-[var(--text-primary)] cursor-pointer">
                                    <span>Only admins can send</span>
                                    <input
                                        type="checkbox"
                                        checked={Boolean(selectedChat.data.permissions?.onlyAdminsCanSend)}
                                        onChange={(e) => handleTogglePermission("onlyAdminsCanSend", e.target.checked)}
                                        className="accent-indigo-500"
                                    />
                                </label>
                                <label className="flex items-center justify-between text-xs text-[var(--text-primary)] cursor-pointer">
                                    <span>Only admins can add members</span>
                                    <input
                                        type="checkbox"
                                        checked={Boolean(selectedChat.data.permissions?.onlyAdminsCanAddMembers)}
                                        onChange={(e) => handleTogglePermission("onlyAdminsCanAddMembers", e.target.checked)}
                                        className="accent-indigo-500"
                                    />
                                </label>
                            </div>
                        )}
                    </div>
                )}

                {/* Shared Media / Files / Links */}
                <div>
                    <div className="flex border-b surface-border mb-3">
                        {[
                            { id: "media", label: `Media (${sharedMedia.length})` },
                            { id: "files", label: `Files (${sharedFiles.length})` },
                            { id: "links", label: `Links (${sharedLinks.length})` },
                        ].map((t) => (
                            <button
                                key={t.id}
                                onClick={() => setTab(t.id)}
                                className={`flex-1 py-2 text-[11px] font-medium transition cursor-pointer ${
                                    tab === t.id
                                        ? "text-indigo-400 border-b-2 border-indigo-500"
                                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                }`}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>

                    {tab === "media" && (
                        sharedMedia.length === 0 ? (
                            <p className="text-center text-xs text-[var(--text-muted)] py-5">No shared photos yet</p>
                        ) : (
                            <div className="grid grid-cols-3 gap-1.5">
                                {sharedMedia.map((url, i) => (
                                    <img
                                        key={i}
                                        src={url}
                                        alt=""
                                        loading="lazy"
                                        onClick={() => setLightboxSrc(url)}
                                        className="aspect-square object-cover rounded-lg cursor-zoom-in hover:opacity-85 transition border surface-border"
                                    />
                                ))}
                            </div>
                        )
                    )}

                    {tab === "files" && (
                        sharedFiles.length === 0 ? (
                            <p className="text-center text-xs text-[var(--text-muted)] py-5">No shared documents yet</p>
                        ) : (
                            <div className="flex flex-col gap-1.5">
                                {sharedFiles.map((f) => (
                                    <a
                                        key={f._id}
                                        href={f.mediaUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-[var(--bg-hover)] border surface-border"
                                    >
                                        <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-medium text-[var(--text-primary)] truncate">{f.fileName}</p>
                                            <p className="text-[10px] text-[var(--text-muted)]">{formatFileSize(f.fileSize)}</p>
                                        </div>
                                        <Download className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                                    </a>
                                ))}
                            </div>
                        )
                    )}

                    {tab === "links" && (
                        sharedLinks.length === 0 ? (
                            <p className="text-center text-xs text-[var(--text-muted)] py-5">No shared links yet</p>
                        ) : (
                            <div className="flex flex-col gap-1.5">
                                {sharedLinks.map((l, i) => (
                                    <a
                                        key={`${l.id}-${i}`}
                                        href={l.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-2 p-2 rounded-xl hover:bg-[var(--bg-hover)] border surface-border text-xs text-indigo-400"
                                    >
                                        <Link2 className="w-3.5 h-3.5 shrink-0" />
                                        <span className="truncate flex-1">{l.url}</span>
                                        <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                                    </a>
                                ))}
                            </div>
                        )
                    )}
                </div>

                {/* Safety Actions */}
                <div className="flex flex-col gap-2 pt-2 border-t surface-border">
                    {isGroup ? (
                        <button
                            onClick={() => setLeaveConfirm(true)}
                            className="w-full py-2.5 px-3 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 flex items-center justify-center gap-2 cursor-pointer transition"
                        >
                            <LogOut className="w-4 h-4" /> Leave Group
                        </button>
                    ) : (
                        <>
                            <button
                                onClick={() => (isBlocked ? unblockUser(selectedChat._id) : blockUser(selectedChat._id))}
                                className="w-full py-2 px-3 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 flex items-center justify-center gap-2 cursor-pointer transition"
                            >
                                <Ban className="w-4 h-4" /> {isBlocked ? "Unblock User" : "Block User"}
                            </button>
                            <button
                                onClick={() => setReportTarget({ userId: selectedChat._id, label: "user" })}
                                className="w-full py-2 px-3 rounded-xl text-xs font-medium text-amber-500 hover:bg-amber-500/10 flex items-center justify-center gap-2 cursor-pointer transition"
                            >
                                <Flag className="w-4 h-4" /> Report User
                            </button>
                        </>
                    )}
                </div>
            </div>

            <LightboxModal src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
            <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
            <ConfirmModal
                open={leaveConfirm}
                title="Leave group?"
                description={`You will stop receiving messages from "${selectedChat.data.name}".`}
                confirmLabel="Leave Group"
                danger
                onConfirm={() => {
                    setLeaveConfirm(false);
                    handleRemoveMember(authUser._id);
                }}
                onCancel={() => setLeaveConfirm(false)}
            />
        </aside>
    );
};

export default RightSidebar;
