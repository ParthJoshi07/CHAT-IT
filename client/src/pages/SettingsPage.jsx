import React, { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    ArrowLeft,
    Ban,
    Bell,
    Camera,
    Laptop,
    Lock,
    LogOut,
    Moon,
    Palette,
    Shield,
    Sun,
    Trash2,
    User,
    Volume2,
} from "lucide-react";
import toast from "react-hot-toast";
import Avatar from "../components/Avatar";
import { AuthContext } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import {
    WALLPAPER_OPTIONS,
    compressImageToDataUrl,
    formatLastSeen,
    playNotificationSound,
} from "../lib/utils";

const TABS = [
    { id: "profile", label: "Profile", icon: User },
    { id: "appearance", label: "Appearance", icon: Palette },
    { id: "privacy", label: "Privacy", icon: Shield },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "blocked", label: "Blocked Users", icon: Ban },
    { id: "security", label: "Security & Sessions", icon: Lock },
];

const SettingsPage = () => {
    const navigate = useNavigate();
    const {
        authUser,
        sessionId,
        axios,
        updateProfile,
        updatePreferences,
        unblockUser,
        applyToken,
        logout,
        setSessionId,
    } = useContext(AuthContext);
    const { theme, setTheme, wallpaper, setWallpaper } = useTheme();

    const [activeTab, setActiveTab] = useState("profile");

    // Profile form
    const [fullName, setFullName] = useState(authUser?.fullName || "");
    const [username, setUsername] = useState(authUser?.username || "");
    const [email, setEmail] = useState(authUser?.email || "");
    const [bio, setBio] = useState(authUser?.bio || "");
    const [avatarPreview, setAvatarPreview] = useState(authUser?.profilePic || "");
    const [avatarData, setAvatarData] = useState(null);
    const [savingProfile, setSavingProfile] = useState(false);

    // Privacy & notifications
    const [privacy, setPrivacy] = useState({
        showOnline: authUser?.privacy?.showOnline || "everyone",
        showLastSeen: authUser?.privacy?.showLastSeen || "everyone",
        showProfilePic: authUser?.privacy?.showProfilePic || "everyone",
        showBio: authUser?.privacy?.showBio || "everyone",
    });
    const [notifPrefs, setNotifPrefs] = useState({
        sound: authUser?.notifications?.sound !== false,
        browser: Boolean(authUser?.notifications?.browser),
        preview: authUser?.notifications?.preview !== false,
    });

    // Blocked list & sessions
    const [blockedList, setBlockedList] = useState([]);
    const [sessions, setSessions] = useState([]);

    // Security form
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [deletePassword, setDeletePassword] = useState("");

    useEffect(() => {
        if (activeTab === "blocked") {
            axios
                .get("/api/auth/blocked")
                .then(({ data }) => {
                    if (data.success) setBlockedList(data.blockedUsers || []);
                })
                .catch(() => {});
        }
        if (activeTab === "security") {
            axios
                .get("/api/auth/sessions")
                .then(({ data }) => {
                    if (data.success) setSessions(data.sessions || []);
                })
                .catch(() => {});
        }
    }, [activeTab, axios]);

    const handleAvatarChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) return toast.error("Please select an image");
        const compressed = await compressImageToDataUrl(file, 600, 0.85);
        setAvatarPreview(compressed);
        setAvatarData(compressed);
    };

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        setSavingProfile(true);
        const res = await updateProfile({
            fullName: fullName.trim(),
            username: username.trim(),
            email: email.trim(),
            bio: bio.trim(),
            ...(avatarData ? { profilePic: avatarData } : {}),
        });
        if (res.success) setAvatarData(null);
        setSavingProfile(false);
    };

    const handlePrivacySave = async (next) => {
        setPrivacy(next);
        await updatePreferences({ privacy: next });
    };

    const handleNotifToggle = async (field, val) => {
        if (field === "browser" && val && "Notification" in window) {
            const perm = await Notification.requestPermission();
            if (perm !== "granted") {
                toast.error("Browser notification permission denied");
                return;
            }
        }
        const next = { ...notifPrefs, [field]: val };
        setNotifPrefs(next);
        await updatePreferences({ notifications: next }, { silent: true });
        toast.success("Notification preference saved");
    };

    const handleChangePassword = async (e) => {
        e.preventDefault();
        try {
            const { data } = await axios.put("/api/auth/change-password", {
                currentPassword,
                newPassword,
            });
            if (data.success) {
                applyToken(data.token);
                setSessionId(data.sessionId);
                setCurrentPassword("");
                setNewPassword("");
                toast.success(data.message);
                const sRes = await axios.get("/api/auth/sessions");
                if (sRes.data.success) setSessions(sRes.data.sessions || []);
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || "Failed to change password");
        }
    };

    const handleRevokeSession = async (sid) => {
        try {
            await axios.delete(`/api/auth/sessions/${sid}`);
            setSessions((prev) => prev.filter((s) => s.sessionId !== sid));
            toast.success("Session revoked");
        } catch {
            toast.error("Failed to revoke session");
        }
    };

    const handleLogoutAll = async () => {
        try {
            const { data } = await axios.post("/api/auth/logout-all");
            if (data.success) {
                applyToken(data.token);
                setSessionId(data.sessionId);
                toast.success(data.message);
                const sRes = await axios.get("/api/auth/sessions");
                if (sRes.data.success) setSessions(sRes.data.sessions || []);
            }
        } catch {
            toast.error("Failed to sign out other sessions");
        }
    };

    const handleDeleteAccount = async (e) => {
        e.preventDefault();
        try {
            const { data } = await axios.delete("/api/auth/account", {
                data: { password: deletePassword },
            });
            if (data.success) {
                toast.success("Account deleted");
                await logout();
                navigate("/login");
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not delete account");
        }
    };

    return (
        <div className="min-h-screen p-4 sm:p-8" style={{ backgroundColor: "var(--bg-app)" }}>
            <div className="max-w-5xl mx-auto">
                {/* Top bar */}
                <div className="flex items-center justify-between mb-6">
                    <button
                        onClick={() => navigate("/")}
                        className="flex items-center gap-2 px-3.5 py-2 rounded-xl border surface-border text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition"
                        style={{ backgroundColor: "var(--bg-sidebar)" }}
                    >
                        <ArrowLeft className="w-4 h-4" /> Back to Chats
                    </button>
                    <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">Settings</h1>
                    <div className="w-28" />
                </div>

                <div
                    className="rounded-3xl border surface-border overflow-hidden grid grid-cols-1 md:grid-cols-[240px_1fr] min-h-[560px]"
                    style={{ backgroundColor: "var(--bg-sidebar)", boxShadow: "var(--shadow-lg)" }}
                >
                    {/* Left Nav */}
                    <nav className="p-3 border-b md:border-b-0 md:border-r surface-border flex md:flex-col gap-1 overflow-x-auto no-scrollbar" style={{ backgroundColor: "var(--bg-panel)" }}>
                        {TABS.map((t) => {
                            const Icon = t.icon;
                            const active = activeTab === t.id;
                            return (
                                <button
                                    key={t.id}
                                    onClick={() => setActiveTab(t.id)}
                                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                                        active
                                            ? "bg-indigo-500/15 text-indigo-400"
                                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                                    }`}
                                >
                                    <Icon className="w-4 h-4 shrink-0" />
                                    {t.label}
                                </button>
                            );
                        })}
                    </nav>

                    {/* Content */}
                    <div className="p-6 sm:p-8 overflow-y-auto custom-scroll">
                        {activeTab === "profile" && (
                            <form onSubmit={handleSaveProfile} className="max-w-xl flex flex-col gap-5">
                                <div>
                                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Profile Details</h2>
                                    <p className="text-xs text-[var(--text-muted)]">Update how others see you on Chat It.</p>
                                </div>

                                <div className="flex items-center gap-4">
                                    <label className="relative cursor-pointer group">
                                        <Avatar src={avatarPreview} name={fullName || authUser?.fullName} size="2xl" />
                                        <span className="absolute inset-0 rounded-full bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                                            <Camera className="w-6 h-6" />
                                        </span>
                                        <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleAvatarChange} />
                                    </label>
                                    <div>
                                        <p className="text-sm font-semibold text-[var(--text-primary)]">{authUser?.fullName}</p>
                                        <p className="text-xs text-[var(--text-muted)]">Click avatar to upload a new photo</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Full Name</label>
                                        <input
                                            value={fullName}
                                            onChange={(e) => setFullName(e.target.value)}
                                            required
                                            className="w-full px-3.5 py-2.5 rounded-xl border surface-border text-sm outline-none focus:border-indigo-500 text-[var(--text-primary)]"
                                            style={{ backgroundColor: "var(--bg-input)" }}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Username</label>
                                        <input
                                            value={username}
                                            onChange={(e) => setUsername(e.target.value)}
                                            placeholder="username"
                                            className="w-full px-3.5 py-2.5 rounded-xl border surface-border text-sm outline-none focus:border-indigo-500 text-[var(--text-primary)]"
                                            style={{ backgroundColor: "var(--bg-input)" }}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Email Address</label>
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                        className="w-full px-3.5 py-2.5 rounded-xl border surface-border text-sm outline-none focus:border-indigo-500 text-[var(--text-primary)]"
                                        style={{ backgroundColor: "var(--bg-input)" }}
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">About / Bio</label>
                                    <textarea
                                        rows={3}
                                        maxLength={280}
                                        value={bio}
                                        onChange={(e) => setBio(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl border surface-border text-sm outline-none focus:border-indigo-500 text-[var(--text-primary)] resize-none"
                                        style={{ backgroundColor: "var(--bg-input)" }}
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={savingProfile}
                                    className="self-start px-6 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
                                    style={{ background: "var(--accent-gradient)" }}
                                >
                                    {savingProfile ? "Saving..." : "Save Changes"}
                                </button>
                            </form>
                        )}

                        {activeTab === "appearance" && (
                            <div className="max-w-xl flex flex-col gap-6">
                                <div>
                                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Appearance</h2>
                                    <p className="text-xs text-[var(--text-muted)]">Customize theme and chat background.</p>
                                </div>

                                <div>
                                    <p className="text-xs font-semibold text-[var(--text-secondary)] mb-2.5">Theme Mode</p>
                                    <div className="grid grid-cols-3 gap-3">
                                        {[
                                            { id: "dark", label: "Dark", icon: Moon },
                                            { id: "light", label: "Light", icon: Sun },
                                            { id: "system", label: "System", icon: Laptop },
                                        ].map((opt) => (
                                            <button
                                                key={opt.id}
                                                onClick={() => {
                                                    setTheme(opt.id);
                                                    updatePreferences({ theme: opt.id }, { silent: true });
                                                }}
                                                className={`p-4 rounded-2xl border flex flex-col items-center gap-2 cursor-pointer transition ${
                                                    theme === opt.id
                                                        ? "border-indigo-500 bg-indigo-500/10 text-indigo-400"
                                                        : "surface-border text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                                                }`}
                                            >
                                                <opt.icon className="w-5 h-5" />
                                                <span className="text-xs font-medium">{opt.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <p className="text-xs font-semibold text-[var(--text-secondary)] mb-2.5">Chat Wallpaper</p>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                        {WALLPAPER_OPTIONS.map((w) => (
                                            <button
                                                key={w.id}
                                                onClick={() => {
                                                    setWallpaper(w.id);
                                                    updatePreferences({ wallpaper: w.id }, { silent: true });
                                                    toast.success(`Wallpaper set to ${w.label}`);
                                                }}
                                                className={`rounded-2xl border overflow-hidden cursor-pointer transition text-left ${
                                                    wallpaper === w.id ? "border-indigo-500 ring-2 ring-indigo-500/30" : "surface-border"
                                                }`}
                                            >
                                                <div className={`h-16 w-full ${w.className}`} />
                                                <p className="text-[11px] font-medium px-2.5 py-2 text-[var(--text-primary)]">{w.label}</p>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === "privacy" && (
                            <div className="max-w-xl flex flex-col gap-4">
                                <div>
                                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Privacy Controls</h2>
                                    <p className="text-xs text-[var(--text-muted)]">Choose who can see your status and profile details.</p>
                                </div>

                                {[
                                    { key: "showOnline", label: "Online Status", desc: "Show green indicator when you're active" },
                                    { key: "showLastSeen", label: "Last Seen", desc: "Display when you were last online" },
                                    { key: "showProfilePic", label: "Profile Photo", desc: "Visibility of your avatar image" },
                                    { key: "showBio", label: "Bio / About", desc: "Visibility of your profile bio" },
                                ].map((item) => (
                                    <div key={item.key} className="flex items-center justify-between gap-4 p-4 rounded-2xl border surface-border">
                                        <div>
                                            <p className="text-sm font-medium text-[var(--text-primary)]">{item.label}</p>
                                            <p className="text-xs text-[var(--text-muted)]">{item.desc}</p>
                                        </div>
                                        <select
                                            value={privacy[item.key]}
                                            onChange={(e) => handlePrivacySave({ ...privacy, [item.key]: e.target.value })}
                                            className="px-3 py-1.5 rounded-xl border surface-border text-xs text-[var(--text-primary)] outline-none cursor-pointer"
                                            style={{ backgroundColor: "var(--bg-input)" }}
                                        >
                                            <option value="everyone">Everyone</option>
                                            <option value="nobody">Nobody</option>
                                        </select>
                                    </div>
                                ))}
                            </div>
                        )}

                        {activeTab === "notifications" && (
                            <div className="max-w-xl flex flex-col gap-4">
                                <div>
                                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Notifications</h2>
                                    <p className="text-xs text-[var(--text-muted)]">Control message alerts and sounds.</p>
                                </div>

                                {[
                                    { key: "sound", label: "Message Sound", desc: "Play a subtle chime for incoming messages" },
                                    { key: "browser", label: "Browser Push Notifications", desc: "Show desktop alert when tab is hidden" },
                                    { key: "preview", label: "Message Preview", desc: "Include message text inside notifications" },
                                ].map((item) => (
                                    <label key={item.key} className="flex items-center justify-between gap-4 p-4 rounded-2xl border surface-border cursor-pointer">
                                        <div>
                                            <p className="text-sm font-medium text-[var(--text-primary)]">{item.label}</p>
                                            <p className="text-xs text-[var(--text-muted)]">{item.desc}</p>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={notifPrefs[item.key]}
                                            onChange={(e) => handleNotifToggle(item.key, e.target.checked)}
                                            className="accent-indigo-500 w-4.5 h-4.5"
                                        />
                                    </label>
                                ))}

                                <button
                                    type="button"
                                    onClick={playNotificationSound}
                                    className="self-start px-4 py-2 rounded-xl border surface-border text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                                >
                                    <Volume2 className="w-4 h-4 text-indigo-400" /> Test Notification Sound
                                </button>
                            </div>
                        )}

                        {activeTab === "blocked" && (
                            <div className="max-w-xl flex flex-col gap-4">
                                <div>
                                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Blocked Users</h2>
                                    <p className="text-xs text-[var(--text-muted)]">Blocked users cannot send you messages.</p>
                                </div>
                                {blockedList.length === 0 ? (
                                    <p className="text-xs text-[var(--text-muted)] py-10 text-center border surface-border rounded-2xl">
                                        You haven't blocked anyone.
                                    </p>
                                ) : (
                                    blockedList.map((u) => (
                                        <div key={u._id} className="flex items-center gap-3 p-3 rounded-2xl border surface-border">
                                            <Avatar src={u.profilePic} name={u.fullName} size="sm" />
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-medium text-[var(--text-primary)] truncate">{u.fullName}</p>
                                                <p className="text-xs text-[var(--text-muted)] truncate">{u.username ? `@${u.username}` : ""}</p>
                                            </div>
                                            <button
                                                onClick={async () => {
                                                    const ok = await unblockUser(u._id);
                                                    if (ok) setBlockedList((prev) => prev.filter((x) => x._id !== u._id));
                                                }}
                                                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-500/15 text-indigo-400 hover:bg-indigo-500/25 cursor-pointer"
                                            >
                                                Unblock
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}

                        {activeTab === "security" && (
                            <div className="max-w-xl flex flex-col gap-7">
                                {/* Change password */}
                                <form onSubmit={handleChangePassword} className="flex flex-col gap-3">
                                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Change Password</h2>
                                    <input
                                        type="password"
                                        required
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                        placeholder="Current password"
                                        className="px-3.5 py-2.5 rounded-xl border surface-border text-sm outline-none focus:border-indigo-500 text-[var(--text-primary)]"
                                        style={{ backgroundColor: "var(--bg-input)" }}
                                    />
                                    <input
                                        type="password"
                                        required
                                        minLength={6}
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        placeholder="New password (min 6 characters)"
                                        className="px-3.5 py-2.5 rounded-xl border surface-border text-sm outline-none focus:border-indigo-500 text-[var(--text-primary)]"
                                        style={{ backgroundColor: "var(--bg-input)" }}
                                    />
                                    <button
                                        type="submit"
                                        className="self-start px-5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                                        style={{ background: "var(--accent-gradient)" }}
                                    >
                                        Update Password
                                    </button>
                                </form>

                                {/* Active Sessions */}
                                <div className="pt-5 border-t surface-border flex flex-col gap-3">
                                    <div className="flex items-center justify-between">
                                        <h3 className="font-semibold text-sm text-[var(--text-primary)]">Active Sessions</h3>
                                        <button
                                            onClick={handleLogoutAll}
                                            className="text-xs font-medium text-rose-400 hover:underline flex items-center gap-1 cursor-pointer"
                                        >
                                            <LogOut className="w-3.5 h-3.5" /> Sign out other devices
                                        </button>
                                    </div>
                                    <div className="flex flex-col gap-2">
                                        {sessions.map((s) => {
                                            const isCurrent = s.sessionId === sessionId;
                                            return (
                                                <div key={s.sessionId} className="flex items-center gap-3 p-3 rounded-xl border surface-border">
                                                    <Laptop className="w-5 h-5 text-indigo-400 shrink-0" />
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                                                            {s.device}{" "}
                                                            {isCurrent && (
                                                                <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400">
                                                                    Current
                                                                </span>
                                                            )}
                                                        </p>
                                                        <p className="text-[11px] text-[var(--text-muted)]">
                                                            {formatLastSeen(s.lastActive)}
                                                        </p>
                                                    </div>
                                                    {!isCurrent && (
                                                        <button
                                                            onClick={() => handleRevokeSession(s.sessionId)}
                                                            className="text-xs text-rose-400 hover:underline cursor-pointer"
                                                        >
                                                            Revoke
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Danger Zone: Delete Account */}
                                <form onSubmit={handleDeleteAccount} className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/5 flex flex-col gap-3">
                                    <h3 className="text-sm font-semibold text-rose-500 flex items-center gap-2">
                                        <Trash2 className="w-4 h-4" /> Danger Zone: Delete Account
                                    </h3>
                                    <p className="text-xs text-[var(--text-secondary)]">
                                        Permanently deletes your account and removes your profile. Confirm with your password.
                                    </p>
                                    <div className="flex gap-2">
                                        <input
                                            type="password"
                                            required
                                            value={deletePassword}
                                            onChange={(e) => setDeletePassword(e.target.value)}
                                            placeholder="Enter password to confirm"
                                            className="flex-1 px-3 py-2 rounded-xl border border-rose-500/30 text-xs outline-none text-[var(--text-primary)]"
                                            style={{ backgroundColor: "var(--bg-input)" }}
                                        />
                                        <button
                                            type="submit"
                                            className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </form>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SettingsPage;
