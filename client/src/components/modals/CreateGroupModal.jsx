import React, { useContext, useState } from "react";
import { Camera, Check, Search, Users, X } from "lucide-react";
import toast from "react-hot-toast";
import Avatar from "../Avatar";
import { AuthContext } from "../../../context/AuthContext";
import { ChatContext } from "../../../context/ChatContext";
import { compressImageToDataUrl } from "../../lib/utils";

const CreateGroupModal = ({ onClose, onCreated }) => {
    const { axios } = useContext(AuthContext);
    const { users, setGroups, selectChat } = useContext(ChatContext);

    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [avatar, setAvatar] = useState("");
    const [selectedIds, setSelectedIds] = useState([]);
    const [search, setSearch] = useState("");
    const [onlyAdminsCanSend, setOnlyAdminsCanSend] = useState(false);
    const [loading, setLoading] = useState(false);

    const toggleMember = (id) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const handleAvatar = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            toast.error("Please select an image file");
            return;
        }
        const dataUrl = await compressImageToDataUrl(file, 600, 0.85);
        setAvatar(dataUrl);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!name.trim()) return toast.error("Please enter a group name");
        setLoading(true);
        try {
            const { data } = await axios.post("/api/groups", {
                name: name.trim(),
                description: description.trim(),
                avatar: avatar || undefined,
                members: selectedIds,
                permissions: { onlyAdminsCanSend, onlyAdminsCanEditInfo: true, onlyAdminsCanAddMembers: false },
            });
            if (data.success && data.group) {
                setGroups((prev) => (prev.some((g) => g._id === data.group._id) ? prev : [data.group, ...prev]));
                selectChat("group", data.group);
                toast.success(`Group "${data.group.name}" created`);
                if (onCreated) onCreated(data.group);
                onClose();
            }
        } catch (error) {
            toast.error(error?.response?.data?.message || "Failed to create group");
        } finally {
            setLoading(false);
        }
    };

    const filtered = users.filter((u) =>
        u.fullName.toLowerCase().includes(search.trim().toLowerCase())
    );

    return (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
            <form
                onSubmit={handleSubmit}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg rounded-2xl border surface-border overflow-hidden flex flex-col max-h-[88vh] animate-pop"
                style={{ backgroundColor: "var(--bg-elevated)", boxShadow: "var(--shadow-lg)" }}
            >
                <div className="flex items-center justify-between px-5 py-4 border-b surface-border">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
                            <Users className="w-4 h-4" />
                        </div>
                        <h3 className="font-semibold text-[var(--text-primary)]">Create New Group</h3>
                    </div>
                    <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-pointer">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-5 overflow-y-auto custom-scroll flex flex-col gap-4">
                    <div className="flex items-center gap-4">
                        <label className="relative cursor-pointer group shrink-0">
                            <Avatar src={avatar} name={name || "G"} size="xl" isGroup={!avatar} />
                            <span className="absolute inset-0 rounded-full bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                                <Camera className="w-5 h-5" />
                            </span>
                            <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleAvatar} />
                        </label>
                        <div className="flex-1 flex flex-col gap-2.5">
                            <input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                maxLength={80}
                                placeholder="Group name"
                                required
                                className="w-full px-3.5 py-2.5 rounded-xl text-sm border surface-border outline-none focus:border-indigo-500 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                                style={{ backgroundColor: "var(--bg-input)" }}
                            />
                            <input
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                maxLength={500}
                                placeholder="Group description (optional)"
                                className="w-full px-3.5 py-2 rounded-xl text-xs border surface-border outline-none focus:border-indigo-500 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                                style={{ backgroundColor: "var(--bg-input)" }}
                            />
                        </div>
                    </div>

                    <label className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border surface-border cursor-pointer">
                        <div>
                            <p className="text-xs font-medium text-[var(--text-primary)]">Announcement mode</p>
                            <p className="text-[11px] text-[var(--text-muted)]">Only admins can send messages</p>
                        </div>
                        <input
                            type="checkbox"
                            checked={onlyAdminsCanSend}
                            onChange={(e) => setOnlyAdminsCanSend(e.target.checked)}
                            className="accent-indigo-500 w-4 h-4"
                        />
                    </label>

                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-medium text-[var(--text-secondary)]">
                                Add members ({selectedIds.length} selected)
                            </span>
                        </div>
                        <div className="flex items-center gap-2 px-3 py-2 rounded-xl mb-2" style={{ backgroundColor: "var(--bg-input)" }}>
                            <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            <input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search users..."
                                className="bg-transparent outline-none text-xs flex-1 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                            />
                        </div>
                        <div className="max-h-52 overflow-y-auto custom-scroll flex flex-col gap-1">
                            {filtered.map((u) => {
                                const selected = selectedIds.includes(u._id);
                                return (
                                    <button
                                        key={u._id}
                                        type="button"
                                        onClick={() => toggleMember(u._id)}
                                        className={`flex items-center gap-3 p-2 rounded-xl transition cursor-pointer ${
                                            selected ? "bg-indigo-500/15" : "hover:bg-[var(--bg-hover)]"
                                        }`}
                                    >
                                        <Avatar src={u.profilePic} name={u.fullName} size="sm" />
                                        <div className="flex-1 text-left min-w-0">
                                            <p className="text-sm font-medium text-[var(--text-primary)] truncate">{u.fullName}</p>
                                            <p className="text-[11px] text-[var(--text-muted)] truncate">{u.bio || u.username}</p>
                                        </div>
                                        <div
                                            className={`w-5 h-5 rounded-full flex items-center justify-center border transition ${
                                                selected
                                                    ? "bg-indigo-500 border-indigo-500 text-white"
                                                    : "border-[var(--border-strong)]"
                                            }`}
                                        >
                                            {selected && <Check className="w-3 h-3" />}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <div className="px-5 py-3.5 border-t surface-border flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={loading || !name.trim()}
                        className="px-5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                        style={{ background: "var(--accent-gradient)" }}
                    >
                        {loading ? "Creating..." : "Create Group"}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default CreateGroupModal;
