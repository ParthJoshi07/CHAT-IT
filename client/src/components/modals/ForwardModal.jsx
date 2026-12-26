import React, { useContext, useState } from "react";
import { Forward, Search, X } from "lucide-react";
import Avatar from "../Avatar";
import { ChatContext } from "../../../context/ChatContext";

const ForwardModal = ({ message, onClose }) => {
    const { users, groups, forwardMessage } = useContext(ChatContext);
    const [search, setSearch] = useState("");
    const [sendingTo, setSendingTo] = useState(null);

    if (!message) return null;

    const q = search.trim().toLowerCase();
    const targets = [
        ...groups.map((g) => ({ type: "group", _id: g._id, name: g.name, avatar: g.avatar, sub: `${g.members?.length || 0} members` })),
        ...users.map((u) => ({ type: "dm", _id: u._id, name: u.fullName, avatar: u.profilePic, sub: u.bio || u.username })),
    ].filter((t) => !q || t.name.toLowerCase().includes(q));

    const handleForward = async (t) => {
        setSendingTo(t._id);
        const ok = await forwardMessage(message._id, t.type, t._id);
        setSendingTo(null);
        if (ok) onClose();
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
            <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-2xl border surface-border overflow-hidden animate-pop"
                style={{ backgroundColor: "var(--bg-elevated)", boxShadow: "var(--shadow-lg)" }}
            >
                <div className="flex items-center justify-between px-5 py-4 border-b surface-border">
                    <div className="flex items-center gap-2">
                        <Forward className="w-4 h-4 text-indigo-500" />
                        <h3 className="font-semibold text-[var(--text-primary)]">Forward message</h3>
                    </div>
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-3 border-b surface-border">
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl" style={{ backgroundColor: "var(--bg-input)" }}>
                        <Search className="w-4 h-4 text-[var(--text-muted)]" />
                        <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search people or groups..."
                            className="bg-transparent outline-none text-sm flex-1 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        />
                    </div>
                </div>

                <div className="max-h-72 overflow-y-auto custom-scroll p-2 flex flex-col gap-1">
                    {targets.length === 0 ? (
                        <p className="text-center text-xs text-[var(--text-muted)] py-8">No matching conversations</p>
                    ) : (
                        targets.map((t) => (
                            <button
                                key={`${t.type}-${t._id}`}
                                disabled={sendingTo === t._id}
                                onClick={() => handleForward(t)}
                                className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-[var(--bg-hover)] transition text-left cursor-pointer disabled:opacity-50"
                            >
                                <Avatar src={t.avatar} name={t.name} size="sm" isGroup={t.type === "group"} />
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">{t.name}</p>
                                    <p className="text-xs text-[var(--text-muted)] truncate">{t.sub}</p>
                                </div>
                                <span className="text-xs font-medium text-indigo-500 px-2.5 py-1 rounded-lg bg-indigo-500/10">
                                    {sendingTo === t._id ? "Sending..." : "Send"}
                                </span>
                            </button>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
};

export default ForwardModal;
