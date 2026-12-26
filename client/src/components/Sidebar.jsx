import React, { useContext, useMemo, useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
    Archive,
    BellOff,
    LogOut,
    MessageSquarePlus,
    Moon,
    MoreVertical,
    Pin,
    Search,
    Settings,
    Shield,
    Sun,
    Users,
    Volume2,
    VolumeX,
    X,
} from "lucide-react";
import Avatar from "./Avatar";
import { ConversationSkeleton } from "./SkeletonLoader";
import { AuthContext } from "../../context/AuthContext";
import { ChatContext } from "../../context/ChatContext";
import { useTheme } from "../../context/ThemeContext";
import { formatConversationTime } from "../lib/utils";

const FILTERS = [
    { id: "all", label: "All" },
    { id: "unread", label: "Unread" },
    { id: "online", label: "Online" },
    { id: "groups", label: "Groups" },
    { id: "archived", label: "Archived" },
];

const Sidebar = ({ onOpenCreateGroup }) => {
    const navigate = useNavigate();
    const { authUser, onlineUsers, logout, toggleChatFlag } = useContext(AuthContext);
    const {
        users,
        groups,
        selectedChat,
        selectChat,
        unseenMessages,
        unseenGroups,
        typingMap,
        loadingSidebar,
    } = useContext(ChatContext);
    const { resolvedTheme, toggleTheme } = useTheme();

    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("all");
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        const onClickOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
        };
        document.addEventListener("mousedown", onClickOutside);
        return () => document.removeEventListener("mousedown", onClickOutside);
    }, []);

    const pinnedSet = useMemo(() => new Set(authUser?.pinnedChats || []), [authUser?.pinnedChats]);
    const archivedSet = useMemo(() => new Set(authUser?.archivedChats || []), [authUser?.archivedChats]);
    const mutedSet = useMemo(() => new Set(authUser?.mutedChats || []), [authUser?.mutedChats]);

    const conversations = useMemo(() => {
        const dmItems = users.map((u) => {
            const key = `dm:${u._id}`;
            return {
                key,
                type: "dm",
                _id: u._id,
                name: u.fullName,
                subtitle: u.bio || u.username || "",
                avatar: u.profilePic || "",
                online: onlineUsers.includes(u._id),
                lastMessage: u.lastMessage,
                unread: unseenMessages[u._id] || 0,
                pinned: pinnedSet.has(key),
                archived: archivedSet.has(key),
                muted: mutedSet.has(key),
                data: u,
            };
        });

        const groupItems = groups.map((g) => {
            const key = `group:${g._id}`;
            return {
                key,
                type: "group",
                _id: g._id,
                name: g.name,
                subtitle: g.description || `${g.members?.length || 0} members`,
                avatar: g.avatar || "",
                online: false,
                lastMessage: g.lastMessage,
                unread: unseenGroups[g._id] || 0,
                pinned: pinnedSet.has(key),
                archived: archivedSet.has(key),
                muted: mutedSet.has(key),
                data: g,
            };
        });

        const all = [...dmItems, ...groupItems];
        const q = search.trim().toLowerCase();

        const filtered = all.filter((item) => {
            if (q) {
                const matchName = item.name.toLowerCase().includes(q);
                const matchUser = item.data?.username?.toLowerCase().includes(q);
                if (!matchName && !matchUser) return false;
            }
            if (filter === "archived") return item.archived;
            if (item.archived) return false;
            if (filter === "unread") return item.unread > 0;
            if (filter === "online") return item.type === "dm" && item.online;
            if (filter === "groups") return item.type === "group";
            return true;
        });

        filtered.sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            const at = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0;
            const bt = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0;
            if (at !== bt) return bt - at;
            return a.name.localeCompare(b.name);
        });

        return filtered;
    }, [users, groups, onlineUsers, unseenMessages, unseenGroups, pinnedSet, archivedSet, mutedSet, search, filter]);

    const totalUnread = useMemo(() => {
        const d = Object.values(unseenMessages).reduce((a, b) => a + (b || 0), 0);
        const g = Object.values(unseenGroups).reduce((a, b) => a + (b || 0), 0);
        return d + g;
    }, [unseenMessages, unseenGroups]);

    const archivedCount = archivedSet.size;

    return (
        <aside
            className={`flex flex-col h-full border-r surface-border select-none ${
                selectedChat ? "max-md:hidden" : "flex"
            }`}
            style={{ backgroundColor: "var(--bg-sidebar)" }}
        >
            {/* Header */}
            <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-sm shrink-0 p-1.5">
                        <img src="/logo.png" alt="Chat It" className="w-full h-full object-contain" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="font-display font-bold text-lg leading-tight tracking-tight text-[var(--text-primary)] truncate">
                            Chat It
                        </h1>
                        <p className="text-[11px] text-[var(--text-muted)] leading-tight">
                            {totalUnread > 0 ? `${totalUnread} unread` : `${onlineUsers.length} online`}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={onOpenCreateGroup}
                        className="p-2 rounded-xl hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
                        title="New group"
                    >
                        <MessageSquarePlus className="w-4.5 h-4.5" />
                    </button>
                    <button
                        type="button"
                        onClick={toggleTheme}
                        className="p-2 rounded-xl hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
                        title={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
                    >
                        {resolvedTheme === "dark" ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
                    </button>
                    <div className="relative" ref={menuRef}>
                        <button
                            type="button"
                            onClick={() => setMenuOpen((v) => !v)}
                            className="p-2 rounded-xl hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
                            title="Menu"
                        >
                            <MoreVertical className="w-4.5 h-4.5" />
                        </button>
                        {menuOpen && (
                            <div
                                className="absolute right-0 top-full mt-1.5 z-40 w-48 rounded-2xl border surface-border py-1.5 animate-pop"
                                style={{ backgroundColor: "var(--bg-elevated)", boxShadow: "var(--shadow-lg)" }}
                            >
                                <button
                                    onClick={() => {
                                        setMenuOpen(false);
                                        onOpenCreateGroup();
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                                >
                                    <Users className="w-4 h-4 text-indigo-500" /> New Group
                                </button>
                                <button
                                    onClick={() => {
                                        setMenuOpen(false);
                                        navigate("/settings");
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                                >
                                    <Settings className="w-4 h-4 text-[var(--text-muted)]" /> Settings & Profile
                                </button>
                                {authUser?.role === "admin" && (
                                    <button
                                        onClick={() => {
                                            setMenuOpen(false);
                                            navigate("/admin");
                                        }}
                                        className="w-full px-3.5 py-2 text-xs font-medium text-amber-500 hover:bg-[var(--bg-hover)] flex items-center gap-2.5 cursor-pointer"
                                    >
                                        <Shield className="w-4 h-4" /> Admin Panel
                                    </button>
                                )}
                                <hr className="my-1.5 surface-border" />
                                <button
                                    onClick={() => {
                                        setMenuOpen(false);
                                        logout();
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-medium text-rose-500 hover:bg-rose-500/10 flex items-center gap-2.5 cursor-pointer"
                                >
                                    <LogOut className="w-4 h-4" /> Logout
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Search */}
            <div className="px-3.5 pb-2.5">
                <div
                    className="flex items-center gap-2 px-3 py-2 rounded-xl border surface-border focus-within:border-indigo-500/60 transition"
                    style={{ backgroundColor: "var(--bg-input)" }}
                >
                    <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search chats or people..."
                        className="bg-transparent outline-none text-xs flex-1 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    />
                    {search && (
                        <button onClick={() => setSearch("")} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Filter pills */}
            <div className="px-3.5 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {FILTERS.map((f) => {
                    const active = filter === f.id;
                    return (
                        <button
                            key={f.id}
                            type="button"
                            onClick={() => setFilter(f.id)}
                            className={`px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition cursor-pointer ${
                                active
                                    ? "text-white shadow-sm"
                                    : "bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                            }`}
                            style={active ? { background: "var(--accent-gradient)" } : undefined}
                        >
                            {f.label}
                            {f.id === "archived" && archivedCount > 0 ? ` (${archivedCount})` : ""}
                        </button>
                    );
                })}
            </div>

            {/* Conversations List */}
            <div className="flex-1 overflow-y-auto custom-scroll px-2 pb-2">
                {loadingSidebar && conversations.length === 0 ? (
                    <ConversationSkeleton />
                ) : conversations.length === 0 ? (
                    <div className="flex flex-col items-center justify-center text-center py-14 px-6 gap-2">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
                            <Search className="w-5 h-5" />
                        </div>
                        <p className="text-sm font-medium text-[var(--text-primary)]">No conversations</p>
                        <p className="text-xs text-[var(--text-muted)]">
                            {search ? "Try a different search term." : filter === "archived" ? "No archived chats." : "Start chatting with someone or create a group."}
                        </p>
                    </div>
                ) : (
                    <div className="flex flex-col gap-0.5">
                        {conversations.map((item) => {
                            const isActive = selectedChat?.type === item.type && selectedChat?._id === item._id;
                            const typers = Object.values(typingMap[item.key] || {});
                            const isTyping = typers.length > 0;
                            const lastIsMine =
                                item.lastMessage && String(item.lastMessage.senderId) === String(authUser?._id);

                            return (
                                <div
                                    key={item.key}
                                    onClick={() => selectChat(item.type, item.data)}
                                    className={`group relative flex items-center gap-3 px-2.5 py-2.5 rounded-xl cursor-pointer transition ${
                                        isActive
                                            ? "bg-[var(--bg-active)]"
                                            : "hover:bg-[var(--bg-hover)]"
                                    }`}
                                >
                                    <Avatar
                                        src={item.avatar}
                                        name={item.name}
                                        size="md"
                                        online={item.online}
                                        isGroup={item.type === "group"}
                                    />

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                <p
                                                    className={`text-[13.5px] font-semibold truncate ${
                                                        isActive ? "text-indigo-400" : "text-[var(--text-primary)]"
                                                    }`}
                                                >
                                                    {item.name}
                                                </p>
                                                {item.pinned && <Pin className="w-3 h-3 text-indigo-400 shrink-0 rotate-45" />}
                                                {item.muted && <BellOff className="w-3 h-3 text-[var(--text-muted)] shrink-0" />}
                                            </div>
                                            {item.lastMessage?.createdAt && (
                                                <span
                                                    className={`text-[10.5px] shrink-0 tabular-nums ${
                                                        item.unread > 0
                                                            ? "text-indigo-400 font-semibold"
                                                            : "text-[var(--text-muted)]"
                                                    }`}
                                                >
                                                    {formatConversationTime(item.lastMessage.createdAt)}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center justify-between gap-2 mt-0.5">
                                            <p
                                                className={`text-xs truncate ${
                                                    isTyping
                                                        ? "text-emerald-400 font-medium"
                                                        : item.unread > 0
                                                        ? "text-[var(--text-primary)] font-medium"
                                                        : "text-[var(--text-muted)]"
                                                }`}
                                            >
                                                {isTyping
                                                    ? item.type === "group"
                                                        ? `${typers[0]} is typing...`
                                                        : "typing..."
                                                    : item.lastMessage
                                                    ? `${lastIsMine ? "You: " : ""}${item.lastMessage.text}`
                                                    : item.subtitle || "Start a conversation"}
                                            </p>

                                            {item.unread > 0 && (
                                                <span
                                                    className="min-w-[20px] h-5 px-1.5 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                                                    style={{ background: "var(--accent-gradient)" }}
                                                >
                                                    {item.unread > 99 ? "99+" : item.unread}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Quick hover actions */}
                                    <div
                                        onClick={(e) => e.stopPropagation()}
                                        className="hidden group-hover:flex items-center gap-0.5 absolute right-2 top-1/2 -translate-y-1/2 px-1 py-0.5 rounded-lg border surface-border shadow-md"
                                        style={{ backgroundColor: "var(--bg-elevated)" }}
                                    >
                                        <button
                                            onClick={() => toggleChatFlag("pin", item.key)}
                                            className={`p-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
                                                item.pinned ? "text-indigo-400" : "text-[var(--text-muted)]"
                                            }`}
                                            title={item.pinned ? "Unpin" : "Pin"}
                                        >
                                            <Pin className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            onClick={() => toggleChatFlag("mute", item.key)}
                                            className={`p-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
                                                item.muted ? "text-amber-400" : "text-[var(--text-muted)]"
                                            }`}
                                            title={item.muted ? "Unmute" : "Mute"}
                                        >
                                            {item.muted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                                        </button>
                                        <button
                                            onClick={() => toggleChatFlag("archive", item.key)}
                                            className={`p-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer ${
                                                item.archived ? "text-emerald-400" : "text-[var(--text-muted)]"
                                            }`}
                                            title={item.archived ? "Unarchive" : "Archive"}
                                        >
                                            <Archive className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Bottom Current User Profile Dock */}
            <div className="px-3 py-2.5 border-t surface-border flex items-center gap-2.5" style={{ backgroundColor: "var(--bg-panel)" }}>
                <Avatar
                    src={authUser?.profilePic}
                    name={authUser?.fullName}
                    size="sm"
                    online
                    onClick={() => navigate("/settings")}
                />
                <div className="flex-1 min-w-0 cursor-pointer" onClick={() => navigate("/settings")}>
                    <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{authUser?.fullName}</p>
                    <p className="text-[11px] text-emerald-500 truncate">
                        {authUser?.username ? `@${authUser.username}` : "Active"}
                    </p>
                </div>
                <button
                    onClick={() => navigate("/settings")}
                    className="p-2 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition cursor-pointer"
                    title="Settings"
                >
                    <Settings className="w-4 h-4" />
                </button>
            </div>
        </aside>
    );
};

export default Sidebar;
